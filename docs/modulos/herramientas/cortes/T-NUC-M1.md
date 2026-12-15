# T-NUC-M1 — Mutaciones pendientes de la aceptación de T-NUC-F8

Corte del núcleo que lleva coordinator_herramientas. Solo pruebas: no cambia el producto.

## Objetivo

Cerrar la observación del veredicto de T-NUC-F8 («aprobado con observaciones»): romper a propósito el código que cubre cada prueba de aceptación que la fase 2 dejó sin mutar, y fortalecer la que no atrape su mutación.

- **RF y reglas:** los de T-NUC-F8 (RF-75 a RF-77; V-4, V-9, V-11 a V-14). Criterios de [T-NUC-F8.md](T-NUC-F8.md): 2, 6 y 15 a 22.
- **Complejidad:** baja.
- **Base:** rama `test-nuc-m1`, desde `main` `faa6e09`, en `auto_cusco_wt_nucm1`.

## Pruebas a mutar

En `frontend/e2e/nuc-f8-aceptacion.spec.ts`, con `frontend/e2e/api-falsa-partes-aceptacion.ts`:

| Prueba | Criterio de F8 | Mutaciones mínimas |
|---|---|---|
| 2c | 2 | 1 |
| 6b (la ausencia del grupo de partes en el mapeo) | 6 | 1 |
| 15 | 15 | 2: el aviso armado con `bloqueo` en vez de `partes` del 409, y el diálogo que se cierra |
| 16 | 16 | 1 |
| 17 | 17 | 1 |
| 18 y 18b | 18 | 1 cada una |
| 19 y 20 | 19 y 20 | 1 cada una |
| 21 | 21 | 1 |
| 22, 22b y 22c | 22 | 1 cada una |

El código está sobre todo en `frontend/src/pages/cargas.astro`, `frontend/src/pages/cartera.astro`, `frontend/src/lib/partes.ts` y `frontend/src/scripts/selector-seleccion.ts`.

## Criterios de cierre

1. Cada prueba de la tabla tiene al menos su número de mutaciones, cada una corrida y anotada con su resultado.
2. Toda mutación queda atrapada. Si una sobrevive, el audit fortalece la prueba o suma una nueva en sus archivos de aceptación, y repite la mutación hasta que muera.
3. El producto queda idéntico a `main`: `git diff -- frontend/src` vacío al terminar.
4. Si una prueba falla contra `main` sin mutar, es un defecto del producto: no se arregla en este corte, va al informe.

## Capas

- `tsc --noEmit` (sin turno).
- Playwright con turno, 1 worker y `PLAYWRIGHT_PUERTO` propio: las tres specs `nuc-f8-*-aceptacion`, `consola-cargas`, `cargas-*` y `cartera*`.
- Vitest solo si el audit toca `tests/nucleo/nuc-f8-textos-aceptacion.test.ts`.
- **No aplican:** backend, `@postgres`, `-ConBase`, espejos i18n (no cambian `es.json` ni `en.json`), capturas (no cambia nada visible).

## Fuera del corte

- Cualquier cambio en `frontend/src` o en el backend.
- Mutar las pruebas que F8 ya mutó (M1 a M7, L1, L2, L4).

## Cierre

- **Worktree y rama:** `auto_cusco_wt_nucm1`, `test-nuc-m1`, desde `main` `faa6e09`.
- **audit_herramientas (2026-12-14), en dos vueltas.** Las mutaciones corrieron en una copia aparte. Al borrarla, sus junctions se quitaron con `rmdir`, sin `/s`.
  - **Primera vuelta:** 14 mutaciones, una por prueba y dos para la 15. Murieron todas.
  - **Segunda vuelta, a pedido de leader_architec:** los tres huecos de la primera, con 6 mutaciones. Dos sobrevivieron, la fecha que falta en el aviso y en la casilla de la 18. Se fortaleció la 18 y las dos murieron al repetir.

