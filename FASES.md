# FASES: lo que falta de ElectrIA, tarea por tarea

Actualizado: 24 dic 2026. Es la guía para seguir desde Claude Duet, Claude Code o cualquier otro agente.

- **Reglas:** `AGENTS.md`. Se cumplen sin excepción.
- **Estado y decisiones ya tomadas:** `CONTINUAR.md`. Leerlo completo antes de cada tarea.
- **Este archivo:** qué falta en cada fase, con qué se hace y cuándo se da por terminado.

| Fase | Estado | Falta |
| --- | --- | --- |
| 0. Cimientos | Casi cerrada | Revisar el APK en un celular real; clave fija, barras y `allowBackup` pasan a la 7.1a |
| 1. Perfil Colombia | Cerrada | Nada que bloquee; quedan mejoras anotadas |
| 2. Solar y conductores | Hecha | Ninguna |
| 3. Protección y memorias | Lista | 3.1 a 3.6 hechas |
| 4. Media tensión | Hecha | Ninguna |
| 5. Copiloto IA y rayos | En curso | Probar la 5.2 en el celular, y 5.6 (falta la norma) |
| 6. Pulido y publicación | En curso | 6.3 y 6.5 |
| 7. Consolidación v1.0 e ingeniería avanzada | En curso | Hecha la 7.2a, con su ajuste a 90 °C; Julián dice cuál sigue |
| G. Guías de instalación | En curso | G.1 a G.4, G.6 y G.7 hechas; falta G.5 |

**Lo que sigue depende de Julián:** probar la IA en su celular (5.2), la 6.3 (publicar la página) y la 6.5 (sacar la versión 1.0). La 5.6 espera la NTC 4552.
Lo único que un agente puede tomar hoy es la Fase 7, y solo la tarea que él indique.

## Cómo tomar una tarea

1. Leer `AGENTS.md`, `CONTINUAR.md` y la tarea en este archivo.
2. Crear una rama por tarea: `fase-7-2a-tuberia-compartida`, por ejemplo. Partir de `main`; si la tarea de la que depende todavía no está unida, partir de
   su rama.
3. `npm ci` y `npm test`. No debe fallar ninguna, ni en Windows ni en Linux. En un Windows sin permiso para crear enlaces, las pruebas de enlaces se omiten.
4. Escribir primero las pruebas con el valor esperado y su fuente, y después el cálculo.
5. Correr `npm run typecheck`, `npm run lint`, `npm test` y `npm run check:normas`. Si cambió la interfaz: capturas en 390 y 1440 px, oscuro y claro.
6. Actualizar `CONTINUAR.md` y marcar la tarea aquí. Abrir un PR; Julián lo revisa y lo une.

Una tarea la hace un solo agente a la vez, en su propia rama.

### Prompt para Claude Duet

```text
En julianramc/ElectrIA haz la tarea <número> de FASES.md.
Lee antes AGENTS.md, CONTINUAR.md y FASES.md. Trabaja en una rama nueva y abre un PR.
No unas nada a main. Si falta un valor de norma, no lo inventes: márcalo como pendiente y dímelo.
```

### Lo que un agente en la nube no tiene

- **Las normas.** Los PDF no están en el repo ni pueden entrar. Hay que leerlos de la carpeta Normas del Drive de Julián, o pedirle los
  valores. Las pruebas que comparan contra los PDF se omiten solas si no existe `NORMAS_DIR`.
- **La base de búsqueda del RETIE** (`datos/normas.sqlite`): se arma con `npm run normas:ingest` y necesita los PDF. El texto del RETIE ya va en la app (`src/data/retie/`).
- **Los repositorios de referencia** (`../referencias/`). Se clonan aparte: `pvlib/pvlib-python`, `NatLabRockies/SAM` y `NatLabRockies/ssc`, los tres BSD 3.

### Trampas conocidas

- Todo texto nuevo de una pantalla heredada va con `tr()` y su traducción en `src/idioma/es.json`. Los módulos de `src/calc/co` y
  `src/calc/fv` se escriben directamente en español. Nunca comparar contra un texto que ya pasó por `tr()`.
- El motor guarda las fases como R, Y y B; en Colombia se muestran A, B y C.
- El perfil IEC heredado se conserva: `perfil` ausente significa IEC y sus resultados no pueden cambiar.
- Antes de escribir un módulo nuevo, buscar en `src/calc/`: el proyecto original ya trae mucho, casi siempre con criterio IEC. Se
  adapta el método y se cambian las tablas; no se dan por válidos sus valores para Colombia.
- El script `tools/solar/nsrdb.py` no es parte de la app: sirve para preparar datos y pruebas.

## Fase 0: cimientos

- [x] **Compilar el APK en GitHub:** Actions, `android-apk.yml`, a mano o al abrir un PR.
- [ ] **Instalarlo en un celular real** y revisar abrir, guardar, exportar un PDF y la fluidez.
- [ ] **Clave de firma fija.** Sin ella, cada APK obliga a desinstalar el anterior y se borran los proyectos. La clave va en los secretos de GitHub, nunca en el repo.
- [ ] **Barras del sistema en Android:** salen blancas sobre la app oscura.
- [ ] **Decidir** si se deja activa la copia de seguridad de Android (`allowBackup`).
- [x] **Tabla 3.5.b del RETIE** (colores en corriente continua): `src/norms/tables/retie-3-5-b.json`; la usan las guías solares.
- [ ] **Artículo en el panel lateral:** el chip de norma ya abre el panel; falta mostrar el texto del RETIE.

**Cierra cuando** el APK compila en Actions e instala en un Android real, Julián aprueba la página `/estilo` y buscar "puesta a tierra" devuelve artículos
con número y página (esto último ya funciona).

## Fase 1: perfil Colombia (cerrada)

Mejoras que quedaron anotadas; ninguna bloquea la Fase 2:

