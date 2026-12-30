# CONTINUAR: estado de ElectrIA

**Lo que falta de cada fase, tarea por tarea, está en `FASES.md`.**

Actualizado: 30 dic 2026 · Rama: `comparar-modelos` (parte de `modelo-compartido`, PR 55, que parte de `curso`, PR 54, que parte de `guia-de-uso`, PR 53, que parte de `orden-cinco-pasos`, PR 52) · Base: LV Design Studio v2.559.0

**Lo siguiente es la Fase 7** (consolidación v1.0 e ingeniería avanzada para Colombia), pedida por Julián el 24 dic 2026. Está planeada en `FASES.md`. Van hechas la 7.2a, tubería compartida, con su ajuste a 90 °C, la 7.6a, respaldo completo, la 7.1c, criterio IEC, la 7.1b, enlaces plantados en Windows, la 7.4, guías de ducha y motor calculadas, la 7.5b, alumbrado con RETILAP, la 7.3c, análisis financiero solar, la 7.6b, lista de pre-inspección RETIE, la 7.7a, selector de operador de red, la 7.7b, búsqueda del RETIE, la 7.3a, barraje con inyección solar, la 7.5a, cargador de vehículo eléctrico, la 7.3b, batería en el unifilar y en la memoria, y la 7.2b, bandeja portacables.
El 25 dic pidió seguir de corrido con lo que no esperaba nada de él: ya está en `main`. Falta la 7.1a (APK de versión; la clave ya está). Lo que se encontró al planear la fase está abajo, en «Fase 7».

**Un solo modelo para todas las apps** (30 dic 2026, rama `modelo-compartido`): lo pidió Julián para no bajar el mismo modelo en ElectrIA y en Androffice. Con el permiso, el modelo queda en la carpeta `ModelosIA` del celular y el motor lo lee ahí, sin copiarlo; los que ya estaban se pasan con un botón. Antes de encender, ElectrIA les pide a las otras apps que suelten la memoria. Reglas y cómo sumar otra app: `docs/modelo-compartido.md`. Probado en el emulador («IA en Android»). Falta que lo pruebe en su celular.

**Qué modelo bajar** (30 dic 2026, rama `comparar-modelos`): Julián pidió medir varios en ElectrIA y en Androffice. Gana Gemma 4 E2B: acierta lo mismo que E4B dentro del error de la medición, con casi la mitad de la espera y 3 GB menos de memoria. ElectrIA lo sugiere ahora para 12 GB. Tabla y límites: `docs/ia-local.md`, «Quinto examen». Falta medir la velocidad en su celular.

**De Julián dependen, además:** la 5.2 (probar la IA en su celular), la 6.3 (publicar la página web, que ya está lista) y la 6.5 (sacar la versión 1.0). La 5.6 espera la NTC 4552.

**Todo está en `main`,** hasta el #50 (28 dic 2026), con la clave fija del APK (#46) y las guías solares comparadas con la norma. Lo que sigue sale de ahí, una rama y un PR por tarea.

**Datos solares (decisión del 23 dic 2026):** NSRDB GOES 4.0.0, del National Laboratory of the Rockies, en vez de PVGIS (seguía en
mantenimiento) y de NASA POWER (celdas de más de 50 km, muy gruesas para la cordillera). Celdas de unos 4 km, una hora por dato, año típico
(TMY) y años reales de 1998 a 2025, sin clave: `https://nrel-pds-nsrdb.s3.amazonaws.com/GOES/`.

**Tablas de la NTC 2050 revisadas** (23 dic 2026): 9, 310.15(B)(16), 310.15(B)(2)(a), 310.15(B)(3)(a), 240.6(A) y 250.122. Se
transcribieron otra vez desde la imagen de cada página del PDF de ICONTEC y un programa comparó los 620 datos: sin diferencias.

Repositorio: https://github.com/julianramc/ElectrIA (público, desde el 23 dic 2026). Falta compilar allá el APK e instalarlo en un celular.

## Estado de las pruebas

Windows 11, Node 24.18.0, npm 11.16.0, Python 3.14.6.

| Comando | Al clonar | Al cerrar la Fase 1 |
| --- | --- | --- |
| `npm ci` | Pasa; avisa de 10 vulnerabilidades (6 altas, 4 moderadas), sin revisar | Sin cambios |
| `npm run typecheck` | Pasa | Pasa |
| `npm run lint` | Falla | **Pasa** |
| `npm test` | 27 fallan, 8.300 pasan, 25 omitidas | **4 fallan (las de Windows), 8.576 pasan, 25 omitidas** |
| `npm run test:pdf` y `npm run test:electron` | Pasan (37 y 14) | Pasan (37 y 14) |
| Empaquetar para Windows | Sin medir | Pasa, medido en la 0.1: `release/win-unpacked/ElectrIA.exe` |

En Linux (Node 22.24, 4 núcleos, 23 dic 2026), sobre la 2.1 y antes de cambiar nada: **0 fallan, 8.627 pasan, 18 omitidas** en 5 minutos. Las 4 de
Windows pasan allí.

`npm test` se corre en cuatro partes a la vez, con un proceso cada una (`npx vitest run --maxWorkers=1 --shard=1/4` … `4/4`). Con
más procesos, 16 GB no alcanzan.

### Fallos conocidos

1. **Diferencias de Windows: resueltas en la 7.1b** (25 dic 2026). Eran 4 pruebas que fallaban siempre: dos por una falta de protección real y dos
   que esperaban una señal y una ruta de Linux. Desde ahí toda la suite corre también en Windows en cada PR (trabajo `windows` de `ci.yml`).
2. **Límite de 5 s, solo con el equipo cargado.** Cuáles y cuántas varía en cada corrida. Pasan al correr su archivo
   aparte. Vistas hasta ahora: `src/database/catalog.test.ts`, `src/components/SldExportDialog.test.tsx`,
   `src/headless/safeFiles.test.ts` ("a listing reads at most 1000 files"), `src/calc/loadAssessmentProgress.test.ts`,
   `src/theme/tokens.test.ts` y `src/model/cadViewPlan.test.ts`.

Ningún fallo apunta a un error en las fórmulas. Cualquier otro fallo, o uno por tiempo que no pase aparte, es nuevo y hay que investigarlo.

### Finales de línea (resuelto)

Git en Windows convertía los archivos a CRLF y eso rompía 21 pruebas y el lint. `.gitattributes` fija LF, salvo en
8 planos DXF y `LICENSE-APACHE`, que se conservan como vienen del proyecto original.

### Pendientes de Android

- **Firma.** Los APK de Actions se firman con una clave fija, para que uno nuevo se instale encima del anterior y conserve los proyectos (la pidió Julián el 24 dic 2026). La contraseña es el secreto `CLAVE_APK`, que
  puso él y solo él guarda; en `android/firma/` queda la clave cifrada y su huella. La hace una sola vez la acción «Clave del APK» (`scripts/clave-apk.sh crear`), que se niega a reemplazarla: **con otra clave, los
  celulares no podrían actualizar.** Quedó hecha el 27 dic 2026. Un APK que dice `clave-temporal` en el nombre salió sin ella. Quien tenga una versión de antes de la clave desinstala una última vez.
- **Barras del sistema.** Salen blancas sobre la app oscura; ajustarlas a la paleta `electria` (1.4).
- **Copia de seguridad.** `allowBackup` está activo: Android puede guardar los proyectos en la cuenta de Google.

### Pendiente de decisión

- **Versión.** Sigue en 2.559.0, la de LV Design Studio. Falta decidir desde qué número arranca ElectrIA.
- **Página web.** `pages.yml` ya no publica con cada cambio a `main`: solo a mano o después de una versión beta. Antes de activar GitHub Pages
  hay que cambiar sus capturas, video y textos, que son del proyecto original.
- **Versión de Python.** Los motores Python opcionales declaran probado de 3.9 a 3.12 y el PC tiene 3.14.

## Normas

- `NORMAS_DIR` existe y su carpeta es accesible: **260 PDF** y 3 `.txt`, sin subcarpetas.
- El plan contaba 244 PDF; después se agregaron las guías GM, los anexos y la CREG 174.
- `RA8-002.pdf` sigue sin renombrar al formato `NC-RA8-002...`; hace falta antes de ingerir las normas EPM.

## Mapa del proyecto

| Carpeta | Qué hay |
| --- | --- |
| `src/calc/` | Motor de cálculo en TypeScript, con pruebas al lado. `electrical.ts` y `network/` son el centro |
| `src/engines/` | Motor IEC propio y puentes a OpenDSS y pandapower |
| `src/model/` | Proyecto `.lvds` (JSON): guardar, migrar, validar, revisiones |
| `src/components/`, `src/theme/` | Interfaz React y tokens de estilo |
| `src/headless/` | Línea de comandos `lvds` y servidor MCP sobre los mismos cálculos |
| `src/exchange/`, `contracts/` | Importar y exportar, con sus esquemas |
| `electron/` | Escritorio: ventana, archivos, PDF, base en Excel y puente seguro con la interfaz |
| `engines/python/` | Ayudante opcional: OpenDSS y pandapower, JSON por stdin y stdout |
| `engines/cad-reader/` | Lector DWG/DXF en Rust, compilado a WebAssembly |
| `android/` | App Android (Capacitor): empaqueta la web de `dist/` |
| `tools/ingest/` | Lee los PDF de normas y arma la base local de búsqueda en `datos/` |
| `tests/`, `scripts/` | Pruebas de PDF, Electron y rendimiento; controles de CI |
| `.github/workflows/` | `ci.yml` (seguridad y pruebas), `android-apk.yml` (APK), `beta-release.yml` (instaladores), `pages.yml` (web) |

Para ubicar un módulo: `docs/architecture/00-index.md` y luego solo el documento de ese módulo.
Las reglas originales de LV Design Studio se leen con `git show upstream/main:AGENTS.md`.

## Fase 0: cimientos

- [x] **Arranque:** línea base, `AGENTS.md`, `CLAUDE.md`, `CONTINUAR.md`, `.gitignore` y `.gitattributes`.
- [x] **0.1** App renombrada a ElectrIA: nombre, ícono provisional, `co.electria.app`, instaladores, carpeta
  `ElectrIA Projects`, servidor MCP `electria`, avisos de actualización, README y páginas web.
  - Se conservan a propósito: la extensión `.lvds`, el comando `lvds`, los `$id` de `contracts/`, el formato de presets,
    el historial de novedades, los planos de muestra, los manuales en PDF, el video y las licencias.
  - Los Excel exportados con el nombre anterior siguen recuperando sus fórmulas (hay prueba).
  - Los enlaces dicen `julianramc/electria`; el repositorio se llama `ElectrIA`. GitHub abre los dos. Revisar la dirección de la web en la 6.3.
- [x] **0.2** App Android con Capacitor 9.2 (`android/`, `capacitor.config.json`) y workflow `android-apk.yml`, a mano y
  en cada PR. El APK compila en el PC y se probó en un emulador con Android 14 en modo avión: abre, carga y calcula el
  ejemplo, y conserva un proyecto guardado al cerrar la app.
  - Falta correr el workflow en GitHub e instalar en un celular real.
  - Compilar en el PC: `npm run android:sync` y luego, en `android/`, `./gradlew assembleDebug`.
- [x] **0.2b** Exportar y abrir archivos en Android. Un plugin propio (`ElectriaFilesPlugin.java`, usado por
  `src/util/phone.ts`) abre "Guardar como" y el diálogo de impresión del sistema; `FileChooser.java` deja elegir `.lvds`
  y otras extensiones que Android no conoce. Probado en el emulador: guardar, cancelar, 6 MB, reabrir el proyecto y PDF.
  - Los PDF en Android salen sin los marcadores ni el pie de página que agrega la app de escritorio, igual que en la web.
- [x] **0.3** Sistema de diseño en `src/ui/design/`: tokens `--ed-` (oscuro, claro y AMOLED), tres fuentes locales, y
  `TarjetaCalculo`, `ChipNorma`, `MedidorLimite`, `Sello` y `CampoNumero`. `src/calc/resultado.ts` define `Resultado<T>`.
  - Las pantallas heredadas siguen con `src/theme/tokens.css`, desde la 1.4 con los colores de ElectrIA (paleta `electria`).
  - `src/norms/tables/retie-3-5-a.json` trae los colores de conductores c.a.; una prueba la compara con el PDF si existe
    `NORMAS_DIR`. La 3.5.b (c.c.) está en `retie-3-5-b.json`, leída del texto de la resolución; falta compararla con el PDF en una prueba.
  - `PanelLateral` ya abre desde un chip; falta mostrar el artículo, que necesita la base de la 0.5.
- [x] **0.4** Página de estilo: `npm run dev` y abrir `http://localhost:5173/estilo` (en la web publicada, `?estilo`). Muestra
  todos los componentes en oscuro, claro y AMOLED, revisados a 390 px y 1440 px.
  - Movimiento: tiempos y curva en `tokens.css`, `useCambios` y `revelarDesde` en `movimiento.ts`. Nada se anima sin
    motivo, no se muestran valores intermedios y todo se apaga con "reducir movimiento".
  - La fluidez no se ha medido en un celular real.
