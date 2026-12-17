# T-HI-F22 — Ganchos del editor común para un canal

## Objetivo

Que una página pueda, sin que el editor sepa de macros ni de columnas:

- decorar cada píldora con datos propios: un nombre, una insignia, el nombre accesible, notas en el panel o un panel sin funciones;
- poner un aviso entre la línea de piezas y la vista previa;
- sumar un segundo contador;
- llevar el foco a una píldora;
- que el contador mida el texto guardado en vez del largo de la vista previa (`medirLargo`);
- decidir cómo se guarda un texto guardado, y abrir uno por id.

Lo pide T-WM-F5 (WhatsMKT, fase B), que los usará en su ronda 2. La regla es [motor-texto-enriquecido-interfaz.md](../../../motor-texto-enriquecido-interfaz.md) §14, con sus pruebas mínimas en §14.3. **Si difiere de lo que pidió F5, manda §14.** Por ejemplo, `irAPieza` no abre el panel, y `antesDeGuardar` recibe `{id, nombre, contenido}`.

**Condición dura:** sin ganchos, todo queda como hoy. Ninguna pantalla que ya use el editor o los textos guardados cambia: Columnas, el speech de MOWA, el mensaje de WhatsMKT y sus textos guardados.

- **RF:** RF-45 a RF-47 (editor común), y lo que §11 y §13 ya fijaron para él.
- **Complejidad:** **alta.** El editor lo usan tres módulos, y un cambio ahí puede romperlos.
- **Fuera de WhatsMKT:** este corte no toca código ni documentos de whatsmkt. Solo deja los ganchos, sus pruebas y las páginas de prueba.

## Interfaz pública

### Tipos de TypeScript

**En `frontend/src/scripts/editor-texto.ts`** (exportados):

```ts
export interface PiezaDecorable {
  nodo: number;                       // índice del nodo en expresion().nodos
  nombre: string;                     // el nombre técnico de la variable del nodo
  funciones: readonly /* el tipo de las llamadas del nodo */[];  // las mismas de expresion().nodos[nodo]
}

export interface DecoracionPieza {
  nombre?: string;
  insignia?: { texto: string; error?: boolean };
  accesible?: string;
  notasPanel?: string[];
  sinFunciones?: { texto: string; enlace?: { texto: string; href: string } };
}

// OpcionesEditor, nuevos campos opcionales
decorarPieza?: (pieza: PiezaDecorable) => DecoracionPieza | null;
medirLargo?: (expresion: Expresion) => number | null;
admiteObligatoria?: boolean;                            // r3; por defecto, true
piezaAlInsertar?: (nombre: string) => NodoVariable | null; // r3; el nodo de variable de Expresion

// ControladorEditor, métodos nuevos
repintarPiezas(): void;
fijarAviso(aviso: { texto: string; nivel: 'hint' | 'warning' } | null): void;
fijarContadorExtra(contador: { texto: string; error: boolean } | null): void;
irAPieza(nodo: number): void;
```

`funciones` lleva el tipo que ya tienen las llamadas de un nodo de variable en la expresión; no se inventa uno nuevo.

**En `frontend/src/scripts/textos-guardados.ts`** (exportados):

```ts
// OpcionesTextos, nuevo campo opcional
antesDeGuardar?: (texto: { id: number | null; nombre: string; contenido: string }) => Promise<boolean>;

// ControladorTextos, método nuevo
abrirTexto(id: number): Promise<void>;
```

`contenido` es el contenido tal como el componente lo enviaría al guardar: la expresión serializada en JSON para un contexto de tipo expresión, o el texto para uno de texto plano. `id` es `null` para un texto nuevo.

### Marcas en el DOM

Las pruebas las ubican así:

| Qué | Selector | Dónde |
|---|---|---|
| Insignia de una píldora | `[data-insignia]` (`span.mono`, `aria-hidden="true"`) | dentro de `[data-pieza]`, después del nombre y fuera del elemento que recorta a 24 letras |
| Notas del panel | `[data-nota-panel]` (`.field__hint`), una por línea | en el panel de la pieza, bajo su encabezado y antes de la lista de funciones |
| Contenedor del aviso | `[data-aviso]`, con `aria-live="polite"` y sin `role="alert"` | en la raíz del editor, entre la línea de piezas y la vista previa; existe desde el montaje |
| Contador extra | `[data-contador-extra]` | en la misma línea que `[data-largo-texto]`, después de él, con un `·` entre los dos |

