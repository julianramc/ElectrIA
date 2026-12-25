import { useRef, useState } from 'react';
import { almacenDeAqui, comparar, crearRespaldo, importar, leerArchivos, type Almacen, type Comparacion, type Decision, type Importado, type RespaldoLeido } from '../model/respaldoCompleto';
import { Boton, PanelLateral, Selector } from '../ui/design';
import { saveBinaryAt } from '../util/files';
import { fmtDateTime } from '../util/format';

const cuantos = (n: number, uno: string, varios = `${uno}s`) => `${n} ${n === 1 ? uno : varios}`;
/** «a, b y c», sin lo que va vacío. */
const lista = (partes: (string | false | 0)[]) => { const p = partes.filter((x): x is string => !!x); return p.length > 1 ? `${p.slice(0, -1).join(', ')} y ${p[p.length - 1]}` : p[0] ?? ''; };
const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e));

const PROYECTO: { id: Decision; texto: string }[] = [{ id: 'saltar', texto: 'Saltar' }, { id: 'ambos', texto: 'Los dos' }, { id: 'reemplazar', texto: 'Reemplazar' }];
const DATO = PROYECTO.filter((o) => o.id !== 'ambos');

function Fallos({ titulo, fallos }: { titulo: string; fallos: string[] }) {
  return fallos.length ? <div className="ed-aviso" role="alert"><strong>{titulo}</strong><ul className="ed-respaldo-lista">{fallos.map((f) => <li key={f}>{f}</li>)}</ul></div> : null;
}
function Grupo({ titulo, nombres }: { titulo: string; nombres: string[] }) {
  return nombres.length ? <details className="ed-grupo"><summary>{titulo}</summary><div><ul className="ed-respaldo-lista">{nombres.map((n, i) => <li key={i}>{n}</li>)}</ul></div></details> : null;
}

/** Guardar todo en un archivo, y traerlo de vuelta. Primero se ve qué trae el archivo y qué choca con lo de aquí; nada cambia hasta confirmar. */
export default function Respaldo({ onCerrar, onImportado, almacen }: {
  onCerrar: () => void;
  /** Cambió lo guardado: la app debe volver a leerlo todo. */
  onImportado: () => void;
  almacen?: Almacen;
}) {
  const [a] = useState(() => almacen ?? almacenDeAqui());
  const [avance, setAvance] = useState<{ que: string; hechos: number; total: number }>();
  const [aviso, setAviso] = useState<{ texto: string; fallos: string[]; mal?: boolean }>();
  const [traido, setTraido] = useState<{ nombre: string; leido: RespaldoLeido; c: Comparacion }>();
  const [decisiones, setDecisiones] = useState<Record<string, Decision>>({});
  const [hecho, setHecho] = useState<Importado>();
  const archivo = useRef<HTMLInputElement>(null);
  const cerrado = useRef(false), importando = useRef(false);

  /** Un paso largo: muestra cómo va y, si falla, dice por qué. */
  async function paso(que: string, f: (avanzar: (hechos: number, total: number) => void) => Promise<void>) {
    setAviso(undefined);
    setAvance({ que, hechos: 0, total: 0 });
    try { await f((hechos, total) => setAvance({ que, hechos, total })); } catch (e) { setAviso({ texto: motivo(e), fallos: [], mal: true }); }
    setAvance(undefined);
  }
  const guardar = () => paso('Guardando', async (avanzar) => {
    const r = await crearRespaldo(a, __APP_VERSION__, new Date(), avanzar);
    const donde = await saveBinaryAt(r.nombre, r.bytes, 'Respaldo de ElectrIA', 'zip', 'application/zip', { output: 'projectBackup' });
    setAviso(donde
      ? { texto: `${donde.name} quedó con ${lista([cuantos(r.proyectos, 'proyecto'), r.puntos && cuantos(r.puntos, 'punto de control', 'puntos de control'), r.listas && cuantos(r.listas, 'lista o plantilla', 'listas y plantillas')])}. Para comprobarlo, escógelo aquí abajo: ves qué trae sin cambiar nada.`, fallos: r.fallos }
      : { texto: 'No se guardó el respaldo.', fallos: [], mal: true });
  });
  const escoger = (archivos: File[]) => archivos.length > 0 && paso('Revisando', async (avanzar) => {
    const leido = await leerArchivos(archivos, avanzar);
    setDecisiones({});
    setTraido({ nombre: archivos.length === 1 ? archivos[0].name : cuantos(archivos.length, 'archivo'), leido, c: await comparar(a, leido) });
  });
  const traer = () => paso('Importando', async (avanzar) => {
    importando.current = true;
    const r = await importar(a, traido!.c, (cual) => decisiones[cual], avanzar);
    if (cerrado.current) onImportado(); else setHecho(r);
    importando.current = false;
  });
  const cerrar = () => {
    cerrado.current = true;
    if (hecho) onImportado(); else if (!importando.current) onCerrar();
  };

  return (
    <PanelLateral titulo="Respaldo de todo" abierto onCerrar={cerrar}>
      <div className="ed-respaldo" aria-busy={!!avance}>
        {hecho ? <Listo r={hecho} onSeguir={onImportado} /> : traido
          ? <Revision {...traido} decisiones={decisiones} onDecidir={(d) => setDecisiones((x) => ({ ...x, ...d }))} ocupado={!!avance} onImportar={traer} onVolver={() => { setTraido(undefined); setAviso(undefined); }} />
          : (
            <>
              <section>
                <h3>Guardar</h3>
                <p>Un solo archivo .zip con tus proyectos y sus puntos de control, tus listas de precios, tus plantillas y tus datos.</p>
                <Boton principal disabled={!!avance} onClick={guardar}>Guardar respaldo</Boton>
                <p className="ed-nota">No lleva el modelo de la IA, la papelera, los cambios sin guardar, los documentos enlazados, las plantillas de carpetas ni los pasos marcados en las guías.</p>
              </section>
              {aviso && <Resultado {...aviso} />}
              <section>
                <h3>Revisar o importar</h3>
                <p>Escoge un respaldo, o uno o varios proyectos .lvds. Primero ves qué traen; nada cambia hasta que lo confirmes.</p>
                <Boton disabled={!!avance} onClick={() => archivo.current?.click()}>Escoger archivos…</Boton>
                <input ref={archivo} type="file" multiple hidden accept=".zip,.lvds,.lvds-backup,.json" aria-label="Respaldo o proyectos" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void escoger(f); }} />
              </section>
            </>
          )}
        {traido && !hecho && aviso && <Resultado {...aviso} />}
        {avance && <p className="ed-nota" role="status">{avance.que}{avance.total > 1 ? `: ${Math.min(avance.hechos + 1, avance.total)} de ${avance.total}` : '…'}</p>}
      </div>
    </PanelLateral>
  );
}

