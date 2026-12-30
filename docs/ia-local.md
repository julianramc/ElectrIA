# El ingeniero junior: IA local en ElectrIA

Un modelo pequeño que corre en el celular o en el PC, sin internet y sin mandar nada afuera. Conversa, busca en el RETIE, calcula con el motor de la app, trabaja en el proyecto abierto y enseña a usar ElectrIA.

## Cómo trabaja

0. **Lo que es un dato lo contesta la app, sin el modelo** (`src/ia/tablas.ts`). Es inmediato y la cifra sale tal como se publicó:
   - **38 tablas del RETIE** están en el código (`src/data/retie/tablas.ts`), con su numeral y su página. Una prueba compara cada valor con el texto oficial. `src/consulta/leerTablas.ts` entiende la pregunta, llega a la fila y
     contesta con el caso que leyó («para 13,2 kV», «en corriente alterna»). Si faltan datos, da las opciones. Si la persona dice cuánto tiene, dice si cumple. La tarjeta muestra la tabla con la fila resaltada y la página oficial.
   - **Las definiciones** de los artículos 1.2.1 y 1.2.2: «¿qué es un DPS?» (`src/consulta/definir.ts`).
   - **Los conceptos de todos los días** que el RETIE no define: «¿para qué sirve un totalizador?» (`src/ia/conceptos.ts`). Son explicaciones propias, sin cifras de ninguna norma.
   - **Dónde queda cada función de la app**: sale del mapa de pantallas (`src/ia/mapa.ts`). La escogen las palabras y una red pequeña entrenada con las preguntas de los bancos (`src/ia/pantallas.json`).
1. **Reparte.** Atiende uno de cinco agentes: norma, cálculo, proyecto, guía de la app o conversación. Lo que se ve en las palabras lo deciden reglas (`src/ia/reparto.ts`): ocho de cada diez preguntas. Lo dudoso lo
   escoge el modelo (`src/ia/agentes.ts`) y se corrige si las palabras lo desmienten.
2. **Usa herramientas.** Cada agente tiene las suyas, porque un modelo pequeño escoge bien entre ocho y mal entre cuarenta: 19 cálculos, 2 para el RETIE, 13 para el proyecto y 3 para la app. El primer paso lo da la app
   cuando se puede (`src/ia/directo.ts`): busca en el RETIE con las palabras de la persona, o hace la cuenta que trae todos sus datos. El modelo solo la cuenta. Es menos espera y menos errores.
   Para la norma busca con palabras y con una red pequeña **entrenada con 12.408 preguntas** sobre cada párrafo (abajo), y le da al modelo los párrafos que más se parecen de cuatro artículos. Si el modelo va a decir
   que el RETIE no trae algo, primero tiene que buscar otra vez con otras palabras.
3. **Se le revisa.** `src/ia/junior.ts` mira la respuesta antes de mostrarla:
   - Un dato que nadie dijo no entra a un cálculo: se le pregunta a la persona. Lo que la herramienta supone queda escrito.
   - Una cifra o un numeral que no salió de una herramienta se manda a corregir y, si sigue ahí, esa frase se quita.
   - Una respuesta de norma sin su cita recibe la del artículo del que salió.
   - No puede decir que cambió el proyecto si no lo cambió: se le manda a hacerlo y, si no, la app dice que no se pudo.
   - Si contesta sin herramientas, se avisa que lo dice de memoria.
4. **No toca el proyecto.** Los cambios van a un borrador. La persona ve la lista y los aplica con un botón, en un solo paso que se puede deshacer. Los calibres y los interruptores los escoge la app con sus reglas.

## Dónde corre

- **Celular:** `llama-server`, de llama.cpp, dentro del APK (`scripts/motor-android.sh`). Corre como un programa aparte (`ElectriaIAPlugin.java`): si se cae o Android lo cierra, la app y el proyecto siguen abiertos y el motor vuelve a encender. Escucha en un archivo privado, no en un puerto. Usa la GPU Adreno por OpenCL; si responde mal o se cae, sigue con el procesador y lo recuerda.
- **PC:** Ollama, instalado aparte. Solo se le habla en `127.0.0.1` (`electron/ia.cjs`).
- **Web:** no. Queda «Preguntar al RETIE», que no necesita modelo.

