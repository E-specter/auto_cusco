# T-UX-2-CO-1 — Columnas: la fila se abre por su contenido

Corte de frontend del módulo herramientas, parte CO-1 de T-UX-2 (§3 de `docs/design_ui/T-UX-1-propuesta.md`), en la entrega de integración (2026-12-16). El resto de T-UX-2 está en [T-UX-2.md](T-UX-2.md).

- **Regla:** `motor-texto-enriquecido-interfaz.md` §15 (15.1 a 15.6). El resto de Columnas (§16, CO-2 a CO-10) es del pulido (P-8).
- **Complejidad:** normal. Sin backend ni contrato.
- **Base:** rama `hi-co1`, desde `entrega-integracion` `54392b7` (con T-HI-B10, T-HI-F28 y T-UX-2), en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-co1`.
- **Claves nuevas** (§15.5, es / en, junto a las `columnas.*` de hoy, nunca al final): `columnas.contenido.abrir`, `columnas.contenido.agregar`, `columnas.contenido.agregarA`, `columnas.editar.corto`, `columnas.cerrar.corto`, `columnas.ver.corto`, `columnas.ver`.

## Criterios de aceptación

1. El resumen de «Contenido» es un `button` con `aria-expanded` y `aria-controls` hacia el mismo `cl-detalle-{id}` que «Editar»; pulsarlo abre la fila, y los dos botones quedan con `aria-expanded="true"`.
2. Pulsarlo otra vez la cierra, y el foco queda en él. Abrir con «Editar» y cerrar con el resumen (o al revés) también deja el foco en el botón que se pulsó.
3. Se ve como texto: `.btn--quiet`, alineado a la izquierda, con color `--color-text` y subrayado al pasar el puntero y con el foco; el `.tag` de variantes va dentro del botón; el texto se parte en renglones y no se corta con «…» más allá de `columnas.contenido.textoRecortado`.
4. Su nombre accesible empieza por el texto visible: «{resumen}, contenido de {nombre}».
5. Una columna sin contenido muestra «Agregar contenido» con el icono `plus` delante y el color `--color-accent-text`, con nombre accesible «Agregar contenido a {nombre}»; pulsarlo abre la fila con el editor.
6. El error de la expresión (`field__error`) sigue debajo del botón, fuera de él, unido por `aria-describedby`.
7. «Editar» es la primera acción de la fila, `btn btn--sm` con el icono `pencil` y el texto visible «Editar»; con la fila abierta dice «Cerrar», con `chevron-up`. Su nombre accesible sigue siendo `columnas.editar` / `columnas.cerrar`.
8. Subir, bajar, duplicar y quitar siguen como iconos, después de «Editar».
9. En una versión de solo lectura: «Ver» con el icono `eye` y nombre «Ver {nombre}»; el resumen igual abre la fila; una columna vacía dice «Sin contenido», sin color de acción y sin «Agregar contenido».
10. Abrir otra fila cierra la que estaba abierta, como hoy.
11. A 360 px, en la tabla apilada, el botón de Contenido ocupa el ancho de la celda bajo su etiqueta; «Editar» va primero con su texto y no se corta; ningún botón de la fila mide menos de 44 × 44 px.
12. Los textos salen en es y en.
13. axe sin violaciones con una fila abierta, en claro y oscuro, a 360 y a 1280.
14. Nada de T-HI-B10 cambia: sus pruebas siguen en verde.

## Capas

- Playwright de los criterios 1 a 14 con la API falsa, con 1 worker y su `PLAYWRIGHT_PUERTO`, más `columnas*.spec.ts` y las de T-HI-B10.
- `astro check` y `tsc --noEmit`.
- **Espejos i18n del backend:** `test_i18n_*`, `test_codigos_*` y `test_datos_sinteticos.py`.
- Sin mutación. Sin capturas (ciclo por entrega).

## Fuera del corte

- CO-2 a CO-10 (§16), del pulido.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-co1`, `hi-co1`.
- **dev_frontend_herramientas,** en `frontend/`: `src/pages/columnas.astro`, `src/styles/columnas.css`, `src/i18n/es.json`, `src/i18n/en.json`, `e2e/columnas.spec.ts`, `e2e/columnas-plataforma.spec.ts` y `e2e/columnas-fila-por-contenido.spec.ts`.
- **audit_herramientas,** en `frontend/e2e/`: `co1-apoyo.ts` y `co1-{contenido,acciones,360,textos,axe}-aceptacion.spec.ts`.
- **coordinator_herramientas:** este archivo.
- **Veredicto del audit:** aprobado. Los 14 criterios en verde.
- **Corridas:** Playwright, 1082; Vitest completo, 2268; espejos i18n del backend, 55; `tsc` y `astro check` sin errores.
- **Roto a propósito:** 8 puntos. Siete los detectan las pruebas; quitar el ancho mínimo de 44 px de los iconos no lo detecta ninguna. El audit lo da por equivalente, porque el ancho parece salir de la altura mínima, pero no lo midió aparte.
- **Corregido en la revisión:** con el puntero sobre «Agregar contenido», el contraste bajaba a 4,36:1. La prueba se vio en rojo antes del arreglo.
- **Abierto, para leader_designer:**
  - `--color-accent-text` da 4,36:1 sobre el tono de una fila con puntero o abierta. Se resolvió solo en Columnas, con una mezcla con `--color-text`; otras tablas con un enlace o una acción de ese color pueden tener lo mismo;
  - una columna vacía con variantes, o con el contenido bloqueado por la plataforma, muestra «Sin contenido» y no «Agregar contenido».
- **OK del dueño:** al cerrar la entrega.
