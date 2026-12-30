#!/usr/bin/env node
// Prueba la IA dentro de la app, en un Android de verdad (el emulador de .github/workflows/android-ia.yml): instala el APK, deja un modelo pequeño donde lo
// deja la descarga, abre el ingeniero junior y le pregunta. Habla con la pantalla de la app por el depurador del WebView.
//   node tools/ia/android.mjs app.apk modelo.gguf
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const [apk, modelo] = process.argv.slice(2), APP = 'co.electria.app', archivo = basename(modelo);
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
const paso = (t) => console.log(`\n== ${t}`);
const exigir = (si, t) => { if (!si) throw new Error(`FALLÓ: ${t}`); console.log(`✓ ${t}`); };

const corre = (nombre) => { try { return adb('shell', 'pidof', nombre).trim(); } catch { return ''; } };
const abrir = () => adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`);

/** Una conexión con la pantalla de la app. */
async function pantalla() {
  for (let i = 0; i < 150; i++) {
    // El emulador recién prendido a veces se queda sin abrirla: se toca otra vez el icono, como haría cualquiera.
    if (i && i % 25 === 0) { console.log(`La app no ha abierto en ${i} s; proceso: ${corre(APP) || 'ninguno'}. Se abre otra vez.`); abrir(); }
    // El canal es el del proceso de la app: el emulador trae otras con WebView, y a una que Android tenga congelada se le pregunta sin que conteste.
    const canales = [...new Set(adb('shell', 'cat', '/proc/net/unix').match(/webview_devtools_remote_\d+/g) ?? [])], canal = canales.find((c) => c === `webview_devtools_remote_${corre(APP)}`);
    if (!i || i % 25 === 0) console.log(`Pantallas abiertas en Android: ${canales.join(', ') || 'ninguna'}`);
    if (canal) {
      adb('forward', 'tcp:9222', `localabstract:${canal}`);
      const p = await fetch('http://127.0.0.1:9222/json', { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => undefined);
      if (p) {
        const ws = new WebSocket(p.webSocketDebuggerUrl), pendientes = new Map();
        await new Promise((si, no) => { ws.onopen = si; ws.onerror = no; });
        ws.onmessage = (m) => { const d = JSON.parse(m.data); pendientes.get(d.id)?.(d); pendientes.delete(d.id); };
        let n = 0;
        const pedir = (method, params = {}) => new Promise((si) => { pendientes.set(++n, si); ws.send(JSON.stringify({ id: n, method, params })); });
        return {
          async evaluar(expression) {
            const { result: r } = await pedir('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
            if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.exception?.value?.message ?? JSON.stringify(r.exceptionDetails.exception ?? r.exceptionDetails.text));
            return r.result.value;
          },
          async foto(nombre) {
            const { result } = await pedir('Page.captureScreenshot', { format: 'jpeg', quality: 45 });
            writeFileSync(`${nombre}.jpg`, Buffer.from(result.data, 'base64'));
            console.log(`FOTO ${nombre} ${result.data}`);
          }
        };
      }
    }
    await espera(1000);
  }
  // El emulador se apaga apenas falla esto: lo que dijo Android se copia antes.
  console.log(`Proceso de la app: ${corre(APP) || 'ninguno'}`);
  console.log(adb('logcat', '-d', '-b', 'crash').split('\n').slice(-40).join('\n'));
  console.log(adb('logcat', '-d').split('\n').filter((l) => /co\.electria|Killing|AndroidRuntime|webview.*(?:updat|install|replac)/i.test(l)).slice(0, 60).join('\n'));
  console.log(adb('logcat', '-d', '-t', '4000').split('\n').filter((l) => /co\.electria|AndroidRuntime|chromium|WebView|avc: +denied|lowmemory/i.test(l)).slice(-60).join('\n'));
  throw new Error('La app no abrió su pantalla');
}
async function hasta(que, f, segundos) {
  for (const t0 = Date.now(); Date.now() - t0 < segundos * 1000; await espera(1000)) { const v = await f(); if (v) return v; }
  throw new Error(`FALLÓ: ${que} no pasó en ${segundos} s`);
}

paso('Instalar y abrir');
adb('install', '-r', apk);
console.log(abrir());
const p = await pantalla(), IA = 'Capacitor.Plugins.ElectriaIA', texto = (sel) => p.evaluar(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`);
const boton = (nombre) => p.evaluar(`(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText.trim() || x.ariaLabel) === ${JSON.stringify(nombre)} || x.innerText.includes(${JSON.stringify(nombre)})); b?.click(); return !!b; })()`);
await hasta('ver el inicio', () => p.evaluar('document.body?.innerText.includes("Ingeniero junior")'), 60);
await p.foto('inicio');

