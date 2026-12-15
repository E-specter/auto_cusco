# T-WM-F5 — El editor del mensaje con funciones: píldoras con su macro, avisos, tope, resumen y 409

- **Origen:** fase B del motor; encargo de leader_architec del 2026-12-15.
- **RF:** RF-WM-45 a RF-WM-49, RF-WM-52 y RF-WM-53. Regla de interfaz: §17.1 a §17.7, §17.9 a §17.11 de [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md), con las tres respuestas de leader_designer del 2026-12-15 (commit `8d59602` de `designer-wm-f5`, que leader_architec trae al cerrar; están copiadas abajo, en «Lo que respondió diseño»).
- **Complejidad:** alta. Una pantalla con concurrencia (el 409) y un guardado en dos pasos. Sin migración ni cambio de contrato.
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmb11`, rama `feat-wm-b11-f5`, encima de T-WM-B11 (`27fe43c`, `cdfe8ae`). B11 y F5 entran a `main` en el mismo PR.
- **API:** la de [T-WM-B11.md](T-WM-B11.md), «Interfaz pública» y «Errores». No cambia.

## Objetivo

1. El mensaje se edita con las variables de la cartera y sus funciones. Al guardar, si hay columnas nuevas, la página pide el resumen, lo muestra y guarda con `guardar-con-columnas`.
2. El 409, `soloDefinicion`, el 409 sin definición por defecto y `definicion_invalida` se ven y se resuelven como dice §17.7.
3. Cada píldora de macro lleva su número por orden de aparición, el aviso de lo que pasará al guardar, el contador «n / 5 macros» y la sexta en error (§17.3 a §17.5).
4. La campaña muestra `demasiadas_macros` como error y no como aviso (§17.5).
5. Vitest vuelve a verde: `whatsmkt-mensaje-catalogo-real.test.ts` y la API falsa de los e2e pasan al contexto con funciones de B11.

## El gancho del editor común (herramientas)

El editor común (`frontend/src/scripts/editor-texto.ts`, `EditorTexto.astro`) **no se toca en este corte.** Hoy no deja a la página decorar una píldora, ni poner una línea entre la línea de piezas y la vista previa, ni sumar un contador, ni llevar el foco a una píldora. Lo que necesita F5 se pide a coordinator_herramientas, por medio de leader_architec, con esta forma:

```ts
// OpcionesEditor
/** Se llama cada vez que el editor pinta una píldora. `nodo` es el índice del nodo en `expresion()`. */
decorarPieza?: (pieza: { nodo: number; nombre: string; funciones: readonly Funcion[] }) => DecoracionPieza | null;

interface DecoracionPieza {
  /** El nombre visible en lugar de la etiqueta del catálogo (la macro compuesta muestra su etiqueta). Entra en el recorte de 24 letras. */
  nombre?: string;
  /** Un `span.mono` chico y apagado, `aria-hidden`, después del nombre y fuera del recorte; `error` lo pinta en el color de error. */
  insignia?: { texto: string; error?: boolean };
  /** El nombre accesible completo, en lugar del que arma el editor (sigue sumando «con un problema» y «Abre…»). */
  accesible?: string;
  /** Líneas `.field__hint` bajo el encabezado del panel de la pieza, ya traducidas. */
  notasPanel?: string[];
  /** El panel de esta pieza sin funciones, aunque el contexto las admita, con estas palabras y su enlace. */
  sinFunciones?: { texto: string; enlace?: { texto: string; href: string } };
}

