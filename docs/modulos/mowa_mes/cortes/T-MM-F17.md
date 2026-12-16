# T-MM-F17, T-MM-F18 y T-MM-F19 — Opciones de MES, estado inicial neutro y datos del formulario en el seguimiento

Corte de mowa_mes que lleva coordinator_mowa_mes, dentro de la entrega de integración (T-UX-2, arreglos de antes del 26). Solo frontend.

- **Complejidad:** normal (textos y pantalla; no cambia la API).
- **Base:** `entrega-integracion` (`de2e5db`), rama `feat-mm-ux2`, worktree `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_mmux2`.
- **Regla:** `docs/mowa-mes-interfaz.md` §0.1 (pasos 3 y 7), §0.2 (punto 4.5), §0.4 y §4.4; `docs/interfaz-comun.md` §3.4; `docs/design_ui/T-UX-1-propuesta.md` MC-2, MC-8 y MS-1.

## Objetivo

- **T-MM-F17 (MC-2).** En `/mowa-mes/campana`, la leyenda del grupo de opciones (keyword, Blacklist Indecopi, respuesta automática) pasa de «Herramientas» a «Opciones de MES», para no chocar con la sección «Herramientas» de la barra.
- **T-MM-F18 (MC-8).** En `/mowa-mes/campana`, cuando la selección elegida no tiene cantidad (el estado de entrada con el selector compacto), el aviso deja de ser de advertencia o error y pasa a `notice--info`, con el texto nuevo de `mowaMes.campana.guardia.sinCantidad`, sin «selector compacto».
- **T-MM-F19 (MS-1).** En `/mowa-mes/seguimiento`, el detalle de la campaña muestra «Datos del formulario de MES»: la misma lista de «Para subir a MES» (§4.4, paso 2), con «Copiar» en cada dato, leída de la campaña guardada.

**Verificación previa de MS-1 (coordinator):** la API ya guarda esos datos con la campaña. `GET /mowa-mes/campanas/{id}` responde `CampanaRespuesta` con `tipo_carga`, `descripcion`, `salida`, `herramientas`, `programacion` y `envios` (`backend/app/api/mowa_mes_campanas.py:426-442`), persistidos por `repositorio_campanas_mowa_mes_postgres.py`. Son los mismos campos que lee `datosParaMes()` (`frontend/src/lib/mowa-mes-campana.ts:364`). No hace falta backend.

No cubre RF nuevos: es experiencia sobre RF-MM-03 a RF-MM-07, RF-MM-33 y RF-MM-35.

## Interfaz pública

- **Rutas:** `/mowa-mes/campana` y `/mowa-mes/seguimiento`. Ningún endpoint cambia.
- **Claves i18n** (`docs/mowa-mes-interfaz.md` §0.4 e `interfaz-comun.md` §3.4):

  | Clave | es | en |
  |---|---|---|
  | `mowaMes.campana.opciones` (nueva) | Opciones de MES | MES options |
  | `mowaMes.campana.guardia.sinCantidad` (cambia) | Elige una selección guardada que tenga cantidad. Los filtros y la cantidad se cambian en Cartera. | Choose a saved selection with a quantity. Filters and quantity are changed in Portfolio. |
  | `mowaMes.seguimiento.formulario.title` (nueva) | Datos del formulario de MES | MES form data |

  - El inglés de `sinCantidad` sale de `interfaz-comun.md` §3.4. La tabla de §0.4 de `mowa-mes-interfaz.md` dice «that has a quantity… in Cartera», pero la app llama «Portfolio» a Cartera en inglés (`nav.cartera`). La diferencia va a leader_designer en el informe.
  - **`mowaMes.campana.herramientas` («Herramientas») no se borra:** deja de ser la leyenda del grupo, pero sigue siendo la etiqueta del dato «Herramientas» en «Para subir a MES» y en el nuevo bloque del seguimiento, porque así se llama el campo en el formulario de MES (§4.4: «tipo de carga, descripción, salida, herramientas y programación»).
- **Marcadores:**
  - campaña: la guardia sigue en `[data-guardia]`;
  - seguimiento: el bloque nuevo va en `[data-detalle-formulario]`, con su título (`h3`) y una `dl`. Cada fila lleva `dt` con el nombre del dato, el valor en mono y un botón de solo icono con `aria-label` «Copiar {dato}» (`mowaMes.accion.copiar`). Al copiar, una región `role="status"` del detalle dice «Copiado: {dato}» (`mowaMes.estado.copiado`).

