import { desnudo } from '../calc/co/conductoresDesnudos';
import { catalogo, CONFIGURACIONES, estructura, estructurasDeRed, vanoPorDefecto_m, type Apoyo, type CableArriba, type Estructura, type Terreno } from '../calc/co/estructuras';
import { SISTEMAS, type RedAerea } from '../calc/co/redAerea';
import type { Con } from '../norms/operadores';
import { CampoLista, numero, Sello, TarjetaCalculo } from '../ui/design';
import NumeroDato from './NumeroDato';

/** Las estructuras del operador para la red: cuáles van, cuántas y qué tan exigidas quedan. El cálculo está en calc/co/estructuras. */

const CABLES: Record<CableArriba, string> = { neutro: 'Neutro', guarda: 'Cable de guarda', ninguno: 'Ninguno' };
const TERRENOS: Record<Terreno, string> = { plano: 'Plano', ondulado: 'Con lomas' };

/** La estructura vista de frente. Dibujo propio y sin escala: muestra dónde van las fases, el neutro y la retenida. */
export function DibujoEstructura({ e, cable, retenida }: { e: Estructura; cable: boolean; retenida: boolean }) {
  const amarre = e.configuracion === 'retencion' || e.configuracion === 'terminal', aislador = (x: number, y = 40) => (amarre ? <circle key={x} cx={x} cy={y} r={3.5} /> : <g key={x}><line x1={x} x2={x} y1={y} y2={y - 6} /><circle cx={x} cy={y - 9} r={3} /></g>);
  const FASES: Record<Estructura['disposicion'], [number, number, number[]]> = { delta: [36, 84, [38, 82]], semibandera: [36, 98, [38, 74, 96]], bandera: [54, 104, [70, 86, 102]], hache: [12, 108, [15, 60, 105]], vertical: [60, 60, []] };
  const [x1, x2, fases] = FASES[e.disposicion], postes = e.disposicion === 'hache' ? [40, 80] : [60], arriba = e.disposicion === 'delta' || e.disposicion === 'vertical';
  return (
    <svg viewBox="0 0 120 136" aria-hidden="true">
      <line x1={8} x2={112} y1={128} y2={128} strokeDasharray="3 3" />
      {postes.map((x) => <rect key={x} x={x - 2} y={22} width={4} height={106} />)}
      {x1 < x2 && <line x1={x1} x2={x2} y1={40} y2={40} />}
      {fases.map((x) => aislador(x))}
      {arriba && (amarre ? <circle cx={60} cy={e.disposicion === 'vertical' ? 28 : 26} r={3.5} /> : aislador(60, 22))}
      {cable && (e.disposicion === 'vertical' ? <circle cx={66} cy={56} r={2} /> : e.disposicion === 'hache' ? <><polyline points="40,22 60,8 80,22" /><circle cx={60} cy={6} r={2} /></> : <><line x1={arriba ? 68 : 60} x2={arriba ? 68 : 60} y1={arriba ? 32 : 22} y2={6} /><circle cx={arriba ? 68 : 60} cy={4} r={2} /></>)}
      {retenida && <line x1={postes[0]} x2={postes[0] - 36} y1={44} y2={128} strokeDasharray="6 2" />}
    </svg>
  );
}

const grados = (n: number) => numero(n, Math.round(n * 10) % 10 ? 1 : 0);
const donde = (a: Apoyo) => (a.lugar === 'linea' ? `Tramo ${a.tramo}, ${a.cantidad} en línea` : a.lugar === 'derivacion' ? `Derivación al tramo ${a.tramo}` : `Final del tramo ${a.tramo}${a.angulo_deg ? `, giro de ${grados(a.angulo_deg)}°` : ''}`);
const cuantos = (n: number, uno: string, varios = `${uno}s`) => `${numero(n, 0)} ${n === 1 ? uno : varios}`;

