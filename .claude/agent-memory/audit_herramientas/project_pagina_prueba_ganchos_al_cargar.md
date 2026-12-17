---
name: pagina-prueba-ganchos-al-cargar
description: /pruebas/editor-texto lee `ganchos` una sola vez al cargar; un criterio que pida cambiar decorarPieza en caliente no se puede probar hasta que la página lea un gancho en cada llamada
metadata:
  type: project
---

`frontend/src/pruebas/editor-texto.astro` fija `const ganchos = parametros.get('ganchos')` al cargar, y `decorarPieza` lo lee de esa constante. Con la página tal cual, no hay forma de que, con un panel abierto, la siguiente llamada devuelva otra forma (p. ej. `sinFunciones`).

**Why:** T-HI-F24 criterio 2 («si el control ya no está en el panel rehecho, el foco va al primer control») depende de ese cambio. El `test.fixme` del audit lo deja marcado; no se inventa un gancho en el spec.

**How to apply:** Al escribir pruebas de la página de prueba, comprobar primero si el criterio necesita un cambio de estado en caliente. Si lo necesita, pedir al coordinator un gancho que la página lea en cada llamada (como `window.prefijoNombrePrueba` para el nombre), y dejar `test.fixme` con el motivo hasta entonces.
