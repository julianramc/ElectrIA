// @vitest-environment node
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { puedeEnlazar } from '../../tests/fixtures/enlaces';
import { writeApiToken } from '../headless/api';
import { writeNewFile } from '../headless/safeFiles';

/** Crear un archivo nunca pasa por un enlace plantado con su nombre, en ningún sistema. En Windows, crear «solo si no existe» sobre un enlace que
 * no lleva a nada no falla: crea el archivo al que apunta. Medido en Windows Server 2025 con Node 24 (PR 38): igual con un enlace de archivo, de
 * carpeta o una unión, y la unión la crea cualquier usuario, sin permisos especiales. */

type Fn = (...a: unknown[]) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
const require = createRequire(import.meta.url);
const S = require('../../electron/safeFs.cjs') as Record<'openNewFile' | 'openToAppend' | 'writeNewFile' | 'replaceFile' | 'readFileNoFollow', Fn>;
const { appendError } = require('../../electron/errorLog.cjs') as { appendError: Fn };
const { createLiveLink, LIVE_FILE } = require('../../electron/liveLink.cjs') as { createLiveLink: Fn; LIVE_FILE: string };
const conEnlaces = it.skipIf(!puedeEnlazar);

let root: string, dentro: string, afuera: string;
const en = (n: string) => path.join(dentro, n), fuera = (n: string) => path.join(afuera, n);
const loDeAfuera = () => fs.readdirSync(afuera, { recursive: true }).map(String).sort();
const escribir = (fd: number, t: string) => { try { fs.writeFileSync(fd, t); } finally { fs.closeSync(fd); } };
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'lvds-nuevo-'));
  dentro = path.join(root, 'proyectos');
  afuera = path.join(root, 'afuera');
  fs.mkdirSync(dentro);
  fs.mkdirSync(afuera);
});
afterEach(() => { vi.restoreAllMocks(); fs.rmSync(root, { recursive: true, force: true }); });

/** Hace algo justo antes de abrir `full`, como otro programa que se mete entre la revisión y la apertura; `comoWindows` abre además como abre
 * Windows: a través del enlace y sin fallar. */
function alAbrir(full: string, antes: () => void, comoWindows = false, despues = () => {}) {
  const open = fs.openSync;
  let ya = false;
  vi.spyOn(fs, 'openSync').mockImplementation((...a: Parameters<typeof fs.openSync>) => {
    if (ya || a[0] !== full) return open(...a);
    ya = true;
    antes();
    try { return open(...(comoWindows ? [fs.readlinkSync(full), a[1], a[2]] as Parameters<typeof fs.openSync> : a)); } finally { despues(); }
  });
}

it('en GitHub estas pruebas no se omiten: allá se pueden crear enlaces', () => {
  if (process.env.LVDS_LINKS === 'required') expect(puedeEnlazar).toBe(true);
});

