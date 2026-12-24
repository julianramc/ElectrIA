# Código y datos de otros proyectos

Lo que ElectrIA copió o portó, con su origen. El código heredado de LV Design Studio, las librerías y las fuentes están en `NOTICE.md`.

## pvlib-python (BSD 3-Clause)

- **Origen:** https://github.com/pvlib/pvlib-python, versión 0.16.2. Licencia completa en `public/licencia-pvlib.txt`, que va en cada compilación.
- **Qué se portó a TypeScript:**

| En ElectrIA | De pvlib |
| --- | --- |
| `src/calc/fv/posicionSolar.ts` y `spaTablas.ts` | `pvlib/spa.py`, `pvlib/solarposition.py`, `pvlib/atmosphere.py` (`alt2pres`) |
| `src/calc/fv/irradiancia.ts` | `pvlib/irradiance.py`, `pvlib/atmosphere.py`, `pvlib/iam.py` |
| `src/calc/fv/potencia.ts` | `pvlib/temperature.py`, `pvlib/pvsystem.py`, `pvlib/inverter.py` |

## Datos solares: NSRDB

- **Origen:** National Solar Radiation Database, GOES 4.0.0, del National Laboratory of the Rockies: https://nsrdb.nlr.gov
- **Qué se incluye:** `src/calc/fv/medellin.pvlib.json`, 288 horas del año típico de Medellín, solo para las pruebas.
- **Cita:** Sengupta, M. y otros (2018), "The National Solar Radiation Data Base (NSRDB)", *Renewable and Sustainable Energy Reviews* 89, 51-60.
