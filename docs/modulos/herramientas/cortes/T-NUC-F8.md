# T-NUC-F8 — Las partes de la asignación en la consola de Cargas

Corte del núcleo que lleva coordinator_herramientas. Es la pantalla de T-NUC-F7: aplica `docs/cargas-interfaz.md` §5 (T-NUC-S3, leader_designer) sobre el contrato de F7, sin cambios en el backend. Lleva además T-NUC-P1.

## Objetivo

Que la consola de `/cargas` y las pantallas que muestran la asignación hablen de partes: elegir la parte al subir, ver las versiones de una fecha agrupadas por parte con la línea de asignación, la pregunta de V-4 por parte, el aviso de V-13 (al terminar y con el `409`), las cabeceras por parte, y la línea de asignación en Cartera.

- **RF y reglas:** RF-75, RF-76 y RF-77; V-4, V-7, V-8, V-9 y V-11 a V-14 (`docs/versionado-sabanas.md` §4.6).
- **Regla de interfaz:** `docs/cargas-interfaz.md` §5 (5.1 a 5.10), **en su versión del commit `ea57688`** (rama `designer-nuc-s3b`, sobre `5d87010`: ajuste de §5.4 y respuestas de la ronda 2). Esos commits no están en `feat-nuc-f8`: se lee con `git -C "C:/Users/ASUS 2/Documents/projects/auto_cusco" show ea57688:docs/cargas-interfaz.md`, y leader_architec los trae al commitear el corte. Manda sobre §3 donde habla de «la vigente de este día».
- **Complejidad:** `alta` (contrato nuevo de la API en la pantalla, varios diálogos y estados).
- **Base:** rama `feat-nuc-f8`, desde `feat-nuc-f7` (`fbdd544`), en `auto_cusco_wt_nucf8`.

## Interfaz pública (contrato de F7, `contratos/openapi.json`)

- `POST /cargas/desde-borrador` (`ConfirmacionEntrada`) recibe `parte` (1 a 40 caracteres; sin `parte`, «Completa»). `POST /cargas` también, pero la consola sube siempre por el borrador.
- `GET /cargas/partes` → `200 [{ parte, versiones }]`, de la usada más recientemente a la más antigua.
- `GET /cargas?fecha_corte=…` (y `?parte=`) → cada versión trae `parte` y `bloqueo: [{ parte, pagares }] | null`. La asignación de la fecha son las versiones con `vigente: true`.
- `POST /cargas/{id}/vigente` → `409` con `codigo: "pagare_en_otra_parte"`, `fecha_corte` y `partes: [{ parte, pagares }]` (V-13, calculado en vivo). El `409` sin ese `codigo` (versión no terminada) sigue con `console.setVigente.error409`.
- `GET /cargas/{id}/cabeceras` compara dentro de la parte (`frente_dia`, `frente_anterior`); la forma no cambió.
- Cartera no cambia de forma: la línea `cartera.fecha.partes` sale de `GET /cargas?fecha_corte=…` (decisión de F7, criterio 31).

Si falta algo en la API, no se resuelve en el frontend: va al informe.

### Claves i18n (`docs/cargas-interfaz.md` §5.8)

- **Nuevas (18):** `console.parte.titulo`, `.hint`, `.nueva`, `.nombre`, `.existe`, `.error.falta`, `.error.nombre`, `.del`, `.conVigente`, `.sinVigente`, `.asignacion`, `.versionDe`, `.compartidos`, `.error409`, `.detalleUna`, `.detalleVarios`, `.cerrar`, y `cartera.fecha.partes`.
- **Cambian (13):** `console.vigente.title`, `.intro`, `.formatChanged`; `console.setVigente.body`; `console.delete.vigenteWarning`, `.vigenteChoice`, `.vigenteChoiceNote`, `.vigenteAlternative`; `console.cabeceras.frenteDia`, `.frenteAnterior`, `.sinAnterior`; `console.movimientos.frente`; `cartera.aviso.sinVigente.cuerpo`.
- **V-13 (§5.4 de `5d87010`):** `compartidos` (al terminar, en pasado, desde `bloqueo`) y `error409` (en presente, desde `partes` del 409) llevan `{detalle}`: una entrada por parte con `detalleUna` o `detalleVarios`, en orden alfabético con la intercalación del idioma, unidas con `Intl.ListFormat` (`type: 'conjunction'`). Las claves `compartidosUna/Varios` y `error409Una/Varios` de la versión anterior de §5.8 no existen.

