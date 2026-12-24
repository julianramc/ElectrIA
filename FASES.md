# FASES: lo que falta de ElectrIA, tarea por tarea

Actualizado: 23 dic 2026. Es la guía para seguir desde Claude Duet, Claude Code o cualquier otro agente.

- **Reglas:** `AGENTS.md`. Se cumplen sin excepción.
- **Estado y decisiones ya tomadas:** `CONTINUAR.md`. Leerlo completo antes de cada tarea.
- **Este archivo:** qué falta en cada fase, con qué se hace y cuándo se da por terminado.

| Fase | Estado | Falta |
| --- | --- | --- |
| 0. Cimientos | Casi cerrada | Compilar el APK en GitHub e instalarlo en un celular real |
| 1. Perfil Colombia | Cerrada | Nada que bloquee; quedan mejoras anotadas |
| 2. Solar y conductores | En curso | 2.1 a 2.5 hechas; faltan 2.6 a 2.8 |
| 3. Protección y memorias | Sin empezar | 3.1 a 3.6 |
| 4. Media tensión | Sin empezar | 4.1 a 4.4 |
| 5. Copiloto IA y rayos | Sin empezar | 5.1 a 5.6 |
| 6. Pulido y publicación | Sin empezar | 6.1 a 6.5 |
| G. Guías de instalación | En curso | G.1 a G.4 hechas; falta G.5 |

**Siguiente tarea: 2.6.**

## Cómo tomar una tarea

1. Leer `AGENTS.md`, `CONTINUAR.md` y la tarea en este archivo.
2. Crear una rama por tarea: `fase-2-2-datos-solares`, por ejemplo. Partir de `main`; si la 2.1 todavía no está unida, partir de
   `fase-2-1-simulacion-solar`.
3. `npm ci` y `npm test`. En Windows fallan siempre 4 pruebas conocidas (ver `CONTINUAR.md`); en Linux no falla ninguna.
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
- **La base de búsqueda del RETIE** (`datos/normas.sqlite`): se arma con `npm run normas:ingest` y necesita los PDF.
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

- [ ] **Compilar el APK en GitHub:** Actions, `android-apk.yml`, a mano o al abrir un PR.
- [ ] **Instalarlo en un celular real** y revisar abrir, guardar, exportar un PDF y la fluidez.
- [ ] **Clave de firma fija.** Sin ella, cada APK obliga a desinstalar el anterior y se borran los proyectos. La clave va en los secretos de GitHub, nunca en el repo.
- [ ] **Barras del sistema en Android:** salen blancas sobre la app oscura.
- [ ] **Decidir** si se deja activa la copia de seguridad de Android (`allowBackup`).
- [ ] **Tabla 3.5.b del RETIE** (colores en corriente continua), para el módulo solar.
- [ ] **Artículo en el panel lateral:** el chip de norma ya abre el panel; falta mostrar el texto del RETIE.

**Cierra cuando** el APK compila en Actions e instala en un Android real, Julián aprueba la página `/estilo` y buscar "puesta a tierra" devuelve artículos
con número y página (esto último ya funciona).

## Fase 1: perfil Colombia (cerrada)

Mejoras que quedaron anotadas; ninguna bloquea la Fase 2:

- [ ] **Cortocircuito en 120/240 V:** falta modelar el transformador de devanado partido con una fuente confiable. Hoy sale "sin dato". Va con la 3.2.
- [ ] **Otros estudios en 120/240 V** (`SIN_ADAPTAR` en `src/calc/sistema.ts`): lazo de tierra, arranque de motores, flujo desbalanceado, plantas, por unidad, factor de potencia, solar y OpenDSS.
- [ ] **Corridas en paralelo:** se cuentan todas en el mismo tubo. Falta un dato para decir que cada una va en el suyo. Va con la 2.7.
- [ ] **Tierra de equipos:** no se aumenta por caída de tensión, 250.122(B). Va con la 2.7.
- [ ] **Precios:** los ítems salen "falta el precio" hasta tener una lista en pesos. Va con la 3.6.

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

### 2.6 Cuadro de cargas con factores de demanda

- **Qué hacer:** demanda con los factores de la NTC 2050 (sección 220) y la demanda diversificada de EPM (RA8-009). El usuario elige el método y ve el factor aplicado.
- **Base:** `src/calc/panelDemand.ts`, `loadSchedule.ts` y `phaseBalance.ts`. Los valores van a `src/norms/tables/` con tabla y página.
- **Pruebas:** tres casos de libro, uno de ellos la vivienda de ejemplo.