- [x] **Cortocircuito en 120/240 V:** hecho con la 3.2.
- [ ] **Otros estudios en 120/240 V** (`SIN_ADAPTAR` en `src/calc/sistema.ts`): lazo de tierra, arranque de motores, flujo desbalanceado, plantas, por unidad, factor de potencia, solar y OpenDSS.
- [x] **Corridas en paralelo:** se puede decir que cada una va en su propio tubo (hecho en la 2.7).
- [x] **Tierra de equipos:** crece con las fases, 250.122(B) (hecho en la 2.7).
- [x] **Varios circuitos en la misma tubería:** se juntan en el cuadro de cargas (hecho en la 7.2a).
- [x] **Precios:** la app trae precios de referencia en pesos, publicados o estimados y marcados (3.6). Julián puede poner los suyos encima.

## Fase 2: solar y conductores

### Hecho

- [x] **2.1** Cálculo de un instante en `src/calc/fv/`: posición solar, irradiancia inclinada, temperatura de celda y potencia. Con el año típico de Medellín y
  5 kWp coincide con pvlib en más de 10 cifras. Ninguna pantalla lo usa todavía.
- [x] **2.2** Datos de radiación por ubicación: 32 capitales en la app, sin internet, y archivo importado para cualquier otro sitio. Se guardan en el proyecto. Medellín da
  1.837 kWh/m² al año. Las decisiones están en `CONTINUAR.md`.
- [x] **2.3** Simulación de un año, hora por hora, en la página Solar y también en 120/240 V: energía de cada mes, kWh/kWp, relación de desempeño y cada pérdida
  editable. 5 kWp en Medellín dan 6.613 kWh al año, igual que pvlib. Queda pendiente dar P50 y P90 con varios años reales.
- [x] **2.4** Consumo y batería en la página Solar: autoconsumo, consumo cubierto, sobrantes y faltantes hora por hora, y sistemas aislados con días de autonomía. El
  consumo sale de la factura y de una curva del día, medida o escrita por el usuario.
- [x] **2.5** Excedentes con la CREG 174 de 2021 en la página Solar: crédito de energía, venta de lo que pasa del crédito y ahorro del año, con los cambios de 2025. Las
  tarifas las escribe el usuario. Revisar si la CREG ya expidió la regla del MCm antes de volver a tocarla (ver `CONTINUAR.md`).
- [x] **2.6** Demanda del tablero en el cuadro de cargas: método general y opcional de la NTC 2050 (sección 220) y curvas de EPM (RA8-009). Muestra el factor de cada tipo
  de carga y lo aplica a la acometida. Pasa los ejemplos D1(a), D2(b), D3 y D4(a) de la norma y los de EPM. Falta confirmar unas filas contra la página (ver `CONTINUAR.md`).
- [x] **2.7** Calibre y tubería: tubo mínimo de cada circuito según el capítulo 9, corridas en tubos separados, tierra que crece con las fases y metros de tubería en las cantidades. También hay dos cálculos sueltos
  en Cálculos rápidos. Pasa el ejemplo D3(a) de la norma, siete casos publicados y las cantidades del Anexo C.
- [x] **2.8** Regulación por tramos: acometida, alimentadores y ramal, con lo que obliga el RETIE y lo que recomienda la NTC 2050. Pasa cuatro circuitos de libro y las constantes de EPM. Las dos filas dañadas de HE-01-1 quedaron explicadas en `CONTINUAR.md`.

**Cerrada:** 5 kWp en Medellín da la energía anual a menos de 3 % de pvlib, y calibres y regulación pasan más de tres casos de libro cada uno.

## Fase 3: protección y memorias

**Necesita de Julián:** nada para seguir. Si tiene su lista de precios en pesos, reemplaza a la de referencia (3.6).

- [x] **3.1** Protecciones: qué circuitos exigen GFCI o diferencial y si lo tienen, coordinación por corriente entre interruptores en serie, y el circuito de un motor con interruptor o fusible. Pasa el ejemplo D8 de la NTC 2050.
  Falta confirmar la tabla 430.250 de 3 hp en adelante (ver `CONTINUAR.md`).
- [x] **3.2** Cortocircuito en baja tensión con el transformador que alimenta, incluido el de devanado partido en 120/240 V, y la capacidad de cada interruptor. Coincide con los ejemplos de Bussmann y con el modelo de tres devanados de Kersting.
  Falta compararlo con pandapower (el caso trifásico; pandapower no modela el devanado partido).
- [x] **3.3** Puesta a tierra: varillas y malla, resistencia, tensiones de paso y contacto y conductores, con los valores del RETIE Libro 3 y el método de la IEEE 80. Pasa el ejemplo de la guía GM-04 de EPM y el ejercicio B.1 de la IEEE 80.
  Falta compararla con la herramienta HE-04 de CENS, que no apareció en la carpeta de normas.
- [x] **3.4** Acometidas de EPM: aérea y subterránea, medida directa y semidirecta, con medidor, transformadores de corriente, interruptor, cable, caja o tablero y tubería. Normas RA8-012, RA8-020 y RA8-030, solo valores y referencias.
  La medida indirecta se reconoce, pero sus transformadores van en la fase 4.
- [x] **3.5** Memoria de cálculo: junta los `pasos` y `referencias` de cada `Resultado` y exporta a PDF y Word, con el formato de los informes que ya había. El aviso de que es un prediseño sale siempre.
  Los conductores llevan tabla y norma, pero no pasos: el motor heredado no los da.
- [x] **3.6** Presupuesto: cantidades del proyecto como se compran en Colombia, precios en pesos, AIU e IVA, y exportación a Excel con fórmulas y a PDF. Trae precios de referencia de tiendas de Colombia, con fuente y fecha; lo que no tiene precio publicado va estimado y marcado, y los precios propios mandan.

