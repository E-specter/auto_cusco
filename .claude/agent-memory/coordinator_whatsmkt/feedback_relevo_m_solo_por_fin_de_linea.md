---
name: relevo-m-solo-por-fin-de-linea
description: Al relevar a un dev que se cortó, un archivo con M en git status puede diferir solo en el fin de línea; comparar el contenido antes de contarlo como trabajo hecho
metadata:
  type: feedback
---

Antes de relanzar a un agente que se cortó, comparar cada archivo con `M` contra HEAD sin `\r`. Los iguales se restauran, y al relevo se le pasa solo lo que tiene contenido.

**Why:** en W-1 (2026-12-17) el leader contó 15 archivos cambiados y 7, todos los del frontend, solo diferían en CRLF: el dev no había empezado.
**How to apply:** al retomar tras un límite de uso. Comparar también la rama de entrega con la base antes de cerrar: en W-1 entró una regla nueva de la barra mientras corría el audit.
