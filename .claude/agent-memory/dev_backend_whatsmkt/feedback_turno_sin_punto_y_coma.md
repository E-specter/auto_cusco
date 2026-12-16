---
name: turno-sin-punto-y-coma
description: la corrida de pytest va en la misma cadena && que turno.py tomar; un `;` entre ambas corre sin turno
metadata:
  type: feedback
---

En B15 escribi `tomar && python -I -c ...; pytest ...`: el `;` hizo que pytest corriera aunque el turno estaba ocupado por otro agente.

**Why:** la regla es que si el turno no se concede no corre nada; un `;` la rompe sin avisar.
**How to apply:** usar un script que haga `if tomar; then pytest; soltar; fi` (con espera y reintento acotado) y el truco de sys.path de [[pytest-worktree-sys-path]]; nunca separar `tomar` de la corrida con `;`.