// ControladorEditor
/** Vuelve a pedir `decorarPieza` para todas las píldoras: tras guardar o al cambiar de idioma. */
repintarPiezas(): void;
/** La línea entre la línea de piezas y la vista previa: `hint` es `p.field__hint` con `aria-live="polite"`; `warning`, un `.notice--warning` compacto. `null` la vacía. */
fijarAviso(aviso: { texto: string; nivel: 'hint' | 'warning' } | null): void;
/** Un segundo contador junto al de caracteres, con su forma: en error lleva el tag `tag--error` «Pasa el tope» y se anuncia solo al cruzar. `null` lo quita. */
fijarContadorExtra(contador: { texto: string; error: boolean } | null): void;
/** Abre la píldora del nodo `nodo` y le lleva el foco, como «Ir al problema». */
irAPieza(nodo: number): void;
```

- Las píldoras se vuelven a decorar cada vez que cambia la expresión (insertar, quitar, mover, cambiar funciones), para que la insignia se renumere en vivo.
- **Pedido en la ronda 2:** `medirLargo?: (expresion: Expresion) => number | null` en `OpcionesEditor`. Si devuelve un número, el contador de caracteres, su nivel (`cerca`/`excedido` contra `limite_largo` y `umbral_advertencia`), su color y su anuncio usan ese número, sin «· hasta {maximo}» ni la nota de `sin_cota`; con `null` o sin la opción, como hoy (criterio 25).
- `fijarAviso` y `fijarContadorExtra` no se vacían solos: los maneja la página.
- El aviso de un parámetro va «al salir de su campo»: la página lo resuelve con `focusout` en la raíz del editor, sin gancho.

**Mientras no esté el gancho,** este corte entrega todo lo demás (grupo A) y la lógica pura del grupo B, probada en Vitest. El dibujo del grupo B (criterios B-1 a B-8) va en una ronda 2 del mismo corte, cuando herramientas entregue el gancho, con el mismo dev y el mismo audit.

## Interfaz pública

### Lógica pura: `frontend/src/lib/whatsmkt-mensaje-macros.ts` (nuevo)

Las pruebas del audit la llaman con estas firmas. Sin DOM ni `fetch`.

```ts
import type { Expresion, LlamadaFuncion as Funcion } from './expresion';

/** Una macro de la definición por defecto guardada. */
export interface MacroDeDefinicion {
  macro: number;        // el n de [$MACROn$] en la definición
  columna: number;      // su posición en Columnas de carga, contando `número` como la 1 (macro + 1)
  etiqueta: string | null;
  /** La variable con sus funciones si la columna es reusable (una variable directa, sin texto ni valor fijo); `null` si no. */
  variable: { nombre: string; funciones: Funcion[] } | null;
}

/** Por nodo de la expresión: su número en el archivo (orden de aparición, desde 1), o `null` si es texto, `[whatsapp]` o una macro que la definición no tiene. Una repetida lleva el mismo número. */
export function numerosPorAparicion(expresion: Expresion, macros: readonly MacroDeDefinicion[]): (number | null)[];

/** Las macros distintas del mensaje (§17.5): guardadas por su número, pendientes por su expresión; la repetida cuenta una vez y `[whatsapp]` no cuenta. */
export function contarMacros(expresion: Expresion, macros: readonly MacroDeDefinicion[]): number;

/** La columna guardada que reusa una variable con estas funciones (misma variable, mismas funciones en el mismo orden, mismos parámetros), la de menor `macro`; o `null` si va una nueva. */
export function columnaQueReusa(variable: { nombre: string; funciones: readonly Funcion[] }, macros: readonly MacroDeDefinicion[]): MacroDeDefinicion | null;

export type Aviso =
  | { clave: 'whatsmkt.aviso.reusa'; n: number; expresion: Expresion['nodos'][number] }
  | { clave: 'whatsmkt.aviso.nueva'; expresion: Expresion['nodos'][number] }
  | { clave: 'whatsmkt.aviso.repetida'; expresion: Expresion['nodos'][number] }
  | { clave: 'whatsmkt.aviso.quitada'; n: number; expresion: Expresion['nodos'][number] }
  | { clave: 'whatsmkt.aviso.sexta'; n: number };

/**
 * Qué decir tras un cambio de la expresión (§17.4 y §17.5), o `[]` si nada. Con un cambio de funciones sobre una columna guardada
 * devuelve dos: el de la expresión nueva y `{ clave: 'whatsmkt.aviso.anterior', n }`. `n` es siempre `columna`, no `macro`.
 */
