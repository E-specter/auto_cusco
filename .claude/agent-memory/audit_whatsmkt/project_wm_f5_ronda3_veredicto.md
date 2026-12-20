---
name: project-wm-f5-ronda3-veredicto
description: Estado de la ronda 3 de la aceptación de T-WM-F5 grupo A (2026-12-15): criterio 18 corregido, pruebas 18c y 18d añadidas, bloque y repeat en verde, mutaciones del 18 atrapadas, y los cambios del dev durante la corrida
metadata:
  type: project
---

Ronda 3 de la aceptación de T-WM-F5 grupo A, en `feat-wm-b11-f5` (2026-12-15, ~19:50 a 20:15 UTC).

- **Criterio 18 corregido por el dev.** `mostrarInvalida` en `frontend/src/scripts/whatsmkt-mensajes-guardado.ts` (línea 223) usa `textoDeProblema` para `plataforma_*` y `traducirPorPrefijo('textoEnriquecido.codigo', codigo, detalle)` para el resto. Sha256 del script del dev: `593ce57d…5088`.
- **Pruebas añadidas por el audit (mi spec, sin commit):** 18c (código sin clave muestra la frase del servidor) y 18d (`plataforma_columnas_de_mas` con `Cuota extra` muestra su texto con el nombre). Las 18a y 18b ya existían.
- **Mutaciones (solo el criterio 18, en copia desechable):** M1 (`textoDeProblema` para todos) la atrapan 18a y 18b. M2 (sin respaldo) la atrapa solo 18c. M3 (plataforma por `traducirPorPrefijo`) la atrapa solo 18d. Antes de 18c, M2 sobrevivía.
- **Corridas en verde:** bloque `whatsmkt-*` más `accesibilidad`: 726 pasan, 0 fallan. `whatsmkt-guardado-aceptacion` con `--repeat-each=3`: 108 pasan (36 x 3). Vitest completo: 99 archivos, 2045 pruebas. Espejos del backend: 50 pasan. `tsc --noEmit` rc 0. `astro check`: 0 errores, 0 avisos, 14 hints.
- **Cambios del dev durante la corrida (no hechos por el audit):** el corte `docs/modulos/whatsmkt/cortes/T-WM-F5.md` cambió de hash, y `frontend/e2e/zz-capturas-f5r2.spec.ts` ya no existe en el worktree. Se reporta al coordinator.

**Why:** el coordinator pidió el veredicto final tras la ronda 2, donde el criterio 18 falló por el texto de `textoDeProblema`.

**How to apply:** en una ronda siguiente de este corte, empezar por el criterio 18 (las pruebas 18a a 18d) y por la lista de archivos del dev contra su sha256 antes de correr. Lecciones: [[feedback_respaldo_sin_clave_probar]], [[project_wm_f5_ronda2_hallazgos]].
