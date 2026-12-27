<!-- PUBLIC-PRODUCT:START: lo escribe scripts/public-site.mjs a partir de docs/public-site/product.json -->
# ElectrIA

App gratuita y de código abierto para diseñar instalaciones eléctricas en Colombia: cuadro de cargas, unifilar, calibres, regulación, protecciones, solar, media tensión y memoria de cálculo. Los cálculos muestran sus pasos y el numeral de la norma. Funciona sin internet y tus proyectos quedan en tu equipo. Está basada en LV Design Studio.

**Versión 2.559** (la de `package.json`), en desarrollo.

> **Es un prediseño.** No reemplaza el diseño ni la firma de un ingeniero electricista con matrícula profesional, que debe revisar los datos, los cálculos y la obra. Algunos métodos son simplificados a propósito, y ninguna entidad ni operador de red avala la app.

![Recorrido de la app: del proyecto nuevo a la memoria de cálculo](docs/flujo.gif)

## Capturas

El proyecto es la casa de ejemplo que trae la app, con ocho circuitos a 120/240 V. Se le sumó un sistema solar con la radiación de Medellín.

**Cuadro de cargas**: Los circuitos de una casa a 120/240 V, con su interruptor, su calibre y el balance entre fases.
![Cuadro de cargas](docs/screenshots/02-cuadro-de-cargas.png)

**Diagrama unifilar**: Sale de los mismos datos del cuadro y se puede editar arrastrando equipos.
![Diagrama unifilar](docs/screenshots/03-unifilar.png)

**Caída de tensión**: Por tramos, separando lo que obliga el RETIE de lo que recomienda la NTC 2050.
![Caída de tensión](docs/screenshots/04-caida-de-tension.png)

**Energía solar**: Los paneles, el inversor y la energía de un año con la radiación del sitio.
![Energía solar](docs/screenshots/05-energia-solar.png)

**Red aérea de media tensión**: Caída, carga del conductor y pérdidas, tramo por tramo.
![Red aérea de media tensión](docs/screenshots/06-red-aerea.png)

**Preguntar al RETIE**: Escribes con tus palabras y sale el artículo, con su página. Sin internet.
![Preguntar al RETIE](docs/screenshots/07-preguntar-al-retie.png)

**Guías de instalación**: Cómo se conecta, en 3D y en plano, con materiales y pasos para chulear.
![Guías de instalación](docs/screenshots/08-guia-de-instalacion.png)

**Memoria de cálculo**: Tres páginas del PDF: cada fórmula, con los números puestos y su norma.
![Memoria de cálculo](docs/screenshots/09-memoria-de-calculo.png)

**En el celular**: La misma app en Android, con botones grandes y sin internet.
![En el celular](docs/screenshots/10-en-el-celular.png)

**Inicio**: Tus proyectos, las guías y las preguntas al RETIE en una sola pantalla.
![Inicio](docs/screenshots/01-inicio.png)
<!-- PUBLIC-PRODUCT:END -->

## Qué hace

**Baja tensión, con perfil Colombia**

- Proyecto, tableros y circuitos a 120/240 V, 120/208 V y 277/480 V, con los colores del RETIE.
- Cuadro de cargas con la demanda de la NTC 2050 (métodos general y opcional) y las curvas de EPM para varias viviendas.
- Calibre en AWG y kcmil, tubería, y caída de tensión por tramos.
- Cortocircuito, coordinación de protecciones, falla a tierra y malla de puesta a tierra.
- Acometida y medida según EPM.

**Solar**

- Energía de un año, hora por hora, con el sol de las 32 capitales o de un archivo de la NSRDB.
- Baterías, autoconsumo y excedentes según la CREG 174 de 2021.

**Media tensión**

- Transformador con sus protecciones, red aérea a 13,2 kV, cimentación, retenidas y tendido.

**Consulta y obra**

- Preguntas al RETIE con tus palabras: responde con el artículo, su página y, cuando aplica, la cuenta hecha.
- Guías de instalación con esquema en 3D, materiales y pasos.
- **Ingeniero junior:** una IA que corre en tu celular o en tu PC. Conversa, busca en el RETIE, hace las cuentas con el motor de la app, prepara cambios en el proyecto para que tú los
  apruebes y te lleva a la pantalla que necesitas. El modelo se baja una vez; después funciona sin internet y nada sale del equipo. Cómo está hecha: [docs/ia-local.md](docs/ia-local.md).

**Documentos**

- Unifilar, planos, memoria de cálculo en PDF y Word, y cantidades de obra con AIU e IVA. Los precios los pones tú.

Toda tarjeta de cálculo tiene **Ver los pasos**: la fórmula, los números puestos y el numeral con su edición.

## Normas

