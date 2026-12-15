---
name: sed-i-y-cr-en-specs
description: Un `sed -i` sobre un spec en CRLF dejó el archivo sin CR (0 de 621 líneas); tras editar con sed o Bash, contar CR y restaurar con un script de bytes (T-WM-F5 fase 2)
metadata:
  type: feedback
---

Regla: tras editar un archivo CRLF con `sed -i` (o cualquier herramienta del shell), contar los CR (`tr -cd '\r' < archivo | wc -c` frente a `wc -l`) antes de seguir. Si no coinciden, restaurar CRLF con un script Python que lea bytes, normalice a LF, edite y escriba con CRLF.

**Why:** en la fase 2 de F5, un `sed -i` para cambiar un selector dejó `whatsmkt-guardado-aceptacion.spec.ts` con 0 CR; la herramienta avisó de que el archivo había cambiado fuera de Edit. Los dos cambios anteriores con script (que preservan CRLF) habían salido bien.

**How to apply:** para cambios de una línea en specs CRLF, usar script Python con ancla única (contar 1 vez), no `sed -i`. Y el Edit de la herramienta no casa bloques de varias líneas en CRLF: usar el mismo script.

Relacionado: [[feedback_eol_python_y_check]], [[feedback_conteo_cr_con_tr]].