**Cierra cuando** el proyecto de ejemplo exporta memoria y presupuesto, y cada valor de la memoria enlaza a su numeral.

## Fase 4: media tensión

**Normas:** EPM RA1, RA2, RA3, RA6, GM-05, GM-09, GM-12 y SOP-01-2. Falta bajar las tablas de tendido ANX 12 B a E, de la página de EDEQ (capítulo 8).

- [x] **4.1** Transformadores: potencia por demanda y crecimiento, fusible e interruptor máximos, pérdidas, caída y factor K, y un botón que lo deja en el proyecto. Pasa los ejemplos de las guías GM-05 y GM-02 de EPM.
  Falta confirmar la Tabla 450.3(A) en el PDF de la NTC 2050 (ver `CONTINUAR.md`).
- [x] **4.2** Redes aéreas de 13,2 kV: caída, carga del conductor y pérdidas por tramo, con ramales trifásicos y monofásicos, y el calibre más pequeño que cumple. Pasa el ejemplo de media tensión de la guía GM-01 de EPM.
  Falta comparar las filas de la tabla ACSR con el catálogo de CENTELSA (ver `CONTINUAR.md`).
- [x] **4.3** Estructuras: 18 normas de EPM como datos, y la app escoge la de cada poste según el vano, el giro y el conductor. Cuenta postes, retenidas y puestas a tierra. Los dibujos son propios.
  Falta la norma NC-RA3-433: el archivo de Drive con ese nombre trae la 422.
- [x] **4.4** Retenidas: tensión de los cables con viento, fuerza en los giros y finales, cable, varilla y sitio del ancla, con su dibujo a escala y la tabla de tendido. Pasa el ejemplo de la NC-RA6-001.
  Falta el documento de parámetros meteorológicos de EPM; mientras tanto las temperaturas se escriben a mano.

**Cierra cuando** un ramal aéreo de ejemplo sale con regulación, pérdidas, estructuras y esquema de retenidas.

## Fase 5: copiloto IA y rayos

**Regla central:** la IA busca, explica y cita. Ningún número sale del modelo.

- [x] **5.1 Búsqueda por significado** sobre el RETIE, dentro de la app y sin internet, con raíces de palabras y sinónimos del oficio.
  El plan decía un modelo de vectores: desde la 5.8 lleva una red pequeña propia, entrenada con preguntas sobre cada párrafo (`npm run ia:entrenar`).
- [ ] **5.2 Modelos locales.** Hecha, por probar en el celular real. llama.cpp en Android y Ollama en el PC detrás de una sola interfaz (`src/ia/equipo.ts`). El motor es el mismo de PocketPal AI (MIT), sin copiar su código. El modelo se escogió con
  133 preguntas de desarrollo y un examen de 75 nuevas (`docs/ia-local.md`). **Falta** medir la velocidad y la memoria en el celular de Julián.
- [x] **5.3 Herramientas para el modelo.** 14 cálculos del motor con nombre, descripción y esquema de entradas, y dos para consultar el RETIE. También las ofrece el servidor MCP.
- [x] **5.4 Pantalla de consulta.** Respuesta con cita, chips de norma que abren el artículo, tablas y figuras como se publicaron, y Tarjetas de cálculo. Funciona sin modelo: con el de la 5.2 se podrá preguntar con más libertad.
  El asistente actual (`src/assistant/`) entiende órdenes fijas en español, sin modelo.
- [x] **5.5 Banco de 50 preguntas** con respuesta y numeral esperados: `npm run normas:medir`. Con lo entrenado en la 5.8 cita bien 47 de primera y 50 entre las tres primeras.
  Conviene sumarle preguntas reales de obra.
- [ ] **5.6 Riesgo por rayos** según NTC 4552. Falta esa norma: sin ella, la tarea se salta. `lightningRisk.ts` ya existe con criterio internacional. Charlightning es GPL: solo para comparar resultados.

- [x] **5.7 Agentes para usar la app.** Cinco agentes (norma, cálculo, proyecto, guía de la app y conversación) que buscan, calculan, preparan cambios en un borrador y llevan a la pantalla. La persona aplica los cambios.
- [x] **5.8 Precisión de la IA.** 38 tablas del RETIE en el código, que la app contesta sin el modelo; el buscador entrenado con 12.408 preguntas, y un examen nuevo de 627. E4B acertó 554 (88 %; la versión anterior, 50 %): cálculos 83 de 86, tablas 276 de 306, norma abierta 93 de 117. Después de corregir, en otras 423 de tablas, cálculos y app acertó 401 (95 %). Sin entrenar el modelo grande: la decisión de dónde hacerlo es de Julián.

**Cierra cuando** 45 de 50 preguntas citan el numeral correcto y ninguna respuesta trae un número que no venga del motor.

## Fase 6: pulido y publicación

- [x] **6.1 Rendimiento.** Abre en menos de 2 s en un celular de gama media y recalcula 50 circuitos en menos de 300 ms.
  Se cumple en el navegador con el procesador frenado cuatro veces (1,1 s y 81 ms). Falta medirlo en un celular real.
- [x] **6.2 Accesibilidad.** Contraste AA, zonas de toque de 44 px o más y formularios que funcionen con lector de pantalla. Falta probarla con TalkBack en un celular real.
- [ ] **6.3 Demo web** en GitHub Pages, sin normas con derechos de autor. Las capturas y los textos ya son nuestros; falta que Julián la publique.
- [x] **6.4 README en español** con capturas, un GIF del flujo completo, licencias de terceros y aviso de prediseño.
- [ ] **6.5 Versión 1.0** con notas de versión.

**Cierra cuando** un colega ingeniero usa la app una semana en obra sin errores que bloqueen, y la demo está publicada.

## Fase 7: consolidación v1.0 e ingeniería avanzada para Colombia

Pedida por Julián el 24 dic 2026 después de revisar toda la app. Él dice con qué tarea se sigue. **Hecha:** 7.2a.

