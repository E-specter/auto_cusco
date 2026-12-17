---
name: select-fecha-corte-y-defecto
description: En Generar carga la fecha de corte es un select: fill no vale. Con dos versiones vigentes el corte por defecto es el más nuevo; fijarlo con selectOption al empezar
metadata:
  type: feedback
---

El control «Fecha de corte» de Generar carga es el `<select>` `#seleccion-fecha` (`data-selector-fecha`) del selector, no un input: `fill()` falla con «Element is not an <input>, <textarea> or [contenteditable]». Sin versiones el select queda deshabilitado con una única opción vacía («No hay sábanas cargadas»); con versiones nunca hay opción vacía, así que el motivo `sin_fecha` no se puede provocar eligiendo.

Además, `fechasDe` (selector-seleccion.ts) ordena las fechas de la más nueva a la más antigua y el corte por defecto es la primera vigente. Añadir una versión vigente más nueva cambia el corte de partida sin que la prueba lo pida.

**Why:** en la fase 2 de P-5-6, el criterio 12 (línea de envío) salió vacío porque la prueba añadía una versión vigente con corte 2026-09-12: el corte por defecto pasó a esa fecha y el envío 2026-09-10 era anterior. El criterio 16 `sin_fecha` con `fill('')` no tenía forma de provocarse con versiones.

**How to apply:** en una prueba de Generar carga con varias fechas, fijar el corte al empezar con `campoCorte(page).selectOption(FECHA)` y cambiarlo también con `selectOption`. Para `sin_fecha`, provocarlo sin versiones (`fake.base.versiones = []`) y corregirlo cargando una versión y recargando la pantalla. Lo de «disabled sin opciones» de un select es el mismo problema que en [[feedback_aviso_siempre_montado_oculto]].
