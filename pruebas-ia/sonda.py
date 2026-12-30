# Ensayo: averigua archivo, versión, huella, licencia y plantilla de cada candidato, y si el motor de las apps lo abre y lo entiende.
import json,os,subprocess,sys,time,urllib.request
repo,quiere,servidor=sys.argv[1:4]; modo=(sys.argv+['']*2)[4]
def get(u): return json.load(urllib.request.urlopen(u,timeout=60))
info=get(f'https://huggingface.co/api/models/{repo}?blobs=true')
g=[s for s in info['siblings'] if s['rfilename'].endswith('.gguf') and not any(x in s['rfilename'].lower() for x in('mmproj','mtp','draft','dflash'))]
print('ARCHIVOS',[(s['rfilename'],s.get('size')) for s in g])
eleg=None
for q in quiere.split(','):
    eleg=next((s for s in g if q.lower() in s['rfilename'].lower()),None)
    if eleg: break
print('ELEGIDO',json.dumps({'repo':repo,'revision':info['sha'],'archivo':eleg['rfilename'],'bytes':eleg['size'],'sha256':eleg['lfs']['sha256'],'licencia':(info.get('cardData') or {}).get('license'),'nombre_licencia':(info.get('cardData') or {}).get('license_name'),'idiomas':(info.get('cardData') or {}).get('language'),'gated':info.get('gated')}))
subprocess.run(['curl','-fsSL','--retry','4','-o','m.gguf',f"https://huggingface.co/{repo}/resolve/{info['sha']}/{eleg['rfilename']}"],check=True)
p=subprocess.Popen([servidor,'-m','m.gguf','--host','127.0.0.1','--port','8080','-c','8192','-np','1','-t','4','--jinja','--cache-ram','0'],stdout=open('log','w'),stderr=subprocess.STDOUT)
for _ in range(180):
    try: urllib.request.urlopen('http://127.0.0.1:8080/health'); break
    except Exception:
        if p.poll() is not None: print('NO ABRE'); print(open('log').read()[-3000:]); sys.exit(1)
        time.sleep(1)
def pedir(**b):
    b={'temperature':0.1,'max_tokens':400,**({'reasoning_effort':'none','chat_template_kwargs':{'enable_thinking':False}} if modo!='pensar' else {'chat_template_kwargs':{'enable_thinking':True}}),**b}
    if modo=='pensar': b['max_tokens']=2000
    t=time.time()
    try:
        r=json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/v1/chat/completions',json.dumps(b).encode(),{'Content-Type':'application/json'}),timeout=600))
        c=r['choices'][0]; return round(time.time()-t,1),c['finish_reason'],c['message'],r['timings']['predicted_per_second'],r['timings']['prompt_per_second']
    except urllib.error.HTTPError as e: return 'ERROR',e.read().decode()[:600]
T=[{'type':'function','function':{'name':'corriente_de_carga','description':'Corriente que toma una carga','parameters':{'type':'object','properties':{'potencia_kW':{'type':'number'},'tension_V':{'type':'number'}},'required':['potencia_kW','tension_V']}}},{'type':'function','function':{'name':'buscar_retie','description':'Busca en el RETIE','parameters':{'type':'object','properties':{'consulta':{'type':'string'}},'required':['consulta']}}}]
S={'role':'system','content':'Eres un ingeniero electricista colombiano. Respondes corto y en español.'}
print('CHARLA',pedir(messages=[S,{'role':'user','content':'¿Para qué sirve la puesta a tierra? Una frase.'}]))
r=pedir(messages=[S,{'role':'user','content':'¿Cuántos amperios toma una estufa de 6 kW a 220 V?'}],tools=T,tool_choice='required'); print('OBLIGADA',r)
print('LIBRE',pedir(messages=[S,{'role':'user','content':'¿Cuántos amperios toma una estufa de 6 kW a 220 V?'}],tools=T,tool_choice='auto'))
if r[0]!='ERROR' and r[2].get('tool_calls'):
    c=r[2]['tool_calls']
    print('SIGUE',pedir(messages=[S,{'role':'user','content':'¿Cuántos amperios toma una estufa de 6 kW a 220 V?'},{'role':'assistant','content':'','tool_calls':c},{'role':'tool','tool_call_id':c[0].get('id') or 'x','content':'Corriente: 27,3 A'}],tools=T,tool_choice='auto'))
print('ESQUEMA',pedir(messages=[S,{'role':'user','content':'Reparte: ¿a qué altura va una línea de 13,2 kV?'}],max_tokens=30,temperature=0,response_format={'type':'json_schema','json_schema':{'name':'r','strict':True,'schema':{'type':'object','properties':{'agente':{'type':'string','enum':['norma','calculo','charla']}},'required':['agente'],'additionalProperties':False}}}))
print('MEMORIA',[l.split(':')[0]+l.split(':')[1].strip() for l in open(f'/proc/{p.pid}/status') if l.startswith(('VmHWM','RssAnon','RssFile'))])
pl=json.load(urllib.request.urlopen('http://127.0.0.1:8080/props'))
0 and print('PLANTILLA',json.dumps(pl.get('chat_template','')[:9000],ensure_ascii=False))
p.kill()
