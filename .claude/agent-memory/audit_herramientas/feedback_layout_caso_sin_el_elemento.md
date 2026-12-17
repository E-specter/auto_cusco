---
name: layout-caso-sin-el-elemento
description: Una regla de apilado bajo un breakpoint hay que probarla también sin el segundo elemento; la prueba con los dos no la mata
metadata:
  type: feedback
---

Para una regla de layout bajo un breakpoint que afecta a un elemento opcional (el contador extra), la prueba tiene que mirar también el caso SIN ese elemento. Medir solo el caso con los dos deja vivo un selector demasiado amplio que cambia el elemento base.

**Why:** en T-HI-F22 r2, la mutación M7 (`.editor-texto__largo > *` en vez de `[data-contador-extra]`, a 360 px) sobrevivía 35 de 35: el contador de caracteres ocupaba toda la línea sin extra y ninguna prueba lo miraba. Se mató con una prueba nueva: a 360 px sin extra, el ancho de `[data-largo-texto]` es menor que el de su contenedor y el tag queda en la misma línea (falló con 308,125 = 308,125).

**How to apply:**
- Por cada regla de layout bajo un breakpoint, escribe dos casos: con el elemento opcional y sin él, y compara con lo que pinta hoy (posición o ancho), no con un valor fijo.
- Al mutar, si una regla pasa 35/35, pregúntate qué caso de la pantalla no se ejerce, antes de dar la mutación por equivalente.
- Relacionada: [[feedback_barreras_en_cascada_cada_una_su_caso]] (cada barrera por separado).
