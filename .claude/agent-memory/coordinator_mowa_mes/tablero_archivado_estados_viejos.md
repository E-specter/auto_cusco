---
name: tablero-archivado-estados-viejos
description: En el tablero archivado de mowa_mes, el «sin commit» de las primeras filas es viejo; la entrega se comprueba con git log, no con la columna Estado
metadata:
  type: feedback
---

Las filas T-MM de septiembre de 2026 (B1 a B7, F4) dicen «entregado sin commit» o «hecho (núcleo...)» aunque todo entró en main (7849ef0, 25eab2f, 082308c, e15b075, df53a6d). El estado se escribió al entregar y nadie lo cerró al commitear.

**Why:** en la auditoría de completitud del 2026-12-10 las tres filas «sospechosas» (B2, B6, F4) resultaron ser solo texto viejo.

**How to apply:** antes de dar por roto algo del tablero, buscar el commit por ID o por nombre de corte (B6b, F2 parte B, M-B1…) con `git log --grep`; los commits de septiembre no siempre llevan el ID `T-MM-`.