### Páginas de prueba

Solo existen con `AUTO_CUSCO_RUTAS_PRUEBA=1`, como hoy. El controlador sigue en `window.controladorPrueba`.

**`/pruebas/editor-texto`**, con el parámetro nuevo `&ganchos=`:

- `1`: `decorarPieza` numera las píldoras en el orden de la expresión, empezando en 1 (`k`). Devuelve `{ insignia: { texto: String(k), error: k > 2 }, accesible: 'Pieza k: <nombre>', notasPanel: ['Nota de prueba uno', 'Nota de prueba dos'] }`.
- `nombre`: lo mismo que `1`, más `nombre: 'Nombre de prueba demasiado largo para caber'`.
- `sinFunciones`: solo a la primera píldora (`k = 1`) le devuelve `{ sinFunciones: { texto: 'Esta pieza no lleva funciones.', enlace: { texto: 'Ir a la prueba', href: '/pruebas/editor-texto' } } }`; a las demás, `null`.
- `parcial`: devuelve solo `{ insignia: { texto: String(k) } }`, sin los otros campos.
- `null`: devuelve siempre `null`.
- `sinFuncionesTexto` (r3): como `sinFunciones`, pero sin `enlace` y con `notasPanel: ['Nota de prueba uno']`.
- `nombrePorPieza` (r3): devuelve `{ nombre: '<prefijo> k con f funciones, nombre de prueba', insignia: { texto: String(k) } }`, donde `<prefijo>` es `window.prefijoNombrePrueba` o, si no está, `Pieza`, y `f` es la cantidad de funciones. Por ejemplo, «Pieza 2 con 0 funciones, nombre de prueba».

Parámetros nuevos de la ronda 3, que se combinan con los demás:

- `&admiteObligatoria=0`: monta con `admiteObligatoria: false`. Sin el parámetro, la opción no se pasa.
- `&piezaAlInsertar=1`: al elegir `saldo_capital_pendiente`, devuelve `{ tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'mayusculas', args: [] }], obligatoria: true }`, con la forma que tenga un nodo en `expresion()`. Al elegir cualquier otra, `null`. Cada llamada agrega el nombre elegido a `window.llamadasPiezaAlInsertarPrueba`. Sin el parámetro, la opción no se pasa.

Y el parámetro nuevo `&medirLargo=1`: `medirLargo` devuelve `window.largoMedidoPrueba` si es un número, y si no, `null`. Cada llamada suma 1 a `window.llamadasMedirLargoPrueba`. Una prueba fija el número y después edita el texto para que el contador se pinte de nuevo. Puede ir junto con `&ganchos=`.

Con `&ganchos=`, cada llamada se agrega a `window.llamadasDecorarPrueba` como `{ nodo, nombre, funciones: <cantidad> }`. Una prueba puede vaciar ese arreglo antes de actuar.

**`/pruebas/textos-guardados`**, con el parámetro nuevo `&antesDeGuardar=`:

- `si`: resuelve `true`.
- `no`: resuelve `false`.
- `espera`: la promesa queda pendiente hasta que la prueba llama a `window.resolverAntesDeGuardarPrueba(true | false)`.
- `falla`: la promesa se rechaza.

Cada llamada se agrega a `window.antesDeGuardarPrueba` como el objeto que recibió.

### Claves i18n

No hay claves nuevas. El contador extra en error usa `editorTexto.largo.pasa` («Pasa el tope»), que ya existe. Los textos de la insignia, del aviso, del contador extra, de `accesible` y de las notas los da la página, ya traducidos. Si el dev necesitara una clave nueva, se pide a leader_designer antes de agregarla.

## Criterios de aceptación

### Sin ganchos (la condición dura)

