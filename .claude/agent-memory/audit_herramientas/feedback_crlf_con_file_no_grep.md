---
name: crlf-con-file-no-grep
description: Para saber si un archivo nuevo lleva CRLF, usar `file -b` o `od -c`; el conteo con grep -c $'\r' en esta shell no es fiable y dio falso positivo
metadata:
  type: feedback
---

En T-HI-B11/F27 (fase 1) conté los CR con `grep -c $'\r' archivo` y salió igual al número de líneas, lo que parecía confirmar CRLF. `file -b` decía «ASCII text» sin «CRLF», y `od -c` mostró solo `\n`: el archivo era LF. La shell no expandió `$'\r'` y el conteo no medía nada.

**Why:** la memoria ya dice que `Write` deja LF en los specs y que hay que volver a CRLF con `sed`. Una comprobación falsa habría dado por bueno un archivo LF y `git diff --no-index --check` lo habría avisado después.

**How to apply:**
- Verificar con `file -b <archivo>` (debe decir «with CRLF line terminators») o con `head -c 120 <archivo> | od -c` (debe verse `\r \n`).
- Convertir con `sed -i 's/\r\?$/\r/' <archivo>` (idempotente), y después `git diff --no-index --check /dev/null <archivo>` sin salida.
- No usar `grep -c $'\r'` en el bash de esta máquina.

Ver también [[feedback_write_lf_y_crlf_en_specs]] y [[feedback_diff_no_index_rc_y_eol]].