- [x] **0.5** `tools/ingest`: `npm run normas:ingest` arma `datos/normas.sqlite` (10 s) y
  `npm run normas:buscar -- "puesta a tierra"` responde con numeral, título, página y extracto (`--json` para otros programas).
  - RETIE completo: 534 artículos de los 4 libros y los 5 anexos. Corta por el índice interno del PDF y se detiene, sin
    tocar la base anterior, si un título no coincide con lo impreso. Las pruebas comparan las páginas con la tabla de
    contenido de cada libro.
  - Al repetir la ingesta dice qué artículos son nuevos, cambiaron o se quitaron.
  - El RETIE repite el numeral 2.3.26.1.1 (páginas 77 y 79): se guardan los dos.
  - **Las tablas y fórmulas quedan como texto corrido, sin filas ni columnas.** No tomar valores de ahí: se pasan a mano
    a `src/norms/tables/` con su prueba. Las figuras no se extraen.
  - Falta el articulado de la resolución (vigencia y transición, 7 páginas): no está en los PDF de los libros, solo en
    `Resolucion-40284-23-06-2026-compilada.txt`.
- [x] **0.6** `scripts/check-normas.mjs` (`npm run check:normas`, en `npm test` y en la CI): falla si hay un PDF o una base
  SQLite en lo que git va a guardar o en el historial. Mira el contenido, no el nombre, y solo admite los 46 archivos de
  `security/pdf-permitidos.json`, por huella. No detecta texto de una norma copiado a mano en otro archivo.
  - Correrlo antes de cada `git push`: en GitHub la CI avisa cuando el archivo ya está publicado.

**La fase cierra cuando** el APK compila en Actions e instala en un Android real, `/estilo` está aprobada y buscar
"puesta a tierra" en la base del RETIE devuelve artículos con número y página. Falta solo lo del APK, aplazado.

## Fase 1: perfil Colombia

- [x] **1.1** `src/calc/co/perfil.ts`: 60 Hz, 120/240 V monofásico trifilar, 120/208 V y 277/480 V trifásicos, 13,2 y 44 kV.
  Una prueba lo compara con el RETIE (Libro 3, Título 9, página 30). Lo usa el selector de perfil (1.3).
  - El motor heredado solo conocía redes trifásicas: se adaptó en la 1.2b.
- [x] **1.2** `src/norms/tables/ntc-2050-conductores.json`: 30 calibres, de 18 AWG a 2.000 kcmil, con la resistencia en
  continua (tabla 8) y la R y X en alterna a 60 Hz (tabla 9, 21 calibres). `src/calc/co/conductores.ts` da R y X corregidas
  por temperatura. El motor la usa con el perfil Colombia (1.3).
  - **Tabla 8 confirmada** por Julián el 22 dic 2026: envió la tabla completa, con diámetros y áreas, y los 216 valores
    guardados coinciden. La 9 se
    confirmó después contra la imagen de la página del PDF (ver arriba).
  - La tabla 9 trae 3,03 mm² en 12 AWG, una errata (son 3,31): la sección sale de la tabla 8.
  - En 10 AWG de cobre la tabla 9 redondea a 3,9 Ω/km, menos que en continua (4,07). El resultado lo advierte.
  - `src/norms/tables/ntc-2050-210-24.json` (página 64, valores enviados por Julián y comparados con el PDF) y
    `src/calc/co/ramal.ts`: calibre mínimo, carga y tomacorriente de ramales de 15 a 50 A, en cobre. Para la 1.6.
- [x] **1.2b** Motor para uso residencial (tarea agregada al plan). `supplySystem: '1f3h'` en el proyecto = monofásico
  trifilar 120/240 V; ausente = trifásico, sin cambios. Las reglas están en `src/calc/sistema.ts`.
  - Un circuito de 2 conductores en fase R o Y va a 120 V; con fase RYB, o de 3 conductores, a 240 V. La fase B no existe.
  - Adaptado: corriente, selección de conductor, caída (con el neutro del alimentador), balance, corriente de neutro.
  - **Sin adaptar (`SIN_ADAPTAR`):** arranque de motores, flujo desbalanceado, plantas,
    por unidad, factor de potencia y OpenDSS. La lista de pendientes del proyecto lo avisa.
  - El cortocircuito y el lazo de tierra se calculan desde la 3.2, si el proyecto dice qué transformador lo alimenta.
- [x] **1.3** Selector de perfil en los ajustes del proyecto (`src/components/PerfilNormas.tsx`): Colombia o IEC y, en Colombia,
  120/240, 120/208 o 277/480 V con los colores del RETIE. Desde la 1.4 se elige también
  al crear el proyecto.
  - `perfil: 'co'` en el proyecto; ausente = IEC, sin cambios. `src/model/perfil.ts` guarda los ajustes del otro perfil y los
    devuelve al regresar. Una prueba hace ida y vuelta con 9 proyectos y compara todos los circuitos.
  - `src/calc/perfilActivo.ts` es el perfil del proyecto abierto, un estado global como el de `setProjectCables`. Todo código
    que abra un proyecto debe llamar a `setPerfil`.
  - Conductores (`src/calc/co/cables.ts`): 21 calibres, 14 AWG a 1.000 kcmil, con la mayor R y X entre los tres tipos de tubería.
  - Ampacidad (`src/calc/co/ampacidad.ts`): columna del aislamiento corregida (desde la fase 7; antes, siempre la de 75 °C), con tope en los terminales (110.14(C)): 60 °C hasta
    1 AWG y 75 °C desde 1/0. Eso ya cumple 240.4(D). La protección no puede pasar de la ampacidad: no se usa la
    holgura de 240.4(B).
  - Las corridas en paralelo se cuentan en la misma canalización. Si cada una va en su tubo, el calibre sale sobrado:
    falta un dato para indicarlo.
  - Tierra de equipos por la protección (250.122). No aplica el aumento por caída de tensión de 250.122(B).
  - Un circuito en mm² fijado a mano se conserva, se calcula con datos IEC y sale un aviso en la lista de pendientes.
  - En 120/240 V, flujo de carga, coordinación, factor de potencia y solar muestran un aviso en vez del estudio.
- [x] **1.4** Crear proyecto, tableros, circuitos, unifilar, selección y caída de tensión en español, con los colores, la letra y
  las transiciones de ElectrIA. Revisado en 390 y 1440 px, oscuro y claro.
  - **Cómo funciona:** el código conserva el texto en inglés como clave, envuelto en `tr()`, y `src/idioma/es.json` lo traduce. Con
    valores: tr`Board ${id}`, clave "Board {0}". Solo `main.tsx` activa el español: las pruebas, la línea de comandos y el
    servidor MCP siguen en inglés. Lo que no está en `es.json` sale en inglés. Un texto nuevo de la app va con `tr`.
  - **Cuidado:** nunca comparar contra un texto que pasa por `tr` (`x === 'Result'` falla en español) ni envolver datos
    guardados, como tipos de cable o estados de hojas.
  - Los proyectos nuevos nacen en Colombia, 120/240 V, 60 Hz, alimentados desde la red de baja tensión (con 277/480 V, desde un
    transformador). Se puede elegir IEC. Los proyectos existentes no cambian. El estudio rápido sigue en IEC.
  - Corregido: en 120/240 V los interruptores entre fases salían rotulados "TP" y ahora salen "2P".
  - Paleta `electria` en `src/theme/tokens.css`; letra y movimiento en `src/ui/design/heredado.css`. No afectan lo que se exporta.
  - Los plurales con "(s)" se resuelven solos: clave `{0} sheet{1}`, traducción `{0} hoja(s){1}` (`plural()` en `src/idioma/index.ts`).
  - **Colombia en pantalla y planos:** fases A, B y C; conductores con el color del RETIE en el unifilar (rayas sobre el
    alimentador, y en la leyenda); cuadro de cargas propio; polos 1P, 2P y 3P; "1φ 3H" en la hoja de un tablero 120/240 V.
  - El RETIE no dice qué par de colores va en 120/240 V: se usó negro y rojo, con una nota. Julián confirmó el par el 23 dic 2026; la nota sigue, porque depende de la red.
  - En 120/240 V ya no sale ningún cortocircuito calculado con fórmulas trifásicas: sin los datos del transformador dice "sin dato".
  - **Cantidades en Colombia:** moneda COP y conductores en tubería, sin cable armado ni prensaestopas. Los precios de muestra heredados
    son dírhams y no se usan: los ítems salen "falta el precio" hasta cargar una lista o pedir los de referencia (3.6). No se mide la tubería: va con la 2.7.
  - En el celular el unifilar tiene su propia distribución: barras compactas y el dibujo ajustado al ancho.
  - El asistente entiende en español (`src/assistant/espanol.ts`) crear, mover, copiar, renombrar y eliminar tableros; agregar y
    eliminar circuitos; los datos del proyecto; y preguntas como qué no cumple o la demanda. No cambia calibres, interruptores ni
    cargas: eso se hace en el cuadro o el unifilar.
  - **Sigue en inglés a propósito:** los encabezados de los Excel de la base de datos (la app los lee por ese nombre), el formulario de
    la DEWA y otros formatos propios del programa original, los dibujos DXF del diseñador de rótulos, las siglas MCB, MCCB, ACB y RCD, y
    los mensajes de la línea de comandos. "Novedades" muestra las de ElectrIA (`src/model/novedades.ts`) y no el historial original.
  - Los tipos de tablero se guardan como MDB, SMDB o DB y se muestran como General, Subtablero o Distribución (`src/idioma/tipoTablero.ts`).
- [x] **1.5** Herramientas de bolsillo en Cálculos rápidos: ley de Ohm, potencia monofásica y trifásica, factor de potencia y AWG a mm², cada una
  como Tarjeta de cálculo (`src/components/HerramientasBolsillo.tsx`).
- [x] **1.6** Vivienda de ejemplo a 120/240 V con 8 circuitos: `ejemplos/vivienda-120-240.lvds`, generada por `src/data/viviendaEjemplo.ts`.
  Es la que abre "Ver el ejemplo". Las pruebas comparan sus cargas con sumas hechas a mano.

**La fase cierra cuando** el ejemplo se arma completo en español, el unifilar muestra los colores del RETIE y las pruebas IEC siguen
pasando. Cumplido.

## Guías de instalación

Pedidas por Julián el 23 dic 2026 (tareas G.1 a G.7 de `FASES.md`). Van en paralelo y no bloquean las fases. No son de un proyecto: la pantalla (`src/components/GuiasInstalacion.tsx`) se abre desde el inicio.

- [x] **G.1** Luz exterior con fotocelda.
  - **Contenido:** `src/guias/`, una guía por archivo. `armar(elegido)` devuelve materiales, pasos y esquema según lo que la persona tiene. Se escribe directo en español, sin `tr()`.
  - **Esquema:** datos (aparatos, hilos y empalmes numerados) que dibuja `Esquema`, en `src/ui/design/`. Cada paso resalta sus hilos.
  - **Colores:** negro a la fase, blanco al neutro y rojo a la lámpara (instructivos Truper 47228 y 47229, e Intermatic K121). Con dos fases el blanco va a la segunda, y la guía lo advierte.
  - **Sensor integrado** (24 dic 2026, por la luminaria de calle de la finca de Julián): café a la fase y azul al neutro, según los instructivos Truper 45862 y 29937, y Macroled Lumax. La Enerlux de la foto no
    tiene ficha publicada, así que la guía manda a la etiqueta.
  - **Luminaria en 3D:** en los tres casos es de alumbrado público (`luminariaVial`), con brazo, carcasa que se angosta y placa de LED, sin marca. Julián vio un reflector en su celular y no se parecía a
    la suya. Se mira un poco desde abajo (`desde`, en el montaje) para que se vea la placa. El reflector (`luminaria`) queda en la biblioteca.
  - **Clase del plano:** `ed-cableado`. Se llamaba `ed-esquema`, igual que el esquema de puesta a tierra de la 3.3, y sus reglas le adelgazaban los cables.
  - **Avance:** lo marcado y lo elegido se guardan en el equipo (`electria.guia.<id>`), no en el proyecto.
  - **Límite:** es para la luz de una casa o finca. No sirve para redes de alumbrado público (RETIE, Libro 3, 3.14.3), que además piden el RETILAP; no se pudo abrir el Libro 3 de 2026.
  - **Pendiente:** probarla en un trabajo real.
- [x] **G.2** El esquema en 3D (`src/equipos3d/`, con three.js 0.188, MIT, empaquetado: la app no usa internet).
  - **Piezas:** cada equipo es una función que devuelve su modelo y sus bornes, en centímetros. Se registran en `PIEZAS` (`index.ts`). Los tamaños son los usuales, no los de una marca.
  - **Montaje:** datos, no dibujo: piezas con su sitio y cables de `pieza.borne` a `pieza.borne`. `montar()` falla si un borne no existe. Es el formato para que la IA arme proyectos (G.5).
  - **Visor** (`visor.ts`, `src/components/Visor3D.tsx`): dibuja solo cuando algo cambia. Los puntos muestran el camino de la corriente, no su sentido: es alterna. Los cables van más gruesos que en la realidad.
  - **Igual al plano:** los cables del 3D se llaman como los hilos del esquema, y una prueba compara nombres, colores y números.
  - **Si no hay WebGL** o el sistema quita la tarjeta gráfica, queda el esquema plano y la guía lo dice.
  - **Pendiente:** verlo en un celular real. Aquí se probó con la gráfica simulada de Chromium.
