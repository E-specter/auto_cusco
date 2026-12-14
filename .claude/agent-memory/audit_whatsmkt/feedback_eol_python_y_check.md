---
name: eol-python-y-check
description: Al convertir fin de línea con python, leer el archivo antes de abrirlo en 'wb' (si no, se trunca); git diff --no-index --check da su veredicto por la salida, no por el código de salida
metadata:
  type: feedback
---

Dos trampas que me costaron el archivo de prueba en T-WM-F12:

1. `open(f,'wb').write(open(f,'rb').read()...)` trunca `f` antes de que se lea: el archivo queda vacío. Leer a una variable primero (`datos = open(f,'rb').read()`) y después escribir. Tras cada conversión, contar `\r` y `\n` con `tr -cd` para confirmar.
2. `git diff --no-index --check /dev/null <archivo>` devuelve 1 cuando el archivo difiere de `/dev/null`, aunque no tenga problemas. El veredicto es la salida: sin líneas, pasa. Usar la ruta absoluta con `git -C <worktree>`, porque una ruta relativa desde otra carpeta da «Could not access».

Además: después de `ruff format` o de una conversión por Bash, el Edit de la herramienta pide releer el archivo; releer antes de editar.

**Why:** en T-WM-F12, el truncado dejó el archivo en 1 línea y hubo que reescribirlo entero; el código 1 de `--check` pareció un fallo cuando no lo era.

**How to apply:** en el worktree del dev, las copias de texto nuevas van en CRLF como el resto del worktree (`core.autocrlf=true`); convertir con la lectura previa y verificar el conteo. Relacionado con [[feedback-conteo-cr-con-tr]].