**Reglas de la fase**, además de `AGENTS.md`:

- Una rama y un PR por cada letra de abajo (`fase-7-2a-tuberia-compartida`). Parten de `main` cuando el PR 32 y el de este plan estén unidos; antes, de `fase-7-plan`.
- Cálculo puro en `src/calc/co/` o `src/calc/fv/`, con `Resultado<T>`, unidades en los nombres y mínimo 3 pruebas por función nueva, cada una con su valor esperado y su fuente.
- Un dato nuevo del proyecto es opcional. Si falta, el resultado es el mismo de hoy; el perfil IEC no cambia en nada.
- Lo que no se ha leído en la página de la norma va con `pendiente: true`, y se le avisa a Julián. En esta fase, "por leer" quiere decir eso.

| Rama | Qué entrega | Espera |
| --- | --- | --- |
| 7.1a | APK de versión, firmado y listo para publicar | `CLAVE_APK`, que guarda Julián |
| 7.1b | Protección contra enlaces plantados en Windows | Hecha |
| 7.1c | Herramientas IEC y DEWA marcadas en perfil Colombia | Hecha |
| 7.2a | Varios circuitos en una misma tubería | Hecha |
| 7.2b | Varios circuitos en una bandeja | El art. 392 |
| 7.3a | Barraje con inyección solar (regla del 120 %) | El art. 705 |
| 7.3b | Batería en el unifilar y en la memoria | Los arts. 480, 690, 706 y 710 |
| 7.3c | Análisis financiero solar | Nada |
| 7.4 | Guías de ducha y motor con el motor de cálculo | Nada; la tabla 430.250 limita los motores trifásicos |
| 7.5a | Cargador de vehículo eléctrico | El art. 625 |
| 7.5b | Alumbrado con RETILAP | Sí de Julián a llevar valores del RETILAP al repo |
| 7.6a | Respaldo completo en `.zip` | Hecha |
| 7.6b | Lista de pre-inspección RETIE | Nada; mejora con 7.2a, 7.3a y 7.5a |
| 7.7a | Selector de operador de red | Nada; los datos de otros operadores los pasa Julián |
| 7.7b | Búsqueda del RETIE: cuidar y mejorar lo que ya hay | Nada |

**Orden sugerido:** 7.4, 7.5b, 7.3c, 7.6b, 7.7a y 7.7b. La 7.1a va apenas esté la clave. La 7.2b, la 7.3a, la 7.3b y la 7.5a, cuando lleguen las páginas de la NTC 2050.

**Por qué sigue la 7.4:** une las guías con el motor de cálculo que ya existe, y no espera nada.

### 7.1 Empaquetado y seguridad v1.0

**Ya está** (PR 32): `android-apk.yml` compila, corre las pruebas de Java y firma en un trabajo aparte, el único que ve el secreto `CLAVE_APK`. Sin el secreto, el APK sale con `clave-temporal` en el nombre. La Tabla 3.5.b del
RETIE está en `src/norms/tables/retie-3-5-b.json`, leída de la resolución, y la usan las guías solares.

- [ ] **7.1a APK de versión.** Hoy se firma una compilación de depuración.
  - **Falta:** `assembleRelease` (con `minifyEnabled`, que puede borrar los complementos propios: hay que escribir sus reglas y probar en el Android simulado), un `versionCode` que suba solo (hoy es 1 fijo), y un artefacto con
    APK, suma SHA-256 y notas, listo para adjuntar a una versión. De paso, lo que quedó de la Fase 0: las barras blancas del sistema y la decisión sobre `allowBackup`.
  - **Una sola clave:** se usa la cifrada de `scripts/clave-apk.sh`, que Julián ya aprobó. Con una segunda, los celulares no podrían actualizar.
  - **Publicar no es automático:** una versión de GitHub es pública. El workflow deja el borrador y Julián lo publica.
  - **Archivos:** `.github/workflows/android-apk.yml`, `android/app/build.gradle`, `android/app/proguard-rules.pro`, `scripts/clave-apk.sh`, `scripts/beta-release.mjs`, `tests/androidApp.test.ts`.
  - **Depende de:** `CLAVE_APK`. Sirve a la 6.5.
  - **Cierra cuando** el APK de versión se instala encima del anterior sin perder proyectos, abre, guarda, exporta un PDF y usa la IA en un Android; y sin el secreto el workflow sigue entregando el APK temporal.
- [x] **7.1b Enlaces plantados en Windows** (25 dic 2026). La app, la línea de comandos y la conexión local ya no crean ni escriben archivos a través de un enlace en Windows, igual que en Linux.
  - **La causa:** el código confiaba en que crear un archivo sobre un enlace roto diera `EEXIST`. En Windows no da ese error: crea el archivo al que apunta el enlace. Medido en un Windows de GitHub, también con uniones, que no piden permisos de administrador.
  - **El arreglo está en un solo sitio,** `electron/safeFs.cjs`: se mira el nombre antes de crear y, después de abrir y antes de escribir, se comprueba que el archivo quedó ahí y en su carpeta. Lo usan la app, `src/headless/`, el registro de errores y las claves de la conexión local.
  - **De paso:** la clave de la conexión con el proyecto abierto se escribía en un archivo temporal de nombre fácil de adivinar, y eso seguía un enlace en cualquier sistema. Ahora el nombre es al azar.
  - **Pruebas:** las dos que fallaban pasan sin cambiarlas; `src/model/safeFsNewFile.test.ts` suma 18, con el enlace que aparece justo al abrir. Siete que se omitían en Windows ya corren allá. Las otras dos que solo fallaban en Windows quedaron corregidas.
  - **CI:** el trabajo `windows` de `ci.yml` corre toda la suite en `windows-latest`.
