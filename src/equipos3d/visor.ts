import {
  Box3, CanvasTexture, DirectionalLight, Group, HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Scene, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer, type Material, type Object3D
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { montar, type Armado } from './montar';
import type { EstadoMontaje, Montaje, Punto } from './tipos';

/** Muestra un montaje en un canvas: se gira, se acerca, resalta los cables de un paso y enseña por dónde pasa la corriente.
 * Solo dibuja cuando algo cambia, para no gastar la batería. */

export interface Visor {
  /** Los cables y empalmes de un paso; sin lista, todo. */
  resaltar: (ids?: readonly string[]) => void;
  /** Con estado, el montaje funciona; con null, vuelve a estar quieto y a la vista. */
  funcionar: (e: EstadoMontaje | null) => void;
  /** En grande se puede mover hacia cualquier lado; en la página, arrastrar hacia arriba o abajo sigue moviendo la página. */
  libre: (si: boolean) => void;
  reencuadrar: () => void;
  cerrar: () => void;
}

const PUNTOS_POR_CM = 0.12, VELOCIDAD = 14;
const DE_FRENTE: Punto = [0.24, 0.12, 1];

/** Un letrero que siempre mira al frente y no lo tapa nada. */
function letrero(texto: string, circulo: boolean): Sprite {
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  const letra = `600 ${circulo ? 46 : 38}px "Inter Variable", system-ui, sans-serif`;
  x.font = letra;
  c.width = circulo ? 76 : Math.ceil(x.measureText(texto).width) + 40;
  c.height = circulo ? 76 : 62;
  x.fillStyle = circulo ? '#FFB020' : 'rgba(14, 17, 22, .82)';
  x.beginPath();
  x.roundRect(0, 0, c.width, c.height, circulo ? 38 : 14);
  x.fill();
  x.font = letra;
  x.fillStyle = circulo ? '#161B22' : '#FFFFFF';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(texto, c.width / 2, c.height / 2 + 3);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  const s = new Sprite(new SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
  s.userData.medida = [c.width, c.height];
  s.renderOrder = circulo ? 11 : 10;
  return s;
}

function soltar(o: Object3D) {
  o.traverse((x) => {
    const m = x as Mesh;
    m.geometry?.dispose();
    for (const y of ([] as Material[]).concat(m.material ?? [])) { (y as SpriteMaterial).map?.dispose(); y.dispose(); }
  });
}

/** Falla si el equipo no tiene WebGL: quien llama muestra el esquema plano. `alPerder`: el sistema quitó la tarjeta gráfica. */
export function crearVisor(canvas: HTMLCanvasElement, m: Montaje, alPerder: () => void): Visor {
  const desde = m.desde ?? DE_FRENTE;
  const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const pintor = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  pintor.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  pintor.shadowMap.enabled = true;
  const escena = new Scene();
  const ambiente = new PMREMGenerator(pintor);
  const cuarto = new RoomEnvironment();
  escena.environment = ambiente.fromScene(cuarto, 0.04).texture;
  cuarto.dispose();
  const cielo = new HemisphereLight('#FFFFFF', '#8A93A0', 0.7);
  const sol = new DirectionalLight('#FFFFFF', 2);
  sol.position.set(-60, 90, 130);
  sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024);
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.4;
  Object.assign(sol.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 20, far: 320 });
  escena.add(cielo, sol);

  const armado: Armado = montar(m);
  escena.add(armado.grupo);
  if (!m.sinPared) {
    const pared = new Mesh(new PlaneGeometry(600, 600), new MeshStandardMaterial({ color: '#7F8B98', roughness: 0.95 }));
    pared.receiveShadow = true;
    escena.add(pared);
  }
  // Lo que debe caber en la pantalla. Lo apagado, como el halo de un bombillo, no cuenta; los letreros sí.
  const todo = new Box3();
  armado.grupo.traverseVisible((o) => { if ((o as Mesh).isMesh) todo.expandByObject(o); });
  const letreros = new Group(), numeros = new Map<string, Sprite>();
  for (const p of m.piezas) {
    const donde = armado.modelos.get(p.id)!.grupo;
    if (p.rotulo) { const s = letrero(p.rotulo.texto, false); s.position.set(...p.rotulo.en).applyMatrix4(donde.matrixWorld); letreros.add(s); todo.expandByPoint(s.position.clone().add(new Vector3(0, 3, 0))); }
    if (p.numero) { const s = letrero(String(p.numero), true); s.position.copy(donde.position).add(new Vector3(0, 0, 3)); letreros.add(s); numeros.set(p.id, s); }
  }
  for (const c of m.cables) if (c.rotulo) { const s = letrero(c.rotulo.texto, false); s.position.copy(armado.cables.get(c.id)!.curva.getPointAt(c.rotulo.a)).add(new Vector3(0, 0, 3)); letreros.add(s); }
  escena.add(letreros);

  // La corriente: puntos que recorren los cables. Son del color de la luz para no confundirlos con un conductor.
  const largos = [...armado.cables].map(([id, c]) => ({ id, curva: c.curva, largo: c.curva.getLength() }));
  const cupo = largos.reduce((s, c) => s + Math.ceil(c.largo * PUNTOS_POR_CM), 0);
  const puntos = new InstancedMesh(new SphereGeometry(1.05, 12, 8), new MeshBasicMaterial({ color: '#FFC933' }), cupo);
  puntos.count = 0;
  puntos.frustumCulled = false;
  escena.add(puntos);

  const camara = new PerspectiveCamera(30, 1, 5, 1200);
  const mando = new OrbitControls(camara, canvas);
  mando.enablePan = false;
  mando.enableDamping = !quieto;
  mando.minPolarAngle = 0.5;
  mando.maxPolarAngle = Math.PI - 0.7;
  mando.minAzimuthAngle = -1.2;
  mando.maxAzimuthAngle = 1.2;

  let resaltados: ReadonlySet<string> | null = null;
  let estado: EstadoMontaje | null = null;
  let vivo = true, visible = true, pedido = 0, antes = 0, recorrido = 0, trazo = 1;
  let viaje: { desde: Vector3; hasta: Vector3; d0: number; d1: number; t: number } | null = null;

  /** A qué distancia cabe una caja vista de frente. */
  const distancia = (c: Box3) => {
    const t = c.getSize(new Vector3()), alto = 2 * Math.tan(MathUtils.degToRad(camara.fov / 2));
    return Math.max(t.y / alto, t.x / alto / camara.aspect) * 1.06 + t.z;
  };
  const irA = (c: Box3, ya: boolean) => {
    const hasta = c.getCenter(new Vector3()), d1 = distancia(c);
    if (ya || quieto) {
      const dir = camara.position.clone().sub(mando.target);
      if (dir.lengthSq() < 1e-6) dir.set(...desde);
      mando.target.copy(hasta);
      camara.position.copy(hasta).addScaledVector(dir.normalize(), d1);
      viaje = null;
    } else viaje = { desde: mando.target.clone(), hasta, d0: camara.position.distanceTo(mando.target), d1, t: 0 };
    mando.minDistance = d1 * 0.25;
    mando.maxDistance = distancia(todo) * 1.6;
    pedir();
  };
  const cajaDe = (ids: ReadonlySet<string>) => {
    const c = new Box3();
    for (const id of ids) {
      const o = armado.cables.get(id)?.malla ?? armado.modelos.get(id)?.grupo;
      if (o) c.expandByObject(o);
    }
    // Se acerca poco: siempre se debe ver a qué aparato llega cada cable.
    if (c.isEmpty()) return todo;
    const centro = c.getCenter(new Vector3()).lerp(todo.getCenter(new Vector3()), 0.75);
    return new Box3().setFromCenterAndSize(centro, todo.getSize(new Vector3()).multiplyScalar(0.92));
  };

  const pedir = () => { if (vivo && !pedido) pedido = requestAnimationFrame(cuadro); };
  const matriz = new Matrix4(), lugar = new Vector3();
  function cuadro(ahora: number) {
    pedido = 0;
    if (!vivo) return;
    const dt = Math.min(0.05, antes ? (ahora - antes) / 1000 : 0.016);
    antes = ahora;
    let seguir = mando.update();
    if (viaje) {
      viaje.t = Math.min(1, viaje.t + dt / 0.55);
      const k = 1 - (1 - viaje.t) ** 3;
      const dir = camara.position.clone().sub(mando.target).normalize();
      mando.target.lerpVectors(viaje.desde, viaje.hasta, k);
      camara.position.copy(mando.target).addScaledVector(dir, MathUtils.lerp(viaje.d0, viaje.d1, k));
      if (viaje.t >= 1) viaje = null;
      seguir = true;
    }
    // Lo que no toca el paso se atenúa; lo que toca se tiende de una punta a la otra.
    if (trazo < 1) { trazo = quieto ? 1 : Math.min(1, trazo + dt / 0.9); seguir = true; }
    for (const [id, c] of armado.cables) {
      const mat = c.malla.material, meta = !resaltados || resaltados.has(id) ? 1 : 0.13;
      mat.opacity = quieto || Math.abs(meta - mat.opacity) < 0.02 ? meta : mat.opacity + (meta - mat.opacity) * Math.min(1, dt * 9);
      if (mat.opacity !== meta) seguir = true;
      if (mat.transparent !== mat.opacity < 1) { mat.transparent = mat.opacity < 1; mat.depthWrite = !mat.transparent; mat.needsUpdate = true; }
      c.malla.castShadow = !mat.transparent;
      c.malla.geometry.setDrawRange(0, resaltados?.has(id) ? Math.ceil(c.malla.geometry.index!.count / 72 * trazo) * 72 : Infinity);
    }
    for (const [id, s] of numeros) s.material.opacity = !resaltados || resaltados.has(id) ? 1 : 0.25;
    const noche = estado?.noche ? 1 : 0;
    const acercar = (v: number, meta: number) => { const n = quieto || Math.abs(meta - v) < 0.01 ? meta : v + (meta - v) * Math.min(1, dt * 5); if (n !== meta) seguir = true; return n; };
    sol.intensity = acercar(sol.intensity, noche ? 0.12 : 2);
    cielo.intensity = acercar(cielo.intensity, noche ? 0.12 : 0.7);
    escena.environmentIntensity = acercar(escena.environmentIntensity, noche ? 0.14 : 0.55);

    let n = 0;
    if (estado?.conCorriente.length) {
      if (!quieto) recorrido += dt * VELOCIDAD;
      const van = new Set(estado.conCorriente);
      for (const c of largos) {
        if (!van.has(c.id)) continue;
        const atras = estado.alReves?.includes(c.id);
        const cuantos = Math.max(1, Math.floor(c.largo * PUNTOS_POR_CM));
        for (let i = 0; i < cuantos; i++) {
          const t = ((i / cuantos) + recorrido / c.largo) % 1;
          c.curva.getPointAt(atras ? 1 - t : t, lugar);
          puntos.setMatrixAt(n++, matriz.makeTranslation(lugar));
        }
      }
      puntos.instanceMatrix.needsUpdate = true;
      if (!quieto) seguir = true;
    }
    puntos.count = n;
    for (const id of estado?.encendidas ?? []) { const g = armado.modelos.get(id)?.gira; if (g && !quieto) { g.rotation.x += dt * 9; seguir = true; } }

    // Los letreros miden siempre lo mismo en pantalla.
    const px = 2 * Math.tan(MathUtils.degToRad(camara.fov / 2)) / canvas.clientHeight;
    for (const s of letreros.children as Sprite[]) { const [w, h] = s.userData.medida as [number, number]; s.scale.set(w * px * 0.31, h * px * 0.31, 1); }
    pintor.render(escena, camara);
    if (seguir && visible) pedir(); else antes = 0;
  }

  let primera = true;
  const medir = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    pintor.setSize(w, h, false);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    if (primera) camara.position.copy(todo.getCenter(mando.target)).add(new Vector3(...desde));
    primera = false;
    irA(resaltados ? cajaDe(resaltados) : todo, true);
  };
  const tamano = new ResizeObserver(medir);
  tamano.observe(canvas);
  const mirada = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) pedir(); });
  mirada.observe(canvas);
  const tocar = () => { viaje = null; };
  mando.addEventListener('start', tocar);
  mando.addEventListener('change', pedir);
  const perdido = (e: Event) => { e.preventDefault(); alPerder(); };
  canvas.addEventListener('webglcontextlost', perdido);
  canvas.style.touchAction = 'pan-y';
  escena.environmentIntensity = 0.55;
  medir();

  return {
    resaltar: (ids) => {
      resaltados = ids?.length ? new Set(ids) : null;
      trazo = resaltados ? 0 : 1;
      irA(resaltados ? cajaDe(resaltados) : todo, false);
    },
    funcionar: (e) => {
      estado = e;
      for (const p of m.piezas) armado.modelos.get(p.id)!.poner?.({ encendida: !!e?.encendidas.includes(p.id), posicion: e?.posiciones?.[p.id] ?? (e ? undefined : 'abajo') });
      pedir();
    },
    libre: (si) => { canvas.style.touchAction = si ? 'none' : 'pan-y'; mando.enablePan = si; pedir(); },
    reencuadrar: () => {
      camara.position.copy(mando.target).add(new Vector3(...desde));
      irA(resaltados ? cajaDe(resaltados) : todo, true);
    },
    cerrar: () => {
      vivo = false;
      cancelAnimationFrame(pedido);
      tamano.disconnect();
      mirada.disconnect();
      mando.dispose();
      canvas.removeEventListener('webglcontextlost', perdido);
      soltar(escena);
      escena.environment?.dispose();
      ambiente.dispose();
      pintor.dispose();
    }
  };
}
