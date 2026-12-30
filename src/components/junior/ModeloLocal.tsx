import { useState } from 'react';
import type { Equipo } from '../../ia/equipo';
import { MODELOS, recomendado, tamano, type Oferta } from '../../ia/modelos';
import { Boton, numero } from '../../ui/design';
import type { UsoModelo } from './useModelo';

/** Bajar, escoger, medir y borrar el modelo de IA del equipo. */

const AVANCE = 'Se baja una sola vez. Después todo pasa en este equipo: funciona sin internet y tus preguntas y proyectos no salen de aquí.';

function Barra({ parte, etiqueta }: { parte: number; etiqueta: string }) {
  return (
    <div className="ed-ia-avance">
      <progress max={1} value={parte} aria-label={etiqueta} />
      <span className="ed-nota" aria-hidden="true">{etiqueta}</span>
    </div>
  );
}

/** Borrar uno compartido también se lo quita a las otras apps: se pregunta. */
function Borrar({ archivo, compartido, uso }: { archivo: string; compartido?: boolean; uso: UsoModelo }) {
  const [seguro, setSeguro] = useState(false);
  if (!seguro) return <Boton onClick={() => (compartido ? setSeguro(true) : uso.borrar(archivo))}>Borrar</Boton>;
  return <><p className="ed-aviso" role="status">Está en la carpeta compartida: las otras apps de IA también se quedan sin él.</p><Boton onClick={() => { setSeguro(false); uso.borrar(archivo); }}>Borrarlo de todas</Boton><Boton onClick={() => setSeguro(false)}>Dejarlo</Boton></>;
}

/** Dónde está un modelo, y cómo dejar una sola copia. */
function Sitio({ archivo, uso }: { archivo: string; uso: UsoModelo }) {
  const { estado, revisando } = uso, c = estado?.compartida, m = estado?.modelos.find((x) => x.archivo === archivo), sobra = estado?.sobran?.find((x) => x.archivo === archivo);
  if (!c?.permiso || !m) return null;
  if (sobra) return <><p className="ed-nota">Ya está en {c.carpeta}. La copia de ElectrIA sobra y ocupa {tamano(sobra.bytes)}.</p><Boton onClick={() => uso.borrar(archivo, { soloPropio: true })}>Borrar la copia que sobra</Boton></>;
  if (m.compartido) return <p className="ed-nota">Está en {c.carpeta}: lo usan todas tus apps de IA.</p>;
  if (!uso.compartir) return null;
  return revisando === undefined ? <><p className="ed-nota">Solo lo ve ElectrIA.</p><Boton principal onClick={() => uso.compartir!(archivo)}>Pasarlo a {c.carpeta}</Boton></> : null;
}

/** El permiso para la carpeta que comparten las apps de IA. */
function Compartida({ uso }: { uso: UsoModelo }) {
  const c = uso.estado?.compartida;
  if (!c?.existe || c.permiso || !uso.pedirPermiso) return null;
  return (
    <section className="ed-ia-modelo" aria-label="Un solo modelo para todas tus apps">
      <h3>Un solo modelo para todas tus apps</h3>
      <p>El modelo puede quedar en la carpeta {c.carpeta} del celular. Así lo usan ElectrIA, Androffice y las demás apps de IA, sin repetirlo.</p>
      <p className="ed-nota">Android lo llama «acceso a todos los archivos». ElectrIA lo usa solo para los modelos.</p>
      <Boton principal onClick={uso.pedirPermiso}>Dar el permiso</Boton>
    </section>
  );
}