El modelo no viene en la app. Se baja una vez, por decisión de la persona, de una versión fija de Hugging Face, y se revisa con su SHA-256. También se puede traer desde un archivo. En el celular puede quedar en `ModelosIA`, una carpeta que comparten todas las apps de IA para no repetirlo: [modelo-compartido.md](modelo-compartido.md).

## Medir

```
npm run ia:medir -- --url http://127.0.0.1:8080 --nombre mi-modelo
```

- **El primer examen (`tools/ia/examen.json`):** 75 preguntas. Las de norma salieron de párrafos del RETIE tomados al azar. Dio la nota de la primera versión y ya se gastó.
- **Las de desarrollo (`tools/ia/banco.json`, 133, y `ajuste.json`, 41):** con ellas se encuentran fallas y se corrigen. Unas pruebas revisan que las reglas de reparto y el primer paso sigan acertando en todas.
- **Cómo se califica:** con reglas (`tools/ia/calificar.mjs`), no con otro modelo: qué herramienta usó y con qué datos, qué numeral citó, qué cambió en el proyecto o qué pantalla abrió.
- **Los modelos (`tools/ia/modelos.json`):** archivo, revisión y huella de cada uno. La app ofrece los de `src/ia/modelos.ts`, que salen de ahí.
- **El de práctica (`practica.json`, 606):** preguntas armadas al azar por el programa y redactadas por otro modelo; con ellas se ajusta.
- **El segundo examen (`examen2.json`, 624):** igual, con otra semilla y otro modelo que las redacta, más 63 escritas a mano. Se corrió una vez, se corrigió con lo que mostró y ya no sirve para medir.
- **El tercero (`examen3.json`, 627), el que da la nota de la norma abierta:** otra semilla, 61 escritas a mano. Se revisaron una por una contra la norma, con el programa ya congelado, y 28 se descartaron por mal hechas: están al final del archivo, con el motivo. Se corrió una vez por modelo.
  Después se corrigió con lo que mostró, así que también se gastó.
- **Otra práctica (`practica4.json`, 705):** preguntas nuevas con las que se corrigió lo que mostró el tercero, antes de volver a medir.
- **El cuarto (`examen4.json`, 423):** solo tablas, cálculos y pantallas de la app, que es donde se corrigió. Es la misma tanda de la práctica, con otras preguntas: se apartaron antes de corregir. Se revisaron las 440 con el
  programa congelado y 17 se descartaron por mal hechas. Se corrió una vez por modelo y también se gastó: la próxima nota necesita un examen nuevo.
- **El quinto (`examen5.json`, 201), para escoger modelo:** 80 de norma abierta y 31 cálculos nuevos, y pocas tablas y pantallas, porque esas las contesta la app sola y no distinguen un modelo de otro. Es más difícil a propósito: su nota no se
  compara con la de los exámenes 3 y 4. Lo escribió otra IA y se descartaron 2 preguntas mal hechas.
- **Hacer un banco nuevo:** la acción «Datos para la IA» con `tarea=redactar semilla=N`, y `tools/ia/armar.mjs`. La respuesta correcta sale del dato con que se armó la pregunta (la casilla de la tabla, las cifras del cálculo,
  el artículo del párrafo), no de quien la redacta.
- **En GitHub:** la acción «Medir la IA» los corre en máquinas ARM. «IA en Android» instala la app en un emulador, enciende el motor, pregunta, lo cierra a la fuerza y revisa que se recupere.

### Quinto examen: qué modelo bajar (30 dic 2026)

**Gemma 4 E2B.** Las mismas 201 preguntas para todos, con el motor b13689. La espera es la del medio en las preguntas donde trabaja el modelo; la memoria es la más alta que tomó el motor con el asistente de Androffice:

