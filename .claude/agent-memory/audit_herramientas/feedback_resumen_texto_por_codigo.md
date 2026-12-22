---
name: resumen-texto-por-codigo
description: En el resumen de /columnas, un problema con frase propia de su código (variable_desconocida, plataforma_*) sale con esa frase y no con su detalle; su botón se busca por la frase
metadata:
  type: feedback
---

En el resumen de problemas de `/columnas`, un problema se muestra con la frase de su código (`textoEnriquecido.codigo.<codigo>`) cuando la tiene, y con su `detalle` solo si no la tiene. `definicion_invalida` siempre sale con su `detalle`, y `regla_de_la_plataforma` sale con `detalle` si no trae `codigo_contexto`.

**Why:** en T-HI-F33 la prueba buscaba el botón «Ir al problema» por el `detalle` de un `variable_desconocida` y no lo encontraba. El texto de `textoDeProblema` (src/lib/plataformas-texto.ts) es el que ve el usuario. Con dos problemas con la misma frase, el orden del resumen (el de llegada) es lo único que los separa.

**How to apply:** al localizar un ítem del resumen, calcula el texto con la misma regla que la página (por código), no con el `detalle` de tu fixture. Con dos ítems iguales, usa la posición (`nth`) en el orden del guardado. Comprueba la frase esperada en es.json antes de fijarla.
