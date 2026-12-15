---
name: powershell-reemplazos-en-indice
description: Al editar a mano un archivo con CRLF (como evidencias/INDICE.md) desde PowerShell, los arreglos de una sola línea y los Replace con un elemento suelto se corrompen; usar listas y comprobar el conteo
metadata:
  type: feedback
---

Al insertar una fila en `evidencias/INDICE.md` con PowerShell, un `Where-Object` que devuelve un solo elemento deja de ser arreglo: `$r1[0]` pasa a ser el primer carácter (`|`) y el `Replace` metió la fila después de cada línea que acaba en `|`. Hubo que quitar 54 filas copiadas.

**Why:** en T-MM-F14 r2 el archivo ya tenía cambios sin commitear (la r1), así que `git checkout` no servía para deshacerlo; la reparación fue quitar las líneas idénticas y reinsertar una sola.

**How to apply:** envolver siempre el resultado de un filtro con `@( … )`; no usar `.Split` con una cadena en PowerShell (separa por caracteres: `"abc".Split("bc")`); trabajar sobre una lista de líneas (`-split "`r`n"`) y reconstruir con `-join "`r`n"`; comprobar después el conteo de LF y CRLF (deben ser iguales) y `git diff` del archivo. Para ediciones de texto de una línea usar la herramienta Edit, que no toca los finales de línea.
