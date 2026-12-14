---
name: campos-de-prueba-del-catalogo
description: Una definicion de prueba con plantillas [@campo] solo admite campos del catalogo de la sabana; y los .py del worktree son CRLF
metadata:
  type: feedback
---

El generador de cargas rechaza una plantilla `[@campo]` cuyo campo no esta en el catalogo de la
sabana ("usa el campo X, que no existe en el producto"), aunque el producto del doble lo traiga.
Para macros extra en pruebas usa campos reales de texto: `region`, `agencia`,
`analista_asignacion` (ademas de `titular`, `pagare`, `telefono`, `dias_atraso`).

**Why:** en T-WM-F12 una prueba de aceptacion con `vencimiento`/`cuota`/`saldo` fallo en masa por
esto y no por el codigo. Los nombres de columna de una definicion tambien deben ser unicos.

**How to apply:** al armar fixtures de definiciones de prueba, o al revisar fixtures del audit.
Ademas, los `.py` del worktree estan en CRLF: editar con Python leyendo con `newline=''` y
reescribiendo `\n` como `\r\n`, y revisar al final que ningun archivo quede mixto o en LF.