- [x] **G.3** Toma de 120 V y luz con suiche conmutable (`src/guias/toma.ts`, `src/guias/suiche.ts`).
  - **Toma:** dorado la fase, plateado el neutro y verde la tierra (instructivo Leviton 5320). Cerca del agua va GFCI, por los bornes LINE (Leviton GFTA1; RETIE, Libro 3, 3.28.1). Con seis cables en la caja, los empalmes llevan puente.
  - **Conmutable:** la fase entra por el común del primero, la lámpara sale del común del segundo y los viajeros van en los dorados (Leviton 5603). El neutro no pasa por los suiches (RETIE, Libro 3, 3.17.20).
  - **Piezas nuevas** (`src/equipos3d/pared.ts`): `toma`, `suiche` y `marca`, un punto numerado sin empalme. El `tablero` ya deja escoger el orden de sus barrajes y si los cables salen por arriba o por abajo.
  - **`notaEsquema`:** cada guía dice qué son sus números, porque no siempre son empalmes.
- [x] **G.4** Ducha eléctrica y motor (`src/guias/ducha.ts`, `src/guias/motor.ts`).
  - **Ducha:** circuito exclusivo, conector a prueba de agua y breaker fuera del alcance (RETIE, Libro 3, 3.17.15). Si la resistencia no es blindada, breaker diferencial. En uno de un polo, el neutro de la ducha va al breaker y no al barraje (Square D HOM115GFI).
  - **Motor trifásico:** triángulo une U1-W2, V1-U2 y W1-V2; estrella, W2-U2-V2 (Siemens 1LG0). Solo motores de seis bornes: los de 9 y 12 cables, comunes en 220/440 V, no están y la guía lo dice.
  - **Motor de 120 V:** la fase pasa por los tres polos del guardamotor en serie (guía técnica de Siemens y FA240644 de Schneider).
  - **Lo que no calcula:** el breaker y el calibre del motor. La guía pide que los calcule un electricista con la corriente de la placa. Más adelante los puede dar el motor de cálculo.
  - **`aviso`:** texto que sale antes que todo en una guía que no es para una primera vez.
  - **Piezas nuevas** (`src/equipos3d/maquinas.ts`): `ducha`, `guardamotor` y `motor`; y `muro` en `pared.ts`. El breaker ya puede ser diferencial.
- [x] **G.6** Sistemas solares (`src/guias/solarRed.ts`, `solarAislado.ts`, `solarHibrido.ts`).
  - **Orden de conexión:** tierras, continua sin voltaje, alterna, batería y, de últimos, los paneles: son la fuente que no se puede apagar (Growatt MIN TL-X; Victron SmartSolar). La prueba que pedía
    la fase de última ahora deja después de ella solo la batería y los paneles.
  - **Conectado a la red:** el inversor va entre las dos fases, sin neutro. El ejemplo de 5 kW usa `calibreCircuito`: 20,8 A, 30 A y 10 AWG a 240 V.
  - **Aislado:** neutro y tierra se unen una vez, en el tablero, porque la salida del inversor no tiene referencia (Victron Phoenix). El botón TEST de un GFCI no comprueba ese puente; un probador externo sí.
  - **Híbrido:** dos clases, el que entrega a la red (Deye SG05LP2, 120/240 V) y el que solo la usa (Growatt SPF). La red y la casa van en bornes distintos y en tableros distintos.
  - **Lo común** está en `solarComun.ts` (riesgo de continua, techo, conectores, rótulos) y `solar3d.ts` (techo con la cadena de paneles).
  - **Con el proyecto:** `src/calc/fv/instalacion.ts` arma la lista de números desde `disenoFv`, sin calcular nada; el botón «Cómo se instala» de la página Solar abre la guía que corresponde.
  - **Colores:** rojo el positivo y negro el negativo (RETIE, Tabla 3.5.b, inversor sin transformador). En el 3D el puente entre paneles es negro, como los cables de fábrica.
  - **Permiso (`PERMISO_RED`):** CREG 174 y lo que pide el instructivo de EPM para autogeneradores, leído el 24 dic 2026. Cambia seguido: revisarlo antes de cada versión.
  - **Comparadas con la NTC 2050** (27 dic 2026, extracto que Julián dejó en su Drive: 480, 690, 705, 706 y 710, este último sin su final). Los números ya estaban bien. Se agregó lo que los resúmenes no traían:
    apagado rápido con sus voltajes y su interruptor afuera (690.12), arco desde 80 V y falla a tierra (690.11, 690.41(B)), tope de 600 V en casas (690.7), fusibles de cadena (690.9), tierra por el
    mismo tubo (690.43(C)), rótulos (690.13(B), 690.31(G), 690.56), 100 % del barraje cuando los breakers no van en extremos contrarios (705.12(B)) y el tablero 120/240 V alimentado con 120 V (710.15(C)).
    El 706 no aplica a estas guías: empieza en 60 V de continua y las baterías son de 24 y 48 V. El extracto no trae los artículos 200, 240 y 250.
  - **Piezas nuevas** (`src/equipos3d/solar.ts`): `panel`, `techo`, `seccionador`, `cajaContinua`, `cajaBateria`, `corteBateria`, `inversor`, `regulador`, `bateria`, `medidor` y `varilla`.
    El inversor y el regulador reciben sus bornes en una lista. `EstadoMontaje.alReves` marca los cables por los que ahora la corriente va al contrario, como una batería que se carga.
- [x] **G.7** Microinversores y bombeo solar (`src/guias/solarMicro.ts`, `solarBombeo.ts`).
  - **Microinversores:** cable troncal con la corriente cortada y los paneles de últimos (Enphase IQ8; Hoymiles HMS). `microsPorRamal` da los que caben con el 125 % y coincide con los máximos de Enphase.
    El troncal se dibuja naranja para distinguirlo; la guía aclara que el de verdad suele ser negro.
  - **Bombeo:** directo, sin baterías (Lorentz PS2). Nada corta entre el controlador y la bomba; la sonda del pozo no se reemplaza por su puente. `ejemploBombeo` usa 45 % del panel al agua y 75 % del
    sistema solar: son supuestos del ejemplo, y la guía manda a la curva del fabricante.
  - **Piezas nuevas:** `microinversor`, `cajaTroncal`, `pozo`, `tanque` y `tubo`, que sirve también para canalizar cables.

## Orden de cinco pasos

Pedido por Julián el 28 dic 2026 (`FASES.md`, sección O). En español y con un proyecto de Colombia la app ya no muestra la cinta: hay cinco lugares y un camino de cinco pasos.

- `src/orden/mapa.ts` dice dónde queda cada pantalla, y de ahí salen la barra, el camino, las pestañas, «Más herramientas» y las rutas que dice la IA. **Una pantalla nueva se agrega ahí**, o
  falla `mapa.test.ts`.
- `src/orden/`: `circuitos.ts` (la tabla de Cargas y agregar un circuito), `crear.ts` (proyecto nuevo), `pendientes.ts` (una sola lista de lo que falta, para el camino, Revisar y Entregar) y
  `recuerdo.ts` (en qué paso iba cada proyecto). Las cuentas siguen en `src/calc/`.
- `src/components/orden/`: las pantallas. En `App.tsx`, `conOrden` es que la app está en el orden nuevo y `enPasos` que además el proyecto abierto es de Colombia.
- La cinta sigue entera: en los proyectos IEC, en Ajustes, Apariencia, y por partes dentro de los pasos (Planos CAD, media tensión, y el botón «Herramientas» del unifilar).
- `src/aprender/`: la guía de uso. `practica.ts` es el motor de una práctica (tareas con una función que mira el proyecto y dice si ya está hecha), `primeraCasa.ts` la guía y `comoSeHace.ts` las
  ayudas cortas. `src/components/aprender/Tira.tsx` la muestra y señala qué tocar por el nombre del botón: **si cambia el nombre de un botón, cambia la guía**; lo cuida `src/AppPrimeraCasa.test.tsx`.
- `src/aprender/curso/`: las lecciones. `modulo1.ts` y `modulo2.ts` traen los textos y las prácticas, y piden sus números al motor; `casa.ts` arma los proyectos de práctica.
  `src/components/aprender/Leccion.tsx` las muestra y `Figuras.tsx` las dibuja. En `App.tsx`, `practica.previo` es lo que estaba abierto y se vuelve a poner al salir, y un proyecto de práctica no
  pregunta si guardarlo. `src/AppCurso.test.tsx` termina todas las prácticas en la app real: una lección nueva necesita ahí la suya.
- Las pruebas viejas corren en inglés, donde siempre está la cinta. Las del orden nuevo empiezan por `import './idioma/activar'`: ver `src/AppPasos.test.tsx`.

## Fase 2: solar y conductores

- [x] **2.1** `src/calc/fv/`, portado de pvlib 0.16.2 (en `..\referencias\pvlib-python`; licencia en `THIRD_PARTY.md`): posición solar SPA, irradiancia en
  plano inclinado (Perez 1990), reflexión del vidrio, temperatura de celda (Sandia) y potencia DC y AC de PVWatts. `instanteFv` da el resultado
  con pasos, avisos y referencias. Todavía no lo usa ninguna pantalla.
  - Con el año típico completo de Medellín y 5 kWp, la energía AC coincide con pvlib en más de 10 cifras, en dos orientaciones. El plan
    pedía menos de 3 %. Las pruebas del repositorio usan 288 de esas horas; `tools/solar/referencia_pvlib.py` las vuelve a generar.
  - Coincidir con pvlib prueba el cálculo, no la exactitud frente a una planta real: esa depende de los datos y de las pérdidas supuestas.
  - **La hora importa:** la NSRDB da valores instantáneos a mitad de hora (:30, en UTC). El sol se calcula en ese minuto.
  - **Viento:** Sandia lo pide a 10 m y la NSRDB lo da a 2 m (dicho en el archivo). Usarlo sin corregir calienta de más la celda y baja la
    energía. Corregirlo en la 2.3, con una fuente para el perfil de viento.
- [x] **2.2** Datos por ubicación. La tarjeta "Radiación del sitio", en la página Solar, guarda un año horario dentro del proyecto (`Project.radiacion`).
  - **Cómo llegan a la app:** el año típico de las 32 capitales va empaquetado en `src/data/radiacion/` y se carga solo el de la ciudad elegida. Para otro
    sitio se importa el CSV del NSRDB Viewer o el JSON de `tools/solar/nsrdb.py` (`src/calc/fv/importarSolar.ts`). Nada se baja de internet: la app
    lo tiene bloqueado.
  - **Medido:** 105 KB por ciudad en el proyecto. En la app las series van comprimidas y las 32 ciudades suman 1,4 MB; sin comprimir eran 3,4 MB y el instalador de Linux pasaba el límite de 20 MB de `scripts/check-package.mjs`. Abrir un año toma milisegundos.
  - **Formato** (`src/calc/fv/datosSolares.ts`): dos letras por dato, sin perder ninguna cifra. Con los datos van fuente, versión, celda, coordenadas, altitud, tipo de año,
    hora UTC y altura de medida.
  - **Al importar:** un hueco de hasta 3 horas se interpola y queda avisado; uno mayor, o más del 5 % del año, se rechaza. De 0 a −4 W/m² es ruido y pasa a cero.
    Si la radiación cae con el sol oculto, la zona horaria está mal y el archivo se rechaza. Probado con dos archivos reales de la NSRDB (2017 y 2023, de las pruebas de pvlib).
  - **La celda importa.** Celdas vecinas difieren varios puntos: en Medellín, la de 6,25° N, 75,54° O (la de la 2.1) da 1.837 y la de al lado, 75,58° O, 1.940. En
    Barranquilla el centro da 2.109 y la celda del oeste 2.209, la cifra que se había anotado antes.
  - Probado con la app construida y la red cortada: el proyecto guardado abre, muestra 1.837 kWh/m² y deja cambiar de ciudad.
  - **Corregido de paso:** un proyecto de Colombia guardado no abría desde la lista con la app recién iniciada ("Sin datos de cable para 26,67 mm²"). Se calculaba
    con las tablas IEC del proyecto anterior. `loadIntoApp` ya pone el perfil antes de calcular; lo cuida `src/AppAbrirColombia.test.tsx`.
  - `tools/solar/ciudades.py` vuelve a generar los archivos de las capitales. `tools/solar/nsrdb.py` lee cualquier punto, año típico o real.
