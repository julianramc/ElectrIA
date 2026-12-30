import { useCallback, useEffect, useRef, useState } from 'react';
import { encender, type Equipo, type EstadoEquipo, type MotorListo } from '../../ia/equipo';
import { MODELOS, MOTOR_IA, type Oferta } from '../../ia/modelos';

const CLAVE = 'electria-ia-modelo';
const guardado = () => { try { return localStorage.getItem(CLAVE) ?? undefined; } catch { return undefined; } };
const guardar = (a: string | undefined) => { try { if (a) localStorage.setItem(CLAVE, a); else localStorage.removeItem(CLAVE); } catch { /* se escoge otra vez */ } };
const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface UsoModelo {
  estado?: EstadoEquipo;
  /** El archivo del modelo que se usa. */
  elegido?: string;
  motor?: MotorListo;
  encendiendo: boolean;
  /** 0 a 1 mientras se revisa o se copia un modelo. */
  revisando?: number;
  error?: string;
  usar(archivo: string): void;
  prender(): Promise<MotorListo | undefined>;
  descargar(m: Oferta, conDatos: boolean): void;
  cancelar(m: Oferta): void;
  borrar(archivo: string, o?: { soloPropio?: boolean }): void;
  pedirPermiso?: () => void;
  compartir?: (archivo: string) => void;
  importar?: () => void;
}

/** El modelo del equipo: cuál hay, cuál se baja y cuál está encendido. */
export function useModelo(equipo: Equipo): UsoModelo {
  const [estado, setEstado] = useState<EstadoEquipo>();
  const [preferido, setPreferido] = useState(guardado);
  const [motor, setMotor] = useState<MotorListo>();
  const [encendiendo, setEncendiendo] = useState(false);
  const [revisando, setRevisando] = useState<number>();
  const [error, setError] = useState<string>();
  const enCurso = useRef<Promise<MotorListo | undefined>>(), ocupado = useRef(false);

  const mirar = useCallback(() => equipo.estado().then((e) => { setEstado(e); return e; }, (e) => { setError(mensaje(e)); return undefined; }), [equipo]);
  useEffect(() => { void mirar(); }, [mirar]);
  // Al volver de los ajustes, o de otra app que bajó o borró un modelo de la carpeta compartida.
  useEffect(() => {
    const volver = () => { if (document.visibilityState === 'visible' && !ocupado.current) void mirar(); };
    document.addEventListener('visibilitychange', volver);
    return () => document.removeEventListener('visibilitychange', volver);
  }, [mirar]);

  const elegido = estado?.modelos.find((m) => m.archivo === preferido)?.archivo ?? estado?.modelos[0]?.archivo;
  const usar = useCallback((archivo: string) => { guardar(archivo); setPreferido(archivo); setMotor(undefined); setError(undefined); enCurso.current = undefined; }, []);
  const hacer = useCallback(async (f: () => Promise<unknown>) => { setError(undefined); try { await f(); } catch (e) { setError(mensaje(e)); } await mirar(); }, [mirar]);

  // Mientras algo se baja, se mira cada segundo y medio. Lo que termina de bajar se revisa solo.
  const bajando = !!estado?.descargas.length;
  useEffect(() => {
    if (!bajando) return;
    const cada = setInterval(() => { if (!ocupado.current) void mirar(); }, 1500);
    return () => clearInterval(cada);
  }, [bajando, mirar]);
  const lista = estado?.descargas.find((d) => d.estado === 'bajado')?.archivo;
  useEffect(() => {
    const m = MODELOS.find((x) => x.archivo === lista);
    if (!m || ocupado.current) return;
    ocupado.current = true;
    setRevisando(0);
    void hacer(async () => { await equipo.terminarDescarga(m, setRevisando); usar(m.archivo); }).finally(() => { ocupado.current = false; setRevisando(undefined); });
  }, [lista, equipo, hacer, usar]);

  const prender = useCallback((): Promise<MotorListo | undefined> => {
    if (!elegido) return Promise.resolve(undefined);
    if (motor?.archivo === elegido) return Promise.resolve(motor);
    if (enCurso.current) return enCurso.current;
    setEncendiendo(true); setError(undefined);
    const p = encender(equipo, elegido, MOTOR_IA).then((m) => { setMotor(m); return m; }, (e) => { setError(mensaje(e)); return undefined; }).finally(() => { setEncendiendo(false); enCurso.current = undefined; });
    return (enCurso.current = p);
  }, [equipo, elegido, motor]);

  return {
    estado, elegido, motor: motor?.archivo === elegido ? motor : undefined, encendiendo, revisando, error, usar, prender,
    descargar: (m, conDatos) => void hacer(() => equipo.descargar(m, { conDatos })),
    cancelar: (m) => void hacer(() => equipo.cancelarDescarga(m)),
    borrar: (archivo, o) => void hacer(async () => { if (!o?.soloPropio && motor?.archivo === archivo) setMotor(undefined); await equipo.borrar(archivo, o); }),
    ...(equipo.pedirPermiso ? { pedirPermiso: () => void hacer(() => equipo.pedirPermiso!()) } : {}),
    ...(equipo.compartir ? { compartir: (archivo) => { setRevisando(0); void hacer(async () => { setMotor(undefined); await equipo.compartir!(archivo, setRevisando); }).finally(() => setRevisando(undefined)); } } : {}),
    ...(equipo.importar ? { importar: () => { setRevisando(0); void hacer(async () => { const a = await equipo.importar!(setRevisando); if (a) usar(a); }).finally(() => setRevisando(undefined)); } } : {})
  };
}
