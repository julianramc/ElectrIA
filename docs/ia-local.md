# El ingeniero junior: IA local en ElectrIA

Un modelo pequeño que corre en el celular o en el PC, sin internet y sin mandar nada afuera. Conversa, busca en el RETIE, calcula con el motor de la app, trabaja en el proyecto abierto y enseña a usar ElectrIA.

## Cómo trabaja

1. **Reparte.** Atiende uno de cinco agentes: norma, cálculo, proyecto, guía de la app o conversación. Lo que se ve en las palabras lo deciden reglas (`src/ia/reparto.ts`): ocho de cada diez preguntas. Lo dudoso lo
   escoge el modelo (`src/ia/agentes.ts`) y se corrige si las palabras lo desmienten.
2. **Usa herramientas.** Cada agente tiene las suyas, porque un modelo pequeño escoge bien entre ocho y mal entre cuarenta: 19 cálculos, 2 para el RETIE, 13 para el proyecto y 3 para la app. El primer paso lo da la app
   cuando se puede (`src/ia/directo.ts`): busca en el RETIE con las palabras de la persona, o hace la cuenta que trae todos sus datos. El modelo solo la cuenta. Es menos espera y menos errores.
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

El modelo no viene en la app. Se baja una vez, por decisión de la persona, de una versión fija de Hugging Face, y se revisa con su SHA-256. También se puede traer desde un archivo.

## Medir

```
npm run ia:medir -- --url http://127.0.0.1:8080 --nombre mi-modelo
```

- **El examen (`tools/ia/examen.json`):** 75 preguntas que nunca se miran para ajustar. Las de norma salieron de párrafos del RETIE tomados al azar. De aquí sale la nota.
- **Las de desarrollo (`tools/ia/banco.json`, 133, y `ajuste.json`, 41):** con ellas se encuentran fallas y se corrigen. Unas pruebas revisan que las reglas de reparto y el primer paso sigan acertando en todas.
- **Cómo se califica:** con reglas (`tools/ia/calificar.mjs`), no con otro modelo: qué herramienta usó y con qué datos, qué numeral citó, qué cambió en el proyecto o qué pantalla abrió.
- **Los modelos (`tools/ia/modelos.json`):** archivo, revisión y huella de cada uno. La app ofrece los de `src/ia/modelos.ts`, que salen de ahí.
- **En GitHub:** la acción «Medir la IA» los corre en máquinas ARM. «IA en Android» instala la app en un emulador, enciende el motor, pregunta, lo cierra a la fuerza y revisa que se recupere.

### Resultados (24 dic 2026)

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
- **Por qué E4B para 12 GB:** acierta más en la norma (46 de 50 en desarrollo, contra 40) y suele decir mejor lo que no sabe. Cuesta casi el doble de espera y de espacio. Si en el celular resulta lento, E2B es la alternativa.
- **Falta:** la velocidad en un celular real. La máquina de GitHub no tiene GPU.

## Entrenarlo (*fine-tuning*)

No se hizo todavía, y no por costo.

- **Qué daría:** escoger mejor el agente y la herramienta, y escribir como se quiere. No daría conocimiento confiable: las cifras y la norma seguirían saliendo de las herramientas, porque un modelo entrenado también inventa y no se actualiza cuando cambia el RETIE.
- **Lo que ya se sabe:** el proyecto original entrenó un modelo de comandos con unas 16.500 frases hechas con plantillas (`tools/assistant-model/`). Pasó de 17 % a 97 % en frases parecidas a las del entrenamiento, y cayó a 63 % con frases escritas por otro (`fresh4-findings.md`). Con plantillas, el modelo aprende las plantillas.
- **Qué falta:** unas 300 preguntas reales de obra, escritas como se habla, con lo que se debía hacer en cada una. Sirven también para medir. Las demás, unas 3.000, se pueden generar de las herramientas y revisar con el motor.
- **Dónde y cuánto:** Gemma 4 E2B con QLoRA cabe en una tarjeta de 16 GB. Kaggle presta una sin costo, por horas a la semana y con una cuenta propia; alquilada, una RTX 4090 costaba entre 0,34 y 0,89 dólares la hora en RunPod el 23 dic 2026. Son unas pocas horas por intento, más la medición, que es gratis en GitHub.
- **Cómo entraría:** como un archivo aparte de unos cientos de MB que llama-server carga sobre el mismo modelo (`--lora`), así que se puede quitar si empeora.

## Agregar algo

- **Un cálculo:** en `src/consulta/herramientas.ts`. Aparece también en «Preguntar al RETIE» y en el servidor MCP.
- **Una pantalla nueva:** en `src/ia/mapa.ts`, para que el junior sepa llevar a la gente.
- **Un modelo:** en `tools/ia/modelos.json`, medirlo, y solo entonces en `src/ia/modelos.ts`.
