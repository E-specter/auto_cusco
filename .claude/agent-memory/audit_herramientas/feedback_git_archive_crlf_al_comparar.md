---
name: git-archive-crlf-al-comparar
description: git archive deja CRLF en la copia y git show no; al comparar la copia con HEAD, quitar los \r de los dos lados o sale una diferencia falsa en el primer caracter con fin de linea
metadata:
  type: feedback
---

Al comparar una copia sacada con `git archive HEAD` contra `git show HEAD:<ruta>`, `cmp` marca diferencia en la primera línea aunque el contenido sea el mismo. `git archive` aplica la conversión de fin de línea del worktree (CRLF) y `git show` devuelve el blob (LF).

**Why:** en T-HI-B12, `cmp` dio «differ: char 85, line 1» entre el `servicio.py` de la copia y el de HEAD. Era solo el CRLF; sin `tr -d '\r'` parecía que la copia no era HEAD.

**How to apply:** para confirmar que una copia es HEAD, compara `tr -d '\r' < copia | cmp - <(git show HEAD:ruta | tr -d '\r')`. Y mira `file -b` de la copia antes de sacar conclusiones. Un `set -e` con un `cmp` que falla también corta el script: no lo uses en esa comprobación.