| Modelo | ElectrIA, de 201 | Espera | Androffice, de 78 (dos pasadas) | Espera | Memoria | Archivo | Licencia |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Gemma 4 E2B** | **151 (75 %)** | **26 s** | **71 y 69** | **4,6 s** | **4,6 GB** | 2,84 GB | Apache 2.0 |
| Gemma 4 E4B | 153 (76 %) | 45 s | 70 y 69 | 10,1 s | 7,9 GB | 4,59 GB | Apache 2.0 |
| Nemotron 3.5 Bolt E4B | 153 (76 %) | 49 s | 70 y 69 | 10,7 s | 8,4 GB | 5,22 GB | OpenMDW 1.1 |
| Qwen3.5 4B | 152 (76 %) | 49 s | 64 y 64 | 9,8 s | 5,7 GB | 2,58 GB | Apache 2.0 |
| LFM3 1.7B | 145 (72 %) | 20 s | 47 | 9,6 s | 2,3 GB | 1,05 GB | LFM Open License |
| Granite 4.2 3B | 135 (67 %) | 94 s | 48 | 5,8 s | 4,3 GB | 2,13 GB | Apache 2.0 |

- **De los cuatro primeros, ninguno le gana a otro en ElectrIA.** Pregunta por pregunta contra E2B, E4B gana 8 y pierde 6, Nemotron gana 10 y pierde 8, y Qwen gana 11 y pierde 10: eso sale por azar. Granite sí es peor (gana 9, pierde 25).
- **Lo que decide es la espera y la memoria:** E4B y Nemotron tardan casi el doble y toman 3 GB más. Por eso la app sugiere E2B hasta en 12 GB y deja E4B para 16.
- **Sin terminar en ElectrIA,** por lentos (se pararon; van las preguntas que alcanzaron): K2 Horizon 3.7B 79 de 100, 92 s; Ministral 3 3B 75 de 99, 85 s; LFM3 pensando 78 de 102, 98 s; MiniCPM5 2B 36 de 49, 75 s. En Androffice dieron 56, 50, 55 y 55 de 78.
  Granite pensando no terminó en ninguna.
- **Falla de formato, no de conocimiento:** LFM3 mostró la llamada a la herramienta en vez de usarla en 12 respuestas (cuentan como malas) y en Androffice escribió lo que iba pensando. Dejándolo pensar mejora, pero espera cinco veces más. Qwen, en cambio, falla
  en las fórmulas de Excel (8 y 7 de 14).
- **Ventaja de las Gemma:** las reglas y las instrucciones de la app se ajustaron con ellas. Otro modelo podría subir si se ajustara para él.
- **Lectura a ciegas de 24 respuestas de norma** de cinco modelos: errores graves, E4B 1, Qwen 1, E2B 2, Nemotron 2, y LFM3 4 que no servían. Ninguno reemplaza abrir la página del RETIE.
- **Falta:** la velocidad y la memoria en un celular. GitHub mide con procesador, sin GPU.

### Cuarto examen (24 dic 2026, la nota vigente de tablas, cálculos y app)

423 preguntas nuevas, una sola vez por modelo. La columna del tercero es la nota de E4B en esos mismos tres tipos, con otras preguntas:

| | Tercer examen, E4B | Gemma 4 E4B | Gemma 4 E2B |
| --- | --- | --- | --- |
| **Bien** | 407 de 449 (91 %) | **401 de 423 (95 %)** | **399 de 423 (94 %)** |
| Tablas del RETIE | 276 de 306 (90 %) | 268 de 283 (95 %) | 266 de 283 (94 %) |
| Cálculos | 83 de 86 (97 %) | 76 de 80 (95 %) | 76 de 80 (95 %) |
| Pantalla de la app | 48 de 57 (84 %) | 57 de 60 (95 %) | 57 de 60 (95 %) |

- **Cómo falla E4B:** de las 22 malas, 4 dieron la cifra correcta con la tabla 3.10.2 y no con la 3.10.1, que trae la misma; en 6 dijo que no sabía o no dio la cifra; en 3 abrió otra pantalla, y en 9 respondió mal con seguridad, todas de tablas.
  En cálculos ninguna cuenta salió mal: no reconoció la pregunta, por ejemplo «kilovatios al mes» por kilovatios-hora.
- **La norma abierta no está en este examen:** su nota sigue siendo la del tercero, 93 de 117 (79 %).
- **Lo que se corrigió después**, y que esta nota no refleja: lo que la pregunta niega («sin ser de metal»), las palabras mal escritas, los vehículos de 2,45 m y la zona restringida. Hoy la app sola contesta bien 278 de esas 283 tablas, pero ya no son
  preguntas nuevas.