## Criterios de aceptación

### Subir (§5.1)

1. El diálogo «Subir una sábana» tiene, después de «Fecha de corte», un `fieldset` con la leyenda «Parte de la asignación», el hint `console.parte.hint`, un radio por parte en el orden de `GET /cargas/partes`, y un último radio «Otra parte».
2. Con una sola parte en la lista, va elegida. Con dos o más, ninguna. Sin ninguna (`GET /cargas/partes` vacío), va elegida «Otra parte» con «Completa» escrito en el campo, que se puede cambiar.
3. «Continuar» (`console.mapeo.continuar`, el botón del paso 1) sin parte elegida marca `console.parte.error.falta` y no envía nada. El texto del error va dentro del `fieldset`, bajo la leyenda y antes de los radios; el `fieldset` lleva `aria-describedby` con los ids del hint y del error, y **no** lleva `aria-invalid`. El foco va al primer radio.
4. «Otra parte» muestra el campo «Nombre de la parte». Sin nombre (o solo espacios), «Continuar» marca `console.parte.error.nombre`, pone `aria-invalid="true"` en el campo del nombre, lleva el foco a ese campo y no envía. El campo lleva `maxlength="40"`.
5. Si el nombre escrito coincide con una parte de la lista sin contar mayúsculas, tildes ni espacios (por ejemplo « preventiva » con «Preventiva»), bajo el campo va el hint `console.parte.existe` con el nombre de la parte existente, y el envío no se bloquea ni se corrige.

### Borrador (§5.1)

6. Un borrador sin parte no existe (§5.1). El paso de mapeo muestra la línea `.muted` `console.parte.del` («Parte: {parte}») sobre «Confirmar y cargar», con la parte elegida (o el nombre escrito, sin espacios en los extremos), y `POST /cargas/desde-borrador` la envía en `parte`.

### Versiones de una fecha (§5.2)

7. El panel «Versiones del {fecha}» agrupa las versiones por parte: un `h3` por parte con su nombre, en orden alfabético con la intercalación del idioma; el subtítulo va también con una sola parte.
8. Cada grupo muestra su estado: `console.parte.conVigente` («Vigente: versión {version}», `.muted`) o `console.parte.sinVigente` («Sin vigente», con `--color-warning-text`). Dentro, las versiones de la más nueva a la más vieja, con «Hacer vigente» y «Eliminar» como hoy.
9. Con dos o más partes vigentes, bajo el título del panel va la línea `console.parte.asignacion` con la lista armada con `Intl.ListFormat` (`type: 'conjunction'`) y `console.parte.versionDe` por parte, solo con las partes vigentes. Con una sola vigente no va; sin ninguna, sigue `console.day.noVigente`.
10. El listón de fechas no cambia.
11. Debajo de 48rem (`max-width: 47.99rem`), y por tanto a 360 px, el estado del grupo va bajo el subtítulo, en su propia línea, sin desbordar.

### V-4 por parte (§5.3)

12. El diálogo de V-4 sale cuando una versión termina y **su parte** ya tenía vigente; su título es `console.vigente.title` con el nombre de la parte (también «Completa»), y la intro, `console.vigente.intro`. El aviso de formato distinto usa `console.vigente.formatChanged`.
13. Una versión terminada de una parte sin vigente no abre V-4.

### V-13 (§5.4)

14. Una versión terminada con `bloqueo` no nulo muestra, dentro de su fila, un `.notice--warning` con `console.parte.compartidos` (en pasado) y su `{detalle}`: una entrada por parte de `bloqueo`, `detalleUna` si `pagares` es 1 y `detalleVarios` (con `{n}`) si no, en orden alfabético, unidas con `Intl.ListFormat`. Su grupo dice «Sin vigente» si la parte no tiene otra vigente, y «Hacer vigente» sigue disponible.
14b. El aviso sale de `bloqueo` tal como viene, aunque las vigentes de las otras partes de la fecha hayan cambiado después (la consola no lo recalcula ni lo oculta).
15. «Hacer vigente» que recibe `409 pagare_en_otra_parte`: el diálogo no se cierra; sobre los botones va un `.notice--danger` con `role="alert"` y `console.parte.error409` (en presente), con la versión, la `fecha_corte` y el `{detalle}` armado con `partes` del 409 (no con `bloqueo`, aunque no coincidan); el botón de confirmar se desactiva y el de cancelar pasa a `console.parte.cerrar`.
16. En V-4, «Pasar a la versión {version}» con ese `409` deja el diálogo abierto con el mismo aviso, y la opción vuelve a «Mantener».
17. El `409` sin `codigo: pagare_en_otra_parte` sigue mostrando `console.setVigente.error409`.