### 2.7 Calibre y tubería

- **Ya existe:** ampacidad con temperatura, agrupamiento y tope de terminales en `src/calc/co/ampacidad.ts`.
- **Falta:** llenado de tubería (capítulo 9), corridas en tubos separados, 250.122(B) y medir la tubería en las cantidades.
- **Valores que faltan:** áreas de tubería y de conductores con aislamiento, del capítulo 9.
- **Pruebas:** tres casos de libro para calibre y tres para llenado.

### 2.8 Regulación de tensión

- **Qué hacer:** caída por tramo y acumulada desde la acometida, con el Medidor de límite.
- **Base:** `src/calc/voltageDrop.ts` y `src/calc/co/conductores.ts`. Comparar con las constantes de EPM (SOP-01-2).
- **Cuidado:** en la hoja K REG de HE-01-1 dos valores no cuadran (1/0 y 4/0 con factor de potencia 0,9). Verificar contra SOP-01-2 antes de usarlos.
- **Límite:** citar de dónde sale cada porcentaje y si es obligatorio o recomendado.
- **Pruebas:** tres casos de libro.

**La fase cierra cuando** 5 kWp en Medellín da la energía anual a menos de 3 % de pvlib, y calibres y regulación pasan tres casos de libro cada uno.

## Fase 3: protección y memorias

**Necesita de Julián:** una lista de precios unitarios en pesos (3.6).

- [ ] **3.1 Protecciones.** Interruptores y fusibles, coordinación básica por corriente y sitios que exigen GFCI (NTC 2050, 210.8, a la que remite el RETIE).
  Base: `protection.ts`, `incomerBreaker.ts`. Norma EPM: GM-14.
- [ ] **3.2 Cortocircuito en baja tensión** con aporte del transformador, incluido el de devanado partido en 120/240 V. Base: `faultPoints.ts`, `minFault.ts`, `src/engines/`. Norma EPM: GM-10.
  Comparar con pandapower donde se pueda.
- [ ] **3.3 Puesta a tierra.** Varillas y malla, resistencia, tensiones de paso y contacto, con los valores del RETIE Libro 3 y el método de IEEE 80. Base: `earthing.ts`. Norma EPM: GM-04 y la herramienta HE-04 de CENS.
- [ ] **3.4 Acometidas EPM.** Aérea y subterránea, medida directa y semidirecta. Módulo nuevo en `src/calc/co/`. Normas EPM: RA8-020, RA8-030 y las demás RA8. Solo valores y referencias, sin texto ni figuras.
- [ ] **3.5 Memoria de cálculo.** Junta los `pasos` y `referencias` de cada `Resultado`, y exporta a PDF y Word. Ya hay informes en PDF en la app: ampliarlos antes de crear otro sistema.
  El aviso de que es un prediseño va siempre.
- [ ] **3.6 Presupuesto.** Cantidades desde el proyecto (`bom.ts`), precios editables en pesos y exportación a Excel.

**Cierra cuando** el proyecto de ejemplo exporta memoria y presupuesto, y cada valor de la memoria enlaza a su numeral.

## Fase 4: media tensión

**Normas:** EPM RA1, RA2, RA3, RA6, GM-05, GM-09, GM-12 y SOP-01-2. Falta bajar las tablas de tendido ANX 12 B a E, de la página de EDEQ (capítulo 8).

- [ ] **4.1 Transformadores.** kVA por demanda, protección en media y baja tensión, y pérdidas. Base: `transformerVoltage.ts`, `txGen.ts`, `mvChecks.ts`. Norma EPM: GM-05.
- [ ] **4.2 Redes aéreas de 13,2 kV.** Regulación y pérdidas por tramo, con conductores ACSR y AAAC. Las tablas de estos conductores no existen todavía en `src/norms/tables/`.
- [ ] **4.3 Estructuras.** Catálogo de apoyos como datos: código, uso, límites y norma. Sin copiar figuras de EPM; los esquemas se dibujan de cero.
- [ ] **4.4 Retenidas.** Tensión por ángulo y fin de línea, y su esquema dibujado. Norma EPM: GM-12 y RA6.

**Cierra cuando** un ramal aéreo de ejemplo sale con regulación, pérdidas, estructuras y esquema de retenidas.

## Fase 5: copiloto IA y rayos

**Regla central:** la IA busca, explica y cita. Ningún número sale del modelo.