describe('crear un archivo nuevo', () => {
  it('lo crea y lo deja listo para escribir; si el nombre ya está ocupado, no lo toca', () => {
    escribir(S.openNewFile(en('a.txt')), 'uno');
    expect(fs.readFileSync(en('a.txt'), 'utf8')).toBe('uno');
    expect(() => S.openNewFile(en('a.txt'))).toThrow(/EEXIST/);
    fs.mkdirSync(en('carpeta'));
    expect(() => S.openNewFile(en('carpeta'))).toThrow(/EEXIST/);
    expect(fs.readFileSync(en('a.txt'), 'utf8')).toBe('uno');
  });

  for (const tipo of ['file', 'dir', 'junction'] as const) {
    // La unión no pide permiso en Windows: esta se prueba siempre.
    it.skipIf(tipo !== 'junction' && !puedeEnlazar)(`un enlace que no lleva a nada (${tipo}) cuenta como nombre ocupado y nada se crea afuera`, () => {
      fs.symlinkSync(fuera('todavia-no'), en('plantado'), tipo);
      expect(() => S.openNewFile(en('plantado'))).toThrow(/EEXIST/);
      expect(() => S.writeNewFile(en('plantado'), 'x')).toThrow(/EEXIST/);
      expect(loDeAfuera()).toEqual([]);
    });
  }

  conEnlaces('si el enlace aparece justo al abrir, no se escribe nada y no queda ni el archivo vacío', () => {
    alAbrir(en('b.txt'), () => fs.symlinkSync(fuera('b.txt'), en('b.txt'), 'file'));
    expect(() => S.writeNewFile(en('b.txt'), 'secreto')).toThrow(/changed into a link|EEXIST/); // Windows lo abre; Linux y macOS no
    expect(loDeAfuera()).toEqual([]);
  });

  conEnlaces('lo mismo cuando el sistema abre a través del enlace, como Windows', () => {
    alAbrir(en('b.txt'), () => fs.symlinkSync(fuera('b.txt'), en('b.txt'), 'file'), true);
    expect(() => S.writeNewFile(en('b.txt'), 'secreto')).toThrow(/changed into a link/);
    expect(loDeAfuera()).toEqual([]);
  });

  it('si lo que cambia por un enlace es la carpeta, tampoco', () => {
    fs.mkdirSync(en('Exports'));
    alAbrir(en('Exports/c.txt'), () => { fs.renameSync(en('Exports'), en('Exports-real')); fs.symlinkSync(afuera, en('Exports'), 'junction'); });
    expect(() => S.writeNewFile(en(path.join('Exports', 'c.txt')), 'secreto')).toThrow(/changed into a link/);
    expect(loDeAfuera()).toEqual([]);
  });

  it('un archivo de afuera que ya tenía ese nombre no se borra ni se cambia', () => {
    fs.writeFileSync(fuera('c.txt'), 'de otra persona');
    fs.mkdirSync(en('Exports'));
    alAbrir(en(path.join('Exports', 'c.txt')), () => { fs.renameSync(en('Exports'), en('Exports-real')); fs.symlinkSync(afuera, en('Exports'), 'junction'); });
    expect(() => S.writeNewFile(en(path.join('Exports', 'c.txt')), 'secreto')).toThrow(/EEXIST/);
    expect(fs.readFileSync(fuera('c.txt'), 'utf8')).toBe('de otra persona');
  });

  it('guarda aunque la unidad no diga la ruta real o dé otros números para el mismo archivo (unidades de red o de la nube)', () => {
    vi.spyOn(fs, 'realpathSync').mockImplementation((() => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); }) as unknown as typeof fs.realpathSync);
    const fstat = fs.fstatSync;
    vi.spyOn(fs, 'fstatSync').mockImplementation(((fd: number, o?: fs.StatOptions) => Object.assign(fstat(fd, o) as fs.Stats, { ino: 1, dev: 1 })) as typeof fs.fstatSync);
    S.replaceFile(en('proyecto.lvds'), 'v1');
    S.replaceFile(en('proyecto.lvds'), 'v2');
    expect(fs.readFileSync(en('proyecto.lvds'), 'utf8')).toBe('v2');
  });
});