### Eliminar y Hacer vigente (§5.5)

18. Los diálogos de eliminar la vigente y de «Hacer vigente» usan los textos nuevos con la parte: `console.delete.vigenteWarning`, `vigenteChoice`, `vigenteChoiceNote`, `vigenteAlternative` y `console.setVigente.body`.

### Cabeceras (§5.6)

19. El bloque «Cabeceras» del resumen titula con `console.cabeceras.frenteDia` y `frenteAnterior` nombrando la parte de la versión.
20. Si `frente_anterior` es `null`, va `console.cabeceras.sinAnterior` con el nombre de la parte; la primera versión de una parte nueva muestra solo esa línea.

### Otras pantallas (§5.7)

21. Entradas y salidas usa `console.movimientos.frente` nuevo.
22. Cartera: bajo el selector de fecha, si la fecha elegida tiene dos o más versiones con `vigente: true` en `GET /cargas?fecha_corte=…`, va una línea `.muted` `cartera.fecha.partes` con la misma lista de §5.2. Con una sola parte vigente, o ninguna, no va. `cartera.aviso.sinVigente.cuerpo` usa el texto nuevo.

### Textos, accesibilidad y T-NUC-P1

23. Las 18 claves nuevas y las 13 que cambian están en `es.json` y `en.json` con el texto de §5.8; los espejos del backend (`test_i18n_*`, `test_codigos_*`, `test_datos_sinteticos.py`) pasan.
24. axe sin violaciones en claro, oscuro y 360 px: el diálogo de subir con «Otra parte» abierta, el panel de versiones con dos grupos y el aviso de V-13, y el diálogo con el `409`.
25. (T-NUC-P1) La API falsa de los e2e de `/cargas` (`frontend/e2e/api-falsa.ts`) devuelve incidencias que cuadran con los conteos del resumen de cada versión: el panel «Incidencias» no dice «0 incidencias» cuando el resumen cuenta errores, advertencias o informativas.
26. Con una sola parte («Completa»), la consola se comporta como antes de F8 salvo los textos que cambian: las pruebas existentes de `/cargas`, Cartera y entradas y salidas siguen en verde (ajustadas solo donde cambia un texto o la estructura del panel).

## Capas de verificación

- **Tipos y compilación:** `npm run tipos`, `tsc --noEmit`, `astro check`.
- **Vitest** (núcleo y DOM) de lo que se agregue en `src/lib/` (por ejemplo, la lista de asignación y la coincidencia de nombres) y las pruebas de i18n.
- **Playwright** con la API falsa: `consola-cargas`, `cargas-archivo-identico`, `cargas-cabeceras`, `carga-mapeada`, `cargas-movimientos`, `cartera`, `accesibilidad`, `interfaz-360`, y las nuevas del audit. 1 worker, `PLAYWRIGHT_PUERTO` propio.
- **Espejos i18n del backend:** `test_i18n_*`, `test_codigos_*`, `test_datos_sinteticos.py` (con el python del repo principal, `-I`).
- **Accesibilidad:** axe (criterio 24).
- **No aplican:** `@postgres`, `-ConBase`, migraciones (sin backend); regresión visual (el proyecto no la tiene; la reemplazan las capturas de §5.10).

## Fuera del corte

- Cambios en el backend o el contrato.
- T-NUC-P2 (aire del botón «Campos adicionales» a 360).
- Listar los pagarés compartidos (§5.4).
- Un tercer estado en el listón de fechas (§5.2).
- Cambiar la parte de una versión (V-12).

## Decisiones abiertas