- [x] **2.3** Simulación de un año. `simularAnio` (`src/calc/fv/anio.ts`) recorre el año de datos del proyecto; `disenoFv` (`src/calc/fv/proyecto.ts`) arma el sistema del
  proyecto y es lo que usan la página, el reporte, el resumen y las cantidades, para que todos digan lo mismo.
  - **Resultado:** 5 kWp en Medellín, 10° al sur, sobre el techo: 6.613 kWh al año. Coincide con pvlib en más de 8 cifras en el año y en cada mes, en dos orientaciones.
    `tools/solar/referencia_anual.py` genera los valores esperados. `src/components/studies/SolarStudy.test.tsx` lo comprueba desde la pantalla (criterio: 3 %).
  - **Viento:** pasa de 2 a 10 m con la ley de potencia y exponente 0,219 (Menicucci y Hall, 1985, SAND84-2530; `windspeed_powerlaw` de pvlib). Efecto medido: 0,08 % en
    Medellín y hasta 0,74 % en San Andrés. Ese exponente es para terreno abierto; en ciudad cambia, pero el efecto es de ese mismo tamaño.
  - **Pérdidas:** las nueve de PVWatts versión 5 (NREL/TP-6A20-62641, tabla 6), 14,1 % en total, sin la de nieve. Son supuestos generales y se cambian una por una.
  - **Colombia sin valores inventados:** no hay tarifa ni factor de emisión de partida. Las temperaturas salen de los datos del sitio. Sin ciudad elegida no se dimensiona por energía.
  - **120/240 V:** el inversor monofásico va entre las dos fases, a 240 V: 5 kW son 20,8 A e interruptor de 30 A. Uno trifásico se rechaza. Se puede elegir una sola fase (120 V).
  - **Interruptor del inversor:** el unifilar usaba la regla general, I ÷ 0,85, y ponía 25 A. En Colombia usa el 125 % de la NTC 2050, 705.60(B): 30 A y 10 AWG para 5 kW.
  - **El barraje del tablero** donde entra el inversor, 705.12(B)(2)(3): hecho en la 7.3a.
  - **Pendiente:** un inversor monofásico conectado entre dos fases de una red 208Y/120 V. La app lo calcula entre fase y neutro y lo avisa.
  - **Pendiente:** P50 y P90. El año típico no los da; hacen falta varios años reales del mismo sitio.
  - **Pendiente:** los proyectos sin datos del sitio y sin perfil Colombia siguen con las horas de sol pico y las pérdidas de siempre. Es a propósito: los resultados IEC no cambian.
- [x] **2.4** Consumo y batería. `simularConsumo` (`src/calc/fv/flujos.ts`) cruza la generación de cada hora con el consumo; `repartirEnergia` (`bateria.ts`) decide cuánto va
  al consumo, a la batería y a la red. Se guarda en `Project.pv.almacenamiento`. Es un balance propio: no se copió código de SAM.
  - **Comprobado:** en cada hora lo que entra es lo que sale; una batería de 0 kWh da lo mismo que no tenerla; cuatro casos resueltos a mano en `bateria.test.ts`.
  - **Batería:** guarda solo lo que sobra de los paneles y entrega en cuanto falta; no carga de la red. La pérdida se reparte por mitades entre entrar y salir.
    Valores de partida: 12,5 kWh, 5 kW y 85 % (NREL ATB 2024, residencial) y descarga de 80 % (de 95 a 15 %, NREL/TP-6A20-68614, tabla 1).
  - **Curva del día:** la medida en 19 casas de estrato 4 de Bogotá entre semana (Hernández y Carrillo, Universidad Distrital, 2017, tabla IV). No encontramos una de Medellín
    ni por estratos. El usuario puede poner una pareja o escribir las 24 horas.
  - **Supuestos:** todos los días consumen igual y cada hora se promedia, así que el autoconsumo real es algo menor.
  - **Aislado:** la batería sale de consumo · días ÷ (descarga · √rendimiento), y los paneles, del mes de menos sol. La simulación dice cuántas horas quedan sin servicio.
  - **Ahorro:** con el consumo escrito cuenta solo la energía que se deja de comprar. Lo que va a la red lo valora la 2.5.
  - **Su protección y el unifilar** quedaron en la 7.3b.
- [x] **2.5** Excedentes. `liquidarMes` y `liquidarAnio` (`src/calc/co/creg174.ts`) aplican los artículos 25 y 26 de la CREG 174 de 2021: crédito hasta igualar la importación del mes,
  y venta de lo que pasa, hora por hora. Con más de 100 kW el crédito paga también T, D, PR y R; con más de 1.000 kW no aplica. Los precios los escribe el usuario
  (`Project.pv.tarifaCreg`), con su mes y comercializador; la app no trae ninguno.
  - **La 174 cambió después de 2021** (revisado el 24 dic 2026 en el gestor normativo de la CREG). El artículo 28 de la Resolución CREG 101 072 de 2025 paga lo que pasa del crédito
    al MCm (costo promedio de los contratos) y no a la bolsa. La 101 087 de 2025, artículos 1 y 4, lo deja en suspenso: sigue la bolsa hasta que la CREG expida la regla de
    traslado, y el MCm empieza al tercer mes. No encontramos que ya la haya expedido. Cuando pase, el campo «Precio de bolsa» se llena con el MCm; la cuenta es la misma.
  - **Sin leer:** la 101 097 de 2026 (topes por precio de escasez, artículos 24 y 25) y la 101 125 de 2026; el sitio de la CREG no respondió. El borrador 701 160 de 2026 no se usó.
  - **No incluye:** subsidio ni contribución, alumbrado público, impuestos, tope por precio de escasez, ni usuarios con precio pactado. La bolsa va con un promedio.
  - **Autogeneración remota y comunidades energéticas** (101 099 de 2026 y 101 072 de 2025) quedan fuera.
- [x] **2.6** Demanda del tablero. `demandaGeneral` y `demandaOpcional` (`src/calc/co/demanda.ts`) hacen la sección 220 de la NTC 2050; `demandaDiversificada` (`demandaDiversificada.ts`), las curvas de RA8-009.
  `demandaTablero.ts` reúne los circuitos del tablero y convierte el resultado en un factor que `boardDiversity` aplica. Así la acometida, el unifilar, el cuadro y las cantidades dicen lo mismo.
  El método se guarda en `Board.demanda` y el tipo de cada circuito en `Feeder.claseDemanda` (si falta, sale de sus puntos). Sin método nada cambia.
  - **Comprobado:** ejemplos D1(a), D2(b), D3 y los tramos de D4(a) del anexo D; ejemplos 1 y 3 de RA8-009; y la vivienda de ejemplo a mano: 10.728 VA con 140 m².
  - **Alumbrado:** cuenta el mayor entre área × VA/m² y lo conectado. Es lo que hace el ejemplo D3 de la norma. En vivienda, las tomas de uso general van dentro de ese valor, 220.14(J).
  - **Cocina y lavandería:** se cuentan al menos dos circuitos y uno, de 1.500 VA, aunque el tablero no los tenga, y sale un aviso.
  - **Método opcional (220.82):** solo se aplica en red de tres hilos y con acometida de 100 A o más; si no, muestra el valor y dice por qué no lo usa.
  - **EPM tiene dos ediciones vigentes a la vista.** La de 2019 solo trae la curva de EPM para estratos 1 y 2; las de 3 y 4, y 5 y 6 salen de la de 2017 (Valle de Aburrá). Sirven para grupos: una sola vivienda va con la NTC 2050.
  - **Pendiente de confirmar contra la página:** en `src/norms/tables/ntc-2050-220.json`, las filas con `pendiente: true` (Tabla 220.12 fuera de vivienda y tienda, 220.42 de hospital, hotel y depósito, 220.55 y 220.56). Salen de una
    transcripción automática de las imágenes. Al usarlas, el resultado lo avisa. Páginas del PDF: 76, 78, 80 y 81.
  - **No incluye:** demanda del neutro (220.61), calefacción, vitrinas y rieles (220.43), viviendas multifamiliares por la NTC (220.84) ni el factor de EPM para inmuebles de 14 kVA o más.
- [x] **2.7** Calibre y tubería. `calibreCircuito` (`src/calc/co/calibre.ts`) saca calibre y protección de una carga; `tuberiaMinima` y `llenadoTuberia` (`tuberia.ts`), el tubo del capítulo 9. Están en Cálculos rápidos.
  `tuberiaCircuito.ts` los aplica a cada circuito del proyecto. Se ve en el formulario del circuito, el panel de resultados, el cuadro de cargas y las cantidades (metros de tubería, sin curvas, uniones ni cajas).
  - **Se guarda en `Feeder.tuberia`:** tipo, tamaño, aislamiento y corridas separadas. Sin nada escogido usa PVC cédula 40 y THHN/THWN-2, y el tamaño mínimo. La cédula 40 tiene menos espacio que el tipo A.
  - **Corridas en paralelo:** con "cada corrida en su propia tubería" cada tubo cuenta 3 conductores y el agrupamiento no baja la ampacidad. Se cuenta una tierra por corrida en los dos casos.
  - **Tierra de equipos, 250.122(B):** `cpcOf` crece en la misma proporción que las fases (en kcmil) cuando son mayores que el calibre mínimo por ampacidad. Ese mínimo sale de la regla del motor: que cubra la protección.
    Hay que pasarle el proyecto (`cpcOf(f, project)`): sin él supone 30 °C.
  - **De dónde salen las áreas:** la copia digital de la norma trae incompletas las tablas 4 y 5. Lo que falta se convirtió de tablas NEC públicas en pulgadas y se comparó con el Anexo C, que sí está completo: 3.544 cantidades,
    3.456 iguales, 87 a un conductor por el redondeo y una mal transcrita. Falta verlas en las páginas 954 a 960 del PDF. XHHW-2 desde 600 kcmil queda sin valor.
  - **Comprobado:** calibre con el ejemplo D3(a) de la norma, en sus dos variantes, y tres ejemplos de EC&M; llenado con cuatro casos de EC&M y las cantidades del Anexo C; 250.122(B) con el caso de Electrical Contractor.
  - **No incluye:** varios circuitos en la misma tubería, que bajan la ampacidad. Hoy cada circuito va en la suya.
- [x] **2.8** Regulación de tensión. `regulacion.ts` calcula la caída de un tramo, la acumulada y los límites; `regulacionProyecto.ts` lo aplica con las caídas que ya da `voltageDrop.ts` (no hay un segundo motor). Se ve en la página de caída de
  tensión, en su PDF, en los pendientes del proyecto y en Cálculos rápidos.
  - **Qué obliga y qué no:** el RETIE obliga a 3 % en la acometida y 5 % en alimentadores y ramales (Libro 3, Título 26, literal f, página 144). El 3 % en un alimentador o en un ramal es una nota informativa de la NTC 2050, que según 90.5(C) no obliga: sale "Revisar", no "No cumple".
  - **La acometida va aparte del 5 %.** El límite del proyecto (`vdLimitPct`, 5 % en Colombia) sigue midiendo de la fuente a la carga con la acometida adentro: es más exigente que el RETIE. Si se quiere usar todo el margen del RETIE hay que subirlo en Ajustes; los dos máximos obligatorios se siguen revisando.
  - **Cuál cable es la acometida:** el que se escribe en el primer tablero o, si no hay, el único que sale de ese tablero cuando no tiene transformador propio. Se corrige en el circuito, campo "Tramo" (`Feeder.tramo`).
  - **Constantes de EPM:** la fórmula da las de SOP-01-2 (media tensión, ACSR) y las de HE-01-1. En SOP-01-2 la columna K está con la tensión en voltios y hay que multiplicarla por 10⁶ para tener % por kVA·km. Sus filas de 7,62 kV monofásico no
    cuadran con esa fórmula (usan 7,6 kV y no cuentan el regreso): resolverlo en la 4.2 antes de usarlas.
  - **Las dos filas dañadas de HE-01-1** (FP 0,9): 1/0 debe ser 4,052 × 10⁻⁴ y trae la de 2 AWG a 208 V; 4/0 debe ser 2,1508 × 10⁻⁴ y parte de la K de 2/0 a 208 V. SOP-01-2 no trae cables de baja tensión, así que se comprobó con las demás columnas de la misma hoja.
  - **Comprobado:** cuatro circuitos resueltos de PDHonline E426 a menos de 1,5 %, tres constantes de HE-01-1 y cuatro de SOP-01-2 con seis cifras.

## Fase 3: protección y memorias

