# FASES: lo que falta de ElectrIA, tarea por tarea

Actualizado: 23 dic 2026. Es la guía para seguir desde Claude Duet, Claude Code o cualquier otro agente.

- **Reglas:** `AGENTS.md`. Se cumplen sin excepción.
- **Estado y decisiones ya tomadas:** `CONTINUAR.md`. Leerlo completo antes de cada tarea.
- **Este archivo:** qué falta en cada fase, con qué se hace y cuándo se da por terminado.

| Fase | Estado | Falta |
| --- | --- | --- |
| 0. Cimientos | Casi cerrada | Compilar el APK en GitHub e instalarlo en un celular real |
| 1. Perfil Colombia | Cerrada | Nada que bloquee; quedan mejoras anotadas |
| 2. Solar y conductores | Hecha | Unir los PR en orden |
| 3. Protección y memorias | Lista | 3.1 a 3.6 hechas |
| 4. Media tensión | Hecha, por unir | Ninguna |
| 5. Copiloto IA y rayos | En curso | Probar la 5.2 en el celular, y 5.6 (falta la norma) |
| 6. Pulido y publicación | En curso | 6.3 y 6.5 |
| G. Guías de instalación | En curso | G.1 a G.4, G.6 y G.7 hechas; falta G.5 |

**Lo que sigue depende de Julián:** probar la IA en su celular (5.2), la 6.3 (publicar la página) y la 6.5 (sacar la versión 1.0). La 5.6 espera la NTC 4552.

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

- [ ] **Compilar el APK en GitHub:** Actions, `android-apk.yml`, a mano o al abrir un PR.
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
- [ ] **Varios circuitos en la misma tubería:** falta poder juntarlos para revisar el llenado y bajar la ampacidad. Hoy cada circuito va en su tubo.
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
- [x] **5.5 Banco de 50 preguntas** con respuesta y numeral esperados: `npm run normas:medir`. Hoy cita bien 40 de primera y 47 entre las tres primeras.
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