paso('Sin modelo');
exigir(await boton('Ingeniero junior'), 'el botón del ingeniero junior abre la conversación');
await hasta('la pantalla del modelo', async () => (await texto('.ed-junior')).includes('Primero, baja el modelo'), 30);
const e0 = await p.evaluar(`${IA}.estado()`);
console.log(e0);
exigir(e0.motor === true && e0.modelos.length === 0 && e0.ram > 1e9, 'el celular dice que puede correr el motor y que no hay modelos');
await p.foto('sin-modelo');

paso('Descargar y revisar');
const chico = { archivo: 'stories260K.gguf', url: 'https://huggingface.co/ggml-org/models/resolve/main/tinyllamas/stories260K.gguf', nombre: 'prueba', conDatos: true };
await p.evaluar(`${IA}.descargar(${JSON.stringify(chico)})`);
await hasta('bajar un archivo', async () => { const d = (await p.evaluar(`${IA}.estado()`)).descargas[0]; console.log(d); return d?.estado === 'bajado'; }, 120);
const malo = await p.evaluar(`${IA}.terminarDescarga({ archivo: 'stories260K.gguf', sha256: '${'0'.repeat(64)}' }).then(() => 'pasó', (e) => e.message)`);
exigir(/dañado/.test(malo), `un modelo que no es el esperado se rechaza: ${malo}`);
exigir((await p.evaluar(`${IA}.estado()`)).modelos.length === 0, 'y se borra');
exigir(/solo se bajan/.test(await p.evaluar(`${IA}.descargar(${JSON.stringify({ ...chico, url: 'https://example.com/x.gguf' })}).then(() => '', (e) => e.message)`)), 'no baja de otro sitio');
exigir(/no sirve/.test(await p.evaluar(`${IA}.borrar({ archivo: '../../x.gguf' }).then(() => '', (e) => e.message)`)), 'un nombre no puede salir de su carpeta');

paso('Con modelo');
const carpeta = `/sdcard/Android/data/${APP}/files/modelos`;
adb('shell', 'mkdir', '-p', carpeta);
adb('push', modelo, `${carpeta}/${archivo}`);
await boton('Cerrar');
await p.evaluar('location.reload()').catch(() => {});
await espera(4000);
await hasta('ver el inicio otra vez', () => p.evaluar('document.body?.innerText.includes("Ingeniero junior")'), 60);
await boton('Ingeniero junior');
await hasta('la conversación', () => p.evaluar('!!document.querySelector(".ed-junior form textarea")'), 30);
await hasta('encender el motor', async () => { const e = await p.evaluar(`${IA}.estado()`); return e.encendido === archivo; }, 180).catch(async (x) => { console.log(await texto('.ed-junior'), (await p.evaluar(`${IA}.registro()`)).texto.slice(-4000)); throw x; });
await p.foto('conversacion');

const preguntar = async (q) => {
  const antes = await p.evaluar('document.querySelectorAll(".ed-junior-respuesta").length');
  await p.evaluar(`(() => { const t = document.querySelector('.ed-junior form textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(q)}); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await espera(300);
  await p.evaluar(`document.querySelector('.ed-junior form').requestSubmit()`);
  const t0 = Date.now();
  await hasta(`responder «${q}»`, () => p.evaluar(`document.querySelectorAll(".ed-junior-respuesta").length > ${antes} || !!document.querySelector('.ed-junior [role=alert]')`), 300);
  await espera(500);
  const r = await p.evaluar('[...document.querySelectorAll(".ed-junior-respuesta")].at(-1)?.innerText ?? ""');
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s: ${q}\n${r}`);
  return r;
};
paso('Preguntar');
// A mano, con factor de potencia 0,9: 3.500 ÷ (240 × 0,9) = 16,2 A y 1.500 ÷ (120 × 0,9) = 13,9 A.
exigir(/16,2/.test(await preguntar('corriente de una carga de 3500 W a 240 V monofásica')), 'responde con la corriente correcta');
await p.foto('respuesta');