1. Sin `decorarPieza`, las píldoras no tienen `[data-insignia]` ni `[data-nota-panel]`, y su nombre visible, su nombre accesible y su panel son los de hoy.
2. Sin llamar a `fijarAviso`, `[data-aviso]` existe vacío y no ocupa alto (su caja mide 0 de alto). Queda fuera del flujo, no con `display: none`, y la vista previa queda en la misma `y` que si el nodo no estuviera (r2: también tras fijar un aviso y vaciarlo con `null`).
3. Sin llamar a `fijarContadorExtra`, no hay `[data-contador-extra]` ni el `·` que lo separa.
4. Sin `antesDeGuardar`, «Guardar» de TextosGuardados escribe y anuncia como hoy.
5. Las specs e2e que ya existen pasan sin cambios: `editor-texto`, `textos-guardados`, `columnas*`, `whatsmkt-*`, `mowa-mes-*` y `accesibilidad`. Las pruebas de §13.10 no cambian.

### `decorarPieza` (§14.1)

6. Se llama una vez por cada píldora al montar con una expresión que tiene píldoras.
7. Se vuelve a llamar para **todas** las píldoras, no solo la que cambió, al insertar una pieza, al quitarla (el editor no tiene una acción de mover: se mueve quitando e insertando, §2.4), al agregar o quitar una función y al cambiar un parámetro.
8. `nodo` es el índice de la píldora en `expresion().nodos`, y `funciones` son las llamadas de ese nodo. Tras insertar una píldora delante de otras, la insignia de las siguientes se renumera en vivo (con `&ganchos=1`).
9. Si devuelve `null`, o un objeto sin un campo, esa parte queda como sin gancho (con `&ganchos=parcial`: insignia, pero nombre, nombre accesible y panel como sin gancho).
10. Nunca cambia `expresion()`, el orden de los nodos ni los problemas de `estado()`: con y sin gancho, la misma edición deja la misma expresión y los mismos problemas.
11. **Insignia:** va dentro de la píldora, después del nombre y fuera del recorte de 24 letras: con un `nombre` de más de 24 letras, el nombre se recorta y el texto de la insignia sigue entero. Es `span.mono` con `aria-hidden="true"`.
12. Con `error: true`, la insignia toma el color de `--color-danger-text`, sin caja (sin borde ni fondo); sin `error`, no.
13. **`nombre`** reemplaza a la etiqueta del catálogo en lo visible y entra en el recorte de 24 letras.
14. **`accesible`** reemplaza la parte del nombre accesible que arma el editor. Si la pieza tiene un problema, el editor le sigue sumando su sufijo (`editorTexto.pieza.conProblema`, «, con un problema») y `editorTexto.pieza.abre` («Abre sus funciones»).
15. **`notasPanel`:** al abrir el panel de la pieza, cada línea es un `.field__hint` `[data-nota-panel]`, en el orden dado, bajo el encabezado y antes de la lista de funciones.
16. **`sinFunciones`:** el panel de esa pieza no tiene «Agregar función» ni lista de funciones; muestra el texto y, si lo hay, el enlace como `.btn--sm` con el icono `square-pen`. Las otras píldoras siguen con su panel normal (con `&ganchos=sinFunciones`, solo la primera cambia).
17. **`repintarPiezas()`** vuelve a llamar a `decorarPieza` para todas las píldoras sin cambiar la expresión y sin emitir el evento de expresión cambiada.

### `fijarAviso` (§14.1)

18. `[data-aviso]` tiene `aria-live="polite"` desde el montaje y no usa `role="alert"`, en ningún nivel.
19. Con `nivel: 'hint'`, adentro hay un `p.field__hint` con el texto.
20. Con `nivel: 'warning'`, adentro hay un `.notice--warning` compacto con el icono `triangle-alert` y el texto.
21. `null` lo vacía. El editor nunca lo vacía solo: el aviso sigue al editar la expresión, al repintar y al cambiar de idioma.

### `fijarContadorExtra` (§14.1)