- Resueltas por leader_designer en `ea57688` (ronda 2): el botón es «Continuar»; el borrador sin parte sale de §5.1; sin partes, «Otra parte» con «Completa»; el foco al primer control que falla; `aria-invalid` fuera del `fieldset`; el corte de 48rem para el estado del grupo.
- Resueltas por leader_designer en `5d87010` (2026-12-14): varias partes en `bloqueo` y en el 409 (todas, en el detalle) y el texto de V-13 al terminar (en pasado).

## Cierre

- **Worktree y rama:** `auto_cusco_wt_nucf8`, `feat-nuc-f8`, desde `feat-nuc-f7` `fbdd544`. Regla: §5 de `5d87010` y `ea57688` (leader_designer), que leader_architec trae al commitear.
- **Respuestas del coordinator a dudas del audit (fase 1):** el envío del paso 1 es el botón existente «Continuar» (`console.mapeo.continuar`), que §5.1 llama «Subir»; `{nueva}` es el número de la versión nueva; el nombre de «Otra parte» se envía recortado, sin cambiar mayúsculas.
- **dev_frontend_herramientas:** `cargas.astro`, `cartera.astro`, `lib/partes.ts` (nuevo), `lib/api.ts`, `i18n/es.json` y `en.json`, `console.css`, `selector.css`, `SelectorSeleccion.astro` y `scripts/selector-seleccion.ts` (prop opcional `partes`, solo la usa Cartera; la línea sale de las versiones que el selector ya carga de `GET /cargas`), `tests/nucleo/partes.test.ts`; API falsa (`api-falsa.ts` con `GET /cargas/partes`, vigente por parte y T-NUC-P1; `api-falsa-carga-mapeada.ts`) y specs ajustadas por texto o por elegir la parte. Vitest 1865 en verde; Playwright de `/cargas`, Cartera, accesibilidad, 360 y vecinas en verde (1 worker, 4341); espejos del backend 55; `tipos` y `astro check` en 0 errores.
- **audit_herramientas:** `e2e/api-falsa-partes-aceptacion.ts`, `e2e/nuc-f8-aceptacion.spec.ts`, `e2e/nuc-f8-accesibilidad-aceptacion.spec.ts`, `e2e/nuc-f8-incidencias-aceptacion.spec.ts`, `tests/nucleo/nuc-f8-textos-aceptacion.test.ts`. Vitest 114 de 114; 8 mutaciones de `lib/partes.ts`, todas atrapadas.
- **Memoria:** el Playwright de la aceptación esperó más de una hora sin turno: había entre 3.2 y 3.9 GB libres y se necesitan 4, por `vmmemWSL` de Docker Desktop y `chroma-mcp`, ajenos al corte. Se destrabó cuando el dueño cerró Docker y reinició la máquina.
- **Ronda 2 (leader_architec, 2026-12-14, regla `ea57688`):** criterios 2, 3, 4 y 6 ajustados; dev: puntos 2, 3 y 5; audit: specs al día, criterio 10 y la prueba de nombres partida en tres.
- **Fase 2 del audit (2026-12-14):** sus specs de aceptación pasan 108 de 108, con el caso 5f de espacios interiores (V-12) sumado. Atrapó las 10 mutaciones, de página y de `lib/partes.ts`: M1 a M7, L1, L2 y L4. Quedaron sin mutar 2c, la ausencia del grupo de partes en 6b y las pruebas 15 a 22.
- **Veredicto del audit:** aprobado con observaciones (las mutaciones que faltan).
- **Diseño:** r1 tuvo dos retoques, los dos de la API falsa del audit: `/cartera/movimientos` respondía 404 con una parte vigente y sin fecha anterior, y en el escenario de cabeceras faltaba el 09.09. El backend real responde 200 con `fecha_anterior` nulo, así que el producto no tenía el error. r2 quedó aprobada.
- **El spec de capturas del audit no se versiona:** sin `EVIDENCIAS_DIR` falla al cargar, y rompería la suite y el CI.
- **Verificación final (leader_architec):**
  - `tsc` y `astro check`: 0 errores;
  - Vitest: 1865 de 1865;
  - Playwright completo: 2191 de 2191 (24,7 min, 1 worker). Corrió antes del ajuste de r2, que solo tocó la API falsa del audit; después el audit repitió sus specs, 108 de 108.
- **OK del dueño:** 2026-12-14, sobre `auto_cusco_revision` y con túnel. Sus palabras: «Listo, ya lo revisé, commitéalo y abre el PR».