## Criterios de aceptación

1. En `/mowa-mes/campana`, con una selección usable, la leyenda del grupo de keyword, Blacklist Indecopi y respuesta automática dice «Opciones de MES» (en inglés, «MES options»). Ninguna leyenda ni título de panel de la campaña dice «Herramientas» / «Tools».
2. En «Para subir a MES», tras crear, el dato del formulario sigue llamándose «Herramientas», con su valor (por ejemplo «Keyword, Blacklist Indecopi» o «Ninguna»).
3. En `/mowa-mes/campana`, con una selección guardada sin cantidad, `[data-guardia]` está visible, tiene la clase `notice--info` y no `notice--danger` ni `notice--warning`, y dice exactamente el texto nuevo de `sinCantidad` (es y en). No contiene «selector compacto» / «compact selector».
4. Los otros motivos de la guardia (`sinFecha`, `noAplica`) conservan su texto y su clase actual (`notice--warning`).
5. Con una selección usable, la guardia queda oculta y el formulario visible, como hoy.
6. En `/mowa-mes/seguimiento`, al elegir una campaña, el detalle muestra el título «Datos del formulario de MES» («MES form data») y, en este orden: Tipo de carga, Descripción, Salida, Herramientas y Programación, con los valores de la campaña que devuelve `GET /mowa-mes/campanas/{id}` (los mismos que muestra «Para subir a MES» para esa campaña). Con varios envíos, Programación lleva las fechas, como en la campaña.
7. El bloque va después de «Archivos de carga» y antes de «Reporte de enviados».
8. Cada dato tiene un botón «Copiar {dato}». Al pulsarlo, el portapapeles recibe exactamente el valor mostrado y la región de estado dice «Copiado: {dato}». Si copiar falla, el valor queda seleccionado y se anuncia el fallo (`mowaMes.campana.subir.copiarFallo`), como en la campaña.
9. Al cambiar de campaña en el seguimiento, el bloque muestra los datos de la nueva, sin filas de la anterior. Sin campaña elegida, el bloque no se ve (el detalle muestra su estado vacío, como hoy).
10. Una campaña descartada también muestra su bloque.
11. A 360 px, el `dl` del seguimiento se apila como el de «Para subir a MES» y la página no tiene desplazamiento lateral.
12. axe no informa violaciones en la campaña (estado inicial sin cantidad) ni en el seguimiento con una campaña elegida, en claro y en oscuro.
13. `es.json` y `en.json` tienen las mismas claves; `mowaMes.campana.opciones` y `mowaMes.seguimiento.formulario.title` existen en ambos, y ningún texto nuevo trae números con forma de teléfono.

## Capas

- Sin turno: `astro sync`, `tsc --noEmit` y `astro check`.
- Con turno: Vitest de lo que toque (si se mueve el armado de la lista a `src/lib/` o `src/scripts/`, su prueba).
- Con turno, 1 worker y `PLAYWRIGHT_PUERTO` propio: `mowa-mes-campana.spec.ts`, `mowa-mes-subir.spec.ts`, `mowa-mes-seguimiento.spec.ts`, `mowa-mes-iconos-campana.spec.ts`, `mowa-mes-iconos-seguimiento.spec.ts`, `mowa-mes-editar-en-cartera.spec.ts`, la parte de MOWA MES de `accesibilidad.spec.ts` y las specs del audit.
- Con turno, espejos del backend, porque cambian `es.json` y `en.json`: `backend/tests/test_i18n_*.py`, `test_codigos_*` y `test_datos_sinteticos.py`, con el python del repo principal desde `backend/` del worktree (nunca `uv run`).
- No aplican: contrato (no cambia la API), migraciones, `@postgres`, mutación (textos y pantalla, por indicación de leader_architec), capturas para diseño.
- Suite completa: el CI del PR borrador #31.

## Fuera del corte