| Norma | Edición | En la app |
| --- | --- | --- |
| RETIE | Resolución 40284 del 23 de junio de 2026 | Texto completo, para buscar sin internet |
| NTC 2050 | Segunda actualización, 2020 | Solo valores de sus tablas, con su página |
| Normas y guías de EPM | La que cita cada cálculo | Solo valores de sus tablas |
| CREG 174, 101 072 y 101 087 | 2021 y 2025 | Las reglas de los excedentes |
| IEC 60909-0, IEEE 80, 142 y 738 | 2016, 2013, 2007 y 2012 | Solo los métodos |

El texto de la NTC 2050 y de las normas de EPM **no está** en este repositorio, porque tiene derechos de autor. Si un valor no se pudo
comprobar en la norma, la app lo muestra como pendiente y no lo inventa.

## Cómo se comprueban los cálculos

- Cada función tiene pruebas con el valor esperado y de dónde sale: un ejemplo de la norma, una cuenta hecha a mano u otro programa.
- La simulación solar se compara hora por hora con pvlib.
- Son más de 9.000 pruebas, y GitHub las corre todas en cada cambio.
- La búsqueda en el RETIE se mide con un banco de preguntas (`npm run normas:medir`).

Los métodos y sus límites están en [docs/engineering/calculation-methods.md](docs/engineering/calculation-methods.md), en inglés.

## Lo que no hace

- No reemplaza el diseño ni la firma de un ingeniero con matrícula, ni la certificación RETIE de la obra.
- A 120/240 V todavía no calcula arranque de motores, flujo desbalanceado, plantas de emergencia ni corrección del factor de potencia de la red.
- Las normas de red son las de EPM. Otro operador puede pedir algo distinto.
- El programa original tiene más herramientas, como planos CAD y blindobarras. Siguen con normas IEC y de Dubái: no las uses para Colombia sin revisarlas.
- El texto del RETIE sale del PDF oficial y puede tener errores de lectura. El que vale es el oficial.

## Instalar

**En Android.** Todavía no está en Play Store. Cada cambio propuesto compila un APK:

1. Entra a GitHub con tu cuenta y abre [Actions, Android APK](https://github.com/julianramc/ElectrIA/actions/workflows/android-apk.yml).
2. Abre la compilación más reciente y descarga **ElectrIA-APK**. Dura 14 días.
3. Descomprime el archivo e instala el APK en un celular de 64 bits.

> Cada APK trae una clave de prueba distinta. Para instalar uno nuevo hay que desinstalar el anterior, y **eso borra tus proyectos**.
> Descárgalos antes con **Descargar archivo**.

**En el computador.** Con [Node.js](https://nodejs.org) 22.12 o más nuevo:

```bash
npm ci
npm run dev    # abre la app
npm run dist   # crea el instalador de tu sistema en release/
```

## Privacidad

La app funciona sin internet, no pide cuenta y no recoge datos de uso. Tus proyectos quedan en tu equipo: no hay servidor. Más en
[docs/privacy.md](docs/privacy.md), en inglés.

## Desarrollo

```bash
npm run typecheck
npm run lint
npm test
```

- [`AGENTS.md`](AGENTS.md): las reglas del proyecto. Los cálculos van en `src/calc/`, como funciones puras y con pruebas.
- [`CONTINUAR.md`](CONTINUAR.md): en qué va y qué sigue.
- [`FASES.md`](FASES.md): el plan, tarea por tarea.
- [`docs/referencia-tecnica.md`](docs/referencia-tecnica.md): instaladores, base de datos en Excel, OpenDSS y pandapower, línea de comandos y servidor MCP. En inglés.

## Licencias y créditos

ElectrIA tiene licencia [MIT](LICENSE-MIT) o [Apache 2.0](LICENSE-APACHE), la que prefieras.

Está basada en [LV Design Studio](https://github.com/Pdhruv15/LV-Design-Studio), de Palanisami Govindasamy, con las mismas licencias. Su
autor original no hace, no avala ni mantiene ElectrIA.

También usa trabajo de otras personas:

| Qué | Para qué | Licencia |
| --- | --- | --- |
| [pvlib](https://github.com/pvlib/pvlib-python) | Modelos solares, portados a TypeScript | BSD de 3 cláusulas |
| [NSRDB](https://nsrdb.nlr.gov) | Radiación solar | CC BY 3.0 US |
| [Snowball](https://snowballstem.org) | Raíces de palabras en español, para buscar | BSD de 3 cláusulas |
| [three.js](https://threejs.org) | Esquemas en 3D | MIT |
| [acadrust](https://github.com/hakanaktt/acadrust) | Lector de DWG y DXF | MPL 2.0 |

La lista completa está en [`NOTICE.md`](NOTICE.md) y [`THIRD_PARTY.md`](THIRD_PARTY.md). Cada compilación lleva además las licencias de sus librerías.
