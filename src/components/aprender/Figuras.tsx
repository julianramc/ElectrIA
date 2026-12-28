import type { ReactNode } from 'react';
import type { FiguraId } from '../../aprender/curso';

/** Los dibujos del curso: propios, sencillos y sin escala. Los números llegan escritos desde la lección. */

const T = ({ x, y, a = 'middle', c, children }: { x: number; y: number; a?: 'start' | 'middle' | 'end'; c?: string; children: ReactNode }) => <text x={x} y={y} textAnchor={a} className={c}>{children}</text>;
const Caja = ({ x, y, w, h, n, c }: { x: number; y: number; w: number; h: number; /** Lo que dice debajo. */ n?: string; c?: string }) => <><rect x={x} y={y} width={w} height={h} rx={4} className={c} />{n && <T x={x + w / 2} y={y + h + 16}>{n}</T>}</>;
const Trafo = ({ x, y }: { x: number; y: number }) => <><circle cx={x - 8} cy={y} r={13} /><circle cx={x + 8} cy={y} r={13} /></>;
const Tierra = ({ x, y }: { x: number; y: number }) => <path className="cu-verde" d={`M${x} ${y - 12}V${y}M${x - 11} ${y}h22M${x - 7} ${y + 5}h14M${x - 3} ${y + 10}h6`} />;
const primero = (s: string | undefined) => Number((s ?? '0').replace(/\./g, '').replace(',', '.').match(/[\d.]+/)?.[0] ?? 0);