- [x] **3.1** Protecciones. Página Protección, en perfil Colombia y también en 120/240 V, y una tarjeta de motores en Cálculos rápidos.
  - **Falla a tierra (`fallaTierra.ts`):** dónde lo exige la NTC 2050 en 210.8 (vivienda y otros usos), y los dos casos del RETIE Libro 3: ducha eléctrica sin resistencia blindada (3.17.15 c) y cargador de vehículo (3.17.7 l). El lugar de las tomas se
    sugiere por el nombre del circuito y se guarda en `Feeder.tierra`. El uso sale de `Project.usoInstalacion` o del escogido en la demanda.
  - **Qué protección sirve:** GFCI en la toma o diferencial de 30 mA o menos en el tablero (RETIE L3 3.28.1 h y L2 2.3.17.2.1 a). Con más de 6 mA avisa que la NTC define el GFCI como Clase A. Uno de 100 mA o más no cuenta para personas.
  - **No incluye:** piscinas, clínicas, obras ni las excepciones de 210.8 (deshielo, alarmas, industria con personal calificado).
  - **Coordinación (`coordinacion.ts`):** por corriente, razón de 1,6 o más en sobrecarga. Es condición de los fabricantes (guía de Schneider), no de una norma: menos de 1,6 sale "Revisar". En cortocircuito dice hasta qué corriente dispara solo el de abajo.
    GM-14 de EPM trata fusibles y reconectadores de media tensión: va con la 4.1.
  - **Motores (`motor.ts`):** sección 430. La tabla 430.250 se confirmó el 27 dic 2026 en la página 424: los 48 valores de 3 a 200 hp a 208, 230 y 460 V son los que ya usaba la app.
  - **Comprobado:** ejemplo D8 de la NTC 2050 completo (tres protecciones y sus topes), uno de EC&M y uno de Bussmann.
- [x] **3.2** Cortocircuito en baja tensión. Sección nueva en la página Protección y tarjeta en Cálculos rápidos.
  - **Cálculo (`cortocircuito.ts`):** IEC 60909, que es la que pide GM-10 de EPM: c = 1,05 para la máxima y 0,95 para la mínima. En 120/240 V saca la falla entre fases con el devanado completo y la de fase a neutro con medio devanado, y manda la mayor.
    Para el medio devanado usa los factores de la IEEE 242 (0,75 en R y 0,6 en X, en base de media potencia), en `ieee-242-monofasicos.json`. Son los mismos del modelo de Kersting para el transformador entrelazado; una prueba lo comprueba.
  - **Datos de la red:** el transformador que alimenta la entrega (`supply.trafoKva`, `supply.trafoZPct`), o el cortocircuito que dé el operador (`faultKa`, y `faultKaFn` para fase a neutro). El segundo manda. Sin ninguno no hay número. Sirve también en trifásico.
  - **Motores heredados:** `impedanceToBoard` sigue sin valor en 120/240 V, a propósito: los estudios de `SIN_ADAPTAR` suponen una impedancia por fase. La falla sale por `faultWithUnits`, `minFaultAtBoardKa`, `earthLoopPath` y `phaseNeutralFault`, que preguntan a
    `cortocircuitoProyecto.ts`. Con eso ya funcionan en esa red la capacidad de los interruptores, el lazo de tierra, los puntos de falla del unifilar y la página de curvas.
  - **Supuestos que la app avisa:** no descuenta la red de media tensión si solo se da el transformador; si falta la falla fase a neutro de la entrega, toma 1,5 veces la de fases para la máxima y 0,5 para la mínima.
  - **Pendiente:** comparar el caso trifásico con pandapower. Falta un dato de EPM sobre el nivel de cortocircuito típico en la entrega; RA8-020 solo pide interruptores de 6 kA o más.
  - **Comprobado:** Bussmann, 75 kVA a 120/240 V (en bornes y a 25 pies) y 1.500 kVA a 480 V (en bornes y en dos tableros). Entre fases y trifásico la diferencia es de 1,3 % o menos. A neutro es de 4,4 % en bornes y 2,7 % a 25 pies: Bussmann redondea a 1,5 veces y aquí se usan los factores de R y X.
- [x] **3.3** Puesta a tierra. Sección nueva arriba de la página Puesta a tierra, en perfil Colombia, y tarjeta en Cálculos rápidos. Se guarda en `Project.puestaTierra`.
  - **Terreno:** una resistividad, o varias medidas de campo. Con varias usa la que no se supera el 70 % de las veces, como la GM-04. El ejemplo del anexo D de la guía da 32,6 Ω·m porque suma la desviación fuera del logaritmo; con su propia ecuación 4 da 32,2.
  - **Varillas (`varillas`):** la fórmula de una varilla y, para varias, un sistema de ecuaciones con la resistencia mutua según la distancia. Dice cuántas faltan. Revisa 2,4 m de largo (RETIE L2) y 1,8 m de separación (NTC 2050, 250.53).
  - **Malla (`malla`):** resistencia de Sverak y tensiones de malla y de paso de la IEEE 80, como las resume la GM-04. Sin capa superficial el límite de contacto es el menor entre la fórmula y la Tabla 3.12.1.a del RETIE. Para el público calcula con 50 kg y
    la columna de público; para personal, 70 kg y la columna ocupacional.
  - **Varillas de la malla:** con "pocas" usa el factor Kii de la GM-04, más exigente; con "por todo el borde", Kii = 1 de la IEEE 80.
  - **Conductores:** el de la malla con la ecuación y los Kf del RETIE, con mínimo de 50 mm² (RETIE L2, tabla de electrodos). El del electrodo en baja tensión con la Tabla 250.66 de la NTC 2050, hasta 6 AWG si solo va a varillas.
  - **No incluye:** terreno de dos capas, anillos y contrapesos, mallas en L, ni tensiones transferidas; la app lo avisa. La corriente que sale por la malla la escribe el usuario: repartirla con el cable de guarda (método EPRI de la GM-04) quedó por fuera.
  - **Comprobado:** anexo E de la GM-04 (7,44 Ω, 7.733 V, 1.549 V y 1.104 V, igual), ejercicio B.1 de la IEEE 80 (2,776 Ω y 5.296 V, igual; malla a 0,7 %) y las series de Dwight para dos varillas (0,1 %).
- [x] **3.4** Acometidas de EPM. Página nueva, **Acometida**, en Etapas, 3 Diseño detallado (solo perfil Colombia), y tarjeta en Cálculos rápidos. Toma del proyecto la carga, la demanda, el cable y el cortocircuito; lo que la persona escriba
  queda en `Project.acometidaEpm`.
  - **Medida (`sistemaMedida`):** la corriente de la carga instalada decide: menos de 100 A, directa (RA8-030, 9 d); desde ahí, semidirecta. Con transformador propio de más de 15 kVA, o de 100 kVA en adelante, es indirecta y queda para la fase 4.
    Clases del medidor y de los transformadores según el tipo de punto de medición, solo por capacidad instalada: si el consumo mensual lo sube de tipo, hay que revisarlo a mano.
  - **Transformadores de corriente:** los que dejan la carga entre el 80 % y el 120 %. Dan lo mismo que las 21 filas de la Tabla 9.
  - **Cable (`cableAcometida`):** 1,25 veces la demanda, interruptor de 40 A o más, mínimo 8 AWG en cobre o 6 en aluminio, y sube hasta que la caída no pase del 3 %. Con bornes de 75 °C salen las dos excepciones de EPM: 50 A con 8 AWG y 80 A con 4 AWG.
    La ampacidad es la de tubería de la NTC 2050, más baja que la del cable al aire.
  - **Fases desparejas:** el cable y el interruptor salen de la fase más cargada del cuadro de cargas, como en el resto de la app. Si la persona escribe otra demanda, se toman parejas.
  - **Varias cuentas:** 4 AWG como mínimo, y en aluminio dos calibres sobre el de cobre. Tablero en fachada o en cuarto técnico según cuántos medidores haya; interruptor general desde siete.
  - **Dos normas no dicen lo mismo:** la RA8-012 (2015) pide caja trifásica desde calibres mayores que 6 AWG y la RA8-020 (2020) desde mayores que 4 AWG. Se usa la más nueva.
  - **Por fuera:** el sistema parrilla del centro, los provisionales de obra y la medida contra incendios.
- [x] **3.5** Memoria de cálculo. Está en Documentos, **Memoria de cálculo**; con perfil Colombia abre la nueva y el informe de siempre queda plegado abajo ("Informe largo"). Con los demás perfiles no cambió nada.
  - **Contenido (`src/docs/memoria.ts`):** arma los capítulos con los `Resultado` que ya calculan las páginas: parámetros, cargas, acometida y medida, cortocircuito, conductores y tubería, regulación, protecciones, puesta a tierra y solar. No calcula nada propio. Si falta un dato, el capítulo no sale.
    Al final quedan las advertencias juntas (Por revisar) y las normas usadas con su edición y sus numerales.
  - **Salidas:** `memoriaHtml.ts` para el PDF, con el pie y las tablas de los demás informes, y `memoriaWord.ts` para Word. Las dos leen la misma memoria. La portada pide lo que la RA8-001 de EPM: dirección, propietario, ingeniero, matrícula y firma. La firma siempre sale en blanco.
  - **Pasos:** por defecto, los del circuito más exigido de cada capítulo; se pueden pedir los de todos. El aviso de prediseño sale en la portada, al final y en el pie de cada página.
  - **Falta:** los conductores llevan su tabla y su norma, pero no los pasos uno a uno, porque salen del motor heredado (`evaluateFeeder`), que no los da.
- [x] **3.6** Presupuesto. En Cantidades / costo, con perfil Colombia, la tabla de siempre se cambió por una página de precios en pesos (`PresupuestoNormas.tsx`). Alcance, revisiones y variaciones siguen siendo las heredadas.
  - **Cantidades (`src/calc/co/cantidades.ts`):** `bom.ts` ya no cobra a una casa amperímetro, voltímetro, pilotos ni totalizador de 4 polos. El primer tablero, si solo tiene un circuito hacia otro tablero, es la caja del medidor de EPM.
    Los tableros van por número de polos, las varillas o la malla salen de la página Puesta a tierra, y las salidas de alumbrado, tomas, GFCI y equipos salen del cuadro de cargas.
  - **Total (`src/calc/co/presupuesto.ts`):** administración, imprevistos y utilidad sobre el costo directo, e IVA del 19 % sobre la utilidad (construcción de inmueble, Decreto 1625 de 2016, 1.3.1.7.9) o sobre todo (mantenimiento). Queda en `Project.boq.aiu`.
    La app no escoge cuál aplica: empieza sin AIU y sin IVA.
  - **Salidas:** `presupuestoExcel.ts` (con fórmulas en todo, para que se pueda editar) y `presupuestoHtml.ts` para el PDF.
  - **Precios:** se escriben, se importan de una hoja que la app misma arma, o se usan los de otra lista guardada. Desde el 24 dic 2026 también trae precios de referencia, que solo entran con el botón "Usar precios de referencia" (`Project.boq.referencia`).
    - **Datos (`src/data/precios-co.json`):** 231 precios de tienda de Colombia, leídos entre el 26 sep y el 24 dic 2026, cada uno con su tienda, enlace, fecha, unidad e IVA. No son cotizaciones.
    - **Cuenta (`src/calc/co/preciosReferencia.ts`):** el suministro es *publicado* si una tienda tiene ese ítem, y *estimado* si se dedujo de otro (la medida siguiente, entre dos vecinas, en proporción al material o con la regla de los seis décimos). Siempre dice cómo.
      La instalación siempre es estimada: horas por el salario mínimo de 2027 con prestaciones. Las horas salen de la lista oficial de Boyacá de 2026, de CYPE Colombia o, si no hay, son un supuesto y lo dicen.
    - **Contraste:** 28 ítems instalados contra la Resolución 0033 de 2026 de Boyacá. Todos quedan a menos de 20 %, menos el tubo PVC (hasta 53 %), porque la lista oficial usa tubo DB y aquí es cédula 40.
    - **Marcas:** cada renglón dice si es publicado o estimado, y de dónde sale, en la página, en el Excel (columna y hoja aparte) y en el PDF (renglón y anexo). El precio de la persona manda, parte por parte. Con el IVA sobre todo, al material se le quita el IVA para no cobrarlo dos veces.
    - **Sin precio:** transferencias automáticas, interruptores abiertos, AFDD, celdas de media tensión, transformadores y plantas de más de 600 kVA, tableros de más de 225 A y bancos de condensadores automáticos. Ninguna tienda los publica: la app pide cotizarlos.
    - **Por actualizar:** pasados seis meses de la lectura, la página y lo exportado lo avisan. Los paneles, inversores y controladores van sin IVA; una ley aprobada el 21 dic 2026, sin sanción todavía, cambiaría eso desde 2029.
  - **No cuenta:** suiches, cajas de paso, curvas, uniones, regatas, diseño firmado, dictamen ni trámites. Lo dice la página, el Excel y el PDF.