- **No es el 99 %.** Lo que queda en tablas son maneras de preguntar que nadie había usado; cada tanda nueva de práctica muestra menos. En la norma abierta el tope lo pone la búsqueda.

### Tercer examen (24 dic 2026, la nota vigente de la norma abierta)

627 preguntas nuevas, una sola vez por modelo. «Antes» es la versión de la 5.2, sin las tablas ni el buscador entrenado, con las mismas preguntas:

| | Antes, E4B | Ahora, Gemma 4 E4B | Ahora, Gemma 4 E2B |
| --- | --- | --- | --- |
| **Bien** | 311 (50 %) | **554 (88 %)** | **546 (87 %)** |
| Tablas del RETIE | 92 de 306 | 276 de 306 | 273 de 306 |
| Cálculos | 84 de 86 | 83 de 86 | 81 de 86 |
| Norma abierta | 47 de 117 | 93 de 117 | 90 de 117 |
| Función de la app | 37 de 57 | 48 de 57 | 48 de 57 |
| Decir que no sabe | 25 de 28 | 27 de 28 | 26 de 28 |
| Cambios del proyecto | 7 de 10 | 7 de 10 | 8 de 10 |
| Seguir la conversación | 7 de 8 | 8 de 8 | 8 de 8 |
| Pedir el dato que falta, leer el proyecto | 9 de 10 | 10 de 10 | 9 de 10 |
| Explicar conceptos | 3 de 5 | 2 de 5 | 3 de 5 |
| Mal, y con seguridad | 122 | 44 | 56 |

- **Cómo falla E4B:** de las 73 malas, 29 veces dijo que no lo encontró o pidió un dato que ya tenía, y 44 veces respondió mal con seguridad: 20 en tablas, 13 en norma, 6 en la app y 5 en proyecto y conceptos. En cálculos, ninguna.
- **La norma sale un poco mejor de lo que dice la tabla:** en 6 de las 24 malas citó otro artículo que también contesta. Se cuentan mal porque no era el del examen.
- **El tiempo:** 277 de las 306 tablas las contestó la app sola, en el momento. Donde sí trabaja el modelo, en GitHub la del medio tardó 46 s con E4B y 27 s con E2B.
- **El calificador tuvo un error, ya corregido:** no aceptaba «eso no lo sé» como respuesta. Por eso la primera cuenta dio 543 y 536.
- **Lo que se corrigió después**, y que esta nota no refleja: casi todas las fallas de tablas (hoy 300 de esas 306, pero ya no son preguntas nuevas), las cuentas que no se reconocían, los cambios del proyecto con dos datos, la pantalla de la app y un glosario de conceptos.

### Primer examen (24 dic 2026, antes de las tablas en el código)

El examen de 75 preguntas nuevas, una sola vez por modelo:

| | Gemma 4 E4B | Gemma 4 E2B |
| --- | --- | --- |
| **Bien** | **64 (85 %)** | **62 (83 %)** |
| Norma | 19 de 26 | 19 de 26 |
| Cálculo | 15 de 16 | 15 de 16 |
| Preguntar el dato que falta | 4 de 5 | 4 de 5 |
| Cambios y lectura del proyecto | 10 de 10 | 10 de 10 |
| Función de la app | 7 de 8 | 6 de 8 |
| Cálculo y norma en la misma pregunta | 1 de 2 | 1 de 2 |
| Seguir la conversación | 2 de 2 | 1 de 2 |
| Decir que no sabe, y explicar conceptos | 6 de 6 | 6 de 6 |
| Tiempo por pregunta en GitHub (la del medio) | 29 s | 16 s |
| Tamaño | 4,6 GB | 2,8 GB |

- **En qué falla:** casi siempre en la norma. Dice que el RETIE no trata algo que sí trata, o contesta con otro artículo, porque la búsqueda no llegó al bueno. A veces lee mal una tabla: E4B dio una distancia de subestaciones que era para otra cosa y, para un transformador de 75 kVA, el poste del de 150. Por eso la tarjeta muestra la tabla como se publicó.
- **Lo que mostró el examen y se corrigió después:** «3 varillas separadas 3 m» se calculó con 5 m; «¿y con cuatro?» se perdió; y las palabras con eñe no entraban en las reglas. La nota de arriba es la de antes de corregir. Esas preguntas ya no sirven para
  medir: el próximo examen necesita preguntas nuevas.