- [x] **7.1c Herramientas con criterio IEC o DEWA** (25 dic 2026). En perfil Colombia cada página, tarjeta e informe dice con qué norma trabaja. En perfil IEC nada cambia.
  - **La lista está en un solo sitio,** `src/model/criterio.ts`: 16 páginas ya siguen RETIE, NTC 2050 o EPM; 20 no dependen de una norma; 15 llevan etiqueta y 2 se ocultan. Una página nueva no compila hasta que diga su criterio.
  - **Con etiqueta:** edificio, evaluación de carga y plan de espacios (valores típicos); transformador y planta, media tensión, flujo de carga, blindobarra, factor de potencia, esquema de tierras, rayos, bandejas, gabinetes y reportes de estudios (IEC); UPS (IEEE); corrientes débiles (norma británica).
    También seis tarjetas dentro de páginas adaptadas: lazo de falla a tierra, selectividad con curvas genéricas, cadenas solares, cálculos rápidos, iluminación de un cuarto y luz de emergencia; y los cuadros con formato de Dubái.
  - **Ocultas:** Área de subestación (formulario DM-D-013 de Dubái) y Referencias de diseño (DEWA, ADDC, EtihadWE, IEC, BS 7671). No se borró nada: Ajustes del proyecto dice cuáles son y vuelven a salir en perfil IEC.
  - **La marca sale también** en la cinta, el buscador, el centro de exportación, los PDF, Word y Excel, y en lo que responde el ingeniero junior.
  - **Valores heredados que se usaban como si fueran de Colombia, corregidos:** red de media en 11 kV (13,2); tamaños de transformador de DEWA (Tabla 5 de la GM-02 de EPM); «no cumple» por los 0,4 s de la IEC 60364-4-41 (advertencia); radio del pararrayos con cebado (el RETIE lo cuenta como Franklin);
    sintonía del banco a 50 Hz (227 Hz, no 189); cable armado en los cuadros (THHN/THWN-2); notas del plano, preámbulos del presupuesto y métodos de los informes que citaban IEC, BS o DEWA; áreas de Dubái en el informe de concepto; 139 V a neutro en una red 120/240 (120).
  - **Queda con etiqueta hasta leer la norma:** bandejas (art. 392), condensadores (art. 460), cadenas solares (art. 690) y rayos (NTC 4552).
  - **Pruebas:** `src/AppCriterio.test.tsx` recorre todas las páginas de la app en los dos perfiles; `src/model/criterio.test.ts`, `src/docs/criterioInformes.test.ts` y `src/calc/co/heredados.test.ts`.

### 7.2 Varios circuitos en una misma canalización

**Ya está:** tubo mínimo y llenado (`src/calc/co/tuberia.ts`), factor de la Tabla 310.15(B)(3)(a) (`src/calc/co/ampacidad.ts`) y tubería por circuito (`src/calc/co/tuberiaCircuito.ts`).

- [x] **7.2a Tubería compartida.** En el cuadro de cargas se marcan los circuitos que van juntos y se ve qué calibres suben antes de cambiar nada. La app cuenta los conductores con corriente, baja la ampacidad de todos, escoge el tubo por
  el llenado conjunto y lleva todo al cuadro, las cantidades y la memoria. Cinco ramales de 120 V dan 10 conductores y factor 0,50; 20 m compartidos por tres circuitos suman 20 m de tubo. Un proyecto sin tuberías compartidas da lo mismo de antes.
  Falta leer 310.15(B)(5), para saber cuándo no cuenta el neutro, y confirmar 250.122(C), la tierra común (ver `CONTINUAR.md`).
  - [x] **Ajuste a 90 °C** (24 dic 2026): la ampacidad se corrige desde la temperatura del aislamiento escogido, en todos los circuitos del proyecto, con el tope de los terminales. Falta confirmar la Tabla 310.104(A).
- [ ] **7.2b Bandeja portacables.** Va aparte porque la regla es otra: el llenado de una bandeja no es el 40 % del capítulo 9 sino el del art. 392 (392.22), y el factor por agrupamiento no se aplica contando todos los
  conductores de la bandeja (392.80). Hoy la app la dimensiona con los factores de la IEC 60364-5-52.
  - **Falta:** leer el art. 392 y pasar la bandeja a ese criterio en perfil Colombia. El RETIE L3 3.17.6.2 permite adoptar el montaje de la IEC: mientras no esté el artículo, queda la IEC con su etiqueta (7.1c).
  - **Archivos:** `src/calc/cableTray.ts`, nueva tabla `ntc-2050-392.json`, y los de la 7.2a.
  - **Cierra cuando** un ejemplo publicado de bandeja con cable multiconductor y otro con monoconductores dan el ancho y la ampacidad esperados.

### 7.3 Solar avanzado

**Ya está:** simulación anual, batería por balance de energía (`src/calc/fv/bateria.ts`), liquidación CREG 174 (`src/calc/co/creg174.ts`), precios y presupuesto. La regla del 120 % solo aparece como texto en las guías solares; ningún cálculo la revisa.

- [ ] **7.3a Barraje con inyección solar.** Verificación de 705.12(B)(2)(3) en el tablero donde entra el inversor.
  - **Falta:** separar en el tablero la corriente del barraje y la del interruptor principal (hoy es un solo dato, `ratedCurrentA`). La cuenta usa 125 % de la salida del inversor, y el 120 % solo vale con el interruptor solar en la punta opuesta al principal:
    la app lo pregunta y lo deja en la memoria con el aviso que debe llevar el tablero. También las otras opciones del numeral, como la suma de interruptores.
  - **Archivos:** nuevo `src/calc/co/barrajeSolar.ts`; `src/types.ts`, `src/model/pvFeeder.ts`, `src/components/studies/SolarStudy.tsx`, `src/docs/memoria.ts`, `src/guias/solarRed.ts` y `solarMicro.ts` (toman el número del cálculo).
  - **Norma:** art. 705 por leer. Los ejemplos se arman cuando se confirme el texto.
  - **Cierra cuando** un tablero que cumple, uno que no y uno que solo cumple con el interruptor en la punta opuesta dan lo esperado, y el que no cumple dice qué cambiar.
