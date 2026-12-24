import { beforeAll, describe, expect, it } from 'vitest';
import type { Articulo } from '../../consulta/buscador';
import { cargarRetie } from '.';
import { TABLAS, type Tabla } from './tablas';

/** Cada tabla contra el texto oficial del RETIE (Resolución 40284 de 2026), que se sacó aparte, de los PDF del Ministerio. */
let articulos: Articulo[];
beforeAll(async () => { articulos = await cargarRetie(); });

const limpio = (t: string) => t.replace(/[²2]?\*+|\(\d\)|[“”"]/g, '').replace(/\s+/g, ' ').replace(/electrode?po?\s?depositado/g, 'electrodepositado').trim().toLowerCase();
const cifras = (t: string) => t.match(/\d+(?:[.,]\d+)*/g) ?? [];
/** Los renglones del artículo desde el título de la tabla, o todo lo de sus páginas si el texto las dejó en otro orden. */
function textoDe(t: Tabla): string {
  const a = articulos.filter((x) => x.libro === t.libro && x.numeral === t.numeral);
  return a.flatMap((x) => x.texto).filter((x) => t.paginas.includes(x.pagina) || x.pagina === t.paginas[0] + 1).map((x) => x.texto).join('\n');
}
const nombreDe = (t: Tabla, eje: string, v: unknown) => (typeof v === 'string' ? t.ejes.find((e) => e.clave === eje)?.opciones?.find((o) => o.id === v)?.nombre ?? v : '');

/** Lo que en el texto va seguido: el rótulo de la fila y sus valores. En estas tablas la norma escribe la fila completa en un renglón. */
const SEGUIDAS: Record<string, (f: Tabla['filas'][number], t: Tabla) => string> = {
  '1.3.3.2.a': (f) => `${f.rotulos!.h} ${Object.values(f.valores).join(' ')}`,
  '1.3.3.3.b': (f, t) => `${nombreDe(t, 'uso', f.en.uso)} ${f.valores.pictograma.replace('trébol convencional', 'trébolconvencional')}`,
  '1.5.1.2.b': (f) => `${f.rotulos!.i2t} ${f.valores.efecto}`,
  '1.5.1.4.1.b': (f) => f.valores.decision,
  '2.3.26.2.2.1.a': (f, t) => `${nombreDe(t, 'elemento', f.en.elemento)} ${Object.values(f.valores).join(' ')}`,
  '2.3.29.4.1.a': (f) => { const r = f.rotulos!.pulgadas, v = f.valores; return `${r} ${v.sch80} ${v.sch40} ${v.liviano} ${r} ${v.pesado} ${v.intermedio} ${v.emt}`; },
  '3.10.1.a': (f) => `${f.rotulos!.kV} ${f.valores.m}`, '3.10.2.a': (f) => `${f.rotulos!.kV} ${f.valores.m}`,
  '3.10.5.b': (f) => `${f.rotulos!.kV} ${Object.values(f.valores).join(' ')}`,
  '3.10.5.c': (f) => `${f.rotulos!.kV} ${f.valores.movil} m ${f.valores.fija} m ${f.valores.restringida}`,
  '3.11.1.a': (f) => `${f.valores.campo} ${f.valores.flujo}`,
  '3.12.1.a': (f) => `${f.rotulos!.ms} ${f.valores.publico} voltios ${f.valores.ocupacional} voltios`,
  '3.12.2.2.a': (f, t) => `${nombreDe(t, 'material', f.en.material).replace(/ [34]0$/, '')} ${Object.values(f.valores).join(' ')}`,
  '3.12.3.a': (f, t) => `${nombreDe(t, 'para', f.en.para)} ${f.valores.ohm} Ω`, '3.12.6.a': (f, t) => `${nombreDe(t, 'nivel', f.en.nivel)} ${Object.values(f.valores).join(' ')}`,
  '3.13.1.3.2.b': (f) => `${String(f.en.npr)} ${f.valores.m}`, '3.15.6.a': (f) => `${f.rotulos!.kV} ${f.valores.m}`, '3.15.8.a': (f) => `${f.rotulos!.kV} ${f.valores.m}`,
  '3.17.3.a': (f, t) => `${nombreDe(t, 'bateria', f.en.bateria)}${f.en.bateria === 'flujo' ? '2' : ''} ${f.valores.kWh} kWh`, '3.17.9.a': (f) => `${f.rotulos!.kV} ${f.valores.m}`,
  '3.17.6.2.a': (f) => `${f.rotulos!.mm} ${f.valores.escalera} ${f.valores.escalera2} ${f.valores.solido} ${f.valores.solido2}`, '3.17.6.2.b': (f) => `${f.rotulos!.mm} ${f.valores.c1} ${f.valores.c2}`,
  '3.19.1.a': (f) => `${f.rotulos!.kV} ${f.valores.m}`, '3.22.1.a': (f) => `${f.rotulos!.kV} ${f.valores.m}`, '3.22.1.b': (f) => `${f.rotulos!.V} ${f.valores.m}`,
  '3.22.1.c': (f) => { const v = f.valores; return `${f.rotulos!.bil} ${v.iec} `; },
  '3.23.3.a': (f) => `${f.rotulos!.kVA} ${f.valores.peso} ${f.valores.rotura}`
};

describe('las tablas del RETIE pasadas a datos', () => {
  it('ninguna se repite y cada fila dice dónde aplica', () => {
    expect(new Set(TABLAS.map((t) => t.id)).size).toBe(TABLAS.length);
    for (const t of TABLAS) for (const f of t.filas) {
      expect(Object.keys(f.en).sort(), t.id).toEqual(t.ejes.map((e) => e.clave).sort());
      for (const e of t.ejes) if (e.opciones) expect(e.opciones.map((o) => o.id), t.id).toContain(f.en[e.clave]);
      expect(Object.keys(f.valores).every((k) => t.columnas.some((c) => c.clave === k)), t.id).toBe(true);
    }
  });

  it('cada cifra de la tabla está en la página de la norma, tantas veces como se usa', () => {
    const mal: string[] = [];
    for (const t of TABLAS) {
      const hay = cifras(textoDe(t)), usa = new Map<string, number>(), vistas = new Set<string>();
      for (const f of t.filas) for (const [k, v] of Object.entries(f.valores)) {
        // Una celda que vale para varias filas (torres y postes, uno o dos circuitos) está escrita una sola vez.
        const celda = t.id === '3.19.1.a' ? `${f.rotulos!.kV}${v}${f.rotulos!.kV.startsWith('1') || f.rotulos!.kV.startsWith('2') ? f.en.estructura : ''}` : t.id === '3.10.4.b' ? `${v}` : `${t.filas.indexOf(f)}${k}`;
        if (vistas.has(celda)) continue;
        vistas.add(celda);
        for (const n of cifras(v)) usa.set(n, (usa.get(n) ?? 0) + 1);
      }
      if (!textoDe(t)) mal.push(`${t.id}: no hay texto`);
      for (const [n, veces] of usa) if (hay.filter((x) => x === n).length < veces) mal.push(`${t.id}: ${n} se usa ${veces} y está ${hay.filter((x) => x === n).length}`);
    }
    expect(mal).toEqual([]);
  });

  it('cada fila está seguida en el texto de la norma, con su rótulo y sus valores', () => {
    const mal: string[] = [];
    let filas = 0;
    for (const t of TABLAS) {
      const de = SEGUIDAS[t.id], texto = limpio(textoDe(t));
      if (!de) continue;
      for (const f of t.filas) { filas++; if (!texto.includes(limpio(de(f, t)))) mal.push(`${t.id}: ${limpio(de(f, t))}`); }
    }
    expect(mal).toEqual([]);
    expect(filas).toBeGreaterThan(250);
  });

  it('las matrices tienen sus filas en el orden de la norma', () => {
    const t = (id: string) => TABLAS.find((x) => x.id === id)!, texto = (id: string) => limpio(textoDe(t(id)));
    // Tabla 3.10.3.a: el renglón de cada línea de arriba, de la columna de comunicaciones a la de su misma tensión.
    for (const arriba of new Set(t('3.10.3.a').filas.map((f) => f.rotulos!.superior))) expect(texto('3.10.3.a')).toContain(limpio(`${arriba} ${t('3.10.3.a').filas.filter((f) => f.rotulos!.superior === arriba).map((f) => f.valores.m).join(' ')}`));
    // Tabla 1.5.1.4.1.a: cinco niveles por consecuencia, de E a A.
    for (const c of '54321') expect(texto('1.5.1.4.1.a')).toContain(limpio(`${c} ${t('1.5.1.4.1.a').filas.filter((f) => f.en.consecuencia === c).map((f) => f.valores.nivel).join(' ')}`));
    // Tabla 1.5.1.2.a.
    for (const [p, n] of [['hombres', 'Hombres'], ['mujeres', 'Mujeres'], ['ninos', 'Niños']]) expect(texto('1.5.1.2.a')).toContain(limpio(`${n} ${t('1.5.1.2.a').filas.filter((f) => f.en.persona === p).map((f) => f.valores.pct).join(' ')}`));
    // Tabla 2.3.15.1.1.a: el diámetro, el área, el espesor y el recubrimiento, en el orden de sus columnas.
    expect(texto('2.3.15.1.1.a').replace(/[a-záéíóúñµμ²()]+/g, ' ').replace(/\s+/g, ' ')).toContain(t('2.3.15.1.1.a').filas.map((f) => Object.values(f.valores).filter(Boolean).join(' ').replace('para cada hilo', '')).join(' ').replace(/\s+/g, ' '));
  });

  it('los colores van en el orden de la norma', () => {
    const t = (id: string) => TABLAS.find((x) => x.id === id)!, texto = (id: string) => limpio(textoDe(t(id))), de = (id: string, k: string) => limpio(t(id).filas.map((f) => f.valores[k].replace(/,| y /g, ' ')).join(' '));
    expect(texto('3.5.a')).toContain(`fase ${de('3.5.a', 'fases')} neutro ${de('3.5.a', 'neutro')} tierra de protección ${de('3.5.a', 'tierra')} tierra aislada ${de('3.5.a', 'aislada')}`);
    for (const [k, n] of [['positivo', 'conductor positivo'], ['negativo', 'conductor negativo'], ['medio', 'conductor medio'], ['tierra', 'tierra de protección']]) expect(texto('3.5.b')).toContain(`${n} ${de('3.5.b', k)}`);
    // «Blanco o --- Azul»: en el texto la banda quedó en medio de las dos opciones del borde.
    for (const f of t('1.3.3.3.a').filas) { const v = f.valores, borde = v.borde.replace(/ o (\w+)$/, ` o ${v.banda} $1`); expect(texto('1.3.3.3.a')).toContain(limpio(`${v.forma} ${v.pictograma} ${v.fondo} ${borde}${v.borde.includes(' o ') ? '' : ` ${v.banda}`}`)); }
  });
});
