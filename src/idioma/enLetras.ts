/** Un número entero escrito en letras, para el valor total de un presupuesto: 1.250.021 → "un millón doscientos cincuenta mil veintiún". */
const HASTA_29 = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
  'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis',
  'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

function hasta999(n: number): string {
  if (n === 100) return 'cien';
  const resto = n % 100, d = Math.floor(resto / 10), u = resto % 10;
  const decena = resto === 0 ? '' : resto < 30 ? HASTA_29[resto] : `${DECENAS[d]}${u ? ` y ${HASTA_29[u]}` : ''}`;
  return [CENTENAS[Math.floor(n / 100)], decena].filter(Boolean).join(' ');
}
function hasta999999(n: number): string {
  const miles = Math.floor(n / 1000), resto = n % 1000;
  return [miles === 0 ? '' : miles === 1 ? 'mil' : `${hasta999(miles)} mil`, resto ? hasta999(resto) : ''].filter(Boolean).join(' ');
}
/** Apocopado ("un", "veintiún"): va siempre delante de la moneda. Hasta 999.999 millones; por encima, en cifras. */
export function enLetras(n: number): string {
  if (n === 0) return 'cero';
  if (n >= 1e12) return n.toLocaleString('es-CO');
  const millones = Math.floor(n / 1e6), resto = n % 1e6;
  return [millones === 0 ? '' : millones === 1 ? 'un millón' : `${hasta999999(millones)} millones`, resto ? hasta999999(resto) : ''].filter(Boolean).join(' ');
}
