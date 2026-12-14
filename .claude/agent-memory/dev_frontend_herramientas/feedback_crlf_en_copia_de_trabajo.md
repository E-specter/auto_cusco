---
name: crlf-en-copia-de-trabajo
description: Los archivos del frontend (incl. es.json/en.json, .astro, .css) están en CRLF en la copia de trabajo; editarlos con python newline='' y '\r\n'; confirmar con `file`, no con grep $'\r'
metadata:
  type: feedback
---

Con core.autocrlf=true la copia de trabajo está en CRLF. Un script que busca anclas con `\n` no encuentra nada (assert falla) y uno que escribe LF deja un archivo mezclado.

**Why:** en T-NUC-F3 el insert de claves en es.json falló porque el ancla llevaba `\n`; `grep -c $'\r'` dio 0 aun siendo CRLF, así que engañó.

**How to apply:** abrir con `open(p, encoding='utf-8', newline='')`, anclar y añadir con `\r\n`, y comprobar con `file <ruta>` ("with CRLF line terminators"). Los archivos nuevos escritos con Write salen en LF: pasarlos a CRLF (`sed -i 's/\r$//; s/$/\r/'`) para no mezclar.
