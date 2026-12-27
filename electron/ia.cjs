// La IA en el PC (src/ia/pc.ts): habla con Ollama, que corre los modelos y escucha solo en este computador. La ventana no tiene permiso de usar la red, así que
// lo hace el proceso principal, y solo hacia esta dirección. Lo que llega de la ventana se revisa: un nombre de modelo y un pedido de tamaño razonable.

const os = require('node:os');

const OLLAMA = 'http://127.0.0.1:11434';
const NOMBRE = /^[A-Za-z0-9][A-Za-z0-9._/:-]{0,200}$/;
const PEDIDO_MAXIMO = 2 * 1024 * 1024;

const nombreDe = (v) => { if (typeof v !== 'string' || !NOMBRE.test(v) || v.includes('..')) throw new Error('Refused: model name'); return v; };

function crearIA(pedirRed = fetch) {
  /** @type {Map<string, { bajados: number, total: number, falla?: string, control: AbortController }>} */
  const descargas = new Map();
  /** @type {Map<number, AbortController>} */
  const enCurso = new Map();
  const api = async (ruta, cuerpo, senal, metodo = 'POST') => {
    const r = await pedirRed(OLLAMA + ruta, cuerpo === undefined ? { signal: senal } : { method: metodo, headers: { 'content-type': 'application/json' }, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), signal: senal });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Ollama respondió ${r.status}`);
    return r;
  };

  return {
    async estado() {
      const base = { ram: os.totalmem(), descargas: [...descargas].map(([nombre, d]) => ({ nombre, bajados: d.bajados, total: d.total, ...(d.falla ? { falla: d.falla } : {}) })) };
      try {
        const { models = [] } = await (await api('/api/tags', undefined, AbortSignal.timeout(3000))).json();
        return { ...base, ollama: true, modelos: models.map((m) => ({ nombre: String(m.name), bytes: Number(m.size) || 0 })) };
      } catch { return { ...base, ollama: false, modelos: [] }; }
    },
    /** Empieza y vuelve de una vez: el avance se ve en estado(). */
    async descargar(v) {
      const nombre = nombreDe(v), d = { bajados: 0, total: 0, control: new AbortController() };
      descargas.get(nombre)?.control.abort();
      descargas.set(nombre, d);
      (async () => {
        const partes = new Map(), leer = new TextDecoder();
        let resto = '';
        for await (const trozo of (await api('/api/pull', { model: nombre }, d.control.signal)).body) {
          const lineas = (resto + leer.decode(trozo, { stream: true })).split('\n');
          resto = lineas.pop();
          for (const l of lineas.filter(Boolean)) {
            const x = JSON.parse(l);
            if (x.error) throw new Error(x.error);
            if (x.digest && x.total) partes.set(x.digest, [x.completed || 0, x.total]);
          }
          d.bajados = [...partes.values()].reduce((s, [a]) => s + a, 0);
          d.total = [...partes.values()].reduce((s, [, b]) => s + b, 0);
        }
        descargas.delete(nombre);
      })().catch((e) => { if (d.control.signal.aborted) { if (descargas.get(nombre) === d) descargas.delete(nombre); } else d.falla = e.message; });
    },
    async cancelar(v) { const n = nombreDe(v); descargas.get(n)?.control.abort(); descargas.delete(n); },
    async borrar(v) { await api('/api/delete', { model: nombreDe(v) }, undefined, 'DELETE'); },
    async pedir(cuerpo, id) {
      if (typeof cuerpo !== 'string' || cuerpo.length > PEDIDO_MAXIMO || !Number.isInteger(id)) throw new Error('Refused: AI request');
      nombreDe(JSON.parse(cuerpo).model);
      const control = new AbortController();
      enCurso.set(id, control);
      try { return await (await api('/api/chat', cuerpo, control.signal)).text(); } finally { enCurso.delete(id); }
    },
    async parar(id) { enCurso.get(id)?.abort(); }
  };
}

module.exports = { crearIA, OLLAMA };