- **En desarrollo (133):** con las correcciones, E4B 128 (96 %) y E2B 120 (90 %). Antes de las reglas de reparto y del primer paso eran 106 y 86, y la espera del medio bajó de 31 a 22 s y de 22 a 14 s. Con estas se ajustó, así que no son la nota.
- **Otros modelos que se probaron (41 de ajuste, antes de las reglas de reparto):** Gemma 4 E2B 28, Qwen3.5 4B 27, Gemma 4 E4B 25, LFM3 1.7B 21, Qwen3.5 2B 12. Ministral 3 3B y Granite 4.2 3B pasaban de 45 s por pregunta y no terminaron.
- **E4B se sugería para 12 GB** porque acertaba más en la norma en desarrollo (46 de 50, contra 40). El quinto examen no confirmó esa ventaja.
- **Falta:** la velocidad en un celular real. La máquina de GitHub no tiene GPU.

### ¿Y para compartir con Androffice?

Sí, Gemma 4 E2B. Se midió con 78 encargos del asistente de Androffice (corregir, resumir, preguntar por el documento, traducir, fórmulas, sacar datos y diapositivas), con su mismo código. Las fórmulas se calcularon en LibreOffice con dos juegos de datos.
Los cuatro primeros se corrieron dos veces, con otra semilla. Los resultados están en la tabla del quinto examen. Las preguntas y el programa están en la rama `pruebas/medir-modelos` de Androffice.

## Entrenar

### El buscador, ya entrenado

`npm run ia:entrenar` enseña a una red pequeña qué párrafo contesta cada pregunta. Se entrenó con 12.408 preguntas que un modelo escribió para cada párrafo del RETIE (acción «Datos para la IA», `tarea=preguntas`) y con las de los
bancos ya gastados (`--repaso`). Tarda dos
minutos en un computador normal, sin tarjeta de video y sin costo. El resultado (`src/data/retie/aprendido.json`, 1 MB) va dentro de la app y responde en milésimas.

- **En el tercer examen, que no vio:** de 117 preguntas de norma, el artículo que contesta estuvo entre lo que leyó el modelo en 107 (91 %).
- También mejora «Preguntar al RETIE»: en su banco de 50, 47 bien citadas de primera (antes 38), y 41 muestran de una vez el párrafo con el dato (antes 30). Esas 50 también se usaron para entrenarlo.
- El puntaje mínimo (`minimoAprendido`) sale de esos mismos bancos: con 0,82 no se pierde ninguna de las 326 preguntas de norma que encuentra bien. Si se vuelve a entrenar, hay que revisarlo.
- **Si cambia el texto del RETIE**, hay que volver a correrlo. Una prueba lo avisa.

### Con preguntas de obra que nunca vio (27 dic 2026)

`tools/consulta/examen.json` trae 97 preguntas que contesta el RETIE y 13 que no. Se escribieron como se habla en la obra antes de abrir la norma; después se buscó la respuesta leyendo el texto, no con el buscador. Se mide con
`npm run normas:medir -- --examen`. Ninguna entra a `entrenar.mjs` ni sirve para escoger pesos: si eso cambia, hace falta otro examen.

- **La búsqueda de la app:** 53 de 97 de primera y 72 entre las tres. Con las palabras solas, 44 y 67. Es menos que el 47 de 50 del banco porque el banco también sirvió para entrenar.
- **De las 13 que el RETIE no contesta,** en 10 avisa o no responde.
- **A 9 no les mostraba nada,** y en 5 sí tenía el artículo entre los tres primeros, con puntaje bajo. Ahora la pantalla dice que no lo encontró y deja debajo los tres artículos más cercanos: quedan a la vista 77 de 97. El ingeniero junior no los
  recibe, para que no invente con ellos.

**¿Vale la pena un modelo más grande?** No. Se probaron cuatro con esas preguntas, en lugar de la red pequeña o junto a ella, en la mezcla que mejor dio con otras 157. Todos sin puntaje mínimo, para comparar parejo:

