---
name: referencia-bfcache-playwright
description: Playwright arranca Chromium con --disable-back-forward-cache; un mutante de bfcache (pageshow) sobrevive y no se puede medir con el arnés; decirlo, no forzarlo
metadata:
  type: reference
---

Playwright pasa `--disable-back-forward-cache` a Chromium (en `playwright-core/lib/coreBundle.js`, lista `chromiumSwitches`). Con `ignoreDefaultArgs: ['--disable-back-forward-cache']` la sonda seguía sin volver de caché: al volver atrás la página se recargó desde el servidor. Por eso un mutante que quita el manejador `pageshow` (S11 en M-3) sobrevive y no se puede medir.

**How to apply:** en una mutación de `pageshow`/bfcache, no reportar «sobrevive por defecto»: decir que el arnés no reproduce la caché y dejarlo como hueco explícito en el informe. No intentar más sondas con la misma vía.
