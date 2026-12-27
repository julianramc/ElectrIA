#!/usr/bin/env python3
"""Afina Gemma 4 con los ejemplos de datosAfinar.mjs (LoRA). Necesita una tarjeta de video de 16 GB; en Kaggle o Colab sirve la T4 que prestan.

  pip install -q transformers peft accelerate bitsandbytes
  python afinar.py --datos afinar.jsonl --modelo google/gemma-4-E2B-it --salida junior-lora

Deja el resultado en una carpeta aparte: el modelo original no se toca. Para usarlo con llama.cpp se convierte y se carga encima, y se quita si empeora:

  python llama.cpp/convert_lora_to_gguf.py junior-lora --base <modelo original> --outfile junior-lora.gguf
  llama-server -m gemma-4-E2B.gguf --lora junior-lora.gguf
"""
import argparse, json, math, random, time

import torch
from peft import LoraConfig, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer

p = argparse.ArgumentParser()
p.add_argument('--datos', default='afinar.jsonl')
p.add_argument('--modelo', default='google/gemma-4-E2B-it')
p.add_argument('--salida', default='junior-lora')
p.add_argument('--vueltas', type=float, default=1)
p.add_argument('--paso', type=float, default=1e-4)
p.add_argument('--junta', type=int, default=8, help='ejemplos por cada ajuste')
p.add_argument('--largo', type=int, default=3072, help='tokens que caben; un ejemplo más largo no entra')
p.add_argument('--probar', type=int, default=100, help='ejemplos que se guardan para ver si aprende')
p.add_argument('--limite', type=int, default=0)
p.add_argument('--juguete', action='store_true', help='con la misma arquitectura en miniatura y sin bajar el modelo: solo dice si el programa corre')
a = p.parse_args()

random.seed(1); torch.manual_seed(1)
gpu = torch.cuda.is_available()
tk = AutoTokenizer.from_pretrained(a.modelo)
opciones = {}
if gpu:
    from transformers import BitsAndBytesConfig
    opciones = dict(device_map={'': 0}, quantization_config=BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type='nf4', bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.float16))
if a.juguete:
    from transformers import AutoConfig
    c = AutoConfig.from_pretrained(a.modelo)
    for t in (c, getattr(c, 'text_config', None)):
        if t is None or not hasattr(t, 'num_hidden_layers'): continue
        if getattr(t, 'layer_types', None): t.layer_types = t.layer_types[:2]
        t.num_hidden_layers = 2
        if hasattr(t, 'num_kv_shared_layers'): t.num_kv_shared_layers = 0
    modelo = AutoModelForCausalLM.from_config(c, dtype=torch.float32)
else:
    modelo = AutoModelForCausalLM.from_pretrained(a.modelo, dtype=torch.float16 if gpu else torch.float32, **opciones)
modelo.config.use_cache = False
if gpu:
    from peft import prepare_model_for_kbit_training
    modelo = prepare_model_for_kbit_training(modelo)
else:
    modelo.gradient_checkpointing_enable(); modelo.enable_input_require_grads()
# Solo lo que lee y escribe texto: Gemma 4 también trae partes de imagen y sonido.
capas = [n for n, m in modelo.named_modules() if n.split('.')[-1] in ('q_proj', 'k_proj', 'v_proj', 'o_proj', 'up_proj', 'down_proj', 'gate_proj') and not any(x in n for x in ('vision', 'audio'))]
modelo = get_peft_model(modelo, LoraConfig(r=16, lora_alpha=16, lora_dropout=0.05, target_modules=capas, task_type='CAUSAL_LM'))
modelo.print_trainable_parameters()


def ficha(e):
    """Los tokens de la conversación y desde dónde empieza la respuesta: solo se aprende a escribir la respuesta, no la pregunta ni los párrafos."""
    ms = [dict(m) for m in e['messages']]
    for m in ms:
        for c in m.get('tool_calls') or []:
            f = c['function']
            f['arguments'] = json.loads(f['arguments']) if isinstance(f['arguments'], str) else f['arguments']
    extra = dict(tools=e.get('tools') or None, enable_thinking=False)
    antes = tk.apply_chat_template(ms[:-1], tokenize=False, add_generation_prompt=True, **extra)
    fin = tk.eos_token if '<|turn>' not in antes else '<turn|>'
    x, y = tk(antes, add_special_tokens=False)['input_ids'], tk(ms[-1]['content'] + fin, add_special_tokens=False)['input_ids']
    return x, y


todos = [json.loads(l) for l in open(a.datos, encoding='utf8') if l.strip()]
random.shuffle(todos)
if a.limite: todos = todos[:a.limite]
fichas = [f for f in map(ficha, todos) if len(f[0]) + len(f[1]) <= a.largo]
prueba, van = fichas[:min(a.probar, len(fichas) // 5)], fichas[min(a.probar, len(fichas) // 5):]
print(f'{len(van)} ejemplos para entrenar, {len(prueba)} para probar, {len(todos) - len(fichas)} muy largos')


def perdida(f):
    x, y = f
    ids = torch.tensor([x + y], device=modelo.device)
    # Se calculan solo los renglones de la respuesta: es lo que cabe en 16 GB.
    r = modelo(input_ids=ids, attention_mask=torch.ones_like(ids), logits_to_keep=len(y) + 1).logits[0, :-1].float()
    return torch.nn.functional.cross_entropy(r, torch.tensor(y, device=r.device))


def medir():
    modelo.eval()
    with torch.no_grad(): m = sum(perdida(f).item() for f in prueba) / max(1, len(prueba))
    modelo.train()
    return m


ajustables = [w for w in modelo.parameters() if w.requires_grad]
opt, total = torch.optim.AdamW(ajustables, lr=a.paso, weight_decay=0.01), max(1, int(len(van) * a.vueltas) // a.junta)
antes, t0, k = medir(), time.time(), 0
print(f'antes de entrenar: {antes:.3f}')
modelo.train()
for n in range(total):
    for g in opt.param_groups: g['lr'] = a.paso * min(1, (n + 1) / 10) * 0.5 * (1 + math.cos(math.pi * n / total))
    suma = 0
    for _ in range(a.junta):
        l = perdida(van[k % len(van)]) / a.junta; l.backward(); suma += l.item(); k += 1
    torch.nn.utils.clip_grad_norm_(ajustables, 1.0); opt.step(); opt.zero_grad(set_to_none=True)
    if n % 10 == 0 or n == total - 1: print(f'ajuste {n + 1} de {total}: {suma:.3f}, {(time.time() - t0) / (n + 1):.1f} s cada uno', flush=True)
    if n and n % 100 == 0: modelo.save_pretrained(a.salida)
print(f'después de entrenar: {medir():.3f} (antes {antes:.3f})')
modelo.save_pretrained(a.salida); tk.save_pretrained(a.salida)
