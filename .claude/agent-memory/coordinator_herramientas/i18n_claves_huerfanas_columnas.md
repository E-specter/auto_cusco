---
name: i18n-claves-huerfanas-columnas
description: Ninguna prueba detecta claves i18n sin uso en columnas.*, generarCarga.* ni textosGuardados.*; solo los prefijos del motor tienen espejo en las dos direcciones
metadata:
  type: feedback
---

Las claves `columnas.*`, `generarCarga.*` y `textosGuardados.*` no tienen una prueba que avise cuando una queda sin uso. `test_i18n_texto_enriquecido.py` revisa las dos direcciones, pero solo en `textoEnriquecido.*` y en `editorTexto.tema.*`. En la auditoría del 2026-12-10 aparecieron `columnas.sinCambios` y `columnas.previa.fechaCorte`, que no se usan desde T-MTE-F3 (`12f0c89`).

**Why:** el espejo del backend nace del catálogo y de los enums. Una clave de pantalla que se deja de usar no rompe ninguna prueba.

**How to apply:** en un corte que quite o renombre texto de Columnas, Generar carga o TextosGuardados, pide al dev que busque la clave vieja con grep, también con plantillas del tipo `` t(`columnas.tipo.${x}`) ``, y que la borre de es.json y de en.json.