- [ ] **7.3b Batería en el unifilar y en la memoria.** El unifilar ya sabe dibujar una batería, pero el sistema solar no la crea y la memoria no la nombra.
  - **Falta:** datos eléctricos de la batería (tensión CC, corriente máxima, química, cortocircuito del fabricante), protección y desconexión en CC y en CA, conductores con la Tabla 3.5.b del RETIE, y crear todo en el unifilar desde la página Solar.
  - **Norma:** el RETIE L3 3.17.3 ya está en la app (desconexión a la vista, limitador de corriente, umbrales por química). Los arts. 480, 690, 706 y 710 de la NTC 2050 están por leer: sin ellos no se cierra el dimensionamiento.
  - **Archivos:** nuevo `src/calc/fv/proteccionBateria.ts`; `src/types.ts`, `src/model/pvFeeder.ts`, `src/diagram/sourceSymbol.tsx`, `src/components/studies/SolarStudy.tsx`, `src/docs/memoria.ts`.
  - **Cierra cuando** un sistema híbrido de ejemplo sale en el unifilar con batería, protecciones CC y CA y desconexión, y la memoria muestra cada cálculo con su numeral.
- [ ] **7.3c Análisis financiero en pesos.** Flujo de caja anual, periodo de retorno simple y descontado, VPN y TIR sobre el ahorro de la CREG 174 y el presupuesto del proyecto.
  - **Supuestos, todos editables:** inversión, vida útil, tasa de descuento, alza de la tarifa, degradación de los paneles, operación y mantenimiento, cambio de inversor y de batería, y tarifa de renta. Ninguno queda escondido.
  - **Incentivos, apagados por defecto** (Ley 1715 de 2014, Ley 2099 de 2021 y Decreto 895 de 2022): deducción del 50 % de la inversión en hasta 15 años, con tope del 50 % de la renta líquida de cada año; exclusión de IVA; y depreciación acelerada de hasta
    33,33 % anual. Piden certificado de la UPME y solo sirven a quien declara renta: la pantalla lo dice.
  - **Por revisar al empezar:** la ley tributaria que el Congreso aprobó el 21 dic 2026, aún sin sanción. Según la prensa, los paneles, inversores y controladores pagarían IVA del 19 % desde 2029. Y las resoluciones CREG 101 097 y 101 125 de 2026.
  - **Cuidado:** la TIR puede no existir. En ese caso el valor es `null` con su advertencia, nunca un número.
  - **Archivos:** nuevo `src/calc/fv/financiero.ts` y `src/norms/tables/incentivos-fnce.json`; `src/components/studies/SolarStudy.tsx`, `src/types.ts`, `src/docs/memoria.ts`.
  - **Cierra cuando** tres flujos resueltos a mano y uno de libro dan el mismo VPN, TIR y retorno, y apagar un incentivo cambia solo su renglón.

### 7.4 Guías 3D con el motor de cálculo

**Ya está:** las guías de ducha y motor con su montaje 3D. La ducha escoge entre 30, 40 y 50 A con la Tabla 210.24; la del motor dice que el calibre lo calcula un electricista.

- [ ] **7.4 Ducha y motor calculados.** El usuario escribe potencia (kW en la ducha; HP o kW en el motor), tensión y distancia, y la guía muestra calibre, breaker, tierra, tubo, guardamotor y caída de tensión, y cambia materiales y montaje.
  - **Ajuste al pedido:** `calibre.ts` no tiene en cuenta la distancia. Para la ducha se usa `src/calc/co/circuitoCompleto.ts`, que ya encadena corriente, calibre, caída, tierra y tubo. Para el motor se crea su equivalente, con 125 % en el conductor y la protección de 430.52.
  - **Falta:** que una guía acepte números y no solo opciones fijas, que `motor.ts` reciba kW, y que el tablero y los cables 3D muestren el tamaño calculado. En la guía no queda ninguna fórmula.
  - **Se conserva** el aviso de cuándo llamar a un electricista. Si el resultado se sale de lo que la guía sabe armar, lo dice y no muestra el montaje.
  - **Archivos:** nuevo `src/calc/co/circuitoMotorCompleto.ts`; `src/calc/co/motor.ts`, `src/guias/tipos.ts`, `ducha.ts`, `motor.ts` y `comun.ts`, `src/components/GuiasInstalacion.tsx`, `src/equipos3d/tablero.ts` y `maquinas.ts`, `src/guias/guias.test.ts`.
  - **Norma:** la Tabla 430.248 (monofásicos) está verificada. La 430.250 (trifásicos) va con `pendiente: true` desde 3 HP: hasta ver esa página, la guía lo avisa. RETIE L3 3.17.15 (duchas) y 3.17.22 (motores) ya están en la app.
  - **Cierra cuando** la guía da lo mismo que el cálculo suelto en tres duchas y tres motores, el esquema plano y el 3D coinciden, y cambiar la distancia sube el calibre si la caída lo pide.

### 7.5 Cargadores de vehículos eléctricos y alumbrado

