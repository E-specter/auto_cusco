---
name: python-windows-no-ve-tmp-de-bash
description: Un script de Python lanzado desde Git Bash no ve /tmp de bash; una mutación a mano que restaura desde /tmp falla y deja el fuente roto
metadata:
  type: feedback
---

`cp x /tmp/x.bak` en bash y `shutil.copy('/tmp/x.bak', ...)` en Python apuntan a carpetas distintas en Windows. En T-HI-F22 la primera mutación a mano quedó aplicada en el worktree porque el restaurar falló.

**Why:** Python de Windows resuelve `/tmp` en la unidad actual; bash lo manda a `%TEMP%`.

**How to apply:** en una mutación a mano, lee el original en memoria (`orig = open(...).read()`) y restaura con `try/finally` dentro del mismo script; después comprueba con `git diff --stat` que el fuente quedó como estaba. No uses `/tmp` entre bash y Python.