22. A 1280 px, `[data-contador-extra]` va en la línea del contador de caracteres, después de él y con un `·` entre los dos. El `·` es `aria-hidden`.
23. Con `error: true`, el texto va en el color de error, sin caja, y lleva el tag `tag--error` «Pasa el tope» (`editorTexto.largo.pasa`, «Over the limit» en inglés).
24. Se anuncia a un lector de pantalla, en una región viva del editor (la que el dev elija), una sola vez al pasar de `error: false` (o sin contador) a `error: true`. No se anuncia en cada llamada mientras sigue en error, ni al volver a `false`.
25. `null` lo quita, con su `·`.

### `irAPieza` (§14.1)

26. `irAPieza(nodo)` deja el foco en la píldora del nodo, sin abrir su panel. Enter, después, abre el panel.
27. Si `nodo` no es una píldora (un tramo de texto o un índice fuera de rango), no hace nada y no lanza error.

### `TextosGuardados` (§14.2)

28. `antesDeGuardar` se llama al pulsar «Guardar», después de las validaciones del componente: si el nombre o el contenido no pasan, no se llama: con un texto nuevo sin nombre, «Guardar» sigue como hoy (habilitado si hay contenido, y el backend rechaza el nombre vacío), pero `antesDeGuardar` no se llama. Recibe `{id, nombre, contenido}`, con `id` `null` en un texto nuevo.
29. Con `true`, el componente guarda como siempre.
30. Con `false`, no escribe (ninguna petición de escritura a la API) y no anuncia nada.
31. Mientras la promesa no se resuelve, «Guardar» tiene `aria-busy="true"` y está inactivo.
32. Si la promesa se rechaza, no escribe, no muestra nada, «Guardar» deja de estar ocupado, y el rechazo queda capturado en el componente: no sale como error de la página.
33. `abrirTexto(id)` vuelve a leer la lista y abre ese texto en su versión vigente, sin cambios pendientes (`hayCambios()` es `false`) y sin pedir la confirmación de descartar, aunque hubiera cambios.
34. Después de `abrirTexto`, el foco queda en el `select` «Texto» (`[data-textos-select]`). El componente no anuncia nada.

### Accesibilidad (§14.3)

35. axe sin violaciones en `/pruebas/editor-texto?…&ganchos=1`, con una insignia en error, el aviso `warning` y el contador extra en error, en tema claro, oscuro y a 360 px.

### `medirLargo` (§14.1, agregado en `7ebeccb`)

36. Sin la opción, o si devuelve `null`, el contador es el de hoy: toma el largo de la vista previa, con «· hasta {maximo}» o la nota de `sin_cota` cuando corresponden.
37. Con un número, el texto del contador es «{n} / {tope} caracteres» con ese número, sin «· hasta {maximo}» ni la nota de `sin_cota`, aunque la vista previa los traiga.
38. Con un número, el nivel se calcula con ese número contra `limite_largo` y `umbral_advertencia` del contexto: `dentro`, `cerca` y `excedido` cambian el color y el tag («Cerca del tope», «Pasa el tope») como en §13.6.
39. Con un número, hay un anuncio al cruzar el umbral y otro al cruzar el tope, una vez cada uno, como en §13.6.
40. Se llama en cada cambio de la expresión (escribir, insertar, quitar, cambiar funciones), sin peticiones nuevas al servidor por su causa (r2).
41. Solo cambia el contador: la vista previa, sus valores y los errores del backend siguen igual, y un error de largo del servidor sigue en el resumen de errores (`limite_excedido` en la página de prueba; en WhatsMKT es `mensaje_largo`).

### Retoques de diseño de r1 (`88a9781`)

42. Bajo 48rem (`max-width: 47.99rem`, por ejemplo a 360 px), el contador de caracteres y `[data-contador-extra]` van cada uno en su línea, y el `·` no se ve. A 1280 px nada de esto cambia (criterio 22).
43. Con `medirLargo`, el contador cambia en la misma tecla que alarga el texto, sin esperar la vista previa: también con la petición de la vista previa en pausa. La vista previa sigue con su espera y su ida y vuelta.
44. Con `medirLargo`, los anuncios siguen siendo solo al cruzar el umbral o el tope, no en cada tecla (criterio 39, ahora con el repintado inmediato).

### Ronda 3: lo que salió de usar los ganchos en WhatsMKT (§14.1, `3cbc198`)

