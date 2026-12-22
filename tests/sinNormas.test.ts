import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error — script ESM sin declaraciones de tipos
import { leerPermitidos, revisar, tipoDe } from '../scripts/check-normas.mjs';

const raiz = join(__dirname, '..');

describe('ninguna norma en el repositorio', () => {
  it('este repositorio solo tiene los PDF propios de la lista', () => {
    expect(revisar(raiz, leerPermitidos())).toEqual([]);
  }, 60000);

  it('git ignora las normas, incluso dentro de las carpetas que sí admiten PDF', () => {
    const rutas = [
      'NTC 2050.pdf', 'src/norms/RETIE.PDF', 'normas/cualquiera.txt', 'datos/normas.sqlite', 'docs/Libro-3-Resolucion-40284-23-06-2026.pdf',
      'output/pdf/Resolucion-CREG-174-2021.pdf', 'docs/pdf-phase1/samples/NC-RA8-002.pdf', 'output/pdf/RA8-002.pdf', 'docs/pdf-phase2/GM-01.pdf', 'output/pdf/NTC_2050.pdf'
    ];
    const ignoradas = execFileSync('git', ['-C', raiz, 'check-ignore', '--no-index', '--stdin'], { input: rutas.join('\n') }).toString().trim().split('\n');
    expect(ignoradas).toEqual(rutas);
  });
});

describe('el control detecta', () => {
  const PDF = '%PDF-1.7\n1 0 obj\n';
  let repo: string;
  const git = (...a: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=', ...a], { stdio: 'pipe' }).toString().trim();
  const poner = (ruta: string, texto: string) => { mkdirSync(dirname(join(repo, ruta)), { recursive: true }); writeFileSync(join(repo, ruta), texto); git('add', '-f', ruta); };
  beforeEach(() => { repo = mkdtempSync(join(tmpdir(), 'sin-normas-')); git('init', '-q'); });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('un PDF agregado a la fuerza, aunque tenga otro nombre o basura al comienzo', () => {
    poner('docs/norma.pdf', PDF);
    poner('src/datos ñ.bin', `\n\n${PDF}`);
    poner('datos/normas.sqlite', 'SQLite format 3\0');
    poner('vacio.pdf', 'no es un pdf');
    expect(revisar(repo, new Set()).sort()).toEqual([
      'datos/normas.sqlite: base SQLite', 'docs/norma.pdf: PDF', 'src/datos ñ.bin: PDF', 'vacio.pdf: extensión de PDF o de base de datos'
    ]);
  });

  it('una norma que reemplaza a un PDF permitido con el mismo nombre', () => {
    poner('output/manual.pdf', PDF);
    const permitidos = new Set([git('rev-parse', ':output/manual.pdf')]);
    expect(revisar(repo, permitidos)).toEqual([]);
    poner('output/manual.pdf', `${PDF}otra`);
    expect(revisar(repo, permitidos)).toEqual(['output/manual.pdf: PDF']);
  });

  it('un PDF borrado que sigue en el historial', () => {
    poner('norma.pdf', PDF);
    git('commit', '-q', '-m', 'uno');
    git('rm', '-q', 'norma.pdf');
    git('commit', '-q', '-m', 'dos');
    expect(revisar(repo, new Set())).toEqual(['norma.pdf: está en el historial de git']);
  });

  it('y no confunde código que habla de PDF', () => {
    poner('src/exportar.ts', `${'// relleno\n'.repeat(120)}const marca = '%PDF-';\n`);
    poner('README.md', 'Lee las normas en PDF.');
    expect(revisar(repo, new Set())).toEqual([]);
    expect(tipoDe(Buffer.from('%PDF-1.4'))).toBe('PDF');
  });
});