function Modelo({ m, uso, conDatos, sugerido }: { m: Oferta; uso: UsoModelo; conDatos: boolean; sugerido: boolean }) {
  const { estado, elegido, revisando } = uso, hay = estado?.modelos.some((x) => x.archivo === m.archivo), baja = estado?.descargas.find((d) => d.archivo === m.archivo);
  const cabe = estado?.espacio_GB === undefined || estado.espacio_GB > (m.bytes / 1e9) * 1.05, corto = estado?.ram_GB !== undefined && estado.ram_GB < m.ram_GB;
  return (
    <li className="ed-ia-modelo" data-usado={hay && elegido === m.archivo ? 'true' : undefined}>
      <div className="ed-ia-modelo-nombre"><h4>{m.nombre}</h4><span className="ed-numero">{tamano(m.bytes)}</span></div>
      <p>{m.paraQue}</p>
      {estado?.incompletos?.includes(m.archivo) && <><p className="ed-aviso">El archivo que hay está incompleto. Bórralo para bajarlo otra vez.</p><Borrar archivo={m.archivo} compartido={estado.compartida?.permiso} uso={uso} /></>}
      {sugerido && !hay && <p className="ed-ia-sugerido">Es el indicado para este equipo.</p>}
      {corto && !hay && <p className="ed-nota">Este equipo tiene {numero(estado!.ram_GB!, 0)} GB de memoria: puede cerrarse o ir muy lento.</p>}
      {baja && baja.estado !== 'bajado' && (
        <>
          <Barra parte={baja.bajados / m.bytes} etiqueta={`${tamano(baja.bajados)} de ${tamano(m.bytes)}`} />
          {baja.motivo && <p className="ed-nota" role="status">{baja.motivo}.</p>}
          <Boton onClick={() => (baja.estado === 'falló' ? uso.descargar(m, conDatos) : uso.cancelar(m))}>{baja.estado === 'falló' ? 'Intentar otra vez' : 'Cancelar la descarga'}</Boton>
        </>
      )}
      {baja?.estado === 'bajado' && <Barra parte={revisando ?? 0} etiqueta="Revisando que haya llegado completo" />}
      {!baja && !hay && !estado?.incompletos?.includes(m.archivo) && (cabe
        ? <Boton principal={sugerido} onClick={() => uso.descargar(m, conDatos)}>Descargar {m.nombre}</Boton>
        : <p className="ed-aviso">No cabe: hay {numero(estado!.espacio_GB!, 1)} GB libres.</p>)}
      {hay && <Sitio archivo={m.archivo} uso={uso} />}
      {hay && <div className="ed-ia-botones">{elegido === m.archivo ? <span className="ed-ia-usado">En uso</span> : <Boton onClick={() => uso.usar(m.archivo)}>Usar este</Boton>}<Borrar archivo={m.archivo} compartido={estado?.modelos.some((x) => x.archivo === m.archivo && x.compartido)} uso={uso} /></div>}
    </li>
  );
}

/** Un texto fijo, para que la prueba de un celular se pueda comparar con la de otro. */
const LECTURA = 'La puesta a tierra une las partes metálicas de una instalación con el terreno para que una falla no deje un voltaje peligroso donde alguien pueda tocar. '.repeat(24);
interface Prueba { leer: number; escribir: number; gpu: string | null; cargar_s: number }

function Velocidad({ equipo, uso }: { equipo: Equipo; uso: UsoModelo }) {
  const [prueba, setPrueba] = useState<Prueba>(), [midiendo, setMidiendo] = useState(false), [copiado, setCopiado] = useState(false), [falla, setFalla] = useState<string>();
  const medir = async () => {
    setMidiendo(true); setCopiado(false); setFalla(undefined);
    try {
      const motor = await uso.prender();
      if (!motor) return;
      const r = await motor.pedir({ messages: [{ role: 'user', content: `${LECTURA}\nEscribe un párrafo de cien palabras sobre el mismo tema.` }], max_tokens: 128 }), t = r.tiempos;
      if (t) setPrueba({ leer: t.leidas / t.leer_s, escribir: t.escritas / t.escribir_s, gpu: motor.encendido.gpu, cargar_s: motor.encendido.segundos });
    } catch (e) { setFalla(e instanceof Error ? e.message : String(e)); } finally { setMidiendo(false); }
  };
  const copiar = async () => {
    const e = uso.estado, p = prueba;
    const informe = [`ElectrIA ${__APP_VERSION__}, prueba de la IA`, e?.nombre, e?.ram_GB && `Memoria: ${numero(e.ram_GB, 1)} GB`, `Modelo: ${uso.elegido}`,
      p && `Lee ${numero(p.leer, 0)} y escribe ${numero(p.escribir, 1)} fichas por segundo, con ${p.gpu ?? 'el procesador'}. Cargó en ${numero(p.cargar_s, 1)} s.`, uso.error ?? falla, '', await equipo.registro()].filter((x) => x !== undefined).join('\n');
    try { await navigator.clipboard.writeText(informe); setCopiado(true); } catch { setFalla('No se pudo copiar el informe.'); }
  };
  return (
    <section className="ed-ia-prueba" aria-label="Prueba de velocidad">
      <h3>Velocidad en este equipo</h3>
      {prueba && (
        <dl className="ed-datos">
          <div><dt>Escribe</dt><dd>{numero(prueba.escribir, 1)} fichas por segundo, unas {numero(prueba.escribir * 0.7 * 60, 0)} palabras por minuto</dd></div>
          <div><dt>Lee</dt><dd>{numero(prueba.leer, 0)} fichas por segundo</dd></div>
          <div><dt>Lo corre</dt><dd>{prueba.gpu ?? 'El procesador'}</dd></div>
          <div><dt>Arranca en</dt><dd>{numero(prueba.cargar_s, 1)} s</dd></div>
        </dl>
      )}
      {falla && <p role="alert" className="ed-aviso">{falla}</p>}
      <div className="ed-ia-botones">
        <Boton disabled={midiendo} onClick={() => void medir()}>{midiendo ? 'Midiendo…' : 'Medir la velocidad'}</Boton>
        <Boton onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar el informe'}</Boton>
      </div>
      <p className="ed-nota">El informe trae la velocidad y lo último que dijo el motor. Sirve para saber qué pasó si algo falla.</p>
    </section>
  );
}

