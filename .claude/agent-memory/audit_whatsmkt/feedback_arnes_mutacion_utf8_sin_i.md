---
name: arnes-mutacion-utf8-sin-i
description: Un arnés de mutación que imprime salida de pytest falla en la consola de Windows (cp1252); PYTHONUTF8=1 sin -I, porque -I ignora PYTHONIOENCODING (T-WM-B10)
metadata:
  type: feedback
---

Regla: al correr el arnés de mutación con el intérprete del repo, usar `PYTHONUTF8=1` **sin** `-I`. Con `-I` se ignoran las variables `PYTHON*`, y la salida de pytest con caracteres como `é` o `�` revienta con `UnicodeEncodeError` en la consola cp1252.

**Why:** en T-WM-B10 el arnés se cayó a mitad, después del mutante 6, con un `charmap` error. Por suerte antes restauraba el archivo. Tuve que repetir la corrida completa.

**How to apply:** el arnés restaura cada archivo antes de imprimir, así que una caída no deja la copia rota, pero el arnés tiene que dejar la copia restaurada y verificada por sha256 en todos los archivos al final. Además, el arnés de la copia usa `PYTHONPATH` al worktree de la copia, y el turno va con `-I` (solo corre el turno, no lee datos).

Relacionado: [[feedback_pytest_en_worktree_pythonpath]].