- El WhatsApp de contacto (D-2, §0.1 paso 5 y §0.3): T-UX-3, con backend.
- El reparto de la campaña en pasos, el orden de paneles y el resto de §0: entrega de pulido.
- El enlace «Editar en Cartera» como parte del componente (`selector.editarEnCartera`, §3.7) y el icono de cada `.notice` (CG-12): entrega de pulido o herramientas. El enlace de la campaña sigue como está.

## Cierre

- **Qué entró:**
  - dev_frontend_mowa_mes: `campana.astro` (leyenda `mowaMes.campana.opciones`; `seleccionUsable()` marca `info` solo para `sinCantidad` y `pintarGuardia()` alterna `notice--info` / `notice--warning`; la lista de «Para subir a MES» usa la función compartida); `seguimiento.astro` (bloque `[data-detalle-formulario]` entre archivos y reporte, con región `role="status"`, repintado desde `pintarDetalle()`); `src/scripts/mowa-mes-datos-copiables.ts` (nuevo, `pintarDatosCopiables`); `es.json` y `en.json` (dos claves nuevas y el texto de `sinCantidad`); `tests/dom/mowa-mes-datos-copiables.test.ts` (nuevo, 3 pruebas); ajustes en `e2e/mowa-mes-campana.spec.ts` (guardia) y una prueba nueva en `e2e/mowa-mes-seguimiento.spec.ts`;
  - audit_mowa_mes: `frontend/e2e/mowa-mes-ux2.spec.ts` (31 pruebas, criterios 1 a 12) y `frontend/tests/nucleo/mowa-mes-ux2.test.ts` (14 pruebas, criterio 13);
  - coordinator_mowa_mes: este corte, las filas T-MM-F17 a F19 en `historial/tareas-hechas.md` y el README del módulo.
- **Verificación previa de MS-1:** la API ya devolvía los datos con la campaña (ver Objetivo); no hubo backend.
- **Vueltas:** una. El audit aprobó y observó un import sin uso (`copiarTexto` en `campana.astro`, TS6133); el dev lo quitó.
- **Verificación del dev:**
  - `astro sync` y `tsc --noEmit`: sin errores. `astro check`: 0 errores, 0 advertencias, 15 hints (deprecaciones de `execCommand` y specs ajenas);
  - Vitest completo: 2189 de 2189 (105 archivos);
  - Playwright, 1 worker: `mowa-mes-campana`, `-subir`, `-seguimiento`, `-iconos-campana`, `-iconos-seguimiento` y `-editar-en-cartera`, 190 de 191 en la primera corrida (su prueba nueva sin `trim()`), corregida y pasada sola; tras quitar el import, `-subir`, `-iconos-campana`, `-iconos-seguimiento` y `-editar-en-cartera`, 106 de 106. `accesibilidad.spec.ts -g "MOWA"`: 30 de 30;
  - espejos del backend (`test_i18n_*`, `test_codigos_*` y `test_datos_sinteticos`): 50 de 50;
  - `git diff --check`: limpio.
- **Verificación del audit (veredicto: aprobado):**
  - Vitest: su prueba 14 de 14 y la del dev 3 de 3;
  - Playwright, 1 worker: su spec 31 de 31, `mowa-mes-campana.spec.ts` 46 de 46 y `mowa-mes-seguimiento.spec.ts` 39 de 39 (116 en total);
  - corrigió tres premisas suyas, no del código: leer el valor por `.mm-subir__valor` (cada fila tiene dos `dd`), elegir la selección «no aplica» por id, y «sin campaña» como `toBeHidden()`;
  - sin mutación, por indicación de leader_architec. Comprobó, leyendo contra la base `de2e5db`, que las pruebas de los criterios 1, 3 y 6 fallan con el código anterior (texto exacto, clase y bloque ausente).
- **Fuera del corte o sin cubrir:**
  - el inglés de `sinCantidad` sigue a `interfaz-comun.md` §3.4 («…with a quantity… in Portfolio»); la tabla de `mowa-mes-interfaz.md` §0.4 dice «that has a quantity… in Cartera». Para que leader_designer alinee las dos reglas;
  - `sinFecha` («Elige una fecha de corte…») sigue en `notice--warning`; por §3.4 podría ser también un estado neutro. No era de este corte;
  - el criterio 8 compara el portapapeles con el texto esperado, no con el que lee el DOM; el 11 comprueba el apilado por posición, sin capturas.
- **Verificación final (leader_architec):** pendiente.