- [ ] **5.1 Búsqueda por significado** sobre la base normativa, con un modelo de vectores pequeño y multilingüe que corra en el equipo.
- [ ] **5.2 Modelos locales.** llama.cpp en Android y Ollama en el PC detrás de una sola interfaz. Referencia: PocketPal AI (MIT), citando lo que se copie. El modelo se elige midiendo en el celular real.
- [ ] **5.3 Herramientas para el modelo.** Cada función del motor con nombre, descripción y esquema de entradas. El servidor MCP de `src/headless/` ya expone varias: reutilizarlo.
- [ ] **5.4 Pantalla de consulta.** Respuesta con cita, chips de norma, figuras y Tarjetas de cálculo. El asistente actual (`src/assistant/`) entiende órdenes fijas en español, sin modelo.
- [ ] **5.5 Banco de 50 preguntas** con respuesta y numeral esperados, y un script que mida aciertos. Conviene hacerlo antes de elegir el modelo en la 5.2.
- [ ] **5.6 Riesgo por rayos** según NTC 4552. Falta esa norma: sin ella, la tarea se salta. `lightningRisk.ts` ya existe con criterio internacional. Charlightning es GPL: solo para comparar resultados.

**Cierra cuando** 45 de 50 preguntas citan el numeral correcto y ninguna respuesta trae un número que no venga del motor.

## Fase 6: pulido y publicación

- [ ] **6.1 Rendimiento.** Abre en menos de 2 s en un celular de gama media y recalcula 50 circuitos en menos de 300 ms.
- [ ] **6.2 Accesibilidad.** Contraste AA, zonas de toque de 44 px o más y formularios que funcionen con lector de pantalla.
- [ ] **6.3 Demo web** en GitHub Pages, sin normas con derechos de autor. Antes hay que cambiar capturas, video y textos, que son del proyecto original.
- [ ] **6.4 README en español** con capturas, un GIF del flujo completo, licencias de terceros y aviso de prediseño.
- [ ] **6.5 Versión 1.0** con notas de versión.

**Cierra cuando** un colega ingeniero usa la app una semana en obra sin errores que bloqueen, y la demo está publicada.

## Guías de instalación (G)

Agregadas por Julián el 23 dic 2026: guías prácticas, con esquema, para quien nunca ha hecho la instalación. Van en paralelo con las fases; no bloquean ninguna.

- [x] **G.1 Sección de guías y luz con fotocelda.** Desde el inicio de la app, sin abrir un proyecto y sin internet: cuándo parar, esquema, materiales, pasos para
  chulear, pruebas y fallas. Cambia según el breaker y el tipo de fotocelda.
- [x] **G.2 Esquemas en 3D** con three.js empaquetado: se giran, se arman empalme por empalme y muestran por dónde pasa la corriente. El plano sigue ahí, y es lo que sale si el celular
  no puede con el 3D. Cada aparato es una pieza reutilizable, con sus bornes.
- [x] **G.3 Toma y suiche conmutable.** El toma cambia según el lugar (con GFCI cerca del agua) y los cables que hay en la caja; la luz, según se prenda desde uno o dos sitios. En 3D se mueven los
  suiches y se ve por qué prende o apaga.
- [x] **G.4 Ducha eléctrica y motor.** La ducha cambia según el breaker y si la resistencia es blindada; el motor va en triángulo, en estrella o monofásico de 120 V, siempre con guardamotor.
- [ ] **G.5 Biblioteca de equipos 3D.** Muchos equipos ya modelados (tableros, breakers, luminarias, motores, transformadores, apoyos, paneles) con medidas y bornes, para que la IA de
  la fase 5 los ensamble en un proyecto. La IA solo elige y conecta piezas; las reglas y los números siguen saliendo del motor. La base ya está en `src/equipos3d/`: un montaje es una
  lista de piezas y de cables entre bornes (`Montaje`), que se puede escribir a mano o generar. Va después de la 5.3, que le da a la IA las herramientas del motor.

**Reglas de estas guías:** RETIE y NTC 2050 mandan; lo que es de un producto sale del instructivo de su fabricante, y se cita. Toda guía dice cuándo llamar a un electricista, quita la
corriente y mide antes de tocar, y conecta la tierra primero y la fase de última. Lo cuida `src/guias/guias.test.ts`.

**Cierra cuando** Julián sigue cada guía en un trabajo real y dice qué faltó.

## Decisiones que le tocan a Julián

- Desde qué número arranca la versión de ElectrIA (sigue en 2.559.0, la del proyecto original).
- Si el nombre ElectrIA está libre como marca en la SIC, antes de usarlo en público.
- Si las condiciones de EPM permiten redistribuir algo de sus normas. Mientras tanto se tratan como la NTC 2050.
