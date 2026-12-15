---
name: feedback_log_fuera_de_test_results
description: el log de una corrida de Playwright no va dentro de test-results/; Playwright borra ese directorio al arrancar
metadata:
  type: feedback
---

Un log de `npx playwright test` redirigido a `<worktree>/frontend/test-results/...` se borra en cuanto arranca la corrida, porque Playwright limpia `test-results/` al inicio. Pasó en T-NUC-B3: la primera corrida terminó bien, pero el log ya no estaba.

**Why:** el output dir de Playwright es `test-results/` y se vacía antes de los tests; cualquier archivo ahí dentro desaparece.

**How to apply:** escribe los logs de corrida en `C:/Users/ASUS 2/AppData/Local/Temp/<carpeta-del-corte>/` (fuera del worktree y de `test-results/`), y lee el resultado de ahí. Además, un lote en segundo plano con un `)` suelto al final falla con exit 2 aunque las corridas hayan terminado: revisa el archivo de estado (`rc.txt`), no solo el código de salida.
