---
name: specs-con-textos-y-subidas-en-vacio
description: Al cambiar textos de es/en.json o el flujo de subida, las specs existentes que los repiten rompen; buscarlas antes de la primera corrida completa
metadata:
  type: feedback
---

Varias specs repiten textos de `es.json`/`en.json` a mano (tablas `TEXTOS` en `cargas-cabeceras`, `cargas-movimientos`, y `getByText` en `consola-cargas`). Un corte que cambia textos las rompe, y una API falsa vacía hace que toda subida nueva choque con un campo obligatorio nuevo (en T-NUC-F8, «parte»).

**Why:** en T-NUC-F8 la primera corrida dio 49 + 14 fallos que eran solo eso; los textos se descubrieron uno a uno.

**How to apply:** antes de correr Playwright, `grep` en `e2e/` por cada texto antiguo de las claves cambiadas, y por los helpers de subida (`alPaso2`, `confirmarCarga`); ajustar solo lo que el cambio obliga (criterio de ajuste de pruebas del corte). Las pruebas con la API falsa vacía llaman a `elegirParte` antes de «Continuar».
