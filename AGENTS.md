# ElectrIA: reglas para agentes de código

## Qué es
App colombiana de ingeniería eléctrica (fork de LV Design Studio, MIT o Apache 2.0).
Corre como web instalable, Android (Capacitor) y escritorio (Electron), sin internet.

## Antes de empezar
1. Lee CONTINUAR.md completo y sigue la siguiente tarea que indica.
2. Corre `npm ci` y `npm test` y anota el resultado antes de cambiar nada.
3. Trabaja solo en la rama indicada. Nunca hagas push a main.

## Reglas de cálculo
- Todo cálculo vive en `src/calc/` como función pura que devuelve `Resultado<T>`
  (valor, pasos, advertencias, referencias).
- Nada de fórmulas en componentes de interfaz, en la IA ni en exportaciones.
- Unidades en el nombre de la variable: `corriente_A`, `seccion_mm2`, `caida_pct`.
- Cada función nueva trae al menos 3 pruebas con valores esperados y su fuente.
- Nunca borres ni relajes una prueba para que pase. Si crees que el valor esperado
  está mal, explícalo en el PR y espera aprobación.
- Si te falta un valor de norma, no lo inventes: deja la celda vacía, márcala con
  `pendiente: true` y avísame.

## Normas y derechos de autor
- RETIE, RETILAP y resoluciones CREG: públicas, se pueden indexar e incluir.
- NTC 2050 (ICONTEC) y normas EPM: nunca copies su texto ni figuras al repositorio.
  Solo valores numéricos de tablas en `src/norms/tables/` con norma, edición,
  tabla y página.
- Los PDF viven en la carpeta que indica la variable NORMAS_DIR (tu Drive), fuera del repo.
  Ningún PDF de normas entra al repositorio; normas/ y datos/ están en .gitignore.

## Licencias de código
- Se puede copiar de proyectos MIT, Apache 2.0 o BSD (pvlib, SAM, PocketPal AI)
  citando el archivo de origen en un comentario y en THIRD_PARTY.md.
- No copies código GPL (GElectrical, Charlightning, QElectroTech). Solo se usan
  para comparar resultados.

## Interfaz
- Todo texto visible en español de Colombia.
- Usa solo los tokens y componentes de `src/ui/design/`. Nada de colores sueltos.
- Modo oscuro primero; revisa también el claro.
- Cada PR que cambie la interfaz trae capturas en 390 px y 1440 px.

## IA
- La IA busca, explica y cita. Para cualquier número llama una herramienta del
  motor. Si no encuentra la norma, responde que no la encontró.

## Al terminar una tarea
1. `npm test` y lint en verde.
2. Actualiza CONTINUAR.md: qué se hizo, qué falta, siguiente tarea.
3. Resume en 5 líneas qué cambiaste y cómo probarlo.
