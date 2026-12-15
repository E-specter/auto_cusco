---
name: monitor-sleep-no-espera
description: Un Monitor con `sleep` largo no avisa al terminar; para esperar una corrida en segundo plano usar un until-grep sobre su archivo de salida, y no apilar monitores (T-WM-F5 ronda 2)
metadata:
  type: feedback
---

Regla: para esperar el fin de una tarea en segundo plano, el Monitor lleva `until grep -q "<marca de fin>" <salida>; do sleep 30; done`. Un Monitor con `sleep 1500` no emite nada al acabar: solo avisa al expirar, y en la práctica vuelve casi al instante mientras corre.

**Why:** en la ronda 2 abrí una decena de monitores con `sleep` que avisaban «expirado sin eventos» y ensuciaron la conversación, mientras la espera real no tenía aviso. Dos de esos monitores además pedían una condición que nunca llegaba.

**How to apply:** un solo monitor por tarea, con la marca de fin de la cadena (`echo "fin ..."` al final del comando). Si el monitor expira, re-armarlo solo si la tarea sigue. Relacionado: [[feedback_turno_sondeo_acotado]].