paso('El modelo pasa a la carpeta que comparten las apps');
const sinPermiso = (await p.evaluar(`${IA}.estado()`)).compartida;
exigir(sinPermiso.existe && !sinPermiso.permiso, 'sin el permiso no usa la carpeta compartida');
adb('shell', 'appops', 'set', '--uid', APP, 'MANAGE_EXTERNAL_STORAGE', 'allow');
await espera(1500);
const abrirModelos = async () => { if (!(await p.evaluar('!!document.querySelector(".ed-ia-modelos")'))) await boton('Modelo de IA'); await hasta('la lista de modelos', () => p.evaluar('!!document.querySelector(".ed-ia-modelos")'), 20); };
await p.evaluar('document.dispatchEvent(new Event("visibilitychange"))');
await abrirModelos();
await hasta('ofrecer la carpeta', async () => (await texto('.ed-ia-modelos')).includes('Pasarlo a ModelosIA'), 20);
await p.foto('pasar-a-modelosia');
await boton('Pasarlo a ModelosIA');
await hasta('pasar el modelo', async () => (await texto('.ed-ia-modelos')).includes('lo usan todas tus apps de IA'), 180);
await p.foto('compartido');
const ver = (c) => { try { return adb('shell', 'ls', '-A', c).trim().split(/\s+/).filter(Boolean); } catch { return []; } };
exigir(ver('/sdcard/ModelosIA').join() === archivo && !ver(carpeta).includes(archivo), 'queda una sola copia, en ModelosIA, y nada a medias');
await boton('Modelo de IA');
exigir(/13,8|13,9/.test(await preguntar('corriente de una carga de 1500 W a 120 V')), 'responde con el modelo de la carpeta compartida');
const motorPid = () => adb('shell', 'run-as', APP, 'sh', '-c', '"ps -A -o PID,ARGS | grep libllama-server | grep -v grep"').trim().split(/\s+/)[0];
exigir(adb('shell', 'run-as', APP, 'cat', `/proc/${motorPid()}/maps`).includes(`/ModelosIA/${archivo}`), 'el motor lo lee donde está, sin copiarlo');

paso('Otra app pide la memoria');
const pedirMemoria = () => Number(/result=(\d)/.exec(adb('shell', 'am', 'broadcast', '-a', 'modelosia.accion.LIBERAR_MOTOR', '-n', `${APP}/.LiberarMotor`))?.[1]);
exigir(pedirMemoria() === 1, 'el motor que no está respondiendo se apaga y lo dice');
await espera(1500);
exigir(!(await p.evaluar(`${IA}.estado()`)).encendido && pedirMemoria() === 0, 'y ya no ocupa memoria');
exigir(/16,2/.test(await preguntar('corriente de una carga de 3500 W a 240 V monofásica')), 'con la próxima pregunta vuelve a encender');

paso('Un archivo que no sirve en la carpeta');
adb('shell', 'echo no-es-un-modelo > /sdcard/ModelosIA/falso.gguf; echo GGUF > /sdcard/ModelosIA/.x.gguf.otra.app.parte');
exigir((await p.evaluar(`${IA}.estado()`)).modelos.map((x) => x.archivo).join() === archivo, 'no se ofrece lo que no es un modelo o está a medias');
adb('shell', 'rm /sdcard/ModelosIA/falso.gguf /sdcard/ModelosIA/.x.gguf.otra.app.parte');

paso('El motor se cae y vuelve');
const pid = adb('shell', 'run-as', APP, 'sh', '-c', '"ps -A -o PID,ARGS | grep libllama-server | grep -v grep"').trim().split(/\s+/)[0];
console.log('motor', pid);
adb('shell', 'run-as', APP, 'kill', '-9', pid);
exigir(/13,8|13,9/.test(await preguntar('corriente de una carga de 1500 W a 120 V monofásica')), 'responde aunque Android haya cerrado el motor');
exigir(await p.evaluar('!document.querySelector(".ed-junior [role=alert]")'), 'sin mostrar un error');
console.log((await p.evaluar(`${IA}.registro()`)).texto.slice(-2500));
process.exit(0);
