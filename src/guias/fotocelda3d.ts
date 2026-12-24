import type { CableMontado, Montaje, PiezaMontada } from '../equipos3d/tipos';

/** Cómo viene la fotocelda: aparte con su base de tres cables, encajada en la base de la luminaria, o adentro de la carcasa. */
export type TipoFotocelda = 'cables' | 'luminaria' | 'integrada';

/** La luz con fotocelda en 3D. Los cables y empalmes se llaman igual que en el esquema plano, así los pasos resaltan los mismos. */
export function montajeFotocelda(dosFases: boolean, tipo: TipoFotocelda): Montaje {
  const integrada = tipo === 'integrada', enLuminaria = tipo !== 'cables';
  const segundo = dosFases ? 'azul' as const : 'blanco' as const;
  const tablero: PiezaMontada = { id: 'tablero', tipo: 'tablero', en: [0, -40, 0], opciones: { polos: dosFases ? 2 : 1, orden: dosFases ? 'fase,tierra' : 'fase,neutro,tierra' }, rotulo: { texto: 'Tablero', en: [0, -8, 9] } };
  const deTablero = dosFases ? 'tablero.fase2' : 'tablero.neutro';
  const empalme = (id: string, numero: number, x: number, y: number): PiezaMontada => ({ id, tipo: 'empalme', en: [x, y, 5], numero });
  const breaker = { id: 'breaker', pregunta: 'Breaker', valores: [{ id: 'arriba', texto: 'Breaker arriba' }, { id: 'abajo', texto: 'Breaker abajo' }] };
  const hora = { id: 'hora', pregunta: 'Afuera', valores: [{ id: 'dia', texto: 'Es de día' }, { id: 'noche', texto: 'Es de noche' }] };
  const ver = (siempre: string[], alPrender: string[]) => (e: Record<string, string>) => {
    const noche = e.hora === 'noche', hay = e.breaker !== 'abajo';
    return {
      noche, posiciones: { tablero: hay ? 'arriba' : 'abajo' },
      conCorriente: hay ? (noche ? [...siempre, ...alPrender] : siempre) : [],
      encendidas: hay && noche ? ['luminaria'] : [],
      texto: !hay ? 'Con el breaker abajo no pasa corriente. Así debe estar mientras conectas.'
        : noche ? `Al oscurecer, la fotocelda deja pasar la corriente ${enLuminaria ? 'por dentro' : 'del negro al rojo'} y la lámpara prende.`
          : `De día la fotocelda tiene corriente, pero no la deja pasar${enLuminaria ? '' : ' al rojo'}. La lámpara está apagada, y sus cables siguen siendo peligrosos.`
    };
  };

  if (enLuminaria) {
    const cables: CableMontado[] = [
      { id: 'fase', color: 'negro', de: 'tablero.fase', a: 'e-fase.abajo' }, { id: 'fase-luz', color: integrada ? 'cafe' : 'negro', de: 'e-fase.arriba', a: 'luminaria.fase' },
      { id: 'neutro-luz', color: integrada ? 'azul' : 'blanco', de: 'luminaria.neutro', a: 'e-neutro.arriba' }, { id: 'neutro', color: segundo, de: 'e-neutro.abajo', a: deTablero },
      { id: 'tierra', color: 'verde', de: 'tablero.tierra', a: 'e-tierra.abajo' }, { id: 'tierra-luz', color: 'verde', de: 'e-tierra.arriba', a: 'luminaria.tierra' },
      { id: 'tierra-metal', color: 'verde', de: 'e-tierra.derecha', a: 'caja.metal' }
    ];
    return {
      piezas: [
        tablero,
        { id: 'caja', tipo: 'cajaConexiones', en: [0, 0, 0], opciones: { alto: 24, boquillas: `arriba:${integrada ? -16 : 0};abajo:${dosFases ? '-15,-11,16' : '-16,0,16'}` }, rotulo: { texto: 'Caja', en: [0, 12, 8] } },
        empalme('e-fase', 3, -14, 0), empalme('e-neutro', 2, 0, 0), empalme('e-tierra', 1, 14, 0),
        ...(integrada ? [
          { id: 'luminaria', tipo: 'luminariaVial', en: [-16, 24, 0], rotulo: { texto: 'Luminaria', en: [54, 31, 8] } },
          { id: 'sensor', tipo: 'marca', en: [21, 63, 6], rotulo: { texto: 'Sensor', en: [-2, 6.5, 0] } }
        ] as PiezaMontada[] : [
          { id: 'luminaria', tipo: 'luminaria', en: [0, 38, 0], opciones: { base: true }, escala: 1.25, rotulo: { texto: 'Luminaria', en: [0, -4, 14] } },
          { id: 'fotocelda', tipo: 'fotocelda', en: [0, 50.5, 6.2], opciones: { base: false }, escala: 1.1, rotulo: { texto: 'Fotocelda', en: [0, 9.5, 2] } }
        ] as PiezaMontada[])
      ],
      cables,
      funciona: { controles: [hora, breaker], ver: ver(['fase', 'fase-luz', 'neutro-luz', 'neutro'], []) }
    };
  }
  return {
    piezas: [
      tablero,
      { id: 'caja', tipo: 'cajaConexiones', en: [0, 0, 0], opciones: { alto: 34, ancho: 60, boquillas: `arriba:-24,24;abajo:${dosFases ? '-15,16' : '-16,0,16'}` }, rotulo: { texto: 'Caja', en: [0, 17, 8] } },
      empalme('e-tierra', 1, 20, -2), empalme('e-neutro', 2, 0, -8), empalme('e-salida', 3, 0, 8), empalme('e-fase', 4, -20, -2),
      { id: 'fotocelda', tipo: 'fotocelda', en: [-25, 38, 0], escala: 1.5, rotulo: { texto: 'Fotocelda', en: [0, 14, 8] } },
      { id: 'luminaria', tipo: 'luminaria', en: [25, 43, 0], rotulo: { texto: 'Luminaria', en: [0, 12, 8] } }
    ],
    cables: [
      { id: 'fase', color: 'negro', de: 'tablero.fase', a: 'e-fase.abajo' },
      { id: 'fase-base', color: 'negro', de: 'e-fase.arriba', a: 'fotocelda.negro', via: [[-26, 17, 5]] },
      { id: 'neutro-base', color: 'blanco', de: 'fotocelda.blanco', a: 'e-neutro.izquierda', via: [[-24, 17, 5], [-12, -3, 6]] },
      { id: 'salida-base', color: 'rojo', de: 'fotocelda.rojo', a: 'e-salida.izquierda', via: [[-22, 17, 5]] },
      { id: 'salida-luz', color: 'negro', de: 'e-salida.derecha', a: 'luminaria.fase', via: [[22, 17, 5]] },
      { id: 'neutro-luz', color: 'blanco', de: 'luminaria.neutro', a: 'e-neutro.derecha', via: [[24, 17, 5], [12, -3, 6]] },
      { id: 'neutro', color: segundo, de: 'e-neutro.abajo', a: deTablero },
      { id: 'tierra', color: 'verde', de: 'tablero.tierra', a: 'e-tierra.abajo' },
      { id: 'tierra-luz', color: 'verde', de: 'e-tierra.arriba', a: 'luminaria.tierra', via: [[26, 17, 5]] },
      { id: 'tierra-metal', color: 'verde', de: 'e-tierra.derecha', a: 'caja.metal' }
    ],
    funciona: { controles: [hora, breaker], ver: ver(['fase', 'fase-base', 'neutro-base', 'neutro'], ['salida-base', 'salida-luz', 'neutro-luz']) }
  };
}