describe('agregar al final de un registro', () => {
  it('lo crea la primera vez y después agrega', () => {
    escribir(S.openToAppend(en('log')), 'uno\n');
    escribir(S.openToAppend(en('log')), 'dos\n');
    expect(fs.readFileSync(en('log'), 'utf8')).toBe('uno\ndos\n');
    fs.mkdirSync(en('carpeta'));
    expect(() => S.openToAppend(en('carpeta'))).toThrow(/is not a file/);
  });

  it('si otro programa lo crea en ese momento, agrega al que quedó', () => {
    alAbrir(en('log'), () => fs.writeFileSync(en('log'), 'del otro\n'));
    escribir(S.openToAppend(en('log')), 'mío\n');
    expect(fs.readFileSync(en('log'), 'utf8')).toBe('del otro\nmío\n');
  });

  conEnlaces('no agrega a través de un enlace, ni al que ya estaba ni al que aparece justo al abrir', () => {
    fs.writeFileSync(fuera('hay'), 'intacto');
    fs.symlinkSync(fuera('hay'), en('l1'), 'file');
    fs.symlinkSync(fuera('no-hay'), en('l2'), 'file');
    for (const l of ['l1', 'l2']) expect(() => S.openToAppend(en(l)), l).toThrow(/is a link/);
    alAbrir(en('l3'), () => fs.symlinkSync(fuera('no-hay'), en('l3'), 'file'));
    expect(() => S.openToAppend(en('l3'))).toThrow(/link/);
    vi.restoreAllMocks();
    fs.writeFileSync(en('l4'), 'mío');
    alAbrir(en('l4'), () => { fs.unlinkSync(en('l4')); fs.symlinkSync(fuera('hay'), en('l4'), 'file'); });
    expect(() => S.openToAppend(en('l4'))).toThrow(/link/);
    expect(loDeAfuera()).toEqual(['hay']);
    expect(fs.readFileSync(fuera('hay'), 'utf8')).toBe('intacto');
  });
});

describe('leer', () => {
  conEnlaces('no entrega un archivo que se cambió por un enlace justo al abrirlo', () => {
    fs.writeFileSync(fuera('secreto'), 'secreto');
    fs.writeFileSync(en('p.lvds'), 'mío');
    alAbrir(en('p.lvds'), () => { fs.unlinkSync(en('p.lvds')); fs.symlinkSync(fuera('secreto'), en('p.lvds'), 'file'); });
    expect(() => S.readFileNoFollow(en('p.lvds'))).toThrow(/is a link/);
  });
});

describe('quienes crean archivos', () => {
  it('una exportación usa el siguiente nombre libre cuando el suyo lo ocupa un enlace', () => {
    fs.symlinkSync(fuera('x.xlsx'), en('x.xlsx'), 'junction');
    expect(writeNewFile(dentro, 'x.xlsx', 'datos')).toBe(en('x (2).xlsx'));
    expect(fs.readFileSync(en('x (2).xlsx'), 'utf8')).toBe('datos');
    expect(loDeAfuera()).toEqual([]);
  });

  it('la clave de la conexión local y la de la app abierta no se escriben afuera', async () => {
    fs.symlinkSync(fuera('clave'), en('api-token'), 'junction');
    writeApiToken('t'.repeat(43), en('api-token')); // el enlace se cambia por un archivo de verdad
    expect(fs.lstatSync(en('api-token')).isFile()).toBe(true);
    fs.symlinkSync(fuera('clave'), en(`${LIVE_FILE}.${process.pid}.tmp`), 'junction'); // el nombre temporal que usaba antes, fácil de adivinar
    const app = createLiveLink({ dir: dentro, ask: async () => ({}) });
    await app.start();
    try {
      expect(JSON.parse(fs.readFileSync(en(LIVE_FILE), 'utf8')).key).toMatch(/^[0-9a-f]{64}$/);
      expect(loDeAfuera()).toEqual([]);
    } finally { await app.stop(); }
  });

  it('el registro de errores de la app no sigue un enlace', () => {
    fs.symlinkSync(fuera('errores'), en('errors.log'), 'junction');
    expect(appendError(dentro, 'x')).toBe(false);
    expect(loDeAfuera()).toEqual([]);
  });

  it('todos pasan por safeFs.cjs: nadie más crea archivos «solo si no existe» por su cuenta', () => {
    const lista = (d: string, r: RegExp) => fs.readdirSync(d).filter((f) => r.test(f) && !/\.test\./.test(f) && f !== 'safeFs.cjs').map((f) => path.join(d, f));
    const suyos = [...lista('electron', /\.cjs$/), ...lista('src/headless', /\.ts$/)].filter((f) => /['"][wa]x\+?['"]|O_EXCL|O_CREAT|COPYFILE_EXCL/.test(fs.readFileSync(f, 'utf8')));
    expect(suyos).toEqual([]);
  });
});
