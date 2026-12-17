# T-UX-2 (herramientas y núcleo) — Toda la cartera a la vista, «Usar esta selección en», «Sábanas» y tres textos

Corte de frontend del módulo herramientas, en la entrega de integración (2026-12-16). Es la parte de herramientas y núcleo de la fila T-UX-2 de `docs/agents/tasks.md` (§3 de `docs/design_ui/T-UX-1-propuesta.md`). MC-2, MC-8 y MS-1 los hizo mowa_mes. **CO-1 va en su propio corte**, [T-UX-2-CO-1.md](T-UX-2-CO-1.md), en el worktree de T-HI-B10, porque los dos tocan `pages/columnas.astro`.

- **Complejidad:** normal. Sin backend ni contrato.
- **Base:** rama `hi-ux2`, desde `entrega-integracion` `7e4fb2a`, adelantada a `6fa7771`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-ux2`.
- **Reglas:** `generar-carga-interfaz.md` §1, §1.1 y §3; `cartera-interfaz.md` §0; `cargas-interfaz.md` §0 (solo el nombre y CG-6, CG-10); `interfaz-comun.md` §1.5 (solo «Sábanas»), §3.7, §3.8 y §3.10. **No se inventan textos:** los que falten van como duda.

## Alcance

1. **GC-1 y D-3, Generar carga:**
   - la opción vacía del `SelectorSeleccion` en modo **compacto** dice «Toda la cartera del día (sin filtros)» (`selector.guardada.todaLaCartera`); en modo completo (Cartera), «Nueva, sin guardar», como hoy. El modo compacto lo usan también Columnas (vista previa) y las campañas de MOWA MES y WhatsMKT: el cambio les llega igual;
   - la línea de la barra nombra el origen: `generar.linea.exacta` y `generar.linea.hasta` llevan `{origen}`, que se arma con `generar.linea.origen.seleccion` («la selección «{nombre}»») o `generar.linea.origen.todaLaCartera`;
   - sin selección guardada, «Generar y descargar» abre el diálogo de §1.1 (`generar.confirmarToda.*`); con una, genera al primer clic, como hoy;
   - `?seleccion=<id>` al cargar deja esa selección elegida; si no existe, `cartera.volver.noExiste` en un `notice--warning` sobre el panel «Selección», y la lista queda en la opción vacía;
   - «Editar en Cartera» en el panel «Selección», bajo el selector, con la clave nueva `selector.editarEnCartera` (mismo texto que `mowaMes.accion.editarEnCartera`, es y en). Lleva `/cartera?seleccion=<id>&volver=/generar-carga`; sin selección guardada, `/cartera?volver=/generar-carga`. Las claves de MOWA MES y WhatsMKT no se tocan (las migra P-2), ni el componente;
   - `generar.intro` cambia al texto de §3 (D-1).
2. **CA-1 y CA-2, Cartera:**
   - con una selección guardada elegida y sin cambios pendientes, bajo las acciones de guardar va «Usar esta selección en:» (`cartera.usarEn`) con tres enlaces: «Generar carga» (`nav.generarCarga`) a `/generar-carga`, «MOWA MES: campaña» (`nav.mowaMes.campanaLargo`) a `/mowa-mes/campana` y «WhatsMKT: campaña» (`nav.whatsmkt.campanaLargo`) a `/whatsmkt/campana`, cada uno con `?seleccion=<id>`;
   - con cambios pendientes, en su lugar, el hint `cartera.usarEn.guardar`; sin selección guardada y sin cambios, nada;
   - si se llegó con `?volver=`, la línea igual se muestra junto a `AvisoVolver` (`cartera-interfaz.md` §0.3);
   - `cartera.intro` cambia al texto de `cartera-interfaz.md` §0. El `h1` (CA-4) no cambia: es del pulido.
3. **D-1, solo el nombre:** `nav.cargas`, `welcome.cta`, `cartera.aviso.irCargas` y `cartera.aviso.sinFechas.cuerpo` con los textos de `cargas-interfaz.md` §0; la clave nueva `cargas.title` («Sábanas» / "Sheets"); y el `<title>` de `/cargas` pasa de «Consola de cargas — auto_cusco» a «Sábanas — auto_cusco», como las demás páginas. El `h1`, la introducción y los bloques de Sábanas son del pulido (P-3). Otro texto que diga «consola de cargas» y no esté en esa tabla se informa como duda, sin cambiarlo.
4. **Textos:**
   - **CG-10:** `console.summary.discarded` se parte en `.uno` y `.otros`, y la clave vieja se borra si queda sin uso;
   - **CG-6:** bajo cada fecha del listón, el número de versiones sin la «v», con el nombre accesible `cargas.fecha.versiones.uno` / `.otros` («1 versión» / «{n} versiones»; "1 version" / "{n} versions");
   - **GC-4:** la barra de acción de Generar carga pasa de `aria-label="Generar"` a `data-i18n-attr="aria-label:generar.generar"`.
5. **Claves:** cada clave nueva va junto a las de su módulo en es.json y en.json, nunca al final del archivo.

### Textos que la regla no escribe (provisionales, van como duda a leader_designer)

Se derivan de la forma plural de la regla (§3.10 de `interfaz-comun.md`), sin cambiar nada más del texto:

| Clave | es | en |
|---|---|---|
| `generar.confirmarToda.cuerpo.uno` | No elegiste una selección guardada. El archivo llevará 1 fila de toda la cartera del {fecha}, sin filtros. | You didn't choose a saved selection. The file will have 1 row from the whole portfolio of {fecha}, with no filters. |
| `generar.confirmarToda.cuerpoHasta.uno` | No elegiste una selección guardada. El archivo llevará hasta 1 fila de toda la cartera del {fecha}, sin filtros; los productos sin segmento quedan fuera. | You didn't choose a saved selection. The file will have up to 1 row from the whole portfolio of {fecha}, with no filters; products with no segment are left out. |


`console.summary.discarded.uno` y `.otros` **no** son provisionales: sus textos están en `cargas-interfaz.md` §0 («1 fila no se guardó.» / "1 row was not saved."; «{n} filas no se guardaron.» / "{n} rows were not saved."). Corregido en la fase 2: la primera versión de este corte decía «not stored».

## Criterios de aceptación

**Generar carga**

1. En Generar carga, la opción vacía del selector dice «Toda la cartera del día (sin filtros)»; en Cartera sigue «Nueva, sin guardar».
2. Sin selección guardada, la línea de la barra dice «…de toda la cartera del día, sin filtros…»; con una, «…de la selección «{nombre}»…», en es con «» y en en con “”.
3. Sin selección guardada, «Generar y descargar» abre el diálogo común (`<dialog class="dialog">` con `showModal()`), con el título `generar.confirmarToda.titulo` (`h2`), el foco en «Cancelar» y sin ninguna petición a la API de generación.
4. El texto del diálogo lleva el mismo `{n}` que la línea y la fecha con el formato de la aplicación; usa `cuerpoHasta` cuando la línea es `generar.linea.hasta`, y la forma `.uno` cuando `{n}` es 1.
5. Escape y «Cancelar» cierran el diálogo sin generar, y el foco vuelve a «Generar y descargar».
6. «Generar con toda la cartera» cierra el diálogo y genera como un clic directo; el resultado recibe el foco.
7. Con una selección guardada, el clic genera sin diálogo.
8. El diálogo tiene `aria-labelledby` al título y `aria-describedby` al texto; a 360 px los dos botones van en columna, a todo el ancho **del área de contenido del pie** (sin su `padding-inline`, que es el del diálogo común y no cambia), primero «Generar con toda la cartera».
9. Con `?seleccion=<id>` válido, la selección queda elegida al cargar y la línea la nombra.
10. Con un `?seleccion=` que no existe, aparece `cartera.volver.noExiste` en un `notice--warning` sobre el panel «Selección», y la lista queda en la opción vacía.
11. «Editar en Cartera» está en el panel «Selección» y lleva `?seleccion=<id>&volver=/generar-carga` con una selección elegida, y `?volver=/generar-carga` sin ella. Su texto sale en es y en.
12. La barra de acción se llama «Generar y descargar» en es y "Generate and download" en en.
13. `generar.intro` dice el texto nuevo, en es y en.

**Cartera**

14. Al guardar una selección, aparece «Usar esta selección en:» con los tres enlaces, cada uno con `?seleccion=<id>` de la guardada y el destino de arriba.
15. Al cambiar un filtro de la selección guardada, la línea se reemplaza por el hint `cartera.usarEn.guardar`; al guardar de nuevo, vuelve la línea.
16. Sin selección guardada y sin cambios, no hay ni línea ni hint.
17. El enlace a Generar carga llega con la selección elegida (criterio 9, de punta a punta).
18. Con `?volver=` de un canal, la línea se ve además del `AvisoVolver`.
19. `cartera.intro` dice el texto nuevo.

**Sábanas y textos**

20. La barra dice «Sábanas» / "Sheets" y sigue llevando a `/cargas`; la portada dice «Ir a Sábanas»; el aviso de Cartera sin fechas dice «Ir a Sábanas» y el cuerpo nuevo.
21. La pestaña de `/cargas` se llama «Sábanas — auto_cusco».
22. Bajo cada fecha del listón va el número de versiones sin «v», con nombre accesible «1 versión» o «{n} versiones» (y en en).
23. El aviso de filas no guardadas dice «1 fila no se guardó.» con 1, y «{n} filas no se guardaron.» con más (y en en).
24. Ninguna clave nueva quedó al final de es.json o en.json, y ninguna clave borrada sigue usada (grep, incluidas plantillas `` t(`…${x}`) ``).
25. axe sin violaciones con el diálogo abierto (claro y oscuro, 360 y 1280), en Cartera con la línea «Usar esta selección en» a la vista, y en `/cargas` con el listón.

## Capas

- Vitest de lo que quede en `lib/` (por ejemplo, la línea con `{origen}`).
- Playwright de los criterios 1 a 25 con la API falsa, con 1 worker y su `PLAYWRIGHT_PUERTO`.
- `astro check` y `tsc --noEmit`.
- **Espejos i18n del backend:** `backend/tests/test_i18n_*.py`, `test_codigos_*` y `test_datos_sinteticos.py`, con el intérprete del repo principal.
- **De otros módulos:** el selector compacto cambia en las campañas de MOWA MES y WhatsMKT: sus specs de campaña (`mowa-mes-campana*.spec.ts`, `mowa-mes-editar-en-cartera.spec.ts`, `whatsmkt*.spec.ts`), además de `navegacion.spec.ts`, `bienvenida.spec.ts`, `consola-cargas.spec.ts`, `generar-carga.spec.ts` y `cartera.spec.ts`.
- Sin mutación. Sin capturas (ciclo por entrega).

## Fuera del corte

- CO-1 (su propio corte).
- Lo que §8.1 y §8.2 de la propuesta dejan al pulido: `page__head`, el `h1` de Sábanas y de Cartera, los bloques de Sábanas, la línea `selector.resumen.*`, «Editar en Cartera» dentro del componente (P-2), la barra fija, las comillas de `generar.exito.usada` y `lib/volver.ts` con `/generar-carga` (P-1).
- MC-2, MC-8 y MS-1 (mowa_mes).

## Mutación

El corte no la exigía. El audit rompió a propósito 10 puntos (el diálogo con selección guardada, el foco inicial, `returnValue`, el `{n}`, los singulares, `?seleccion=`, la línea con cambios pendientes y los enlaces) y todos mueren.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-ux2`, `hi-ux2`.
- **dev_frontend_herramientas,** en `frontend/`: `src/scripts/generar-carga.ts`, `src/scripts/selector-seleccion.ts`, `src/lib/generar-carga-mensajes.ts`, `src/lib/navegacion.ts`, `src/pages/{cargas,cartera,generar-carga,index}.astro`, `src/styles/{cartera,generar-carga}.css`, `src/i18n/es.json`, `src/i18n/en.json`, `tests/nucleo/generar-carga-mensajes.test.ts`, `e2e/{accesibilidad,bienvenida,cartera,generar-carga}.spec.ts` y `e2e/herramientas-ux2.spec.ts`.
- **audit_herramientas,** en `frontend/e2e/`: `ux2-apoyo.ts` y `ux2-{generar,cartera,sabanas,textos}-aceptacion.spec.ts`.
- **coordinator_herramientas:** este archivo.
- **Veredicto del audit:** aprobado. Los 25 criterios en verde.
- **Corridas:** Playwright, 57 del audit y 1545 de las que ya existían (las de herramientas y núcleo tocadas, las campañas de los dos canales y accesibilidad); Vitest, 2212, antes del último arreglo; espejos i18n del backend, 55, y otra vez 40 tras cambiar un texto en inglés; `tsc` limpio. `astro check`, antes del último arreglo.
- **Error encontrado y corregido:** tras confirmar una vez «Generar con toda la cartera», «Cancelar» o Escape en el diálogo siguiente volvían a generar, porque `<dialog>` conserva `returnValue`.
- **No corrido:** las demás specs de Playwright, que corre el CI.
- **Abierto, para leader_designer:**
  - los textos en singular del diálogo (`generar.confirmarToda.*.uno`) son provisionales;
  - `interfaz-comun.md` §3.8 y `cartera-interfaz.md` §0.3 se contradicen: con `?volver=`, ¿la línea «Usar esta selección en» se reemplaza o va junto al aviso? Se siguió Cartera, que muestra las dos;
  - otros textos siguen diciendo «Cargas › Campos adicionales» (`mowaMes.campana.avisoArchivado`, `mowaMes.speech.v2.avisoArchivado`, `camposAdicionales.avisoArchivado` y sus plurales);
  - el enlace «Editar en Cartera» de Generar carga no muestra la vuelta hasta que `lib/volver.ts` acepte `/generar-carga` (P-1, del pulido).
- **OK del dueño:** al cerrar la entrega.
