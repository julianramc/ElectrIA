# CONTINUAR: estado de ElectrIA

Actualizado: 22 dic 2026 · Rama: `fase-0-2-capacitor` · Base: LV Design Studio v2.559.0

**Siguiente tarea: 0.3, sistema de diseño.** La 0.2 está hecha en su rama, pendiente de unir a `main`.

## Estado de las pruebas

Windows 11, Node 24.18.0, npm 11.16.0, Python 3.14.6.

| Comando | Al clonar | Después de la 0.2 |
| --- | --- | --- |
| `npm ci` | Pasa; avisa de 10 vulnerabilidades (6 altas, 4 moderadas), sin revisar | Sin cambios |
| `npm run typecheck` | Pasa | Pasa |
| `npm run lint` | Falla | **Pasa** |
| `npm test` | 27 fallan, 8.300 pasan, 25 omitidas | **5 fallan, 8.330 pasan, 25 omitidas** |
| `npm run test:pdf` y `npm run test:electron` | Pasan (37 y 14) | Pasan (37 y 14), medidas en la 0.1 |
| Empaquetar para Windows | Sin medir | Pasa, medido en la 0.1: `release/win-unpacked/ElectrIA.exe` |

`npm test` se corrió en tres partes simultáneas (`--shard=1/3`, `2/3` y `3/3`), que juntas cubren la suite completa.

### Fallos conocidos

1. **Diferencias de Windows: 4 pruebas, fallan siempre.** Esperan comportamiento de Linux o macOS:
   - `src/model/limits.test.ts`: espera `SIGKILL` y recibe `SIGTERM`.
   - `src/model/safeFs.test.ts`: un enlace plantado no produce `EEXIST`. Es un control de seguridad: revisar.
   - `src/headless/safeFiles.test.ts`: escribe sobre el nombre de un enlace plantado. También es de seguridad: revisar.
   - `src/headless/live.test.ts`: espera una ruta `/tmp/...sock`.
2. **Límite de 5 s: 3 pruebas, solo con el equipo cargado.** Cuántas fallan varía. Pasan al correr su archivo aparte:
   `src/database/catalog.test.ts`, `src/components/SldExportDialog.test.tsx` y, en `src/headless/safeFiles.test.ts`,
   "a listing reads at most 1000 files".

Ningún fallo apunta a un error en las fórmulas. Cualquier otro fallo es nuevo y hay que investigarlo.

### Finales de línea (resuelto)

Git en Windows convertía los archivos a CRLF y eso rompía 21 pruebas y el lint. `.gitattributes` fija LF, salvo en
8 planos DXF y `LICENSE-APACHE`, que se conservan como vienen del proyecto original.

### Pendientes de Android

- **Exportar archivos no funciona (importante).** "Download file" muestra "Downloaded" pero no crea nada, porque Android
  ignora ese tipo de descarga. Lo mismo se espera de los PDF, Excel y Word. Solución propuesta: `@capacitor/filesystem`
  y `@capacitor/share` detrás de `src/util/files.ts` y `downloadProjectFile` (`src/util/webApp.ts`).
- **Firma.** Cada APK de Actions trae una clave de depuración distinta: para instalar uno nuevo hay que desinstalar el
  anterior, y con él se borran los proyectos. Hace falta una clave fija antes de usarlo en serio.
- **Barras del sistema.** Salen blancas sobre la app oscura; ajustarlas con los tokens de la 0.3.
- **Copia de seguridad.** `allowBackup` está activo: Android puede guardar los proyectos en la cuenta de Google.

### Pendiente de decisión

- **Versión.** Sigue en 2.559.0, la de LV Design Studio. Falta decidir desde qué número arranca ElectrIA.
- **Página web.** `pages.yml` publica la web en cada cambio a `main`. Sus capturas, video y textos son del proyecto
  original: revisarlos o desactivar ese workflow antes de subir a GitHub.
- **Versión de Python.** Los motores Python opcionales declaran probado de 3.9 a 3.12 y el PC tiene 3.14.

## Normas

- `NORMAS_DIR` existe y su carpeta es accesible: **260 PDF** y 3 `.txt`, sin subcarpetas.
- El plan contaba 244 PDF; después se agregaron las guías GM, los anexos y la CREG 174.
- `RA8-002.pdf` sigue sin renombrar al formato `NC-RA8-002...`; hace falta antes de la 0.5.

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
  - Los enlaces ya apuntan a `julianramc/electria`, que no existe hasta el paso 5 del plan.
- [x] **0.2** App Android con Capacitor 9.2 (`android/`, `capacitor.config.json`) y workflow `android-apk.yml`, a mano y
  en cada PR. El APK compila en el PC y se probó en un emulador con Android 14 en modo avión: abre, carga y calcula el
  ejemplo, y conserva un proyecto guardado al cerrar la app.
  - Falta correr el workflow en GitHub (necesita el repositorio del paso 5) e instalar en un celular real.
  - Compilar en el PC: `npm run android:sync` y luego, en `android/`, `./gradlew assembleDebug`.
- [ ] **0.3 (siguiente)** Sistema de diseño: tokens de color oscuro y claro, fuentes locales (Space Grotesk, Inter, JetBrains Mono)
  y los componentes Tarjeta de cálculo, Chip de norma, Medidor de límite y Sello.
- [ ] **0.4** Página `/estilo` con todos los componentes, en oscuro y claro, a 390 px y 1440 px.
- [ ] **0.5** `tools/ingest`: leer los PDF de `NORMAS_DIR`, cortar por artículo y guardar una base SQLite local con
  búsqueda de texto. Empezar solo con el RETIE (4 libros y anexos).
- [ ] **0.6** Prueba que falle si un PDF de normas entra al repositorio. La parte del `.gitignore` ya está hecha. La
  prueba debe permitir los 45 PDF propios de `docs/pdf-phase*/` y `output/pdf/`.

**La fase cierra cuando** el APK compila en Actions e instala en un Android real, `/estilo` está aprobada y buscar
"puesta a tierra" en la base del RETIE devuelve artículos con número y página.