| Prueba | Mutación (`frontend/src/`) | Resultado | Qué se sumó |
|---|---|---|---|
| 2c | `cargas.astro:1678`: «Completa» pasa a `''` | murió | nada |
| 6b | `cargas.astro:1832`: el paso 1 deja de ocultarse en el mapeo | murió | nada |
| 15 | `cargas.astro:724`: el detalle se arma con `version.bloqueo` y no con `partes` del 409 | murió | nada |
| 15 | `cargas.astro:2321`: el diálogo se cierra antes del aviso | murió | nada |
| 16 | `cargas.astro:2275`: el diálogo de V-4 se cierra antes del aviso | murió | nada |
| 16 | `cargas.astro:2285`: no vuelve a «Mantener» después del 409 | murió | nada |
| 17 | `cargas.astro:2325`: `error409` pasa a `common.errorBody` | murió | nada |
| 18 | `cargas.astro:2357`: `vigenteChoice` sin `parte` | murió | nada |
| 18 | `cargas.astro:2356`: `vigenteWarning` pasa a otra clave | murió | nada |
| 18 | `cargas.astro:2356`: `vigenteWarning` sin `parte` | murió | nada |
| 18 | `cargas.astro:2356`: `vigenteWarning` sin `fecha` | sobrevivió; murió al repetir | aserción de día y año en el aviso, con el helper `enHuecoDeFecha` |
| 18 | `cargas.astro:2357`: `vigenteChoice` sin `fecha` | sobrevivió; murió al repetir | la misma aserción, en la casilla |
| 18 | `cargas.astro:521`: `vigenteAlternative` pasa a otra clave | murió | nada |
| 18b | `cargas.astro:2300`: el cuerpo de «Hacer vigente» sin `parte` | murió | nada |
| 19 | `cargas.astro:1112`: `frenteDia` con «Completa» fijo | murió | nada |
| 20 | `cargas.astro:1125`: `sinAnterior` con «Completa» fijo | murió | nada |
| 21 | `cargas.astro:1351`: `movimientos.frente` pasa a `sinAnterior` | murió | nada |
| 22 | `selector-seleccion.ts:387`: la lista de asignación da `null` | murió | nada |
| 22b | `partes.ts:59`: el mínimo de partes pasa a 1 | murió | nada |
| 22c | `cartera.astro:322`: el aviso `sinVigente` pasa a `sinFechas` | murió | nada |

- **Archivos del audit:** `frontend/e2e/nuc-f8-aceptacion.spec.ts`, con la prueba 18 fortalecida, y `frontend/e2e/api-falsa-partes-aceptacion.ts`, con el helper `enHuecoDeFecha`.
- **Archivos del coordinator:** este archivo y una línea en `docs/modulos/herramientas/README.md`.
- **Producto:** `git diff -- frontend/src` vacío.
- **Defectos del producto:** ninguno. La línea base pasó sin mutar: 26 de 26 en la primera vuelta, y 6 de 6 en la segunda, con la spec original y con la fortalecida.
- **Capas:**
  - `tsc --noEmit`: 0 errores, después de `astro sync`;
  - Playwright con 1 worker, primera vuelta: 296 de 296, en las tres `nuc-f8-*-aceptacion`, `consola-cargas`, `cargas-*` y `cartera*`;
  - Playwright después de fortalecer la 18: 108 de 108, en las tres `nuc-f8-*-aceptacion`;
  - `git diff --check` y regex `NUMERO` sobre lo añadido: limpios.
- **No corrió:**
  - Vitest: no se tocó `nuc-f8-textos-aceptacion.test.ts`;
  - backend y espejos i18n: no aplican;
  - las 14 mutaciones de la primera vuelta no se repitieron: el cambio de la segunda solo suma aserciones a la 18.
- **Huecos sin mutar que quedan:** ninguno de la lista del corte.
- **Veredicto:** se cierra la observación de T-NUC-F8. No le quedan mutaciones pendientes.
- **Verificación final (leader_architec):** `tsc --noEmit` con 0 errores, y las tres `nuc-f8-*-aceptacion` pasan 108 de 108. Son las únicas que importan `api-falsa-partes-aceptacion.ts`.
- **Memoria:** dos memorias sobre una carpeta vacía en `frontend/.claude/` no entran: la causa era el directorio de trabajo de leader_architec, y una de ellas daba por hecho algo falso.
- **OK del dueño:** 2026-12-14. Sus palabras: «Sí, commitéalo y abre el PR». No hubo revisión con túnel: el producto no cambia.
