// La base local de normas: SQLite con búsqueda de texto (FTS5), incluida en Node 24. Vive en datos/, fuera de git.
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { consulta } from './partir.mjs';

export const RUTA_BASE = process.env.ELECTRIA_NORMAS_DB || fileURLToPath(new URL('../../datos/normas.sqlite', import.meta.url));

const ESQUEMA = `
  CREATE TABLE fuentes (id INTEGER PRIMARY KEY, norma TEXT NOT NULL, edicion TEXT NOT NULL, libro INTEGER, archivo TEXT NOT NULL, sha256 TEXT NOT NULL, paginas INTEGER NOT NULL);
  CREATE TABLE articulos (id INTEGER PRIMARY KEY, fuente_id INTEGER NOT NULL REFERENCES fuentes(id), tipo TEXT NOT NULL, numeral TEXT NOT NULL, titulo TEXT NOT NULL, pagina INTEGER NOT NULL, texto TEXT NOT NULL);
  CREATE INDEX articulos_numeral ON articulos(numeral);
  CREATE TABLE fragmentos (id INTEGER PRIMARY KEY, articulo_id INTEGER NOT NULL REFERENCES articulos(id), pagina INTEGER NOT NULL, titulo TEXT NOT NULL, texto TEXT NOT NULL);
  CREATE VIRTUAL TABLE busqueda USING fts5(titulo, texto, content='fragmentos', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
`;

/** fuentes: [{ norma, edicion, libro, archivo, sha256, paginas, articulos }] */
export function crearBase(ruta, fuentes) {
  const db = new DatabaseSync(ruta);
  db.exec(`PRAGMA foreign_keys = ON; BEGIN; ${ESQUEMA}`);
  const f = db.prepare('INSERT INTO fuentes (norma, edicion, libro, archivo, sha256, paginas) VALUES (?, ?, ?, ?, ?, ?)');
  const a = db.prepare('INSERT INTO articulos (fuente_id, tipo, numeral, titulo, pagina, texto) VALUES (?, ?, ?, ?, ?, ?)');
  const g = db.prepare('INSERT INTO fragmentos (articulo_id, pagina, titulo, texto) VALUES (?, ?, ?, ?)');
  for (const x of fuentes) {
    const fuente = f.run(x.norma, x.edicion, x.libro, x.archivo, x.sha256, x.paginas).lastInsertRowid;
    for (const art of x.articulos) {
      const id = a.run(fuente, art.tipo, art.numeral, art.titulo, art.pagina, art.texto).lastInsertRowid;
      // Un título sin texto propio también se encuentra por su nombre.
      for (const p of art.fragmentos.length ? art.fragmentos : [{ pagina: art.pagina, texto: '' }]) g.run(id, p.pagina, art.titulo, p.texto);
    }
  }
  db.exec("INSERT INTO busqueda(busqueda) VALUES ('rebuild'); COMMIT;");
  db.close();
}

export function abrirBase(ruta = RUTA_BASE) {
  if (!existsSync(ruta)) throw new Error('Todavía no hay base de normas. Créala con: npm run normas:ingest');
  return new DatabaseSync(ruta, { readOnly: true });
}

/** Cómo se cita: "RETIE L3 · Título 12", "RETIE L3 · 3.12.3", "RETIE · Anexo 5". */
export const cita = (r) => `${r.norma}${r.libro ? ` L${r.libro}` : ''} · ${r.tipo === 'titulo' ? `Título ${r.numeral.split('.')[1]}` : r.numeral}`;

const CAMPOS = 'a.id, f.norma, f.edicion, f.libro, a.tipo, a.numeral, a.titulo';

/** Los artículos que mejor responden, uno por artículo, con la página donde está lo encontrado. */
export function buscar(db, texto, limite = 10) {
  const numeral = /^\s*(?:art[íi]culo\s+|numeral\s+)?(\d+(?:\.\d+)+)\.?\s*$/i.exec(texto)?.[1];
  if (numeral) {
    const filas = db.prepare(`SELECT ${CAMPOS}, a.pagina, substr(a.texto, 1, 240) AS extracto FROM articulos a JOIN fuentes f ON f.id = a.fuente_id WHERE a.numeral = ? ORDER BY a.id LIMIT ?`).all(numeral, limite);
    if (filas.length) return filas.map((r) => ({ ...r, cita: cita(r) }));
  }
  const sql = db.prepare(`SELECT ${CAMPOS}, g.pagina, g.texto = '' AS vacio, bm25(busqueda, 6.0, 1.0) AS puntaje, bm25(busqueda, 0.0, 1.0) AS enTexto,
    snippet(busqueda, 1, '', '', ' … ', 32) AS extracto
    FROM busqueda JOIN fragmentos g ON g.id = busqueda.rowid JOIN articulos a ON a.id = g.articulo_id JOIN fuentes f ON f.id = a.fuente_id
    WHERE busqueda MATCH ? ORDER BY g.id`);
  for (const modo of ['todas', 'alguna']) {
    const q = consulta(texto, modo);
    if (!q) return [];
    // En bm25 lo más negativo es lo mejor. El artículo se ordena por su mejor puntaje; la página es la del
    // fragmento cuyo texto responde mejor, no la de uno que solo comparte el título.
    const porArticulo = new Map();
    for (const f of sql.all(q)) {
      const a = porArticulo.get(f.id);
      if (!a) porArticulo.set(f.id, { mejor: f, puntaje: f.puntaje });
      else {
        a.puntaje = Math.min(a.puntaje, f.puntaje);
        if (f.enTexto < a.mejor.enTexto) a.mejor = f;
      }
    }
    // Los que solo agrupan a otros artículos no responden nada por sí mismos: van al final.
    const filas = [...porArticulo.values()].sort((a, b) => a.mejor.vacio - b.mejor.vacio || a.puntaje - b.puntaje).slice(0, limite);
    if (filas.length) return filas.map(({ mejor: { vacio: _v, puntaje: _p, enTexto: _e, ...r } }) => ({ ...r, cita: cita(r) }));
  }
  return [];
}