**`nombre` en el panel**

45. Con `nombre`, el título del panel, el nombre accesible y el `title` de «Cerrar», y el nombre accesible de la lista de funciones dicen ese nombre **entero**, sin el recorte de 24 letras de la píldora.
46. Si la misma variable está más de una vez, el título lleva ese nombre con su «(2.ª vez)». Sin `nombre`, o con `null`, el título, «Cerrar» y la lista usan la etiqueta del catálogo, como hoy.

**`admiteObligatoria`**

47. Con `false`, ningún panel tiene la casilla «Obligatoria» ni su hint. El resto del panel sigue igual. Sin la opción, la casilla y su hint siguen como hoy.
48. Con `false`, una pieza que ya venía marcada conserva `obligatoria: true` en `expresion()`: al montar y también tras agregar, quitar o cambiar una función. Una pieza nueva entra sin marcar.

**`piezaAlInsertar`**

49. Se llama una vez al elegir una variable en el buscador, con el nombre elegido, tanto con el botón como con `[@`. Si devuelve un nodo, entra ese, con su variable, sus funciones y su marca, en el lugar donde iba la elegida.
50. Es una sola inserción: la expresión cambia una sola vez, y el primer evento ya trae el nodo completo (`[data-ultimo-evento]`). Nunca se emite un estado intermedio con la variable elegida o sin las funciones, y hay tantos eventos como al insertar una variable sin la opción. Con `[@`, lo tecleado para buscar desaparece, y el cursor queda después de la pieza, como hoy.
51. La píldora, el panel y el anuncio hablan de la variable que entró, no de la elegida. Si hay `nombre`, lo usan (criterio 59).
52. Con `null`, o sin la opción, entra la variable elegida, sin funciones y sin marcar, como hoy.

**`sinFunciones`**

53. El panel de una píldora con `sinFunciones` solo tiene su encabezado, las notas si las hay, el texto, el enlace si lo hay y «Quitar variable». No tiene «Agregar función», ni lista, ni «Obligatoria» con su hint, ni «Resultado con el registro de la vista previa». Las otras píldoras siguen con su panel normal. Precisa el criterio 16.
54. El enlace va a su ancho natural, no al del panel, a 1280 y a 360 px.
55. Al insertar desde el botón una píldora que queda con `sinFunciones`, el foco va al enlace del panel y, si no hay enlace, a «Cerrar». Nunca queda en `body`. Una píldora normal sigue llevando el foco a «Agregar función», y con `[@` el foco sigue en el texto.

**`repintarPiezas` (error del gancho)**

56. Con `medirLargo`, `repintarPiezas()` vuelve a medir y repinta el contador en el momento, con su nivel y su tag, sin esperar una tecla, sin emitir el evento y sin pedir nada al servidor. Anuncia solo si cruza el umbral o el tope. Sin `medirLargo`, el contador no cambia.

**`nombre`, donde el editor nombra una pieza ya puesta** (`16ae91e`; en la rama, `d86c963`)

Siempre entero y sin la insignia. Sin `nombre`, los cuatro lugares siguen con la etiqueta del catálogo, como hoy.

59. El anuncio al insertar, «Se insertó {variable}.», dice el `nombre` de la pieza que entró, con el botón y con `[@`.
60. El nombre accesible del tramo que sigue a la pieza, «Texto después de {variable}», dice su `nombre`. Con la misma variable dos veces y un `nombre` distinto en cada una, cada tramo dice el de su pieza. Si el `nombre` cambia al editar las funciones o al insertar delante, el tramo se actualiza.
61. El lugar de un problema en el resumen dice el `nombre` de su pieza, también cuando el problema es de un tramo que la sigue.
62. La nota «Con este producto, falta el dato de {variable}.» dice el `nombre` de la pieza.
63. `repintarPiezas()` actualiza los nombres accesibles de los tramos, sin mover el foco, ni el cursor, ni el texto de un tramo que se está escribiendo. No repite un anuncio ya dicho.
64. No cambian el buscador, que nombra la variable antes de insertarla, ni una variable usada como parámetro de una función: siguen con la etiqueta del catálogo.

