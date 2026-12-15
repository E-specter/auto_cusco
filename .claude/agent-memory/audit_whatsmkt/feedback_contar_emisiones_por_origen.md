---
name: contar-emisiones-por-origen
description: Una espera sobre `expresioncambiada` con pendiente en falso puede resolverse con la emisión de OTRO editor de la página; filtrar por origen usuario y comprobar que la prueba falla con el mutante (T-WM-F5 ronda 2)
metadata:
  type: feedback
---

Regla: al esperar la validación de la persona con un contador de eventos del editor, filtrar también `origen === 'usuario'`. Sin ese filtro, la primera emisión con `pendiente: false` puede ser la de otro editor de la página (en configuración hay un editor por segmento), y la aserción corre antes de que llegue la validación que importa.

**Why:** en la prueba 26 (H1) el contador contaba la validación del editor de otro segmento (origen `externo`, 3 nodos). El mutante H1 pasaba la prueba. La traza con todos los eventos mostró dos emisiones tras soltar: primero la del otro editor y después la de la persona (origen `usuario`, 14 nodos), que con el mutante ocultaba el resumen. La espera se resolvía con la primera.

**How to apply:** antes de dar una prueba por buena, correrla contra la rotura que debe atrapar. Si pasa, leer qué evento resolvió la espera (una traza de todos los eventos con origen, pendiente y número de nodos) y filtrar. Relacionado: [[validacion-del-editor-origen-usuario]], [[feedback_evento_con_previa_retenida]].
