import { tr } from '../idioma';
import { useRef, useState } from 'react';
import type { DatosSolares } from '../calc/fv/datosSolares';
import { resumenRadiacion } from '../calc/fv/datosSolares';
import { importarDatosSolares } from '../calc/fv/importarSolar';
import { cargarCiudad, CIUDADES } from '../data/radiacion';
import { Boton, numero, TarjetaCalculo } from '../ui/design';

const grados = (x: number, positivo: string, negativo: string) => `${numero(Math.abs(x), 2)}° ${x < 0 ? negativo : positivo}`;
const VACIO = { valor: null, pasos: [], advertencias: [], referencias: [] };

/** El año de radiación del proyecto: se elige una ciudad o se importa un archivo, y queda guardado en el proyecto. */
export default function RadiacionSitio({ datos, onCambio, onEstado }: { datos?: DatosSolares; onCambio: (d: DatosSolares) => void; onEstado: (m: string) => void }) {
  const archivo = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const r = datos ? resumenRadiacion(datos) : VACIO;
  const v = r.valor;
  const elegida = datos && !datos.archivo ? CIUDADES.find((c) => c.sitio === datos.sitio)?.id : undefined;

  async function cambiar(leer: () => Promise<DatosSolares | string>) {
    setOcupado(true);
    setError('');
    try {
      const d = await leer();
      if (typeof d === 'string') setError(d);
      else { onCambio(d); onEstado(tr`Datos de radiación de ${d.sitio} guardados en el proyecto.`); }
    } catch {
      setError(tr('No se pudieron leer los datos. Inténtalo otra vez.'));
    } finally {
      setOcupado(false);
    }
  }
  const importar = (f: File) => cambiar(async () => {
    const leido = importarDatosSolares(await f.text(), f.name);
    return leido.valor ?? leido.advertencias.join(' ');
  });

  return (
    <div className="ed-radiacion" lang="es">
      <TarjetaCalculo titulo={tr('Radiación del sitio')} resultado={r} principal={{ etiqueta: tr('Radiación horizontal al año'), valor: v?.anual_kWhm2 ?? null, unidad: 'kWh/m²', decimales: 0 }}>
        <label className="ed-campo">
          <span className="ed-etiqueta">{tr('Ciudad')}</span>
          <span className="ed-campo-caja">
            <select value={elegida ?? ''} disabled={ocupado} onChange={(e) => { const id = e.target.value; if (id) void cambiar(() => cargarCiudad(id)); }}>
              <option value="" disabled={!datos}>{datos && !elegida ? datos.sitio : tr('Elige una ciudad')}</option>
              {CIUDADES.map((c) => <option key={c.id} value={c.id}>{c.sitio}</option>)}
            </select>
          </span>
        </label>
        <Boton disabled={ocupado} onClick={() => archivo.current!.click()}>{ocupado ? tr('Leyendo…') : tr('Importar otro sitio')}</Boton>
        <input ref={archivo} type="file" hidden accept=".csv,.json,text/csv,application/json" aria-label={tr('Archivo de radiación')}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importar(f); }} />
        <p className="ed-nota">{tr('Para un sitio que no está en la lista, importa un año de la NSRDB (CSV o JSON).')}</p>
        {error && <p className="ed-campo-error" role="alert">{error}</p>}
      </TarjetaCalculo>
      {datos && v && (
        <dl className="ed-datos">
          <div><dt>{tr('Horas de sol pico')}</dt><dd>{tr`${numero(v.horasSolPico_h, 1)} h al día`}</dd></div>
          <div><dt>{tr('Temperatura')}</dt><dd>{tr`${numero(v.ambienteMin_C, 1)} a ${numero(v.ambienteMax_C, 1)} °C`}</dd></div>
          <div><dt>{tr('Datos')}</dt><dd>{datos.tipo === 'tipico' ? tr`Año típico, ${datos.fuente} ${datos.version}` : tr`Año real ${datos.conjunto}, ${datos.fuente} ${datos.version}`}</dd></div>
          <div><dt>{tr('Celda')}</dt><dd>{grados(datos.latitud_deg, 'N', 'S')}, {grados(datos.longitud_deg, 'E', 'O')}, {numero(datos.altitud_m, 0)} m</dd></div>
          <div><dt>{tr('Medida')}</dt><dd>{tr`Un dato cada ${datos.paso_min} minutos. Viento y temperatura a ${datos.alturaMedida_m} m del suelo`}</dd></div>
          {datos.archivo && <div><dt>{tr('Archivo')}</dt><dd>{datos.archivo}</dd></div>}
        </dl>
      )}
    </div>
  );
}