**Sin las opciones nuevas**

57. Columnas, el speech de MOWA y los demás contextos se ven y se leen igual: las specs existentes pasan sin cambios.
58. axe sin violaciones con el panel de una píldora `sinFunciones` abierto, en claro, oscuro y 360 px.

## Capas

- `tsc --noEmit` y `astro check`.
- Vitest completo. El DOM de los ganchos se acepta en Playwright: el marcado de un `.astro` no se monta en jsdom.
- Playwright con 1 worker y su `PLAYWRIGHT_PUERTO`: las specs del editor, de los textos guardados y de las pantallas que los usan (`editor-texto`, `textos-guardados`, `columnas*`, `whatsmkt-*`, `mowa-mes-*`, `accesibilidad`), más la aceptación del audit.
- Mutación a mano en una copia desechable.
- Si se toca `es.json` o `en.json`, los espejos del backend.
- No aplican pytest ni `@postgres`: no hay backend.

## Capturas (ronda r1)

La página de prueba muestra algo nuevo: la insignia, el aviso y el contador extra. Van a `evidencias/herramientas/T-HI-F22/r1/`, del árbol principal: `/pruebas/editor-texto` con `&ganchos=1`, una insignia en error, el aviso `warning` y el contador extra en error, en claro, oscuro y 360 px. La fila va al `evidencias/INDICE.md` del worktree.

## Fuera del corte

- El uso de los ganchos en WhatsMKT: es la ronda 2 de T-WM-F5.
- Cualquier cambio de diseño a lo que el editor ya pinta.

## Cierre

- **Qué entró (dev_frontend_herramientas):**
  - en `editor-texto.ts`: `PiezaDecorable`, `DecoracionPieza`, `decorarPieza` y `medirLargo` en `OpcionesEditor`, y `repintarPiezas`, `fijarAviso`, `fijarContadorExtra` e `irAPieza` en `ControladorEditor`. `decorarPieza` se pide para todas las píldoras una vez por cada arreglo de piezas nuevo, en caché por identidad. `medirLargo` se llama en `pintarLargo()`;
  - en `textos-guardados.ts`: `antesDeGuardar` en `OpcionesTextos` y `abrirTexto(id)` en `ControladorTextos`. Un texto nuevo sin nombre no llama a `antesDeGuardar`, y un rechazo queda capturado;
  - en `EditorTexto.astro` y `editor-texto.css`: el contenedor `[data-aviso]` y la plantilla del enlace de `sinFunciones`. El aviso vacío lleva `position: absolute`: sale de la rejilla y sigue en el árbol de accesibilidad con `aria-live`;
  - en las páginas de prueba: `&ganchos=` y `&medirLargo=1`, en `pruebas/editor-texto.astro`, y `&antesDeGuardar=`, en `pruebas/textos-guardados.astro`;
  - sus pruebas jsdom (43): `tests/dom/editor-texto-ganchos.test.ts` y `textos-guardados-ganchos.test.ts`, con `marcado-astro.ts`, que monta el `.astro` real en jsdom.
- **Audit (audit_herramientas):** aprobó los criterios 1 a 44, en seis fases: tres para escribir y tres para correr. Sus specs están en `frontend/e2e/`: `hi-f22-aceptacion`, `hi-f22-textos-aceptacion`, `hi-f22-axe-aceptacion`, `hi-f22-medir-largo-aceptacion` y `hi-f22-retoques-aceptacion`.
  - Las mutaciones, en copias desechables, con los sha256 de los archivos del dev iguales antes y después: murieron 25 de 25 en la fase 2, 12 de 12 en la fase 4 y 12 de 12 en la fase 6. En la fase 6, el apilado aplicado sin contador extra sobrevivió a la primera pasada, y lo mata una prueba nueva.
  - Tres solo las mata la aceptación: la vista previa que cambia con el número de `medirLargo`, y el aviso vacío en flujo o con `display: none`.