- [x] **4.1** Transformadores. Página nueva, **Transformador**, en Media tensión (solo perfil Colombia), y tarjeta en Cálculos rápidos. Toma del proyecto la demanda y la tensión; lo escogido queda en `Project.transformadorCo`.
  - **Capacidad (`capacidadTransformador`):** crecimiento por año o reserva fija, como la GM-05 de EPM. Las potencias son las de las NTC 818 y 819 que trae la GM-02. Con los de bajas pérdidas de EPM se escoge por la potencia real de la RA2-027.
  - **Protección (`proteccionTransformador`):** Tabla 450.3(A) de la NTC 2050. El fusible que sale es **el más grande que permite la norma**: el de expulsión tipo T lo define EPM. En celda de 13,2 kV sale además el limitador de la RA8-002.
  - **Pérdidas y caída:** GM-02 y GM-01. Más de 1,72 % de pérdidas sale por revisar: es lo que reconoce la CREG según la guía.
  - **Al proyecto:** un botón deja la potencia y la impedancia en el primer tablero, así el cortocircuito sale con ellas.
  - **Puntos de partida:** el crecimiento de 3,1 % y el factor de carga de 0,636 son los de los ejemplos de EPM. La página avisa mientras nadie los cambie.
  - **Comprobado:** los dos ejemplos de la GM-05 (27,06 kVA; 32,3 kVA, 45 kVA y 71,8 %), el de la GM-02 (1,239 %) y el ejemplo 2-5 de Chapman (2,1 % y 1,28 %).
    La GM-05 escoge uno monofásico de 30 kVA, que no está en la NTC 818: la app da 37,5, o 25 con potencia real de 37,5.
  - **Por confirmar en papel:** la Tabla 450.3(A) es una imagen en el PDF de la NTC 2050 (página 438). Se transcribió de su descripción y coincide con la del NEC.
- [x] **4.2** Redes aéreas de 13,2 kV. Página nueva, **Red aérea**, en Media tensión (solo perfil Colombia). La red es un árbol de tramos que queda en `Project.redAerea`; el transformador del proyecto entra como carga del primero.
  - **Conductores (`conductores-desnudos.json`):** ACSR del catálogo de CENTELSA de 2006, copiados de una hoja de cálculo mecánico; las notas se compararon con el catálogo y las filas no. AAAC con el diámetro, el peso y la rotura de un catálogo ASTM B399 y la resistencia con la resistividad de la norma.
  - **Corriente admisible (`corrienteDesnudo_A`):** balance de calor de la IEEE 738 con el clima de la guía GM-09. Da lo de los dos catálogos (2,2 % en ACSR y 0,3 % en AAAC) y la Tabla 2 de la GM-09 a menos de 3 %.
  - **Caída y pérdidas (`redAerea`):** el método de los momentos de la GM-01. Límites: 80 % del conductor (GM-09), 5 % de caída (GM-01) y las pérdidas de cada operador (EPM, 1,12 %).
  - **Resistencia:** a 75 °C, que es lo más exigente. La GM-01 la toma en frío; se puede cambiar. La SOP-01-2 no cuenta el regreso en los tramos monofásicos; aquí sí, así que la caída sale el doble que con sus constantes.
  - **Distancias entre fases:** sacadas de las cotas de las normas NC-RA2-111, 211, 311 y 511 y NC-RA3-433. En la delta, la altura del aislador se midió a escala.
  - **Cortocircuito:** si se escribe, revisa la sección con k = 93, como la GM-01.
  - **Comprobado:** el ejemplo de media tensión de la GM-01 (corrientes iguales, caída de cada tramo a menos de 2,5 %, total 4,64 % contra 4,70 %, y 38,47 mm² por cortocircuito) y dos tramos hechos a mano.
  - **Por fuera:** reparto de los ramales monofásicos entre las fases y cables subterráneos.
- [x] **4.3** Estructuras de EPM en la página Red aérea. Cada tramo tiene vano y giro al final; la red, cable aparte (neutro, guarda o ninguno) y terreno.
  - **Tabla (`epm-estructuras.json`):** 18 normas: delta (RA2-111, 122, 133, 144), semibandera (211, 222, 233, 244), bandera (311, 322, 333, 344), hache (511, 532, 543) y vertical de 7,62 kV (RA3-411, 422, 444). Trae las curvas de utilización por conductor, los vanos por flecha y por separación, el vano peso, los postes y las retenidas de cada montaje. Las 270 filas se sacaron del PDF de dos maneras y dan lo mismo.
  - **Cómo escoge (`estructurasDeRed`):** de la más sencilla a la más fuerte y primero sin retenida. El vano viento es el promedio de los dos lados; la flecha mira el más largo. Si ninguna sirve, dice el vano que sí.
  - **Conductores:** AAAC con su ACSR equivalente. Sparrow va con la curva de Raven (nota 8 de la NC-RA2-111), Pigeon con la de Penguin, y en hache los delgados con la de Quail. Hawk y Partridge no tienen curva.
  - **Vano peso:** en terreno plano nunca limita (lo revisa una prueba). Con lomas falta el perfil, y la app lo avisa.
  - **Decisiones por confirmar:** las derivaciones se toman como un terminal en el mismo poste, porque no hay norma para ellas en la carpeta. La NC-RA2-144 pide 2 retenidas en materiales y 3 en puntos de diseño para el montaje b: se toman 3.
  - **Falta:** la NC-RA3-433 (retención vertical); el archivo de Drive con ese nombre trae la 422. No están las redes compactas (RA2-7xx) ni la hache de dos crucetas (514, 535 y 546).
- [x] **4.4** Retenidas y tensión de los cables, en la misma página. Cierra la fase 4.
  - **Tensión (`tendido.ts`):** parte del porcentaje de la rotura de la GM-12 (Tabla 5) y la lleva a viento de 100 km/h con la ecuación de cambio de estado (ecuación 14, con catenaria). Da también la tabla de tendido, que reemplaza por ahora las ANX 12 de EPM.
  - **Fuerza (`retenidas.ts`):** en el final de línea, la suma de los cables; en el giro, 2·T·sen(giro/2) más el viento. La retenida toma toda la fuerza, como dice la NC-RA6-001. El cable trabaja al 65 % de su rotura (GM-12, 9.4.5) y la varilla sale de la Tabla 15 según el suelo.
  - **Cable de EPM:** si con la cuenta completa no alcanza el que trae la estructura, la app sube el calibre y lo dice. Pasa con los conductores gruesos, porque EPM cuenta también con el poste.
  - **Dibujo:** el poste de lado, a escala, y la línea desde arriba.
  - **Memoria de cálculo:** dos capítulos nuevos, Transformador y Red aérea, cuando el proyecto los tiene.
  - **Comprobado:** el ejemplo de 300 kgf de la RA6-001, nueve medidas de su Tabla 17, la ecuación cúbica de los textos (a menos de 0,5 %), el terminal de Raven con 200 m de la NC-RA2-144 y la flecha a 140 m, que es la que EPM acepta en un poste de 12 m.
  - **Puntos de partida:** 25 °C todos los días y 15 °C con el viento. EPM tiene los suyos en un documento de parámetros meteorológicos que no está en la carpeta.
  - **Por revisar:** el módulo y la dilatación de los ACSR vienen de la misma hoja de cálculo mecánico que las filas de CENTELSA.
  - **Por fuera:** volcamiento del poste (figuras 28 a 38 de la RA6-001), amortiguadores y retenidas de amarre.
- [x] **5.1 y 5.5** Buscar en el RETIE por lo que se quiere decir, sin internet, y el banco de preguntas que lo mide. Su pantalla es la 5.4.
  - **El texto (`src/data/retie/texto.json`):** los cuatro libros y los anexos de la Resolución 40284 de 2026, 534 artículos en 385 KB. Lo escribe `npm run normas:exportar` desde la base local; solo deja salir el RETIE, que es una norma pública.
  - **El buscador (`src/consulta/buscador.ts`):** raíces de palabras (Snowball), sinónimos del oficio («breaker», «suiche», «plafón»), palabras que van juntas y la unidad que se pregunta. Devuelve el numeral, la página y el párrafo, y avisa cuando no está seguro. Arma el índice en 0,16 s y responde en 2 ms en el computador de la nube.
  - **No usa un modelo de vectores.** Desde la nube no se puede descargar uno. Si más adelante se quiere, se mide con el mismo banco.
  - **El banco (`tools/consulta/banco.json`):** 50 preguntas con su respuesta y su numeral, y 10 que el RETIE no responde. Una prueba revisa que cada respuesta esté escrita en el artículo que cita. Se mide con `npm run normas:medir`.
  - **Resultado:** 38 de 50 con el numeral correcto de primero y 47 entre los tres primeros. En las 10 de afuera nunca da una respuesta por segura. La búsqueda de `npm run normas:buscar` da 24, 37 y 0.
  - **Cómo se midió:** los sinónimos y los pesos se ajustaron con otras 40 preguntas (`ajuste.json`), donde da 35 y 39. Las 90 las escribió la misma mano que el buscador, así que conviene sumar preguntas reales de obra.
- [x] **5.3** Herramientas para el modelo (`src/consulta/herramientas.ts`): 14 cálculos de `src/calc/co` con nombre, para qué sirven y qué datos reciben, con sus unidades y valores por defecto.
  - **Cuáles:** ley de Ohm, corriente y potencia de una carga, factor de potencia, sección de un calibre, ampacidad, calibre de un circuito, tierra de equipos, caída de tensión, tubería, motor, cortocircuito, varillas y capacidad de un transformador.
  - **Regla:** el modelo escoge la herramienta y pasa los datos; el número sale del motor. Un dato que falta o no sirve da un error, nunca un valor supuesto.
  - **Servidor MCP (`src/headless/coTools.ts`):** las mismas, con el prefijo `co_`, más `buscar_retie` y `leer_retie`. Van en el grupo `co` (`lvds mcp --tools co`). Las `calc_` que ya estaban siguen con criterio IEC.
  - **Nuevo en el motor:** `corrienteDeCarga` (I = P ÷ FP ÷ V), que hacía falta para preguntar «cuántos amperios toma un aire de 2 kW».
- [x] **5.4** Pantalla «Preguntar al RETIE» (`src/components/Consulta.tsx`), desde el inicio y desde la cinta. No abre un proyecto; «Volver» lleva a donde uno estaba.
  - **Una pregunta de la norma:** el párrafo que mejor responde, con numeral, página y las palabras de la pregunta marcadas; otro del mismo artículo si responde casi igual, y dos artículos más. Si el RETIE no habla de eso, lo dice.
  - **Una cuenta:** `src/consulta/leerPedido.ts` reconoce con reglas fijas qué cálculo se pide y con qué datos («20 A a 30 m en 12 AWG»). La hace la herramienta de la 5.3. Lo que supuso queda escrito y se puede cambiar; si falta un dato, lo pide. No se usa un modelo.
  - **Tablas y figuras:** 61 páginas del RETIE como imagen (`src/data/retie/paginas/`, 3 MB), porque en el texto corrido una tabla no se entiende. Las escribe `tools/consulta/paginas.py` desde los libros oficiales.
  - **Las citas del RETIE de toda la app** ya son botones que abren su artículo (`ProveedorNorma`). Una prueba revisa que cada numeral que se cita en los cálculos y en las guías exista. Las de la NTC 2050 y EPM solo se leen: su texto no puede ir en la app.
  - **Medido:** en 30 de las 38 preguntas bien citadas de primera, lo que se muestra ya trae el dato; en las otras está al abrir el artículo. Cuánto se parece el segundo párrafo se escogió mirando ese mismo banco.
  - **Pendiente:** probarla en un celular real, y las preguntas que mezclan varias cosas.
- [ ] **5.2 y 5.7** (hechas, falta probarlas en el celular) El ingeniero junior: una IA que corre en el celular o en el PC, sin internet (`src/ia/`, `src/components/junior/`). Cómo está hecha, cómo se mide y qué falta para entrenarla: `docs/ia-local.md`.
  - **Motor:** `llama-server` de llama.cpp (b13689), el mismo motor de PocketPal AI, compilado para arm64 y metido en el APK (12 MB más). Corre como un programa aparte del que la app es dueña: si se cae, vuelve a
    encender. De PocketPal AI (MIT) no se copió código: es una app de React Native y esta no. En el PC usa Ollama, si está instalado.
  - **Modelo:** Gemma 4 E4B (4,6 GB) para celulares de 12 GB y Gemma 4 E2B (2,8 GB) para los de 8 GB, en Q4_0. No vienen en la app: se bajan una vez, por decisión de la persona. Son los que mejor respondieron de los siete que se probaron.
  - **Agentes:** norma, cálculo, proyecto, guía de la app y conversación. Cada uno ve solo sus herramientas: 19 cálculos, 2 del RETIE, 13 del proyecto y 3 de la app. Quién atiende y el primer paso los decide la app con
    reglas cuando la pregunta es clara (`reparto.ts`, `directo.ts`): subió el acierto y bajó la espera un tercio.
  - **Controles que no dependen del modelo:** un dato que nadie dijo no entra a una cuenta; «3500 W» puesto como 3500 kW se convierte; una cifra o un numeral que no salió de una herramienta se quita; una respuesta de
    norma siempre lleva su cita; no puede decir que hizo un cambio que no hizo; los cambios quedan en un borrador que la persona aplica.
  - **Medido:** en 75 preguntas nuevas, que no se usaron para ajustar, E4B acertó 64 (85 %) y E2B, 62 (83 %). En las 133 de desarrollo, 128 y 120. Fallan sobre todo en la norma, cuando la búsqueda no llega al artículo. No ajustes nada con `tools/ia/examen.json`: para eso están `banco.json` y `ajuste.json`.
  - **Probado en Android:** en el emulador de GitHub («IA en Android») la app baja y revisa el modelo, responde y se recupera si el motor se cae. **Falta en un celular real:** la velocidad, la memoria y la GPU. La app trae
    «Medir la velocidad» y «Copiar el informe» para eso.
  - **Si el celular tiene menos de 7 GB de memoria**, la app lo dice y manda a «Preguntar al RETIE», que no necesita modelo.
  - **Nuevo en el motor:** circuito de punta a punta (`circuitoCompleto.ts`), energía de un sistema solar y paneles para un consumo (`fv/rapido.ts`) y energía del mes. También los usa «Preguntar al RETIE».
  - **Pendiente:** preguntas reales de Julián para el banco.
