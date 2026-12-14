---
name: conteo-cr-con-tr
description: Para saber si un archivo tiene CRLF o LF, contar bytes con `tr -cd '\r' < archivo | wc -c`; `grep -c $'\r'` dio resultados que se contradecían entre llamadas en T-WM-F11 r1
metadata:
  type: feedback
---

En T-WM-F11 r1 (fase 3) `grep -c $'\r' archivo` dio 0 en una llamada y 729 sobre el mismo archivo en otra, y el aviso de git («LF will be replaced by CRLF») no coincidía con el conteo. Con `od -c` (los primeros bytes) el archivo era LF.

**Why:** el quoting de `$'\r'` cambia según cómo llega el comando a la shell, y un conteo malo puede hacer creer que un archivo está mezclado o que un cambio ajeno lo tocó.

**How to apply:** para comprobar fin de línea, usar `tr -cd '\r' < "$f" | wc -c` y `tr -cd '\n' < "$f" | wc -c`, y confirmar con `od -c | head -2` en los primeros bytes. Un archivo solo con LF no es un «CR suelto»: el aviso de git sobre CRLF se refiere a la copia de trabajo (`core.autocrlf=true`), no a una mezcla dentro del archivo. Relacionado con [[turno-sondeo-acotado]].