- **Vueltas al dev:** dos. La segunda fue por los retoques de diseño de r1 (`88a9781`): los contadores apilados bajo 48rem, sin el `·`, y `medirLargo`, que repinta en la misma tecla. En la primera, el criterio 2 fallaba: el aviso vacío bajaba la vista previa 12,94 px, el gap de la rejilla. La misma vuelta trajo `medirLargo`, que se sumó al alcance a mitad del corte (`7ebeccb`, de leader_designer).
- **Lo que halló el audit y el dev no:** el desplazamiento del criterio 2, que jsdom no mide; los rechazos sin capturar, que no se ven como `pageerror`; que la vista previa no cambie con `medirLargo`; y el apilado sin contador extra a 360 px.
- **Ajustes al corte durante el trabajo:**
  - `&ganchos=sinFunciones` solo a la primera píldora, y el caso `&ganchos=parcial`;
  - «mover» es quitar e insertar;
  - el token es `--color-danger-text`, porque `--color-error-text` no existe; leader_designer lo corrigió en §14;
  - el criterio 28, con un texto nuevo sin nombre;
  - el criterio 32, con el rechazo capturado;
  - el criterio 41, con `limite_excedido` en la página de prueba.
- **Capas de r1 y r2:**
  - `tsc` y `astro check`: 0 errores;
  - Vitest: 1925 pasan y 1 falla. La que falla es `whatsmkt-cargas-textos-aceptacion`, por la tabla §16.4 de `whatsmkt-interfaz.md` en la rama de diseño, y falla igual en la base `cdc00c0`;
  - Playwright completo, con 1 worker: 2293 de 2293, en 23,6 min. Después, la prueba nueva del criterio 42 y las esperas de `hi-f22-medir-largo` y `hi-f22-retoques`, tres veces cada una: 51 de 51.
- **Capturas:**
  - r1, en `evidencias/herramientas/T-HI-F22/r1/`: 5 PNG. leader_designer dio «retoques (2)»;
  - r2, en `evidencias/herramientas/T-HI-F22/r2/`: 2 PNG, los contadores apilados a 360 y `medirLargo` a 1280, los dos en claro. leader_designer las aprobó;
  - r3, en `evidencias/herramientas/T-HI-F22/r3/`: 2 PNG, el panel de una píldora `sinFunciones` con su enlace, en claro a 1280 y a 360. leader_designer las aprobó.
- **Ronda 3 (criterios 45 a 64),** lo que salió de usar los ganchos en WhatsMKT:
  - **Qué entró:** `nombre` en el panel y en todo lugar donde el editor nombra una pieza ya puesta, con `nombreDePieza()`; `admiteObligatoria`; `piezaAlInsertar`; el panel de `sinFunciones` sin «Obligatoria» ni «Resultado», con el enlace a su ancho natural y el foco en él o en «Cerrar»; y `repintarPiezas()`, que ahora repinta también el contador de `medirLargo` y los nombres de los tramos, del resumen y de la nota.
  - **Archivos del dev:** `editor-texto.ts`, `editor-texto.css`, `pruebas/editor-texto.astro` y `tests/dom/editor-texto-ganchos.test.ts` (68 pruebas).
  - **Audit:** aprobó los criterios 45 a 64, y los 1 a 44 siguen pasando. Specs nuevas: `hi-f22-ronda3-aceptacion` y `hi-f22-nombre-aceptacion`. Murieron 18 de 18 mutaciones; el enlace con un ancho fijo solo lo mata la aceptación.
  - **Encargos al dev:** dos, por alcance nuevo, y ninguna vuelta por un fallo del audit.
  - **Capas:** `tsc` y `astro check`, 0 errores; Vitest, 2153 de 2153; Playwright con 1 worker, 1669 de 1670. La que falla es el criterio 14 de `whatsmkt-macros-editor-aceptacion`, ajena y conocida. Después de esa corrida el audit corrigió su prueba del criterio 63, y repitió las siete specs `hi-f22-*`: 114 de 114.
  - **Queda fuera, en T-HI-F24:** `repintarPiezas()` con el foco dentro del panel lo deja en `body`, y un parámetro con una variable incompatible muestra otra en su lista.
- **OK del dueño:** 2026-12-16, tras revisarlo por el túnel en la configuración de WhatsMKT, junto con T-WM-F5 grupo B.