- [ ] **7.5a Cargador de vehículo eléctrico.** El tipo de carga existe y ya se le exige diferencial; falta su cálculo.
  - **Falta:** corriente del cargador × 125 %, calibre por la columna de 60 °C, circuito exclusivo de mínimo 20 A en vivienda, caída de tensión, diferencial de 30 mA por conector que corte también el neutro, desconexión con bloqueo por encima de 60 A o de
    150 V a tierra, altura y ventilación. Con gestión de carga, varios cargadores cuentan por la corriente que el sistema limita y no por la suma.
  - **También:** avisar que un cargador pide dictamen de inspección con cualquier potencia (RETIE L4 4.3.2.1), y llevarlo a la demanda del tablero.
  - **Norma:** el RETIE L3 3.17.7 ya está en la app. El art. 625 de la NTC 2050 está por leer (125 % y gestión de carga).
  - **Archivos:** nuevo `src/calc/co/cargadorVehiculo.ts`; `src/calc/co/fallaTierra.ts`, `src/calc/co/demandaTablero.ts`, `src/components/QuickCalcs.tsx`, `src/docs/memoria.ts`, `src/types.ts`.
  - **Cierra cuando** un cargador de 32 A pide circuito de 40 A, uno de 48 A pide 60 A, y tres con gestión de carga dan la corriente limitada, cada caso con su numeral.
- [ ] **7.5b Alumbrado con RETILAP.** Hoy la app usa la EN 12464-1, también en perfil Colombia.
  - **Norma:** rige la Resolución 40286 del 23 jun 2026 del Ministerio de Minas y Energía. No está en la carpeta Normas, pero es pública: los valores se transcriben de la resolución y no tienen que quedar pendientes.
  - **Ajuste al pedido:** lo que limita el RETILAP no son W/m² solos sino el VEEI, W/m² por cada 100 lux: `P × 100 / (S × Eprom)`, con topes por tipo de espacio (Libro 3, 3.2.5). Las iluminancias salen de la Tabla 3.2.2.6 a.
  - **Falta:** esas dos tablas como datos, el cálculo del VEEI, la verificación de iluminancia y VEEI por recinto y su salida en la memoria. Decir cuándo no basta un diseño básico.
  - **Archivos:** nuevo `src/calc/co/iluminacion.ts` y `src/norms/tables/retilap-*.json`; `src/calc/lighting.ts` y `src/calc/roomLighting.ts` (el perfil IEC no cambia), `src/components/QuickCalcs.tsx`, `src/components/cad/RoomLightingPanel.tsx`.
  - **Depende de:** que Julián confirme sumar el RETILAP a las normas públicas de `AGENTS.md`, que hoy solo nombra RETIE y CREG.
  - **Cierra cuando** una oficina, un aula y un corredor dan la iluminancia y el VEEI esperados, una prueba revisa las filas contra el PDF, y uno que no cumple dice por cuánto.

### 7.6 Pre-inspección y respaldo

- [x] **7.6a Respaldo completo** (24 dic 2026). Desde el inicio y desde Perfil y preferencias se guarda en un `.zip` todo lo de la persona: proyectos con sus puntos de control, listas de precios, plantillas y sus datos, con índice y suma SHA-256 de cada archivo.
  Al importar se ve qué es nuevo, qué está igual y qué choca, y de eso se escoge reemplazar, dejar los dos o saltar; sin escoger, no se toca. De un proyecto reemplazado queda un punto de control. Un archivo dañado se nombra y no detiene el resto.
  También recibe varios `.lvds` a la vez. La prueba `tools/respaldo/probar.mjs` pasa 20 proyectos entre la web, el PC y un Android, y altera uno. Falta probarlo en el celular de Julián. El detalle está en `CONTINUAR.md`.
- [ ] **7.6b Lista de pre-inspección RETIE.**
  - **Falta:** ítems propios, redactados por nosotros, cada uno con su numeral del RETIE y el tipo de proyecto (vivienda, comercial, solar, media tensión). Estados: cumple, no cumple, no aplica y sin revisar, con notas. Lo que el motor ya sabe
    (calibres, diferenciales, tierra, regulación, tubería) sale propuesto con su razón; lo que solo se ve en obra lo marca la persona.
  - **Cuidado:** es una ayuda para llegar preparado. No imita ni reemplaza el dictamen ni la declaración de cumplimiento, y la pantalla y el PDF lo dicen. Los formatos de los Anexos del RETIE están en la app como texto desordenado: los ítems se escriben leyendo el PDF.
  - **Archivos:** nuevo `src/calc/co/preinspeccion.ts`, `src/data/retie/preinspeccion.ts` y `src/docs/preinspeccion.ts`; `src/types.ts`, `src/calc/projectReadiness.ts`, componente nuevo con `src/ui/design/` y chips de norma.
  - **Cierra cuando** cada ítem abre un numeral que existe (lo revisa una prueba), una vivienda no muestra ítems de media tensión, y el PDF sale con estados, notas, fecha y proyecto.

### 7.7 Operadores de red y búsqueda

- [ ] **7.7a Selector de operador de red.** Acometidas, demanda, estructuras, retenidas y transformadores usan las tablas `epm-*.json` directamente. Las pérdidas de red ya vienen para EPM, ESSA, CENS, CHEC y EDEQ.
  - **Falta:** un contrato con lo que un operador debe dar en cada tema, EPM como el primero y por defecto, y un selector en el proyecto. **Un operador sin datos dice «sin datos de este operador»: nunca se muestran valores de EPM con otro nombre.**
  - **Archivos:** nuevo `src/norms/operadores/` (contrato, EPM y los vacíos); `src/calc/co/acometidaEpm.ts`, `demandaEpm.ts`, `estructuras.ts`, `redAerea.ts`, `retenidas.ts` y `transformador.ts`; sus tarjetas, `src/docs/memoria.ts` y `src/types.ts`.
  - **Norma:** en la carpeta no hay normas de Enel Colombia, Celsia ni Air-e. Quedan en la lista, sin datos.
  - **Cierra cuando** los resultados con EPM son los mismos de hoy, un proyecto viejo abre como EPM, y una prueba con un operador inventado muestra que agregar uno es solo sumar su archivo.
