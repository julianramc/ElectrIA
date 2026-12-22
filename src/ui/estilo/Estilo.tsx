import { useEffect, useState } from 'react';
import tabla from '../../norms/tables/retie-3-5-a.json';
import { EJEMPLO, ejemploCaida } from '../../calc/ejemploCaida';
import type { Ref } from '../../calc/resultado';
import { loadPrefs } from '../../model/profile';
import { resolveTheme } from '../../theme/theme';
import { Boton, CampoNumero, ChipNorma, Conductores, MedidorLimite, PanelLateral, Selector, Sello, TarjetaCalculo, leerNumero, revelarDesde } from '../design';
import './estilo.css';

const MODOS = [{ id: 'oscuro', texto: 'Oscuro' }, { id: 'claro', texto: 'Claro' }, { id: 'amoled', texto: 'AMOLED' }] as const;
type Modo = (typeof MODOS)[number]['id'];
const CASOS = [{ id: '8', texto: '8 A' }, { id: '12', texto: '12 A' }, { id: '32', texto: '32 A' }] as const;
const COLORES = ['fondo', 'superficie-1', 'superficie-2', 'borde', 'texto', 'texto-suave', 'acento', 'cumple', 'revisar', 'no-cumple', 'info'];
const RETIE: Ref = { norma: `RETIE L${tabla.libro}`, numeral: `Tabla ${tabla.tabla}`, edicion: tabla.edicion };

/** /estilo: todos los componentes, para aprobarlos en celular y PC, en cada modo. */
export function Estilo() {
  const [modo, setModo] = useState<Modo>(() => (resolveTheme(loadPrefs().app.theme) === 'light' ? 'claro' : 'oscuro'));
  const [corriente, setCorriente] = useState('8');
  const [longitud, setLongitud] = useState('25');
  const [sistema, setSistema] = useState('3fy-208-120');
  const [panel, setPanel] = useState(false);
  useEffect(() => { document.documentElement.lang = 'es'; document.title = 'Estilo de ElectrIA'; }, []);

  const r = ejemploCaida(leerNumero(corriente), leerNumero(longitud));
  const pct = r.valor.caida_pct;
  const elegido = tabla.sistemas.find((s) => s.id === sistema)!;

  return (
    <div className="ed-estilo" data-tema={modo}>
      <header className="ed-estilo-barra">
        <h1>Estilo de ElectrIA</h1>
        <Selector etiqueta="Modo de color" opciones={MODOS} valor={modo} onCambio={(m, x, y) => revelarDesde(x, y, () => setModo(m))} />
      </header>
      <main>
        <section>
          <h2>Tarjeta de cálculo</h2>
          <p>Cambia la corriente o la longitud. El cálculo es real, con cable de {EJEMPLO.seccion_mm2} mm² a {EJEMPLO.tension_V} V; el límite de {EJEMPLO.limite_pct} % y la norma citada son de ejemplo.</p>
          <Selector etiqueta="Corriente de ejemplo" opciones={CASOS} valor={corriente as '8'} onCambio={(v) => setCorriente(v)} />
          <TarjetaCalculo
            titulo="Caída de tensión"
            principal={{ etiqueta: 'Caída en el tramo', valor: Number.isFinite(pct) ? pct : null, unidad: '%' }}
            estado={r.estado}
            limite={{ etiqueta: 'Contra el límite', valor: pct, limite: EJEMPLO.limite_pct, unidad: '%', estado: r.estado }}
            resultado={{ ...r, referencias: [RETIE] }}
            onAbrirNorma={() => setPanel(true)}
          >
            <CampoNumero etiqueta="Corriente" unidad="A" valor={corriente} onCambio={setCorriente} />
            <CampoNumero etiqueta="Longitud" unidad="m" valor={longitud} onCambio={setLongitud} />
          </TarjetaCalculo>
        </section>

        <section>
          <h2>Colores de conductores</h2>
          <p>Salen del RETIE, no de la interfaz. Elige un sistema.</p>
          <label className="ed-campo">
            <span className="ed-etiqueta">Sistema y tensión</span>
            <select className="ed-estilo-lista" value={sistema} onChange={(e) => setSistema(e.target.value)}>
              {tabla.sistemas.map((s) => <option key={s.id} value={s.id}>{s.sistema} {s.tension_V} V ({s.conductores})</option>)}
            </select>
          </label>
          <Conductores sistema={elegido} />
          <div><ChipNorma referencia={RETIE} onAbrir={() => setPanel(true)} /></div>
        </section>

        <section>
          <h2>Sello y medidor</h2>
          <div className="ed-estilo-fila"><Sello estado="cumple" /><Sello estado="revisar" /><Sello estado="no-cumple" /></div>
          <MedidorLimite etiqueta="Por debajo del máximo" valor={1.6} limite={3} unidad="%" estado="cumple" />
          <MedidorLimite etiqueta="Cerca del máximo" valor={2.9} limite={3} unidad="%" estado="revisar" />
          <MedidorLimite etiqueta="Por debajo del mínimo" valor={0.82} limite={0.9} unidad="fp" tipo="minimo" estado="no-cumple" />
        </section>

        <section>
          <h2>Botones y norma</h2>
          <div className="ed-estilo-fila"><Boton principal onClick={() => setPanel(true)}>Abrir el panel</Boton><Boton onClick={() => { setCorriente('8'); setLongitud('25'); }}>Restablecer la tarjeta</Boton></div>
          <div className="ed-estilo-fila"><ChipNorma referencia={RETIE} onAbrir={() => setPanel(true)} /><ChipNorma referencia={RETIE} /></div>
          <p>El primer chip abre la norma; el segundo solo la cita.</p>
        </section>

        <section>
          <h2>Letras</h2>
          <p className="ed-estilo-titulo">Tablero de distribución</p>
          <p>Inter para formularios y explicaciones: acometida, puesta a tierra, señalización.</p>
          <p className="ed-numero">1.234,50 A · 13,20 kV<br />9.987,65 Ω · ΔV φ µ</p>
        </section>

        <section>
          <h2>Colores</h2>
          <ul className="ed-estilo-colores">{COLORES.map((c) => <li key={c}><span style={{ background: `var(--ed-${c})` }} />{c}</li>)}</ul>
        </section>
      </main>

      <PanelLateral titulo={`${RETIE.norma} · ${RETIE.numeral}`} abierto={panel} onCerrar={() => setPanel(false)}>
        <p className="ed-estilo-nota">{tabla.titulo} {tabla.edicion}, página {tabla.pagina}.</p>
        <h3>{elegido.sistema} {elegido.tension_V} V</h3>
        {panel && <Conductores sistema={elegido} />}
      </PanelLateral>
    </div>
  );
}
