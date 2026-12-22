# CONTINUAR: estado de ElectrIA

Actualizado: 22 dic 2026 · Rama: `fase-0-arranque` · Base: LV Design Studio v2.559.0

**Siguiente tarea: 0.1, renombrar la app a ElectrIA.**

## Estado de las pruebas (línea base, sin cambios en la app)

Windows 11, Node 24.18.0, npm 11.16.0, Python 3.14.6.

| Comando | Resultado |
| --- | --- |
| `npm ci` | Pasa. Avisa de 10 vulnerabilidades (6 altas, 4 moderadas), sin revisar |
| `npm run typecheck` | Pasa |
| `npm run lint` | **Falla** en `check:public-site` por finales de línea; ESLint y `check:manual` pasan |
| `npm test` | **27 fallan**, 8.300 pasan, 25 omitidas (774 archivos, 22 con fallos) |

`npm test` se corrió en tres partes simultáneas (`--shard=1/3`, `2/3` y `3/3`), que juntas cubren la suite completa.

### Por qué fallan

1. **Finales de línea: 21 pruebas y el lint.** Git en Windows (`core.autocrlf=true`) convirtió los archivos a CRLF
   al clonar, y estas pruebas comparan texto exacto con LF. En un clon temporal con LF, el lint pasa y la suite da
   8.322 en verde, 5 fallos y 25 omitidas.
2. **Diferencias de Windows: 4 pruebas.** Esperan comportamiento de Linux o macOS (señales, enlaces, rutas `/tmp`):
   - `src/model/limits.test.ts`: espera `SIGKILL` y recibe `SIGTERM`.
   - `src/model/safeFs.test.ts`: un enlace plantado no produce `EEXIST`. Es un control de seguridad: revisar.
   - `src/headless/safeFiles.test.ts`: escribe sobre el nombre de un enlace plantado. También es de seguridad: revisar.
   - `src/headless/live.test.ts`: espera una ruta `/tmp/...sock`.
3. **Límite de 5 s: 2 pruebas.** `src/database/catalog.test.ts` y `src/components/SldExportDialog.test.tsx` se pasan
   del tiempo con el equipo cargado. Ambas pasaron al repetirlas aparte.

Ningún fallo apunta a un error en las fórmulas.

### Pendiente de decisión

- **Finales de línea.** Propuesta: agregar un `.gitattributes` con `* text=auto eol=lf` y volver a extraer los archivos,
  antes de la 0.1. Sin eso, en Windows no se distingue un fallo nuevo de los 21 conocidos.
- **`tools/ingest` y Python.** Los motores Python opcionales declaran probado de 3.9 a 3.12 y el PC tiene 3.14.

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
| `tests/`, `scripts/` | Pruebas de PDF, Electron y rendimiento; controles de CI |
| `.github/workflows/` | `ci.yml` (seguridad y pruebas), `beta-release.yml` (instaladores), `pages.yml` (web) |

Para ubicar un módulo: `docs/architecture/00-index.md` y luego solo el documento de ese módulo.
Las reglas originales de LV Design Studio se leen con `git show upstream/main:AGENTS.md`.

## Fase 0: cimientos

- [x] **Arranque:** línea base, `AGENTS.md`, `CLAUDE.md`, `CONTINUAR.md` y `.gitignore`.
- [ ] **0.1 (siguiente)** Renombrar la app a ElectrIA: nombre, íconos provisionales y package id `co.electria.app`,
  sin romper el perfil IEC. El nombre actual aparece en unos 93 archivos, incluidas pruebas; el formato `.lvds` y los
  avisos de licencia se conservan.
- [ ] **0.2** Agregar Capacitor y un workflow que compile un APK arm64 de depuración y lo suba como artefacto
  (a mano y en cada PR).
- [ ] **0.3** Sistema de diseño: tokens de color oscuro y claro, fuentes locales (Space Grotesk, Inter, JetBrains Mono)
  y los componentes Tarjeta de cálculo, Chip de norma, Medidor de límite y Sello.
- [ ] **0.4** Página `/estilo` con todos los componentes, en oscuro y claro, a 390 px y 1440 px.
- [ ] **0.5** `tools/ingest`: leer los PDF de `NORMAS_DIR`, cortar por artículo y guardar una base SQLite local con
  búsqueda de texto. Empezar solo con el RETIE (4 libros y anexos).
- [ ] **0.6** Prueba que falle si un PDF de normas entra al repositorio. La parte del `.gitignore` ya está hecha. La
  prueba debe permitir los 45 PDF propios de `docs/pdf-phase*/` y `output/pdf/`.

**La fase cierra cuando** el APK compila en Actions e instala en un Android real, `/estilo` está aprobada y buscar
"puesta a tierra" en la base del RETIE devuelve artículos con número y página.
