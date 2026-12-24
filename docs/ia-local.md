# El ingeniero junior: IA local en ElectrIA

Un modelo pequeño que corre en el celular o en el PC, sin internet y sin mandar nada afuera. Conversa, busca en el RETIE, calcula con el motor de la app, trabaja en el proyecto abierto y enseña a usar ElectrIA.

## Cómo trabaja

1. **Reparte.** El modelo lee la pregunta y escoge quién la atiende: norma, cálculo, proyecto, guía de la app o conversación (`src/ia/agentes.ts`). Un modelo pequeño escoge bien entre ocho herramientas y mal entre cuarenta.
2. **Usa herramientas.** Cada agente tiene las suyas: 19 cálculos, 2 para el RETIE, 13 para el proyecto y 3 para la app. El primer paso siempre es una herramienta, no una respuesta de memoria.
3. **Se le revisa.** `src/ia/junior.ts` mira la respuesta antes de mostrarla:
   - Un dato que nadie dijo no entra a un cálculo: se le pregunta a la persona. Lo que la herramienta supone queda escrito.
   - Una cifra o un numeral que no salió de una herramienta se manda a corregir y, si sigue ahí, esa frase se quita.
   - Una respuesta de norma sin su cita recibe la del artículo del que salió.
   - Si contesta sin herramientas, se avisa que lo dice de memoria.
4. **No toca el proyecto.** Los cambios van a un borrador. La persona ve la lista y los aplica con un botón, en un solo paso que se puede deshacer. Los calibres y los interruptores los escoge la app con sus reglas.

## Dónde corre

- **Celular:** `llama-server`, de llama.cpp, dentro del APK (`scripts/motor-android.sh`). Corre como un programa aparte (`ElectriaIAPlugin.java`): si se cae o Android lo cierra, la app y el proyecto siguen abiertos y el motor vuelve a encender. Escucha en un archivo privado, no en un puerto. Usa la GPU Adreno por OpenCL; si responde mal o se cae, sigue con el procesador y lo recuerda.
- **PC:** Ollama, instalado aparte. Solo se le habla en `127.0.0.1` (`electron/ia.cjs`).
- **Web:** no. Queda «Preguntar al RETIE», que no necesita modelo.

El modelo no viene en la app. Se baja una vez, por decisión de la persona, de una versión fija de Hugging Face, y se revisa con su SHA-256. También se puede traer desde un archivo.

## Medir

```
npm run ia:medir -- --url http://127.0.0.1:8080 --nombre mi-modelo
```

- **El banco (`tools/ia/banco.json`):** 133 preguntas que no se usan para ajustar nada. Cada una dice qué herramienta y qué datos se esperan, qué numeral, qué cambio en el proyecto o qué pantalla. Se califica con reglas (`tools/ia/calificar.mjs`), no con otro modelo.
- **Los ajustes (`tools/ia/ajuste.json`):** 41 casos para escribir las instrucciones de los agentes.
- **Los modelos (`tools/ia/modelos.json`):** archivo, revisión y huella de cada uno. La app ofrece los de `src/ia/modelos.ts`, que salen de ahí.
- **En GitHub:** la acción «Medir la IA» los corre en máquinas ARM. «IA en Android» instala la app en un emulador, enciende el motor, pregunta, lo cierra a la fuerza y revisa que se recupere.

## Agregar algo

- **Un cálculo:** en `src/consulta/herramientas.ts`. Aparece también en «Preguntar al RETIE» y en el servidor MCP.
- **Una pantalla nueva:** en `src/ia/mapa.ts`, para que el junior sepa llevar a la gente.
- **Un modelo:** en `tools/ia/modelos.json`, medirlo, y solo entonces en `src/ia/modelos.ts`.