export function ModeloLocal({ equipo, uso }: { equipo: Equipo; uso: UsoModelo }) {
  const [conDatos, setConDatos] = useState(false);
  const { estado, elegido, revisando } = uso, mejor = recomendado(estado?.ram_GB), propios = estado?.modelos.filter((x) => !MODELOS.some((m) => m.archivo === x.archivo)) ?? [];
  if (!estado) return <p role="status">Mirando este equipo…</p>;
  if (!estado.sirve) return <p className="ed-aviso">{estado.motivo}</p>;
  return (
    <div className="ed-ia-modelos">
      {!estado.modelos.length && <><h3>Primero, baja el modelo</h3><p>{AVANCE}</p></>}
      <Compartida uso={uso} />
      {!mejor && <p className="ed-aviso">Este equipo tiene {numero(estado.ram_GB!, 0)} GB de memoria y los modelos piden desde {MODELOS[MODELOS.length - 1].ram_GB}. Las preguntas al RETIE y las cuentas funcionan sin modelo, en «Preguntar al RETIE».</p>}
      <ul className="ed-ia-lista">{MODELOS.map((m) => <Modelo key={m.id} m={m} uso={uso} conDatos={conDatos} sugerido={m === mejor} />)}
        {propios.map((x) => (
          <li key={x.archivo} className="ed-ia-modelo" data-usado={elegido === x.archivo ? 'true' : undefined}>
            <div className="ed-ia-modelo-nombre"><h4>{x.archivo}</h4><span className="ed-numero">{tamano(x.bytes)}</span></div>
            <p>Lo trajiste tú. No está medido con las preguntas de ElectrIA.</p>
            <Sitio archivo={x.archivo} uso={uso} />
            <div className="ed-ia-botones">{elegido === x.archivo ? <span className="ed-ia-usado">En uso</span> : <Boton onClick={() => uso.usar(x.archivo)}>Usar este</Boton>}<Borrar archivo={x.archivo} compartido={x.compartido} uso={uso} /></div>
          </li>
        ))}
      </ul>
      {equipo.tipo === 'celular' && <label className="ed-ia-datos"><input type="checkbox" checked={conDatos} onChange={(e) => setConDatos(e.target.checked)} /> Bajar también con datos móviles</label>}
      {uso.importar && (revisando !== undefined && !estado.descargas.length ? <Barra parte={revisando} etiqueta={estado.compartida?.permiso ? `Guardando el modelo en ${estado.compartida.carpeta}` : 'Copiando el modelo'} /> : <Boton onClick={uso.importar}>Ya tengo un modelo en el celular</Boton>)}
      {uso.error && <p role="alert" className="ed-aviso">{uso.error}</p>}
      {estado.modelos.length > 0 && <Velocidad equipo={equipo} uso={uso} />}
    </div>
  );
}
