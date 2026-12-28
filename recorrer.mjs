const t = (await (await fetch('http://127.0.0.1:9333/json/new?http://127.0.0.1:5199/', { method: 'PUT' })).json()), ws = new WebSocket(t.webSocketDebuggerUrl), esp = new Map(); let n = 0;
await new Promise((r) => (ws.onopen = r)); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) esp.get(d.id)(d.result); else if (d.method === 'Runtime.exceptionThrown') console.log('ERROR', JSON.stringify(d.params.exceptionDetails.exception?.description ?? d.params).slice(0, 300)); };
const cdp = (method, params = {}) => new Promise((r) => { esp.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), ev = async (js) => (await cdp('Runtime.evaluate', { expression: js, returnByValue: true, awaitPromise: true })).result?.value, dormir = (ms) => new Promise((r) => setTimeout(r, ms));
await cdp('Runtime.enable'); await dormir(4000);
const toca = (x) => ev(`(() => { const b = [...document.querySelectorAll('button')].filter((b) => b.offsetParent).find((b) => b.innerText.includes(${JSON.stringify(x)})); b?.click(); return b?.innerText.split('\\n')[0] ?? null })()`);
console.log('INICIO', await ev(`document.querySelector('.home-actions')?.nextElementSibling?.textContent`)); console.log('BOTONES', await ev(`[...document.querySelectorAll('.home-act b')].map((b) => b.innerText).join(' | ')`));
console.log('TOCA', await toca('Guías de instalación')); await dormir(2500);
const lista = await ev(`[...document.querySelectorAll('main button, .ed-guias button, button')].filter((b) => b.offsetParent && b.innerText.includes('\\n')).map((b) => b.innerText.split('\\n')[0])`); console.log('GUIAS', lista.join(' | '));
for (const g of lista) {
  const b = await toca(g); await dormir(4500);
  console.log('GUIA', JSON.stringify(await ev(`(() => { const c = document.querySelector('canvas'), h = document.querySelector('h2'); let gl = null; try { gl = !!c && c.width > 0; } catch {} return { titulo: h?.innerText, en3d: gl, pasos: document.querySelectorAll('input[type=checkbox]').length, letras: document.body.innerText.length, creg: /CREG 174/.test(document.body.innerText) } })()`)));
  await toca('Todas las guías'); await dormir(900);
}
await ev('location.reload()'); await dormir(4000);
for (const b of ['Respaldo de todo', 'Ingeniero junior']) { console.log('TOCA', await toca(b)); await dormir(2000); console.log('GUIA', JSON.stringify(await ev(`(document.querySelector('[role=dialog], .ed-panel, .ed-junior') ?? document.body).innerText.slice(0, 200)`))); await ev('location.reload()'); await dormir(4000); }
process.exit(0);
