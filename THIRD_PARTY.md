# Código y datos de otros proyectos

Lo que ElectrIA copió o portó, con su origen. El código heredado de LV Design Studio, las librerías y las fuentes están en `NOTICE.md`.

## pvlib-python (BSD 3-Clause)

- **Origen:** https://github.com/pvlib/pvlib-python, versión 0.16.2. Licencia completa en `public/licencia-pvlib.txt`, que va en cada compilación.
- **Qué se portó a TypeScript:**

| En ElectrIA | De pvlib |
| --- | --- |
| `src/calc/fv/posicionSolar.ts` y `spaTablas.ts` | `pvlib/spa.py`, `pvlib/solarposition.py`, `pvlib/atmosphere.py` (`alt2pres`) |
| `src/calc/fv/irradiancia.ts` | `pvlib/irradiance.py`, `pvlib/atmosphere.py`, `pvlib/iam.py` |
| `src/calc/fv/potencia.ts` | `pvlib/temperature.py`, `pvlib/pvsystem.py`, `pvlib/inverter.py`, `pvlib/atmosphere.py` (`windspeed_powerlaw`) |

## Snowball (BSD 3-Clause)

- **Origen:** https://snowballstem.org, el algoritmo de raíces para el español. Licencia completa en `public/licencia-snowball.txt`, que va en cada compilación.
- **Qué se tomó:** los pasos y las listas de terminaciones, escritos en TypeScript en `src/consulta/raiz.ts`. Se aplica sin tildes, así que se
  quitaron unas pocas terminaciones que sin ellas se confunden con otras palabras.

## llama.cpp (MIT)

- **Origen:** https://github.com/ggml-org/llama.cpp, versión `b13689`. Licencia completa en `public/licencia-llamacpp.txt`, que va en cada compilación.
- **Qué se incluye:** el programa `llama-server`, sin cambios, dentro del APK. Lo compila `scripts/motor-android.sh`. Usa la GPU Adreno con los encabezados de OpenCL de Khronos (Apache 2.0).
- **Qué no se incluye:** los núcleos binarios de Qualcomm que llama.cpp ofrece para Adreno. Su licencia no es libre.

## PocketPal AI (MIT)

- **Origen:** https://github.com/a-ghorbani/pocketpal-ai. Fue la referencia de cómo correr un modelo en el celular: mismo motor, bajar o importar el modelo, y medir la velocidad en cada equipo.
- **Qué se copió:** nada de su código. Está hecha en React Native y ElectrIA en Capacitor, así que la conexión con el motor se escribió desde cero.

## Modelos de IA

- **Gemma 4 E2B y E4B**, de Google, con licencia Apache 2.0, en la versión de https://huggingface.co/ggml-org. No van en la app ni en el repositorio: cada persona los baja, y la app revisa su huella.

## RETIE

- **Origen:** Ministerio de Minas y Energía, Resolución 40284 del 23 de junio de 2026, libros 1 a 4 y anexos. Es una norma pública.
- **Qué se incluye:** su texto, en `src/data/retie/texto.json`. No lleva figuras, y las tablas quedan como texto corrido. El que vale es el oficial.

## Datos solares: NSRDB

- **Origen:** National Solar Radiation Database, GOES 4.0.0, del National Laboratory of the Rockies: https://nsrdb.nlr.gov
- **Licencia:** Creative Commons Attribution 3.0 US, según el registro de datos abiertos de AWS: https://registry.opendata.aws/nrel-pds-nsrdb
- **Qué se incluye:** `src/data/radiacion/`, el año típico (TMY 2025) de las 32 capitales, que va en la app; y `src/calc/fv/medellin.pvlib.json`, 288
  horas del de Medellín, y `medellin.anual.json`, sus totales de energía, solo para las pruebas.
- **Cambios:** se tomaron 6 variables y se escribieron en el formato de `src/calc/fv/datosSolares.ts`, sin cambiar ningún valor. La hora legal
  de Leticia se puso en UTC-5; la NSRDB trae UTC-4.
- **Cita:** Sengupta, M. y otros (2018), "The National Solar Radiation Data Base (NSRDB)", *Renewable and Sustainable Energy Reviews* 89, 51-60.

## Curva de consumo residencial

- **Origen:** Hernández, K. y Carrillo, J. (2017), *Análisis de la curva de demanda eléctrica para usuarios residenciales estrato 4 en la ciudad de Bogotá ante diferentes escenarios
  de los hábitos de consumo*, trabajo de grado, Universidad Distrital Francisco José de Caldas: https://repository.udistrital.edu.co/server/api/core/bitstreams/80f1d919-b15b-402e-acdc-dce3ba001d96/content
- **Qué se incluye:** las 24 potencias medias por hora de la tabla IV, en `src/calc/fv/consumo.ts`. No se copió texto ni figuras.
