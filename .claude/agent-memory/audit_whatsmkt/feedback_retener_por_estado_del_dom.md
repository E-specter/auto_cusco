---
name: retener-por-estado-del-dom
description: Retener lecturas de una falsa por el estado del DOM (data-montado del primer panel), no por el número de la lectura; contar lecturas dejó pasar la del propio panel (T-WM-F14 fase 2)
metadata:
  type: feedback
---

Para retener una petición que cierra un montaje en dos partes, decide por el estado del DOM en el momento de llegar (`primerPanelMontado(page)`, leyendo `data-montado`), no por el número de la lectura (`lecturas === 2`).

**Why:** en T-WM-F14 la segunda lectura de `/api/textos-guardados` era la del propio primer panel: sin ella el panel nunca montaba. Retenerla por número dejó el editor escrito antes de tener su texto, y el texto se perdió. Un registro temporal que anotaba cada llegada con el estado del panel lo confirmó (lectura 2 con `panel1_montado=false`).

**How to apply:** antes de retener, registra cada llegada con el estado que importa; retén solo las que llegan con el panel ya montado, y espera con `expect.poll` a que la retención ocurra antes de editar. Quita el registro al terminar.

Relacionadas: [[feedback_esperar_montaje_antes_de_editar]], [[feedback_evento_con_previa_retenida]].