- [ ] **7.7b Búsqueda del RETIE. La meta de 45 ya se pasó.** Con lo entrenado en la 5.8, `npm run normas:medir` da **47 de 50 de primera y 50 de 50 entre las tres**, sin internet y sin cargar el modelo grande.
  - **Falta:** una prueba automática que exija al menos 45 con lo entrenado (la de hoy mide solo el buscador básico y pide 38), y mejorar la norma abierta, donde el examen de la 5.8 dio 93 de 117.
  - **Cómo:** primero un examen nuevo con preguntas reales de obra, que no se hayan usado para entrenar. Un modelo de vectores más grande solo entra si gana en ese examen y se justifica su peso en el APK.
  - **Archivos:** `src/consulta/vectores.ts`, `clasificador.ts` y `buscador.test.ts`, `tools/consulta/`, `tools/ia/entrenar.mjs`.
  - **Cierra cuando** la prueba de 45 corre en CI y hay una medida nueva, con preguntas no vistas, que diga si vale la pena algo más grande.

### Lo que hace falta de Julián para esta fase

- **Páginas de la NTC 2050.** El PDF de Drive pesa 25 MB y desde la nube solo se leen las primeras 80 páginas. Sirve partido en archivos de menos de 10 MB, o fotos de estas páginas. El número es el impreso; en el PDF es uno más.

| Tema | Dónde empieza | Para |
| --- | --- | --- |
| 310.15(B)(5) y 250.122(C) | Junto a la Tabla 310.15(B)(3)(a) (p. 189) y a la 250.122 (p. 154) | 7.2a, para afinarla; no la frena |
| Tabla 310.104(A), aislamientos | Después de la Tabla 310.15(B)(16) (p. 191) o cerca de ella | Ajuste a 90 °C, solo para confirmar |
| Capítulo 9, tablas 1, 4 y 5 | p. 953 a 959 | 7.2a, solo para confirmar |
| Art. 392, bandejas (392.22 y 392.80) | p. 293 | 7.2b |
| Art. 705, conexión a la red | p. 817 | 7.3a |
| Arts. 480, 690, 706 y 710 | p. 450, 770, 823 y 837 | 7.3b |
| Tabla 430.250 | p. 424 | 7.4 |
| Art. 625, vehículos eléctricos | p. 700 | 7.5a |

- **La contraseña `CLAVE_APK`** en los secretos de GitHub, cuando tenga su computador (7.1a). Nunca en el chat.
- **Verificación de desarrolladores de Android.** Google la está extendiendo en 2027 a las aplicaciones que se instalan por fuera de su tienda. Hay una cuenta gratuita para estudiantes y aficionados, con hasta 50 equipos. Abrirla es decisión suya.
- **Decir si el RETILAP entra** a las normas públicas del repo (7.5b).

**La fase cierra cuando** las casillas están marcadas, ninguna página en perfil Colombia da un resultado con otro criterio sin decirlo, y la versión 1.0 (6.5) sale con estos cambios.

## Guías de instalación (G)

Agregadas por Julián el 23 dic 2026: guías prácticas, con esquema, para quien nunca ha hecho la instalación. Van en paralelo con las fases; no bloquean ninguna.

- [x] **G.1 Sección de guías y luz con fotocelda.** Desde el inicio de la app, sin abrir un proyecto y sin internet: cuándo parar, esquema, materiales, pasos para
  chulear, pruebas y fallas. Cambia según el breaker y según la fotocelda venga con tres cables, en una base o integrada en la luminaria.
- [x] **G.2 Esquemas en 3D** con three.js empaquetado: se giran, se arman empalme por empalme y muestran por dónde pasa la corriente. El plano sigue ahí, y es lo que sale si el celular
  no puede con el 3D. Cada aparato es una pieza reutilizable, con sus bornes.
- [x] **G.3 Toma y suiche conmutable.** El toma cambia según el lugar (con GFCI cerca del agua) y los cables que hay en la caja; la luz, según se prenda desde uno o dos sitios. En 3D se mueven los
  suiches y se ve por qué prende o apaga.
- [x] **G.4 Ducha eléctrica y motor.** La ducha cambia según el breaker y si la resistencia es blindada; el motor va en triángulo, en estrella o monofásico de 120 V, siempre con guardamotor.
- [ ] **G.5 Biblioteca de equipos 3D.** Muchos equipos ya modelados (tableros, breakers, luminarias, motores, transformadores, apoyos, paneles) con medidas y bornes, para que la IA de
  la fase 5 los ensamble en un proyecto. La IA solo elige y conecta piezas; las reglas y los números siguen saliendo del motor. La base ya está en `src/equipos3d/`: un montaje es una
  lista de piezas y de cables entre bornes (`Montaje`), que se puede escribir a mano o generar. Va después de la 5.3, que le da a la IA las herramientas del motor.
- [x] **G.6 Sistemas solares: conectado a la red, aislado con baterías e híbrido.** Pedida por Julián el 24 dic 2026. Cambian según la red, la batería y el techo. Desde la página Solar se
  abren con los números del proyecto. En 3D se ve por dónde va la energía con sol, de noche y sin red.
- [x] **G.7 Microinversores y bombeo solar.** Con la misma forma y las mismas piezas de la G.6. El de microinversores muestra qué pasa con la sombra en un panel; el de bombeo, la sonda del
  pozo y el flotador del tanque.

**Reglas de estas guías:** RETIE y NTC 2050 mandan; lo que es de un producto sale del instructivo de su fabricante, y se cita. Toda guía dice cuándo llamar a un electricista, quita la
corriente y mide antes de tocar, y conecta la tierra primero y la fase de última. Lo cuida `src/guias/guias.test.ts`.

**Cierra cuando** Julián sigue cada guía en un trabajo real y dice qué faltó.

## Decisiones que le tocan a Julián

- Desde qué número arranca la versión de ElectrIA (sigue en 2.559.0, la del proyecto original).
- Si el nombre ElectrIA está libre como marca en la SIC, antes de usarlo en público.
- Si las condiciones de EPM permiten redistribuir algo de sus normas. Mientras tanto se tratan como la NTC 2050.