export function avisosDelCambio(
  antes: Expresion,
  despues: Expresion,
  macros: readonly MacroDeDefinicion[],
): Array<Aviso | { clave: 'whatsmkt.aviso.anterior'; n: number }>;

/** El texto guardado como expresión del editor: cada `[$MACROn$]` reusable pasa a la píldora de su variable con sus funciones; la no reusable y la que no existe quedan `macroN`; `[whatsapp]` queda igual. */
export function expresionConColumnas(texto: string, macros: readonly MacroDeDefinicion[]): Expresion;
```

- `MacroDeDefinicion` la arma la página con la definición por defecto guardada (`obtenerDefinicion` de `api-definiciones.ts`). Cómo, lo decide el dev.
- `{expresion}` y la **etiqueta** de la columna nueva (`etiquetas` del cuerpo de B11) son el nombre accesible de la píldora (§13.5 del motor), sin «Abre…». El dev la arma con las funciones de `lib/editor-texto.ts` que ya existen, en una función exportada del mismo módulo; el aviso la pone entre las comillas del idioma (`camposAdicionales.nombreCitado`).
- `lib/whatsmkt-mensaje-expresion.ts` puede cambiar, pero `expresionDeMensaje` y `textoDeMensaje` siguen exactos con lo que ya hacen.

### Pantalla: `/whatsmkt/configuracion`, panel de mensajes

- «Guardar» del mensaje: sin columnas pendientes, guarda como hoy (`POST /textos-guardados…`), sin diálogo. Con pendientes, pide `POST /whatsmkt/mensajes/resumen-guardado` y abre el diálogo.
- El diálogo: `<dialog>` modal, `aria-labelledby` al título y `aria-describedby` a la lista. Lleva `data-guardado-resumen` en el `<dialog>`.
- Confirmar llama a `POST /whatsmkt/mensajes/{texto_id}/guardar-con-columnas` (o sin `texto_id` si es nuevo) con `definicion_id` y `version_base` del resumen.
- La región `role="status"` del panel anuncia `guardado.listo`.

### API falsa de los e2e

`frontend/e2e/api-falsa-whatsmkt-mensajes.ts` (del dev) sirve el catálogo de B11 (`frontend/e2e/datos/catalogo-whatsmkt-mensaje.json`, ya regenerado), el resumen y el guardado, y deja forzar desde la spec: el 409 con definición y sin ella, `definicion_guardada`, `definicion_invalida` (en el resumen y en el guardado) y un error de red. La forma de las respuestas es la de `contratos/openapi.json`. Las specs del audit usan esa API falsa por su interfaz; si le falta un caso, el audit lo pide y el dev lo agrega.

## Lo que respondió diseño (2026-12-15, `8d59602`)

1. **«Columna n» es siempre `columna`** (la posición en Columnas de carga, `número` es la 1), no `macro`. Con la cuota como `[$MACRO3$]`: el panel dice «En la definición: columna 4.», el aviso «Usa la columna 4 de la definición…» y el resumen «Columna 4: …». Vale también para `aviso.anterior` y `aviso.quitada`. Donde §17.10 dice «columna 3» para la cuota, manda esto: es la 4.
2. **El 409 sin definición por defecto** (`nombre` y `version` en `null`): el diálogo cambia la lista por un `.notice--warning` con el foco y `whatsmkt.codigo.definicion_desactualizada_sinDefinicion`; se quita «Guardar» y queda solo «Seguir editando». Al cerrar, la página vuelve a leer la configuración; el editor queda con `sinMacros` y las píldoras de la cartera siguen en el texto.
3. **`definicion_invalida` (400),** en el resumen o en el guardado: en el diálogo, en lugar de la lista, un `role="alert"` con el texto de diseño; debajo, un `ul` con los problemas que trae, cada uno con el texto de su código en el constructor y la frase del servidor como respaldo (`problemasDeError` de `api-definiciones.ts`); después, «Editar en Columnas de carga» (`whatsmkt.archivo.editar`, ir y volver) y «Seguir editando», sin «Guardar». No va al resumen de errores del editor.
   - **La clave es `whatsmkt.guardado.definicionInvalida`** (§17.9, ronda 2). `textoEnriquecido.codigo.definicion_invalida` ya existía con otro texto y la usa el constructor (herramientas): no se toca. Los problemas de debajo siguen con `textoEnriquecido.codigo.*`.

## Claves i18n (§17.9, más las de diseño)

En `es.json` y `en.json`, con los textos de §17.9:

- **Nuevas (las de §17.9, más 1 de diseño):** `whatsmkt.macro.insignia`, `macro.archivo`, `macro.definicion`, `macro.definicionNueva`, `macro.nombreAccesible`, `macro.compuesta`; `whatsmkt.aviso.reusa`, `aviso.nueva`, `aviso.repetida`, `aviso.anterior`, `aviso.quitada`, `aviso.sexta`; `whatsmkt.mensaje.macros`; `whatsmkt.codigo.demasiadas_macros` (si no está ya); `whatsmkt.guardado.titulo`, `mensaje`, `mensajePrimera`, `definicion`, `definicionUna`, `columna`, `reusadas`, `reusadaUna`, `nota`, `confirmar`, `seguir`, `listo`, `soloDefinicion`; `whatsmkt.uso.titulo`, `uso.mensajes`, `uso.deshabilitado`, `uso.ninguno`; `whatsmkt.codigo.macro_en_uso_borrar`, `codigo.macro_en_uso_mover`; y `whatsmkt.codigo.definicion_desactualizada_sinDefinicion` (diseño).
  - Las `uso.*` y `macro_en_uso_*` se suman ya, aunque las usen F6 y B16: así el §17.9 entra entero. Si un espejo del backend rechaza una `whatsmkt.codigo.*` que no está en `CodigoWhatsmkt`, el dev **no** la suma y lo dice en su informe.
  - `whatsmkt.codigo.definicion_desactualizada` ya está (B11): no se toca.
- **Cambian:** `whatsmkt.mensaje.sinMacros` y `whatsmkt.macros.renumeradas`.
- **Se retiran:** `whatsmkt.mensaje.sinFunciones` y `whatsmkt.previa.cincoMacros`. `textoEnriquecido.alcance.whatsmkt.mensaje` ya la retiró B11.
- **Nueva en la ronda 2:** `whatsmkt.guardado.definicionInvalida`.
- **No se toca:** `textoEnriquecido.codigo.definicion_invalida` (ver arriba).

## Criterios de aceptación

### Grupo A: entra ya, sin gancho

**Lógica pura (`whatsmkt-mensaje-macros.ts`)**

1. **Orden de aparición:** con la definición titular (macro 1, columna 2), vencimiento (2, 3) y cuota (3, 4), la expresión de «Tu cuota de [cuota] vence el [vencimiento], [titular]» da los números 1, 2 y 3 en ese orden en `numerosPorAparicion`. Una repetida lleva el mismo número; `[whatsapp]` y el texto, `null`. Mover la cuota al final la renumera.
2. **Pendientes:** una variable de la cartera sin columna igual tiene su número por aparición, igual que una guardada.
3. **El tope:** `contarMacros` cuenta las distintas; la repetida cuenta una vez, `[whatsapp]` no cuenta, y dos píldoras pendientes con la misma variable y funciones cuentan una.
4. **Reuso:** `columnaQueReusa` exige la misma variable, las mismas funciones en el mismo orden y los mismos parámetros; con dos idénticas, la de menor `macro`; una macro no reusable nunca se reusa.
5. **Avisos al insertar:** con columna igual, `aviso.reusa` con `n = columna` (la cuota: 4); sin columna igual, `aviso.nueva`; la misma expresión dos veces, `aviso.repetida`. El «Enlace de WhatsApp» o una macro no reusable no dan aviso.
6. **Cambiar funciones:** en una píldora de la columna 3, el aviso de la expresión nueva más `aviso.anterior` con `n = 3`. **Quitar** la última píldora de una columna guardada da `aviso.quitada` con su `columna`. Quitar una pendiente no da aviso.
7. **La sexta:** el cambio que deja 6 macros distintas da `aviso.sexta` con `n = 6`, en lugar del aviso de §17.4.
8. **Abrir un mensaje de antes de la fase B:** `expresionConColumnas` convierte cada `[$MACROn$]` reusable en la píldora de su variable con sus funciones; la no reusable y la inexistente quedan `macroN`, y `[whatsapp]` y el texto quedan iguales. Abrir no da aviso ni escribe nada.
9. **El aviso coincide con el resumen** (§17.1): en los casos de B11 (reusa, nueva, repetida y tras cambiar una función), lo que dice `avisosDelCambio` (reusa o nueva, y su `columna`) es lo que la API falsa —que implementa la regla de B11— devuelve en `reusadas` y `nuevas` para la misma expresión.

**Guardar y el diálogo (pantalla)**

10. **Sin pendientes,** «Guardar» guarda sin diálogo y sin pedir el resumen, como hoy.
11. **Con pendientes,** «Guardar» queda con `aria-busy` e inactivo mientras pide el resumen, y abre el diálogo con: el título; `guardado.mensaje` (o `mensajePrimera` si es nuevo); `guardado.definicion` (o `definicionUna`) con una lista anidada de `guardado.columna` por cada columna nueva, con su `columna`; `guardado.reusadas` (o `reusadaUna`) solo si reusa; `guardado.nota`; y los botones «Guardar» y «Seguir editando». El foco va a «Guardar».
12. **Escape** o «Seguir editando» cierran el diálogo sin llamar al guardado. **Descartar cambios** deja la definición y el mensaje como estaban: no se llamó a nada que escriba.
13. **Confirmar** manda `definicion_id`, `version_base` y las `etiquetas` (el nombre accesible de cada píldora nueva, sin comillas), cierra el diálogo y anuncia `guardado.listo` en `role="status"`. **El foco** va al `select` de textos del panel (§17.6, respuesta de diseño tras el hallazgo del audit en la fase 1: el «Guardar» queda inactivo).
14. **Errores del mensaje en el resumen** (400 `texto_guardado_invalido`, incluido `demasiadas_macros`): no se abre el diálogo; van al resumen de errores del editor, con el foco en él.
15. **409 `definicion_desactualizada`:** la página pide el resumen de nuevo y lo muestra en el mismo diálogo, con un `.notice--warning` arriba, con `tabindex="-1"` y el foco, y el texto de `codigo.definicion_desactualizada` con el nombre y la versión. **No guarda solo:** no hay un segundo guardado hasta que el usuario confirma otra vez. Si vuelve a dar 409, se repite.
16. **409 sin definición por defecto:** `definicion_desactualizada_sinDefinicion` en un `.notice--warning` con el foco, sin «Guardar». Al cerrar, la página vuelve a leer la configuración, se ve `sinMacros` y las píldoras de la cartera siguen en el texto. Sin definición, el contexto ya no las conoce: siguen en la expresión del editor como variables desconocidas, con su nombre técnico (p. ej. `MONTO_CUOTA`); no se reabren desde el texto guardado.
17. **`soloDefinicion`:** si el guardado responde con `definicion_guardada`, el diálogo muestra `guardado.soloDefinicion` en `role="alert"` con el motivo debajo; «Seguir editando» lo cierra y el texto sigue en el editor. La página relee la definición: esas columnas ya existen, así que **volver a guardar el mismo texto guarda sin diálogo** (no quedan pendientes) y el mensaje apunta a ellas. Si además se agrega otra variable nueva, el resumen las muestra en `guardado.reusadas` (decisión del coordinator en la vuelta 1, con la API falsa fiel a B11).
18. **`definicion_invalida`,** en el resumen o en el guardado: en el diálogo, `role="alert"`, el `ul` de problemas, «Editar en Columnas de carga» (ir y volver) y «Seguir editando», sin «Guardar». No va al resumen de errores del editor y no se escribe nada.
19. **Un error de red o del servidor** antes de escribir: el error de siempre en `role="alert"` dentro del diálogo; el mensaje sigue en el editor.
20. **Sin definición por defecto,** el buscador ofrece solo el «Enlace de WhatsApp», y arriba se ve `sinMacros` con su texto nuevo.

**La campaña y los textos**

21. Un mensaje con 6 macros da `demasiadas_macros` en el resumen de la previsualización, con «Crear» inactivo y «Editar en la configuración» en lugar de «Ir al campo». Ya no se muestra el hint de `previa.cincoMacros`.
22. `es.json` y `en.json` tienen las claves nuevas y cambiadas de arriba, y no tienen las retiradas. Los espejos del backend pasan.
23. Vitest completo en verde, incluidas las 4 de `whatsmkt-mensaje-catalogo-real.test.ts`, que ahora esperan el contexto con funciones de B11.
24. **axe** sin violaciones en claro, oscuro y 360 px: el diálogo del resumen, el diálogo con el aviso del 409, el de `soloDefinicion` y el de `definicion_invalida`.
25. **El contador de caracteres mide el texto guardado** (RF-WM-26, DU-WM-3): cada píldora cuenta como el `[$MACROn$]` que el guardado escribiría y `[whatsapp]` cuenta 26; no los valores de ejemplo (ronda 2). **Pasa al grupo B:** el contador lo arma el editor común con el largo de la vista previa del backend, y el §14 del motor no deja fijarlo. Se pide a herramientas `OpcionesEditor.medirLargo?: (expresion) => number | null` (ver «El gancho»). Con él, la página cuenta también las píldoras pendientes como el `[$MACROn$]` que tendrían.
26. **H1 (hallazgo del audit, ronda 2):** la validación que llega después de una edición sin cambiar la expresión no vacía los rechazos de un guardado: el resumen de errores de un guardado fallido sigue visible. Los rechazos se vacían solo si la expresión cambió de verdad.

### Grupo B: el dibujo en el editor, con el gancho de herramientas (ronda 2)

B-1. Cada píldora de macro lleva la insignia `macro.insignia` («M1»…) del criterio 1, `aria-hidden`, y el nombre accesible `macro.nombreAccesible` («…, macro 1»). Se renumera en vivo.
B-2. La sexta distinta lleva «M6» en color de error.
B-3. El panel de una píldora guardada reusable dice `macro.archivo` y `macro.definicion` con su `columna`; el de una pendiente, `macro.archivo` y `macro.definicionNueva`.
B-4. Una macro no reusable se ve con su etiqueta y su insignia, no «MACRO3 · etiqueta», y abre su panel sin funciones, con `macro.compuesta` y el enlace a Columnas de carga (ir y volver).
B-5. El aviso de los criterios 5 a 7 va en la línea entre las piezas y la vista previa, con `aria-live="polite"`; la sexta, como `.notice--warning` compacto. Se vacía al guardar o descartar, y al abrir un mensaje está vacía. Un parámetro se avisa al salir de su campo.
B-6. El contador `whatsmkt.mensaje.macros` junto al de caracteres; al pasar de 5, en error con el tag «Pasa el tope», anunciado solo al cruzar.
B-7. Guardar con 6: no se abre el resumen, el error va al resumen de errores del editor con el foco, e «Ir al problema» lleva a la sexta píldora.
B-8. Tras confirmar, las píldoras pendientes pasan a mostrar su panel de guardadas (`repintarPiezas`). axe en claro, oscuro y 360 px del editor con una píldora pendiente y su aviso, y del aviso de la sexta.

## Capas

- **Tipos:** `npx tsc --noEmit` y `npx astro check`.
- **Vitest completo,** con turno `vitest`: la lógica pura (núcleo) y lo que toque el DOM (jsdom).
- **Playwright** de WhatsMKT (`e2e/whatsmkt-*.spec.ts`) y de accesibilidad (`e2e/accesibilidad.spec.ts`, `e2e/whatsmkt-accesibilidad.spec.ts`), con turno `playwright`, 1 worker y `PLAYWRIGHT_PUERTO` propio.
- **Espejos i18n del backend,** con turno `pytest`: `backend/tests/test_i18n_*.py`, `test_codigos_*.py` y `test_datos_sinteticos.py`, con el intérprete del repo principal.
- **Mutación a mano:** el audit, en una copia desechable, con los sha256 de los archivos del dev antes y después.
- **Capturas:** las de §17.11 que no dependen del gancho, en la ronda `r1`.
- **No aplican:** `@postgres` y `-ConBase` (no cambia el backend), contrato (no cambia la API), migración.

## Capturas (§17.11)

En `C:/Users/ASUS 2/Documents/projects/auto_cusco/evidencias/whatsmkt/T-WM-F5/r1/`, con datos sintéticos contra la API falsa de los e2e, en claro a 1280 y en es salvo que se diga otra cosa. La fila va en el `evidencias/INDICE.md` del worktree.

**Ronda 1 (grupo A):**
1. el diálogo del resumen, en es;
2. el diálogo del resumen, en en;
3. el diálogo con el aviso del 409;
4. el diálogo del resumen a 360;
5. el diálogo del 409 sin definición por defecto, y el de `definicion_invalida` (de las respuestas de diseño).

**Ronda 2 (grupo B, con el gancho):** el editor con la cuota, el vencimiento y el titular (M1 a M3), una pendiente y su `aviso.nueva`; el panel de una pendiente; el panel de una compuesta; el aviso de la sexta con el contador en error; y a 360, el editor con dos píldoras y el aviso.

## Fuera del corte

- El editor común: el gancho lo implementa herramientas (arriba).
- T-WM-F6 (qué mensajes usan cada macro) y T-WM-B16 (macro en uso en el constructor): solo se suman sus claves.
- La versión base del mensaje: dos ediciones del mismo mensaje a la vez siguen como hoy.

## Cierre

- **Fecha:** 2026-12-15. Rama `feat-wm-b11-f5`, encima de T-WM-B11 y de los commits de diseño `d153743` y `ed1ed98`. Sin migración ni cambio de contrato.
- **Alcance:** el grupo A (criterios 1 a 24 y 26). El grupo B (B-1 a B-8, más el 25) queda pendiente del gancho del editor común: T-HI-F22, de herramientas, más `medirLargo`.
- **Qué entra:**
  - de dev_frontend_whatsmkt:
    - nuevos: `lib/whatsmkt-mensaje-macros.ts`, `scripts/whatsmkt-mensajes-guardado.ts`, `e2e/macros-falsas.ts`, `e2e/whatsmkt-guardado.spec.ts`, `tests/nucleo/whatsmkt-mensaje-macros.test.ts` y `tests/nucleo/whatsmkt-macros-falsas.test.ts`;
    - cambiados: `whatsmkt-mensajes.ts`, `configuracion.astro`, `whatsmkt.css`, `api-whatsmkt.ts`, `whatsmkt-mensaje.ts`, `whatsmkt-campana.ts` (lib y script), `campana.astro`, `es.json` y `en.json`, las APIs falsas de mensajes y de campaña, sus specs y tests, y la fila de `evidencias/INDICE.md` (r1 y r2).
  - de audit_whatsmkt:
    - `whatsmkt-mensaje-macros-aceptacion.test.ts`, `whatsmkt-guardado-i18n-aceptacion.test.ts`, `whatsmkt-guardado-aceptacion.spec.ts` y `api-falsa-whatsmkt-guardado-aceptacion.ts`, si lo conserva;
    - los ajustes de `whatsmkt-cargas-textos-aceptacion.test.ts` y `whatsmkt-macros-archivo-aceptacion.spec.ts`.
  - de coordinator_whatsmkt: este corte y sus filas en `tareas.md` y el README.
- **Vueltas:**
  - ronda 1: una vuelta al dev. Pedí que la falsa fuera fiel en `definicion_guardada` y el 409, revisar el criterio 16 y borrar el código muerto.
  - ronda 2: pedida por leader_architec. Entraron la clave `definicionInvalida`, el H1 y el contador, que pasó al grupo B.
- **Lo que halló el audit y el dev no:**
  - la contradicción del foco del criterio 13;
  - el H1: la validación tardía vaciaba el resumen de errores de un guardado;
  - M10, revisado en la ronda 2. El cierre por Escape (M10a) lo atrapa 12a, el único camino que pulsa Escape. Un cierre que guarda (M10b) lo atrapan 12a, 12b y 12c. No hizo falta reforzar nada;
  - en la ronda 2, el criterio 18: la lista de problemas de `definicion_invalida` mostraba la frase del servidor, porque `textoDeProblema` solo traduce los `plataforma_*`, y no el texto de `textoEnriquecido.codigo.*` del constructor. Se corrige en la ronda 3.
- **Verificación del dev en la ronda 2:**
  - `tsc` y `astro check` limpios;
  - Vitest 2041/2041;
  - Playwright de whatsmkt y accesibilidad 723/723;
  - espejos del backend 50/50.
- **Veredicto del audit en la ronda 2:** no aceptado, solo por el criterio 18. Pasaron Vitest (2045/2045), los espejos (50/50) y Playwright de whatsmkt y accesibilidad (722/724: las dos que fallaron son 18a y 18b), con axe en las 16 variantes. Atrapó los mutantes H1, CLAVE, FOCO, M10a y M10b, y los sha256 del dev no cambiaron.
- **Ronda 3:** el dev corrigió `mostrarInvalida`. Ahora usa `traducirPorPrefijo('textoEnriquecido.codigo', …)` con la frase del servidor como respaldo, y los `plataforma_*` siguen por `textoDeProblema`. Pasaron `tsc`, Vitest 2045/2045 y `whatsmkt-guardado*` 49/49. Las capturas de r2 de `definicion_invalida` se volvieron a tomar.
- **Veredicto final del audit (ronda 3):** pasa el grupo A (criterios 1 a 24 y 26).
  - Playwright de `whatsmkt-*` y accesibilidad: 726/726. La spec de guardado con `--repeat-each=3`: 108/108. Vitest: 2045/2045. Espejos del backend: 50/50. `tsc` limpio; `astro check`, 0 errores.
  - Sumó 18c (un código sin clave muestra la frase del servidor) y 18d (un `plataforma_*` sigue con su texto). Los tres mutantes del arreglo (todo por `textoDeProblema`, sin respaldo, `plataforma_*` por prefijo) quedan atrapados; sin 18c, el segundo sobrevivía.
  - **Criterio 9, parcial:** el aviso se cruza con un resumen escrito según la regla de B11 y con `resolverMacrosFalso`, no con la API falsa por HTTP. Se acepta: los criterios 11 y 17 cruzan el diálogo con la falsa.
- **Lo que hizo leader_architec:**
  - quitó dos símbolos sin uso que marcaba `astro check`: la importación de `traducirPorPrefijo` en `scripts/whatsmkt-campana.ts` (ya estaba antes del corte) y el ayudante `avisoBajoLaMuestra` de `whatsmkt-macros-archivo-aceptacion.spec.ts`. Después, `tsc` limpio y `astro check` con 0 errores;
  - no corrió el Playwright completo de todas las pantallas: lo cubre el CI del PR;
  - lo levantó con el túnel contra `auto_cusco_revision` para la revisión del dueño.
- **Diseño:** leader_designer aprobó r1 y r2. La r1 de `definicion_invalida` queda superada por la r2.
- **Capturas:** `evidencias/whatsmkt/T-WM-F5/r1/` (6) y `r2/` (3, `definicion_invalida`, retomadas en la ronda 3 con el texto del constructor).
- **OK del dueño:** OK 2026-12-15, tras revisarlo con el túnel junto con B11. Decidió subir B11 y el grupo A ahora, y el grupo B en otro PR con T-HI-F22.