- [x] **5.8** Precisión: que lo que es un dato no dependa del modelo. Todo está en `docs/ia-local.md`.
  - **Tablas en el código:** `src/data/retie/tablas.ts` tiene 38 tablas del RETIE como datos y `tablas.test.ts` compara cada valor con el texto oficial. `src/consulta/leerTablas.ts` lleva la pregunta a su fila. Para agregar una
    tabla: los datos, su lector en `LECTORES` y unas preguntas en `leerTablas.test.ts`. La app también contesta sin el modelo las definiciones (`definir.ts`) y en qué pantalla se hace cada cosa (`src/ia/app.ts`).
  - **Buscador entrenado:** `npm run ia:entrenar` (dos minutos, sin tarjeta de video) escribe `src/data/retie/aprendido.json`. **Si cambia el texto del RETIE o la manera de partirlo, hay que volver a correrlo:** `aprendido.test.ts` falla y, mientras
    tanto, el buscador sigue solo con palabras.
  - **Medido:** tercer examen, 627 preguntas nuevas: E4B 554 (88 %) y E2B 546 (87 %); la versión anterior, con las mismas, 311 (50 %). Cálculos 83 de 86, tablas 276 de 306, norma 93 de 117. Cuarto examen, 423 nuevas de tablas, cálculos y app, ya corregido: E4B 401 (95 %) y E2B 399 (94 %).
  - **Los cuatro exámenes ya se gastaron:** se corrigió con lo que mostraron. Para una nota nueva hace falta un examen nuevo: se hace con la acción «Datos para la IA» y otra semilla.
  - **Afinar el modelo:** los datos (`tools/ia/datosAfinar.mjs`) y el programa (`tools/ia/afinar.py`) están listos; falta decidir dónde correrlo. Las opciones, con su costo, están en `docs/ia-local.md`. Lo que más falla en la norma es la búsqueda, y eso no lo arregla: subiría cerca de 1 punto del total.


## Fase 6: pulido y publicación

- [x] **6.1** Rendimiento. Se mide con `npx vitest run -c tests/performance/vitest.config.ts tests/performance/colombia.perf.ts`.
  - **Recalcular 50 circuitos:** el motor pasó de 34 a 4 ms en el computador de la nube. Más del 80 % se iba en escribir números con `toLocaleString`, que arma el formato en cada llamada; ahora `src/calc/numeroEs.ts` lo guarda. En `src/calc` hay que usar esa función.
  - **En pantalla, con el procesador frenado cuatro veces:** F5 con 50 circuitos pasó de 323 a 81 ms, y abrir ese proyecto, de 681 a 506 ms.
  - **Abrir la app:** 1,1 s la primera vez con el procesador frenado cuatro veces y 1,6 s frenado ocho veces. No hizo falta cambiar nada.
  - **Pendiente:** medirlo en un celular real. Frenar el procesador se parece, pero no cuenta el arranque de Android.
- [x] **6.2** Accesibilidad. Se revisaron 19 pantallas con axe-core 4 (WCAG 2.1 A y AA), en celular y en PC, en oscuro y en claro.
  - **Contraste:** solo fallaba la cifra de una pestaña elegida en tema claro. Corregido.
  - **Zonas de toque:** nuestras tarjetas ya cumplían los 44 px. En las pantallas heredadas, los botones, campos y flechas medían de 14 a 32 px; con `pointer: coarse` ahora miden 44 (`src/ui/design/heredado.css`). Con ratón todo sigue igual.
  - **Lector de pantalla:** las celdas del cuadro de cargas y de las otras tablas editables dicen su columna y su renglón. La lista de estados de un proyecto tiene nombre, y ningún botón queda dentro de otro.
  - **Pendiente:** usarla con TalkBack en un celular real, y revisar las ventanas que se abren encima: axe pasó por las páginas, no por cada ventana.
- [x] **6.4** README en español, con diez capturas, un recorrido animado (`docs/flujo.gif`), licencias de terceros y aviso de prediseño.
  - **Cómo se cambia:** la primera parte del README sale de `docs/public-site/product.json` con `npm run sync:public-site`. El resto se escribe a mano. Las capturas de `docs/screenshots/` son las mismas del README y de la página web.
  - **Lo heredado no se borró:** el texto técnico en inglés está en `docs/referencia-tecnica.md`, y las capturas del programa original en `docs/brand/video/screenshots/`, porque las usa el guion de su video.
  - **Página web (6.3):** «Acerca de» y «Descargas» ya están en español y con nuestras capturas. No se ha publicado: la publica Julián desde Actions, «Deploy web app to GitHub Pages», después de escoger «GitHub Actions» en Settings, Pages.
  - **Textos que seguían en inglés:** unos 140, en tarjetas, planos, hojas y mensajes. Para encontrarlos se recorrieron las 51 páginas de la app con un programa. En la lista para mover un tablero, la nota de «fuente actual» no salía en español; ya sale.
  - **Pendiente:** «Arquitectura», en la página web, sigue en inglés, igual que los manuales y `docs/`.

## Fase 7: consolidación v1.0 e ingeniería avanzada

- [x] **7.2a** Tubería compartida. `canalizacionCompartida` (`src/calc/co/canalizacion.ts`) recibe los circuitos y devuelve conductores con corriente, factor, tierra, llenado y la ampacidad de cada uno.
  - **Datos:** la tubería vive en su tablero (`Board.tuberias`) y cada circuito dice en cuál va (`Feeder.tuberia.compartida`). `tuberiaCompartida.ts` arma los grupos y es lo único que lee el motor: `tendidoDe` cuenta con él los conductores.
    Con un solo circuito, o si falta alguno de los dos datos, el circuito se calcula solo, como antes.
  - **Cambios al proyecto:** `src/model/tuberias.ts`. Al juntar, los calibres automáticos solo suben; al separar, vuelven al más pequeño que sirve. El interruptor no se toca. Un calibre puesto a mano se queda y el circuito sale en rojo.
  - **Metros:** si no se dice cuánto van juntos, hasta la carga más cercana. Lo que cada circuito sigue solo va en su propia tubería. En las cantidades, el tubo compartido y la tierra común van una vez.
  - **Copias:** un circuito copiado, o uno que pasa a otro tablero, empieza en su propia tubería. Copiar un tablero sí copia sus tuberías.
  - **Del lado seguro, por falta de leer la página:** el neutro de los circuitos de dos o tres fases cuenta siempre (310.15(B)(5)), y en un niple de hasta 0,6 m se aplica el factor aunque se pueda llenar al 60 %. En los ramales de 120 V y 240 V de dos hilos no hay duda.
  - **Por confirmar:** 250.122(C), una sola tierra con la protección más grande. Se puede escoger una por circuito.
  - **Tiempo:** recalcular 50 circuitos juntos toma lo mismo que separados, unos 3 ms en el computador de la nube.
- [x] **Ajuste a 90 °C**, pedido por Julián el 24 dic 2026. La ampacidad se corrige por ambiente y agrupamiento desde la columna del aislamiento escogido, y los terminales siguen poniendo el tope.
    Lo permite 110.14(C), leído en la NTC 2050: un conductor de temperatura mayor que la de los terminales se puede usar para el ajuste, la corrección o los dos.
  - **Por qué estaba en 75 °C:** en la Fase 1 la app no preguntaba el aislamiento y se tomó lo más exigente. Desde la 2.7 sí lo sabe, pero solo lo usaba para el llenado: el proyecto pedía más cobre que Cálculos rápidos, que ya corregía desde 90 °C.
  - **Dónde está:** `aislamiento.ts` dice la temperatura y la marca de cada uno; `aislamientoCircuito.ts`, cuál le toca a un circuito del proyecto. El motor lo recibe por `tendidoDe`, y de ahí salen el calibre, la tierra que crece con las fases y la tarjeta de la tubería compartida.
  - **Temperaturas:** THHN/THWN-2 y XHHW-2, 90 °C en lugar seco o mojado. «THW / THW-2» se queda en 75 °C, porque la lista no los separa y el THW es de 75.
  - **Lugar mojado:** lo subterráneo y lo que está a la intemperie sin protección, según las definiciones del artículo 100. Un cable que solo dice THHN no sirve ahí, y uno THWN es de 75 °C. Por eso la pantalla, el cuadro y la memoria dicen que el cable debe estar marcado THWN-2 o XHHW-2, y las cantidades piden el aislamiento por su nombre.
  - **Tubería con aislamientos mezclados:** todos se corrigen desde el más bajo, porque el calor de un conductor lo reciben los demás. Es un criterio del lado seguro, no un valor leído en la norma.
  - **Siguen en 75 °C:** cables multiconductores, bandejas y circuitos resistentes al fuego. La app no sabe su aislamiento.
  - **Qué cambia:** nada con tres conductores y 30 °C de ambiente, porque mandan los terminales. Los calibres bajan con varios circuitos juntos, con corridas en paralelo en el mismo tubo y con ambientes calientes. La vivienda de ejemplo da los mismos calibres, también a 35 y 40 °C. Con cinco ramales juntos, los de 15 A quedan en 12 AWG (30 × 0,50 = 15 A) y los de 20 A en 10 AWG (40 × 0,50 = 20 A), en tubo de 3/4".
  - **Por confirmar:** la Tabla 310.104(A) en la página. En `ntc-2050-aislamientos.json` las tres filas van con `pendiente: true`. Las temperaturas salen de la ficha de Prysmian Colombia para THHN/THWN-2 (NTC 1332) y del ejemplo D3(a) del Anexo D para XHHW-2.
  - **Sin cambiar:** la tarjeta heredada de selección de cable en Cálculos rápidos no pregunta el aislamiento y sigue multiplicando el factor por la ampacidad de los terminales. Da igual o más grueso.

Al contrastar el pedido con el código y las normas quedó esto, para no repetir el trabajo:

- **Por qué la rama sale de `guias-e-ia` y no de `main`:** el PR 32 ya cambia `FASES.md` y `CONTINUAR.md`, y ya trae parte de la 7.1, la 7.3, la 7.4 y la 7.7. Desde `main` el plan pediría cosas hechas.
- **Ya estaba hecho:** la Tabla 3.5.b del RETIE, la firma del APK con un secreto de GitHub y la meta de la búsqueda. `npm run normas:medir` da 47 de 50 de primera y 50 entre las tres en esta rama; en `main`, 38 y 47.
- **Bandejas (7.2b), hechas el 27 dic 2026:** no siguen la regla de las tuberías. `src/calc/co/bandeja.ts` hace la cuenta de 392.22 y `sizeRoute` (`cableTray.ts`) la usa cuando `trayPlanOf` pone `norma: 'ntc'`, que sale del perfil y no se guarda como decisión del usuario. En IEC nada cambia.
  - **La corriente:** un multiconductor lleva la de la Tabla 310.15(B)(16), sin contar los demás de la bandeja; con tapa, el 95 %. Sigue desde 75 °C: la app no sabe el aislamiento del cable.
  - **Un circuito sin cable escogido** son conductores sueltos THHN/THWN-2: cuentan uno a uno, con el diámetro de la Tabla 5. Su corriente en bandeja necesita la Tabla 310.15(B)(17), que falta: queda el agrupamiento de la IEC, con aviso y en «Revisar».
  - **Los factores de los de un solo conductor** ya están en `ntc-2050-392.json` con `pendiente: true`: al llegar la tabla solo falta aplicarlos en `corrienteEnBandeja` y en `sizeRoute`.
  - **«Cálculo propio»** de la misma página (canaletas, zanjas) sigue en la IEC y lleva su etiqueta.
- **Regla del 120 % (7.3a), hecha el 27 dic 2026:** `barrajeSolar.ts` revisa los literales (a) a (d) de 705.12(B)(2)(3) y basta con uno. `src/model/barrajeSolar.ts` junta los datos: suma las fuentes por fase y sube tablero por tablero.
  - **El principal** es el menor entre `ratedCurrentA` y el interruptor que alimenta el tablero. El barraje va en `Board.barraje.corriente_A` y no se supone nunca: `ratedCurrentA` dejó de ser las dos cosas solo para esta cuenta.
  - **Una caja con una sola salida,** como la del medidor, no se revisa, salvo que se escriba su barraje: el numeral habla de equipos que alimentan varios circuitos.
  - **El literal (c)** suma cada interruptor una vez, sin separar por fase, como está escrito. Es lo más exigente en un tablero con muchos monopolares.