function Resultado({ texto, fallos, mal }: { texto: string; fallos: string[]; mal?: boolean }) {
  return <>{mal ? <p className="ed-aviso" role="alert">{texto}</p> : <p role="status">{texto}</p>}<Fallos titulo={`${cuantos(fallos.length, 'cosa')} por revisar:`} fallos={fallos} /></>;
}

function Revision({ nombre, leido, c, decisiones, onDecidir, ocupado, onImportar, onVolver }: {
  nombre: string; leido: RespaldoLeido; c: Comparacion; decisiones: Record<string, Decision>; onDecidir: (d: Record<string, Decision>) => void; ocupado: boolean; onImportar: () => void; onVolver: () => void;
}) {
  const chocan = c.proyectos.map((p, i) => ({ ...p, i })).filter((p) => p.estado === 'choca'), nuevos = c.proyectos.filter((p) => p.estado === 'nuevo'), iguales = c.proyectos.filter((p) => p.estado === 'igual');
  const listas = c.listas.filter((l) => l.estado !== 'igual'), distintas = listas.filter((l) => l.estado === 'choca');
  const que = (k: string | number): Decision => decisiones[k] ?? 'saltar';
  const proyectos = nuevos.length + chocan.filter((p) => que(p.i) !== 'saltar').length, puntos = iguales.reduce((s, p) => s + p.puntosQueFaltan, 0);
  const deListas = listas.filter((l) => l.nuevos || que(l.clave) !== 'saltar').length;
  const boton = lista([proyectos && cuantos(proyectos, 'proyecto'), deListas && cuantos(deListas, 'lista'), !proyectos && puntos && cuantos(puntos, 'punto de control', 'puntos de control')]);
  const vacio = !c.proyectos.length && !c.listas.length;
  return (
    <>
      <section>
        <h3>{nombre}</h3>
        <p className="ed-nota">{leido.creado ? `Hecho el ${fmtDateTime(leido.creado)} con la versión ${leido.app}. ` : ''}{vacio ? 'No trae nada que se pueda importar.' : 'Todavía no se ha cambiado nada.'}</p>
      </section>
      <Fallos titulo={`${cuantos(leido.fallos.length, 'archivo no pasó', 'archivos no pasaron')} la revisión.${vacio ? '' : ' El resto se puede importar.'}`} fallos={leido.fallos} />
      {chocan.length > 0 && (
        <section>
          <h3>{cuantos(chocan.length, 'proyecto distinto al de aquí', 'proyectos distintos a los de aquí')}</h3>
          <p className="ed-nota">Si reemplazas, lo de aquí queda como punto de control de ese proyecto. Con «Los dos», el del respaldo entra con «(respaldo)» en el nombre.</p>
          {chocan.length > 1 && <div className="ed-respaldo-choque"><span>Para todos</span><Selector etiqueta="Para todos los proyectos distintos" opciones={PROYECTO} valor={chocan.every((p) => que(p.i) === que(chocan[0].i)) ? que(chocan[0].i) : '' as Decision} onCambio={(v) => onDecidir(Object.fromEntries(chocan.map((p) => [p.i, v])))} /></div>}
          {chocan.map((p) => (
            <div key={p.i} className="ed-respaldo-choque">
              <strong>{p.de.nombre}</strong>
              <span className="ed-nota">{p.aqui ? `Aquí${p.aqui.nombre === p.de.nombre ? '' : ` se llama «${p.aqui.nombre}»`}, del ${fmtDateTime(p.aqui.fecha)}` : 'Viene dos veces, con contenido distinto'}{p.de.fecha ? `. ${p.aqui ? 'En el respaldo' : 'Esta es'}, del ${fmtDateTime(p.de.fecha)}` : ''}.</span>
              <Selector etiqueta={`Qué hacer con ${p.de.nombre}`} opciones={p.aqui ? PROYECTO : PROYECTO.filter((o) => o.id !== 'reemplazar')} valor={que(p.i) === 'reemplazar' && !p.aqui ? 'ambos' : que(p.i)} onCambio={(v) => onDecidir({ [p.i]: v })} />
            </div>
          ))}
        </section>
      )}
      {distintas.length > 0 && (
        <section>
          <h3>Listas y datos distintos</h3>
          <p className="ed-nota">Lo que falta aquí se suma y lo que solo está aquí se queda. Escoge qué hacer con lo que no coincide.</p>
          {distintas.map((l) => (
            <div key={l.clave} className="ed-respaldo-choque">
              <strong>{l.nombre}</strong>
              {(l.chocan.length > 0 || l.nuevos > 0) && <span className="ed-nota">{l.chocan.length ? `No ${l.chocan.length === 1 ? 'coincide' : 'coinciden'}: ${lista(l.chocan)}. ` : ''}{l.nuevos ? `Suma ${cuantos(l.nuevos, 'que aquí no está', 'que aquí no están')}.` : ''}</span>}
              <Selector etiqueta={`Qué hacer con ${l.nombre}`} opciones={l.puedeAmbos ? PROYECTO : DATO} valor={que(l.clave)} onCambio={(v) => onDecidir({ [l.clave]: v })} />
            </div>
          ))}
        </section>
      )}
      <div>
        <Grupo titulo={cuantos(nuevos.length, 'proyecto nuevo', 'proyectos nuevos')} nombres={nuevos.map((p) => p.de.nombre)} />
        <Grupo titulo={`${cuantos(iguales.length, 'proyecto ya está', 'proyectos ya están')} igual aquí`} nombres={iguales.map((p) => `${p.de.nombre}${p.puntosQueFaltan ? `: suma ${cuantos(p.puntosQueFaltan, 'punto de control', 'puntos de control')}` : ''}`)} />
        <Grupo titulo={`${cuantos(listas.length - distintas.length, 'lista o plantilla nueva', 'listas y plantillas nuevas')}`} nombres={listas.filter((l) => l.estado === 'nuevo').map((l) => l.nombre)} />
      </div>
      <div className="ed-acciones">
        <Boton principal disabled={ocupado || !boton} onClick={onImportar}>{boton ? `Importar ${boton}` : 'Nada por importar'}</Boton>
        <Boton disabled={ocupado} onClick={onVolver}>Volver</Boton>
      </div>
    </>
  );
}

function Listo({ r, onSeguir }: { r: Importado; onSeguir: () => void }) {
  const partes = lista([r.nuevos && cuantos(r.nuevos, 'proyecto nuevo', 'proyectos nuevos'), r.reemplazados && cuantos(r.reemplazados, 'reemplazado'), r.copias && `${cuantos(r.copias, 'copia')} con «(respaldo)»`,
    r.puntos && cuantos(r.puntos, 'punto de control', 'puntos de control'), r.listas && cuantos(r.listas, 'lista o plantilla', 'listas y plantillas')]);
  return (
    <>
      <p role="status"><strong>{partes ? `Quedó importado: ${partes}.` : 'No se importó nada.'}</strong>{r.saltados ? ` ${cuantos(r.saltados, 'proyecto se saltó y sigue', 'proyectos se saltaron y siguen')} en el archivo.` : ''}</p>
      <Fallos titulo={`${cuantos(r.fallos.length, 'cosa no se pudo', 'cosas no se pudieron')} importar:`} fallos={r.fallos} />
      <div className="ed-acciones"><Boton principal onClick={onSeguir}>Ver mis proyectos</Boton></div>
    </>
  );
}
