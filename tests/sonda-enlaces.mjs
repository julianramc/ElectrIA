// Sonda temporal: qué hace Windows con enlaces rotos.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sonda-')), out = path.join(d, 'fuera'), C = fs.constants; fs.mkdirSync(out);
const p = (n) => path.join(d, n), o = (n) => path.join(out, n);
const intenta = (que, f) => { let r; try { r = f(); } catch (e) { r = `${e.code}: ${e.message.slice(0, 90)}`; } console.log(que.padEnd(46), typeof r === 'object' ? JSON.stringify(r, (_k, v) => typeof v === 'bigint' ? String(v) : v) : r); };
const abre = (f, m) => { const fd = fs.openSync(f, m); fs.closeSync(fd); return 'ABRIÓ'; };
console.log(process.version, process.versions.uv, os.release(), 'O_NOFOLLOW', C.O_NOFOLLOW, 'tmp', os.tmpdir());
console.log('constantes', Object.keys(C).filter((k) => k.startsWith('O_') || k.startsWith('UV_FS_O')).join(' '));
for (const [n, m] of [['wx', 'wx'], ['O_CREAT|O_APPEND', C.O_WRONLY | C.O_APPEND | C.O_CREAT], ['O_CREAT|O_EXCL|O_RDWR', C.O_RDWR | C.O_CREAT | C.O_EXCL], ['w', 'w']]) {
  const l = p(`l-${n.replace(/\W/g, '')}`), t = o(`t-${n.replace(/\W/g, '')}`); fs.symlinkSync(t, l);
  intenta(`${n} sobre enlace roto`, () => abre(l, m)); console.log('   creó afuera:', fs.existsSync(t));
}
fs.writeFileSync(o('hay'), 'x'); fs.symlinkSync(o('hay'), p('l-hay')); intenta('wx sobre enlace a algo que existe', () => abre(p('l-hay'), 'wx'));
for (const tipo of ['dir', 'junction']) {
  const l = p(`c-${tipo}`), t = o(`c-${tipo}`); fs.symlinkSync(t, l, tipo);
  intenta(`${tipo} roto: lstat enlace`, () => fs.lstatSync(l).isSymbolicLink());
  intenta(`${tipo} roto: mkdir`, () => { fs.mkdirSync(l); return 'HIZO'; }); console.log('   creó afuera:', fs.existsSync(t));
  intenta(`${tipo} roto: mkdir recursive`, () => { fs.mkdirSync(l, { recursive: true }); return 'HIZO'; }); console.log('   creó afuera:', fs.existsSync(t));
  intenta(`${tipo} roto: wx`, () => abre(l, 'wx')); console.log('   creó afuera:', fs.existsSync(t));
  intenta(`${tipo} roto: unlink`, () => { fs.unlinkSync(l); return 'QUITÓ'; });
  const l2 = p(`d-${tipo}`); fs.symlinkSync(out, l2, tipo); intenta(`${tipo} bueno: wx sobre él`, () => abre(l2, 'wx')); intenta(`${tipo} bueno: rmSync force`, () => { fs.rmSync(l2, { force: true }); return 'QUITÓ'; });
}
fs.writeFileSync(p('norm'), 'x'); fs.symlinkSync(o('nada'), p('l-link')); intenta('link() sobre enlace roto', () => { fs.linkSync(p('norm'), p('l-link')); return 'HIZO'; });
fs.symlinkSync(o('copia'), p('l-copia')); intenta('copyFile EXCL sobre enlace roto', () => { fs.copyFileSync(p('norm'), p('l-copia'), C.COPYFILE_EXCL); return 'HIZO'; }); console.log('   creó afuera:', fs.existsSync(o('copia')));
fs.symlinkSync(o('ren'), p('l-ren')); intenta('rename sobre enlace roto', () => { fs.renameSync(p('norm'), p('l-ren')); return `enlace: ${fs.lstatSync(p('l-ren')).isSymbolicLink()}`; });
fs.symlinkSync(o('rm'), p('l-rm')); intenta('rmSync force de enlace roto', () => { fs.rmSync(p('l-rm'), { force: true }); return `queda: ${fs.readdirSync(d).includes('l-rm')}`; });
const fd = fs.openSync(p('id'), 'wx'); for (const big of [false, true]) for (const [n, s] of [['fstat', fs.fstatSync(fd, { bigint: big })], ['lstat', fs.lstatSync(p('id'), { bigint: big })], ['stat', fs.statSync(p('id'), { bigint: big })]]) console.log(n, big, String(s.dev), String(s.ino), String(s.nlink), String(s.birthtimeMs));
fs.closeSync(fd); console.log('realpath', fs.realpathSync(p('id')), fs.realpathSync.native(p('id')));
intenta('nombre con dos puntos (flujo alterno)', () => abre(p('id:otro'), 'wx'));
fs.rmSync(d, { recursive: true, force: true });
