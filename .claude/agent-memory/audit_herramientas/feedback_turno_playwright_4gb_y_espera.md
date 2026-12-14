---
name: turno-playwright-4gb-y-espera
description: Playwright pide 4 GB libres para tomar turno; con menos, tomar rechaza y hay que esperar con reintentos de 60 s, sin forzar ni relanzar sin turno
metadata:
  type: feedback
---

`turno.py tomar --tipo playwright` rechaza con menos de 4 GB libres («Falta memoria: 3.x GB libres; playwright necesita 4 GB»), además de rechazar si otro agente tiene el turno.

**Why:** en T-NUC-F5 la memoria estuvo entre 3.0 y 4.0 GB durante más de 20 minutos, y la fase 2 tardó por esa razón. Las roturas de Playwright se atasan en la espera, no en el código.

**How to apply:** encadena cada intento así: `until tomar --tipo playwright; do sleep 60; done && { corrida; soltar; }`. Así la corrida solo corre con turno, y `soltar` va siempre después. Para varias roturas, un driver que reutilice la misma espera y restaure cada copia por hash al final (ver [[feedback_mutar_archivo_sin_commit_respaldo_fuera]]). No bajes el umbral ni fuerces el turno.