| Con qué se busca | Pesa | De primera | Entre las tres |
| --- | --- | --- | --- |
| La red de la app | 1,1 MB | 56 | 77 |
| Granite Embedding 107M | 121 MB | 55 | 75 |
| Multilingual E5 small | 132 MB | 62 | 77 |
| EmbeddingGemma 300M | 329 MB | 62 | 77 |
| Qwen3 Embedding 0.6B | 639 MB | 63 | 83 |

El mejor gana 7 de 97 por 639 MB, y además necesita el motor de la IA, que en la web no está. Con 97 preguntas, una diferencia de 6 o 7 puede ser suerte.

- **También se probó que la red pequeña aprendiera de E5 y Granite.** Subió en las preguntas de ensayo (de 106 a 112 entre las tres, de 117), pero en el examen no: 53 de primera y 78 entre las tres. No se cambió.
- **Para repetirlo:** la acción «Datos para la IA» con `tarea=vectores` pasa los párrafos y las preguntas por los modelos de `tools/ia/modelos.json`. El registro de cada trabajo se guarda en una carpeta y se compara con `node tools/ia/comparar.mjs carpeta/`.

### El que escoge la pantalla, ya entrenado

`npm run ia:pantallas` hace lo mismo con las preguntas de la app: aprende de los bancos a qué pantalla lleva cada forma de preguntar. Tarda segundos. Entrenado sin el tercer examen, acertó 55 de sus 57 preguntas; con las palabras solas eran 50.
Se probó también con las tablas y no sirvió (146 de 306): ahí mandan las reglas.

### El modelo (*fine-tuning*)

Está listo para correr, pero **no se ha corrido**: necesita una tarjeta de video. Ni el computador de la nube ni las máquinas gratis de GitHub la tienen, y con procesador serían más de 100 horas (calculado de lo que tardó la versión en miniatura).

- **Los datos:** `node tools/ia/datosAfinar.mjs --cuantos 3000 --salida afinar.jsonl` (cuatro minutos). Cada ejemplo es lo mismo que recibe el modelo en la app (instrucciones, pregunta y párrafos) y la respuesta sacada del texto oficial, con
  su cita. Uno de cada ocho va sin el artículo que contesta, para que aprenda a decir que no lo encontró. Ninguno trae frases de los párrafos con que se mide.
- **El programa:** `tools/ia/afinar.py`, LoRA de 4 bits. Corrió completo en GitHub con un modelo en miniatura: eso prueba que el programa funciona, no que enseñe.
- **Cuánto podría mejorar:** poco. En el tercer examen, E4B falló 24 de 117 preguntas de norma. En 10 la búsqueda no trajo el artículo, y eso no lo arregla entrenar el modelo. En 14 lo tuvo delante y citó otro; 6 de esos otros también contestan. Quedan 8:
  unos 7 puntos en norma y algo más de 1 en el total.
- **Dónde correrlo** (consultado el 24 dic 2026). Todas piden crear una cuenta y aceptar sus términos:

| Dónde | Costo | Límite |
| --- | --- | --- |
| Kaggle | Gratis | Dos T4 o una P100, unas 30 horas por semana y 12 por sesión |
| Google Colab | Gratis | Una T4, hasta 12 horas; no publica cuánto presta y puede cortar |
| Modal | US$ 30 de crédito al mes | Se paga lo que pase del crédito |
| RunPod | Entre US$ 0,34 y 0,89 la hora con una RTX 4090 | Se recarga saldo antes de usarla |

- **Cómo se decide:** se mide el modelo entrenado contra el original con un examen nuevo. Si no mejora, no entra. El resultado es un archivo aparte que se carga encima del modelo, así que se puede quitar.

## Agregar algo

- **Un cálculo:** en `src/consulta/herramientas.ts`. Aparece también en «Preguntar al RETIE» y en el servidor MCP.
- **Una pantalla nueva:** en `src/ia/mapa.ts`, para que el junior sepa llevar a la gente.
- **Un modelo:** en `tools/ia/modelos.json`, medirlo, y solo entonces en `src/ia/modelos.ts`.