- **Guías calculadas (7.4), hecha el 25 dic 2026:** una guía puede pedir números (`Guia.numeros`) y devolver un `CalculoGuia`, que `GuiasInstalacion.tsx` muestra en una `TarjetaCalculo`. Con `calculo.fuera` no se muestran el esquema, los materiales ni los pasos.
  - **Lo común:** `cerrarCircuito` (`circuitoCompleto.ts`) sube el calibre hasta cumplir la caída y pone tierra y tubería; lo usan el circuito normal y el del motor. Las guías calculan para tubo PVC SCH 40, cobre de 90 °C y 40 °C de ambiente (`SITIO`, en `src/guias/comun.ts`).
  - **Motor:** sin el factor de potencia de la placa se usa el que da la mayor caída (cos φ = R ÷ Z). El breaker puede pasar de lo que aguanta el cable, 430.52, y la guía explica por qué. El dial va con la corriente de la placa.
  - **3D:** un cable con `calibre` se dibuja en su proporción real frente al 12 AWG, y puede llevar `rotulo`.
- **Búsqueda del RETIE (7.7b), hecha el 27 dic 2026:** la app busca con las palabras, 12.408 preguntas escritas para cada párrafo y una red de 1,1 MB. Un modelo más grande se midió y no entra; los números están en `docs/ia-local.md`.
  - **Hay dos pruebas:** el banco de 50 (al menos 45 de primera) y el examen de 97 preguntas de obra que nunca vio (al menos 53). Si un cambio las baja, se revisa el cambio. El examen no se usa para entrenar ni para escoger pesos.
  - **`buscar(pregunta, 3, true)`** trae lo más cercano aunque no alcance el puntaje mínimo. Solo lo usa la pantalla de preguntar, y no lo da por respuesta. La IA no lo recibe.
- **Operador de red (7.7a), hecha el 27 dic 2026:** `Project.operadorRed` guarda el `id`; ausente es EPM. `operadorDe(project)` da el operador y `tiene(o, tema)` dice si trae ese tema.
  - **Para agregar uno:** los JSON de sus normas en `src/norms/tables/`, un archivo como `src/norms/operadores/epm.ts` que los junte, y su lugar en `OPERADORES_RED`. Puede traer solo algunos temas. Si falta un dato del contrato, no compila.
  - **El `id` no se cambia:** es lo que queda en los proyectos. Uno desconocido sale sin datos, nunca como EPM.
  - **Los numerales van en las tablas,** no en el código (`numerales`). Un requisito sin numeral es que ese operador no lo pide, y no sale.
  - **Los nombres viejos se quedaron** donde hay archivos guardados: `Project.acometidaEpm` y el método de demanda `epm`, que quiere decir «las curvas del operador».
- **Pre-inspección RETIE (7.6b), hecha el 27 dic 2026:** los puntos están en `src/data/retie/preinspeccion.ts`, con frases nuestras y el numeral de cada uno; se compararon dos veces con el texto de la resolución. `src/calc/co/preinspeccion.ts` escoge los que tocan y arma las propuestas del diseño (`PROPUESTAS`, una por `id`).
  - **Se guarda** en `project.preinspeccion` lo que marcó la persona. El `id` de un punto no se cambia: es la clave. Si se borra un punto, la marca vieja no estorba.
  - **El tipo de obra** sale del proyecto (`tiposDe`) hasta que la persona lo cambie.
  - **Una propuesta con `estado`** se puede aceptar; sin `estado` es solo un dato. Lo que exige probar algo en el sitio, como que dispare el GFCI, nunca se propone como «Cumple».
  - **Si se marca «Cumple» y el diseño dice que no,** la pantalla y el PDF lo muestran.
  - **El umbral de batería** es el del RETIE (L3, Tabla 3.17.3.a): 20 kWh en litio, 70 en plomo y 10 en lo que no está en la tabla. Sin la química, que se escribe en la conexión de la batería (7.3b), solo descarta por debajo de 10.
- **Análisis financiero solar (7.3c), hecha el 27 dic 2026:** `src/calc/fv/financiero.ts` arma un renglón por concepto y por año, y de la suma saca VPN, TIR y retorno. La tarjeta es `FinanzasSolar.tsx`; el informe solar y la memoria usan el mismo resultado (`disenoFv(p).finanzas`).
  - **El ahorro** es el de la liquidación CREG 174, o el que se escriba a mano (`pv.finanzas.ahorro_COP`), que sirve también para un sistema sin red. El costo se puede traer del presupuesto: suma las líneas `pv-` con su AIU.
  - **Con las alzas en cero** todo queda en pesos de hoy, y la tasa de descuento va sin inflación.
  - **Negocio con contabilidad:** lo que deja de gastar en energía ya no le baja la renta, así que el ahorro paga impuesto. Sin eso, el resultado sale mejor de lo que es.
  - **La TIR** es `null` si no hay una sola. Se busca entre −95 % y 1.000 %.
  - **Por leer:** la Ley 2646 de 2026 en su texto oficial. Lo que dice la pantalla del IVA desde 2029 sale de la prensa.
- **Batería (7.3b), hecha el 27 dic 2026:** `proteccionBateria.ts` hace la cuenta; `bateriaProyecto.ts` la saca del proyecto (`bateriaDe`) y dice de qué circuito cuelga (`circuitoBateria`). La pantalla, el unifilar, la memoria y las guías leen de ahí.
  - **La conexión se guarda** en `Project.pv.almacenamiento.conexion`. Sin ella, la memoria dice que falta y el unifilar no dibuja nada.
  - **La corriente** usa la raíz del rendimiento de ida y vuelta, como el año simulado, y la tensión mínima. Si la placa da más, manda la placa.
  - **El artículo 706 empieza en 60 V de continua o 50 V de alterna.** Una batería de 48 V puede quedar por fuera de su lado de continua: se usa como criterio, y la pantalla lo dice.
  - **En el unifilar,** `BateriaSym` (`src/diagram/bateria.tsx`) dibuja debajo del inversor y los textos del circuito bajan `altoBateria`. En las pestañas de estudios no se dibuja. `genKind: 'battery'` ya no sale con el símbolo de paneles.
- **Cargador de vehículo (7.5a), hecha el 27 dic 2026:** `cargadorVehiculo.ts` da el circuito y el alimentador; `cargadorProyecto.ts` lo compara con cada circuito del proyecto.
  - **Qué es un cargador:** `esVehiculo` (`demandaTablero.ts`) mira el tipo de carga `ev`, lo marcado en la protección contra falla a tierra o la clase de demanda.
  - **Conductor a 60 °C:** los terminales van por la columna de 60 °C y, además, la corriente real no pasa de esa columna corregida por ambiente. Por eso 48 A piden 4 AWG y no 6.
  - **Gestión de carga:** `factorGestion` baja la carga del tablero en `boardDiversity`, así que la acometida, el unifilar y el cuadro dicen lo mismo. Con un método de demanda escogido, el límite entra como carga del grupo de vehículos.
  - **El interruptor recomendado** usa 1,25 en los cargadores y en el alimentador de un tablero que solo tiene cargadores.
- **RETILAP (7.5b), hecha el 27 dic 2026:** rige la Resolución 40286 del 23 jun 2026, que es pública. `iluminacion.ts` compara un recinto con los lux y el VEEI; `alumbradoRecinto.ts` cuenta las luminarias de uno rectangular; `lugarCuarto.ts` dice qué fila le toca a cada tipo de cuarto y `alumbradoProyecto.ts` revisa los del plano.
  - **Se guarda en el cuarto** (`BuildingRoom.alumbrado`) lo que se usó al ponerle las luces. La memoria recalcula con las que haya puestas, así que borrar una se nota. Las que no tienen lúmenes ni vatios no se revisan, y lo dice.
  - **La vivienda** no tiene exigencia en sus áreas privadas: sale «Sin exigencia» y no «Cumple». Los corredores de un edificio con viviendas usan el VEEI de zonas comunes residenciales.
  - **Valores verticales** (tableros, estanterías): el método no los calcula y queda en «Revisar».
  - **El PDF** no está en la carpeta Normas. Si se pone allá con «RETILAP» y «Libro 3» en el nombre, una prueba compara las 178 filas; sin él se omite, y nunca ha corrido: desde el computador de la nube el Ministerio solo abre en el navegador.
- **Enlaces en Windows (7.1b), hecha el 25 dic 2026:** todo archivo nuevo se crea con `openNewFile` de `electron/safeFs.cjs`, y los registros se abren con `openToAppend`. La línea de comandos y la conexión local (`src/headless`) usan esas mismas funciones; sus tipos están en `electron/safeFs.d.cts`.
  - **Lo que se midió en Windows:** crear «solo si no existe» sobre un enlace que no lleva a nada no falla: crea el archivo al que apunta. Pasa con enlaces de archivo, de carpeta y con uniones, que cualquier usuario puede crear. Crear carpetas sobre un enlace sí falla, como en Linux.
  - **Código nuevo que cree archivos** usa esas funciones: una prueba falla si alguien más usa `wx` u `O_CREAT` por su cuenta en `electron/` o `src/headless/`.
  - **No se comparan los números del archivo** (`dev`, `ino`) para decidir si se guarda: en unidades de red o de la nube pueden cambiar, y guardar no puede depender de eso.
- **Respaldo (7.6a), hecha el 24 dic 2026:** `src/model/respaldoCompleto.ts` lee, compara y escribe; `src/components/Respaldo.tsx` es la pantalla, en el inicio y en Perfil y preferencias. El `.zip` trae `indice.json` con la suma SHA-256 de cada
  archivo, `proyectos/*.lvds` (los mismos de «Descargar archivo», que se abren sueltos), `puntos/` y `listas/`.
  - **Lleva:** proyectos, puntos de control, listas de precios, las demás bibliotecas (la tabla `LISTAS`) y los datos de la persona. **No lleva:** el modelo de la IA, la papelera, cambios sin guardar, documentos enlazados, plantillas de carpetas ni los pasos marcados en las guías.
    Tampoco el permiso para que un programa de IA lea la app: ese se da en cada equipo.
  - **Una biblioteca nueva** que guarde la persona se agrega a `LISTAS`; una prueba falla si falta una de las que se sincronizan en el PC.
  - **También recibe** varios `.lvds` a la vez y los `.lvds-backup` de un proyecto: es el camino para lo que se descargó a mano desde un APK viejo.
  - **Se prueba con la app de verdad** en `tools/respaldo/probar.mjs`: web, PC y Android, unos contra otros. En GitHub la corre `android-respaldo.yml` cuando cambia algo de esto.
  - **Camino con una sola desinstalación:** no instalar APK intermedios. El primero que traiga el respaldo debe salir ya con la clave fija, así que `android/firma/electria.p12.cifrada` tiene que estar en la rama de donde se arme, o ya en `main`.
    El APK instalado hoy (PR 30) no trae el respaldo: antes de desinstalarlo se descarga cada proyecto a mano. La lista de precios que usa cada proyecto va dentro de su archivo, y se recupera con «Guardar para otros proyectos».
- **Criterio de cada página (7.1c), hecha el 25 dic 2026:** `src/model/criterio.ts` dice si una página ya sigue las normas de Colombia, no depende de una norma, lleva etiqueta o se oculta. De ahí salen la etiqueta (`MarcaCriterio`), la cinta, el buscador, los documentos y el ingeniero junior.
  - **Una página nueva** no compila hasta que declare su criterio. Al adaptar una a la NTC 2050 se pasa a `co(...)` y la etiqueta desaparece de todas partes.
  - **Un documento nuevo** con cálculo de otra norma pasa su marca a `printDoc({ marca })`. Los formularios de otros países se quitan en `catalogueOf` (`exportCatalogue.ts`).
  - **Un valor por defecto** que dependa del país se decide por `project.perfil`, o por `enColombia()` donde no llega el proyecto. En `src/calc/co/heredados.test.ts` están los que se corrigieron.
- **Normas por leer:** arts. 392, 480, 625, 690, 705, 706 y 710 de la NTC 2050. Julián dejó un extracto en su Drive el 27 dic 2026, completo salvo el final del 710 (p. 838). El 460 sigue sin copia.

**Estado de las pruebas al cerrar la 7.4** (Linux, Node 22.24, 25 dic 2026): `npm test`, 10.311 pasan, 17 omitidas y 0 fallan; `typecheck`, `lint`, `check:normas` y `check:privacy` pasan.

**Estado de las pruebas al cerrar la 7.1b** (Linux, Node 22.24, 25 dic 2026): `npm test`, 10.151 pasan, 17 omitidas y 0 fallan; `typecheck`, `lint`, `check:normas` y `check:privacy` pasan. En Windows (Node 24, en GitHub) corre la misma suite.

**Estado de las pruebas al cerrar la 7.1c** (Linux, Node 22.24, 25 dic 2026): `npm test`, 10.133 pasan, 17 omitidas y 0 fallan; `typecheck`, `lint`, `check:normas` y `check:privacy` pasan.

**Estado de las pruebas al cerrar el plan** (Linux, Node 22.24, 24 dic 2026): `npm test`, 10.001 pasan, 17 omitidas y 0 fallan; `typecheck`, `lint` y `check:normas` pasan. El plan no cambia código.