export default function EstructurasRed({ red, o, onCambio }: { red: RedAerea; o: Con<'estructuras'>; onCambio: (x: Partial<RedAerea>) => void }) {
  const r = estructurasDeRed(red, o), v = r.valor, c = desnudo(red.conductor)!, vano = red.vano_m || vanoPorDefecto_m(red, red.sistema, c, o), lista = catalogo(c, vano, red.terreno ?? 'plano', o).sort((a, b) => Number(b.estructura.disposicion === red.disposicion) - Number(a.estructura.disposicion === red.disposicion)), apoyoDe = (codigo: string, montaje: string) => v!.apoyos.find((a) => a.opcion?.estructura.codigo === codigo && a.opcion.montaje === montaje)!;
  return (
    <section className="ed-pareja ed-seccion" lang="es" aria-label="Estructuras">
      <TarjetaCalculo titulo="Estructuras" resultado={r} estado={v?.estado} principal={{ etiqueta: 'Postes nuevos', valor: v?.postes ?? null, unidad: '', decimales: 0 }}>
        <NumeroDato etiqueta="Vano entre postes" unidad="m" valor={red.vano_m ?? vano} onCambio={(vano_m) => onCambio({ vano_m })} />
        {red.sistema === 'trifasica' && <CampoLista etiqueta="Cable aparte" valor={red.cable ?? 'neutro'} opciones={CABLES} onCambio={(x) => onCambio({ cable: x as CableArriba })} />}
        <CampoLista etiqueta="Terreno" valor={red.terreno ?? 'plano'} opciones={TERRENOS} onCambio={(x) => onCambio({ terreno: x as Terreno })} />
        <p className="ed-nota">El poste de arranque no se cuenta: es el de la red que ya existe. El giro de la línea se escribe en cada tramo.</p>
      </TarjetaCalculo>
      <div className="ed-columna">
        {v && (
          <>
            <ul className="ed-apoyos">
              {v.resumen.map((x) => {
                const e = estructura(x.codigo, o)!, a = apoyoDe(x.codigo, x.montaje);
                return (
                  <li key={x.codigo + x.montaje}>
                    <DibujoEstructura e={e} cable={a.sistema !== 'trifasica' || red.cable !== 'ninguno'} retenida={x.retenidas > 0} />
                    <div><strong>{`${cuantos(x.cantidad, CONFIGURACIONES[x.configuracion].nombre.toLowerCase(), { suspension: 'suspensiones', angulo: 'ángulos', retencion: 'retenciones', terminal: 'terminales' }[x.configuracion])}`}</strong><span>{`${x.codigo}, montaje ${x.montaje}`}</span><small>{`${e.postes > 1 ? 'Dos postes' : 'Poste'} de ${x.poste}${x.retenidas ? `, ${cuantos(x.retenidas / x.cantidad, 'retenida')}${x.cantidad > 1 ? ' en cada estructura' : ''}` : ', sin retenida'}${x.postes < x.cantidad ? `. ${cuantos(x.cantidad - x.postes, 'va', 'van')} en el poste de la derivación` : ''}`}</small></div>
                  </li>
                );
              })}
            </ul>
            <dl className="ed-datos">
              <div><dt>Retenidas</dt><dd>{v.retenidas ? numero(v.retenidas, 0) : 'Ninguna'}</dd></div>
              {v.auxiliares > 0 && <div><dt>Postes auxiliares</dt><dd>{`${numero(v.auxiliares, 0)} de 8 m, para la retenida`}</dd></div>}
              {v.tierras > 0 && <div><dt>Puestas a tierra</dt><dd>{`${numero(v.tierras, 0)}, cada ${o.estructuras.puestaTierra.cadaApoyos} apoyos y en los terminales`}</dd></div>}
            </dl>
            <details className="ed-grupo">
              <summary>Punto por punto</summary>
              <ul className="ed-estados">
                {v.apoyos.map((a) => <li key={a.tramo + a.lugar}><span>{donde(a)}<small>{a.opcion ? `${a.opcion.estructura.codigo}, montaje ${a.opcion.montaje}. Vano de ${numero(a.vanoViento_m, 0)} m y acepta hasta ${numero(Math.floor(a.opcion.limite_m), 0)} m` : `Sin estructura en las tablas para ${SISTEMAS[a.sistema].nombre.toLowerCase()} con ese conductor`}</small></span><Sello estado={a.estado} /></li>)}
              </ul>
            </details>
          </>
        )}
        <details className="ed-grupo">
          <summary>{`Catálogo de ${o.nombre}`}</summary>
          <ul className="ed-apoyos">
            {lista.map(({ estructura: e, montajes }) => (
              <li key={e.codigo}>
                <DibujoEstructura e={e} cable={montajes.some((m) => !m.cables.includes('ninguno'))} retenida={montajes.some((m) => m.retenidas)} />
                <div><strong>{`${CONFIGURACIONES[e.configuracion].nombre} en ${e.disposicion}`}</strong><span>{e.codigo}</span>
                  {montajes.map((m) => <small key={m.id + m.cables}>{`${m.id}, ${m.cables.map((x) => (x === 'ninguno' ? 'sin cable aparte' : `con ${CABLES[x].toLowerCase()}`)).join(' o ')}: hasta ${numero(Math.floor(m.limite_m), 0)} m${m.angulo_deg !== undefined ? `, y ${grados(m.angulo_deg)}° con ${numero(vano, 0)} m` : ''}${m.retenidas ? '. Con retenida' : ''}`}</small>)}
                </div>
              </li>
            ))}
          </ul>
          {!lista.length && <p className="ed-nota">{`${o.nombre} no trae estructuras para ese conductor en estas normas.`}</p>}
        </details>
      </div>
    </section>
  );
}