const DIBUJO: Record<FiguraId, { alto: number; dice: string; dibuja: (v: readonly string[]) => ReactNode }> = {
  camino: {
    alto: 160, dice: 'El transformador del poste, la acometida, el medidor, el alimentador, el tablero y tres circuitos: luces, tomas y ducha.',
    dibuja: () => (
      <>
        <Trafo x={24} y={78} /><T x={24} y={108}>Red</T>
        <path className="cu-a" d="M46 78H106" /><T x={76} y={70} c="cu-s">Acometida</T>
        <Caja x={106} y={62} w={32} h={32} n="Medidor" /><path className="cu-a" d="M116 82a9 9 0 1 1 12 0M122 76l4 -5" />
        <path className="cu-a" d="M138 78H200" /><T x={169} y={70} c="cu-s">Alimentador</T>
        <Caja x={200} y={44} w={38} h={68} n="Tablero" />{[58, 78, 98].map((y) => <path key={y} d={`M209 ${y}h20`} />)}
        {([[24, 'Luces'], [78, 'Tomas'], [132, 'Ducha']] as const).map(([y, n], i) => <g key={n}><path className="cu-a" d={`M238 ${58 + i * 20}H264V${y}H300`} /><circle cx={305} cy={y} r={5} className="cu-llena" /><T x={316} y={y + 4} a="start">{n}</T></g>)}
        <T x={262} y={154} c="cu-s">Circuitos ramales</T>
      </>
    )
  },
  tensiones: {
    alto: 160, dice: 'Entre la fase A y el neutro hay 120 voltios, entre el neutro y la fase B hay 120, y entre las dos fases hay 240.',
    dibuja: () => (
      <>
        <path className="cu-a" d="M40 30v8a7 7 0 0 1 0 14a7 7 0 0 1 0 14a7 7 0 0 1 0 14a7 7 0 0 1 0 14a7 7 0 0 1 0 14a7 7 0 0 1 0 14v8" />
        <path className="cu-negro" d="M40 30H270" /><path className="cu-blanco" d="M46 80H270" /><path className="cu-negro" d="M40 130H270" />
        <T x={280} y={34} a="start">Fase A</T><T x={280} y={84} a="start">Neutro</T><T x={280} y={134} a="start">Fase B</T>
        <path className="cu-cota" d="M130 34V76M126 40l4 -6l4 6M126 70l4 6l4 -6M130 84V126M126 90l4 -6l4 6M126 120l4 6l4 -6M210 34V126M206 40l4 -6l4 6M206 120l4 6l4 -6" />
        <T x={122} y={59} a="end">120 V</T><T x={122} y={109} a="end">120 V</T><g className="cu-tapa"><rect x={188} y={92} width={44} height={20} /></g><T x={210} y={107} c="cu-f">240 V</T>
      </>
    )
  },
  cadena: {
    alto: 130, dice: 'Lo que pide la carga es menor que el breaker, y el breaker no pasa de lo que aguanta el cable.',
    dibuja: (v) => {
      const max = Math.max(...v.map(primero), 1);
      return (['Pide la carga', 'Deja pasar el breaker', 'Aguanta el cable'] as const).map((n, i) => {
        const w = (180 * primero(v[i])) / max, y = 14 + i * 38;
        return <g key={n}><T x={142} y={y + 16} a="end">{n}</T><rect x={152} y={y} width={w} height={24} rx={3} className={['cu-llena', 'cu-media', 'cu-suave'][i]} /><T x={158 + w} y={y + 17} a="start" c="cu-f">{v[i]}</T></g>;
      });
    }
  },
  caida: {
    alto: 170, dice: 'La tensión baja en cada tramo, de la red a la última salida.',
    dibuja: (v) => (
      <>
        <path className="cu-guia" d="M30 30H330" /><path className="cu-a" d="M30 30L120 52L220 74L330 112" />
        {([[30, 30, 'Red'], [120, 52, 'Medidor'], [220, 74, 'Tablero'], [330, 112, 'Toma']] as const).map(([x, y, n]) => <g key={n}><path className="cu-guia" d={`M${x} ${y}V126`} /><circle cx={x} cy={y} r={4.5} className="cu-llena" /><T x={Math.min(Math.max(x, 30), 326)} y={142}>{n}</T></g>)}
        <T x={75} y={22}>{`Hasta ${v[0]}`}</T><T x={270} y={22}>{`Hasta ${v[1]}, juntos`}</T>
        <path className="cu-cota" d="M34 156H116M124 156H326M34 152v8M116 152v8M124 152v8M326 152v8" />
      </>
    )
  },
  tierra: {
    alto: 180, dice: 'En el primer corte, el neutro y la tierra están unidos y van a la varilla. En el tablero de la casa van separados.',
    dibuja: () => (
      <>
        <Caja x={40} y={20} w={110} h={100} /><Caja x={220} y={20} w={110} h={100} /><T x={95} y={14}>Primer corte</T><T x={275} y={14}>Tablero de la casa</T>
        <path className="cu-blanco cu-g" d="M56 50h78M236 50h78" /><path className="cu-verde cu-g" d="M56 94h78M236 94h78" />
        <path className="cu-blanco" d="M8 50h48M134 50h102" /><path className="cu-verde" d="M134 94h102" />
        <path className="cu-a cu-g" d="M72 50v44" /><T x={80} y={76} a="start" c="cu-f">Unidos</T><T x={275} y={76} c="cu-f">Separados</T>
        <T x={185} y={42} c="cu-s">Neutro</T><T x={185} y={110} c="cu-s">Tierra</T>
        <path className="cu-verde" d="M95 94v48" /><Tierra x={95} y={154} /><T x={114} y={156} a="start">Varilla</T>
      </>
    )
  },
  corto: {
    alto: 160, dice: 'La corriente de cortocircuito es mayor cerca del transformador y baja con cada tramo de cable.',
    dibuja: (v) => {
      const max = Math.max(...v.map(primero), 1);
      return (
        <>
          <Trafo x={36} y={110} /><path className="cu-a" d="M58 110H118M158 110H268" />
          {(['Medidor', 'Tablero'] as const).map((n, i) => { const x = i ? 268 : 118, h = (62 * primero(v[i])) / max; return <g key={n}><Caja x={x} y={96} w={40} h={28} n={n} /><rect x={x + 8} y={88 - h} width={24} height={h} rx={2} className="cu-malo" /><T x={x + 20} y={82 - h} c="cu-f">{v[i]}</T></g>; })}
          <T x={36} y={140}>Red</T><T x={213} y={103} c="cu-s">Más cable, menos kA</T>
        </>
      );
    }
  },
  toma: {
    alto: 170, dice: 'El tornillo plateado recibe el neutro, el verde la tierra y el dorado la fase.',
    dibuja: () => (
      <>
        <rect x={130} y={14} width={100} height={118} rx={12} /><path className="cu-ranura" d="M160 44v30M200 48v22" /><circle cx={180} cy={100} r={8} className="cu-hueco" />
        <path className="cu-blanco" d="M20 60H122" /><circle cx={130} cy={60} r={7} className="cu-plata" /><path className="cu-negro" d="M340 60H238" /><circle cx={230} cy={60} r={7} className="cu-dorado" />
        <path className="cu-verde" d="M180 164V140" /><circle cx={180} cy={132} r={7} className="cu-verde-l" />
        <T x={62} y={50}>Neutro, blanco</T><T x={62} y={80} c="cu-s">Tornillo plateado</T><T x={298} y={50}>Fase, negro</T><T x={298} y={80} c="cu-s">Tornillo dorado</T><T x={194} y={160} a="start">Tierra, verde</T>
      </>
    )
  },
  conmutable: {
    alto: 170, dice: 'La fase entra por el común del primer suiche, pasa por un viajero, sale por el común del segundo y llega a la lámpara. El neutro va directo.',
    dibuja: () => (
      <>
        <T x={12} y={64} a="start">Fase</T><path className="cu-negro" d="M12 72H76" /><circle cx={80} cy={72} r={4.5} className="cu-llena" /><path className="cu-a cu-g" d="M80 72L116 48" />
        <circle cx={120} cy={46} r={4.5} /><circle cx={120} cy={98} r={4.5} /><circle cx={200} cy={46} r={4.5} /><circle cx={200} cy={98} r={4.5} />
        <path className="cu-rojo" d="M125 46H195" /><path className="cu-azul" d="M125 98H195" /><T x={160} y={38} c="cu-s">Viajero</T><T x={160} y={116} c="cu-s">Viajero</T>
        <path className="cu-a cu-g" d="M204 48L240 72" /><circle cx={240} cy={72} r={4.5} className="cu-llena" /><path className="cu-negro" d="M245 72H303" /><T x={272} y={64} c="cu-s">Retorno</T>
        <circle cx={318} cy={72} r={15} /><path d="M308 62l20 20M328 62l-20 20" /><T x={318} y={46}>Lámpara</T>
        <path className="cu-blanco" d="M12 150H318V87" /><T x={12} y={142} a="start">Neutro</T><T x={98} y={26}>Suiche 1</T><T x={222} y={26}>Suiche 2</T><T x={80} y={92} c="cu-s">Común</T><T x={246} y={92} c="cu-s">Común</T>
      </>
    )
  },
  trifasica: {
    alto: 160, dice: 'A la izquierda, toda la carga en la fase A. A la derecha, la misma carga repartida en las tres.',
    dibuja: () => (
      <>
        <path d="M24 122H164M196 122H336" />
        {[[40, 90], [84, 0], [128, 0], [212, 30], [256, 30], [300, 30]].map(([x, h], i) => <g key={x}>{h > 0 && <rect x={x} y={122 - h} width={24} height={h} rx={2} className={i ? 'cu-bueno' : 'cu-malo'} />}<T x={x + 12} y={138} c="cu-s">{'ABC'[i % 3]}</T></g>)}
        <path className="cu-guia" d="M24 32H164M196 92H336" /><T x={114} y={28} c="cu-s">Con esto se escoge</T><T x={266} y={84} c="cu-s">Con esto se escoge</T><T x={94} y={156}>Todo en la A</T><T x={266} y={156}>Repartido</T>
      </>
    )
  },
  subestacion: {
    alto: 170, dice: 'De la red de 13,2 kilovoltios salen el descargador a tierra y el cortacircuitos. Siguen el transformador, el interruptor y el tablero.',
    dibuja: (v) => (
      <>
        <path className="cu-a" d="M12 20v64M12 60H98" /><T x={18} y={16} a="start">13,2 kV</T>
        <path d="M58 60v18" /><rect x={51} y={78} width={14} height={24} /><path d="M58 84v12M55 92l3 4l3 -4" /><path className="cu-verde" d="M58 102v12" /><Tierra x={58} y={126} /><T x={58} y={156}>Descargador</T>
        <circle cx={101} cy={60} r={3} className="cu-llena" /><path className="cu-a" d="M103 58L128 42" /><circle cx={132} cy={60} r={3} className="cu-llena" /><T x={116} y={32}>Cortacircuitos</T>
        <path className="cu-a" d="M135 60H165" /><Trafo x={186} y={60} /><T x={186} y={96} c="cu-f">{v[0]}</T><path className="cu-verde" d="M186 104v10" /><Tierra x={186} y={126} /><T x={186} y={156}>Neutro y carcasa</T>
        <path className="cu-a" d="M207 60H240" /><circle cx={243} cy={60} r={3} className="cu-llena" /><path className="cu-a" d="M245 58L270 42" /><circle cx={274} cy={60} r={3} className="cu-llena" /><T x={258} y={32}>Interruptor</T><path className="cu-a" d="M277 60H304" /><Caja x={304} y={40} w={32} h={42} n="Tablero" />
      </>
    )
  },
  solar: {
    alto: 160, dice: 'Los paneles entregan corriente continua. Pasan por el seccionador y el inversor, que entrega alterna al tablero. El tablero también recibe la red, por el medidor.',
    dibuja: () => (
      <>
        {[12, 34, 56].map((x) => <g key={x}><rect x={x} y={34} width={18} height={34} className="cu-panel" /><path d={`M${x} 45h18M${x} 56h18M${x + 9} 34v34`} /></g>)}<T x={43} y={24}>Paneles</T>
        <path className="cu-a" d="M74 51H100" /><Caja x={100} y={35} w={40} h={32} n="Protección" /><path d="M108 51h6l12 -9M128 51h4" /><path className="cu-a" d="M140 51H176" /><T x={128} y={24} c="cu-s">Continua</T>
        <Caja x={176} y={31} w={46} h={40} n="Inversor" /><path d="M184 44h12M184 49h12M202 58q4 -8 8 0t8 0M178 69L220 33" /><path className="cu-a" d="M222 51H262" /><T x={242} y={24} c="cu-s">Alterna</T>
        <Caja x={262} y={24} w={38} h={106} n="Tablero" />{[51, 70, 89, 114].map((y) => <path key={y} d={`M270 ${y}h22`} className={y === 51 || y === 114 ? 'cu-a' : undefined} />)}
        <path className="cu-a" d="M262 114H176" /><circle cx={160} cy={114} r={16} /><path d="M160 114l7 -8" /><T x={160} y={146}>Medidor</T><path className="cu-a" d="M144 114H70" /><Trafo x={49} y={114} /><T x={49} y={146}>Red</T>
      </>
    )
  }
};

export function Figura({ id, pie, valores = [] }: { id: FiguraId; pie: string; valores?: readonly string[] }) {
  const d = DIBUJO[id];
  return <figure className="cu-figura"><svg viewBox={`0 0 360 ${d.alto}`} role="img" aria-label={d.dice}>{d.dibuja(valores)}</svg><figcaption>{pie}</figcaption></figure>;
}
