import { useEffect, useRef, useState } from 'react';
import type { Articulo, Buscador } from '../consulta/buscador';
import { PAGINAS } from '../data/retie/paginas';
import { Boton } from '../ui/design';

/** El texto de la norma, tal como está publicado, con el número de cada página del documento oficial. */

const imagenDe = (a: Articulo, pagina: number): string | undefined => PAGINAS[`${a.libro}-${pagina}`];
export const tieneImagen = (a: Articulo, pagina: number) => imagenDe(a, pagina) !== undefined;

/** La página como se publicó, si tiene una tabla o una figura: ahí el texto corrido no alcanza. Un toque la agranda. */
export function PaginaOficial({ articulo, pagina, plegada }: { articulo: Articulo; pagina: number; plegada?: boolean }) {
  const [grande, setGrande] = useState(false), [abierta, setAbierta] = useState(!plegada);
  const imagen = imagenDe(articulo, pagina);
  if (!imagen) return null;
  const nombre = `Página ${pagina} del Libro ${articulo.libro} del RETIE`;
  if (!abierta) return <Boton onClick={() => setAbierta(true)}>Ver la página {pagina} como se publicó</Boton>;
  return (
    <figure className="ed-pagina">
      <button type="button" aria-pressed={grande} aria-label={`${nombre}. ${grande ? 'Toca para verla completa' : 'Toca para agrandarla'}`} onClick={() => setGrande(!grande)}>
        <img src={imagen} alt={nombre} loading="lazy" />
      </button>
      <figcaption className="ed-nota">{nombre}, como se publicó. {grande ? 'Toca para verla completa.' : 'Toca para agrandarla.'}</figcaption>
    </figure>
  );
}

/** Un texto con las palabras de la pregunta marcadas. */
export function Marcado({ texto, pregunta, buscador }: { texto: string; pregunta?: string; buscador?: Buscador }) {
  if (!pregunta || !buscador) return <>{texto}</>;
  return <>{buscador.marcar(pregunta, texto).map((t, i) => (t.marca ? <mark key={i}>{t.texto}</mark> : t.texto))}</>;
}

/** Un artículo completo. Si se llega desde una respuesta, abre en el párrafo que la responde. */
export function TextoArticulo({ articulo, pregunta, pasaje, buscador }: { articulo: Articulo; pregunta?: string; pasaje?: string; buscador?: Buscador }) {
  const aqui = useRef<HTMLParagraphElement>(null);
  useEffect(() => { aqui.current?.scrollIntoView?.({ block: 'center' }); }, [articulo, pasaje]);
  let puesto = false;
  return (
    <div className="ed-norma">
      <h3>{articulo.titulo}</h3>
      <p className="ed-nota">{articulo.norma}{articulo.libro ? `, Libro ${articulo.libro}` : ''}. {articulo.edicion}.</p>
      {articulo.texto.map(({ pagina, texto }) => (
        <section key={pagina}>
          <h4>Página {pagina}</h4>
          {texto.split('\n').map((renglon, i) => {
            const es = !!pasaje && renglon.length > 3 && pasaje.includes(renglon), primero = es && !puesto;
            if (es) puesto = true;
            return <p key={i} ref={primero ? aqui : undefined} data-aqui={es || undefined}><Marcado texto={renglon} pregunta={es ? pregunta : undefined} buscador={buscador} /></p>;
          })}
          <PaginaOficial articulo={articulo} pagina={pagina} plegada />
        </section>
      ))}
    </div>
  );
}
