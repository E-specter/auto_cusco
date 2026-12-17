---
name: decoracion-requiere-ganchos
description: En /pruebas/editor-texto, decorarPieza solo llega al editor con &ganchos=<algo>; el cache de decoradas solo se invalida al repintar, no al abrir la píldora
metadata:
  type: feedback
---

En `frontend/src/pruebas/editor-texto.astro`, el editor recibe `decorarPieza` solo si la URL trae `&ganchos=<valor>` (`decorarPieza: ganchos ? decorarPieza : undefined`). Sin el parámetro, `window.sinFuncionesPrueba` no hace nada, aunque la prueba lo ponga en `true`.

Además, las decoraciones se cachean por el array `s.piezas` (`decoradas`). Abrir una píldora no las recalcula; solo lo hace `repintarPiezas()` (que pone `decoradas = null`) o un cambio de piezas.

**Why:** en la fase 2 de T-HI-F24 dos pruebas fallaron por esto: la primera sin `&ganchos=` (el flag no se leía) y la segunda con el panel abierto antes de repintar (el panel salió con funciones aunque el flag ya estaba en `true`).

**How to apply:** abre con `&ganchos=1` en cualquier prueba que use el hook. Para que una decoración nueva surta efecto en una píldora que aún no está abierta, llama a `repintarPiezas()` con el panel cerrado antes de hacer clic en la píldora.
