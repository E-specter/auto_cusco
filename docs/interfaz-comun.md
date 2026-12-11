# Reglas comunes de interfaz

Reglas vinculantes de lo que comparten todas las pantallas: la cabecera con su barra de navegación y los criterios a 360 px que valen en cualquier módulo. Las de cada pantalla están en su propio `docs/*-interfaz.md`; esta las complementa y no las repite.

Responsable: leader_designer. Lo implementa dev_frontend_herramientas, por medio de coordinator_herramientas (`.claude/skills/operacion-multiagente/SKILL.md`, §1). El primer corte que las aplica es T-HI-F17.

---

## 1. La barra de navegación

### 1.1 Lo que no cambia

- **La estructura** es la de `frontend/src/lib/navegacion.ts`: el flujo diario (Cargas · Cartera · Generar carga), los canales con sus desplegables (MOWA MES ▾, WhatsMKT ▾) y Herramientas (Columnas de carga · Supervisores · Calendario laboral).
- **Las secciones no muestran su nombre.** Las agrupa el divisor y las nombra el `aria-label` de cada lista. Por eso ningún texto manda al usuario «a Herramientas».
- **Los desplegables** siguen el patrón de divulgación: un `<button>` con `aria-expanded` y una lista de enlaces. Escape lo cierra y devuelve el foco al botón; un clic fuera también lo cierra.
- **A 48rem o más, todo queda como hoy:** las secciones en línea, separadas por «|», las entradas por «·», y el desplegable flotando bajo su botón.
- **A 48rem o más la cabecera sigue fija, y nada queda debajo de ella** (WCAG 2.4.11, foco no tapado). La página reserva arriba el alto real de la cabecera más `var(--space-3)` con `scroll-padding-block-start` en `html`, así el foco por teclado, `scrollIntoView` y los anclajes dejan el destino a la vista y no bajo la cabecera. El alto se mide, no se fija a mano, porque la cabecera puede pasar a dos renglones según el ancho y el idioma: un `ResizeObserver` sobre `.chrome` escribe `--chrome-alto` en `html`. Debajo de 48rem no hace falta, porque la cabecera ya no es fija (§1.2), y `--chrome-alto` vale 0 (revisión de T-NUC-F5, 2026-12-11).

### 1.2 Debajo de 48rem

Hoy la barra se parte mal: el «|» queda solo, una fila empieza con «·» y el desplegable abierto tapa enlaces. Debajo de 48rem cambia así:

- **Cada sección ocupa su propia fila** (`flex-basis: 100%`), en el mismo orden.
- **Sin divisores ni puntos.** Se ocultan «|» y «·», que ya son `aria-hidden`. Las entradas de una fila se separan por el espacio (`gap: var(--space-1) var(--space-3)`) y se parten en renglones si no caben, sin ningún signo al inicio de un renglón.
- **El desplegable se abre en el flujo, no flotando.** El panel pasa de `position: absolute` a estar en el flujo, bajo su fila y a todo el ancho, y empuja hacia abajo lo que sigue. Así nunca tapa un enlace. Al cerrarse, la barra vuelve a su alto.
- **Cada enlace y cada botón miden al menos 44 px de alto** (`min-block-size: 2.75rem`), para el dedo.
- **La cabecera deja de ser fija** (`position: static` en `.chrome`). Con las secciones en filas ocupa unos 200 px, y fija se come un tercio de la pantalla del teléfono en cada página. A 48rem o más sigue fija, como hoy.

### 1.3 Textos

No hay textos nuevos.

### 1.4 Pruebas mínimas

- **A 360 px, en es y en:**
  - nada desborda en horizontal;
  - ninguna fila empieza con «|» o «·» visibles;
  - cada sección está en su fila;
  - cada enlace y botón de la barra mide al menos 44 px de alto.
- **Con el desplegable de WhatsMKT abierto a 360:** ningún enlace de la barra queda tapado (sus cajas no se cruzan con las del panel); Escape lo cierra y el foco vuelve al botón.
- **A 1280:** la barra queda igual que hoy, con divisores y puntos.
- **Foco no tapado, a 768 y 1280, en es y en:** se tabula por una pantalla larga (Cartera) de abajo hacia arriba con Mayús+Tab, y para cada elemento enfocado su caja no se cruza con la de `.chrome`. También el título de un panel llevado a la vista con `scrollIntoView` queda bajo la cabecera, no tapado (`elementFromPoint` en su centro devuelve el título y no `.chrome`). A 360 se comprueba que `.chrome` no es fija: después de desplazar la página, su caja queda fuera de la pantalla.
- **axe** en claro y oscuro, a 360 y a 1280, con el desplegable cerrado y abierto.
- **Capturas para leader_designer:** la cabecera a 360, en claro y oscuro, en es y en, con el desplegable cerrado y con el de WhatsMKT abierto; y una a 1280, para comprobar que no cambió.

## 2. Criterios comunes a 360 px

Valen en todas las pantallas. Una regla de pantalla puede pedir algo más, nunca menos.

### 2.1 Acciones de una fila

- **Los botones de acción de una fila** (subir, bajar, quitar, copiar, editar) mantienen su tamaño a 360: no se encogen ni se vuelven diminutos. Si no caben junto al contenido, pasan a una fila propia bajo él, alineados al inicio, en el orden de siempre.
- **En Supervisores** (procedencias, T-HI-F17), queda así:
  - el número de orden y el campo en una fila;
  - debajo, «Subir», «Bajar» y «Quitar», en ese orden, del mismo alto (2.75rem) y alineados con el campo.
  Hoy las flechas son grandes y centradas, y «Quitar» queda chico, a un lado.

### 2.2 Los placeholders no llevan información

- **Un `placeholder` no lleva una instrucción ni un dato que haga falta leer.** Se corta a 360, desaparece al escribir y no siempre lo anuncia el lector de pantalla. Lo que dice va en un `.field__hint` bajo el campo, unido por `aria-describedby`.
- **En la configuración de MOWA MES** (nombre de la versión del speech, T-HI-F17), «Vacío: se llamará Speech N» (`mowaMes.speech.nombre.automatico`) deja de ser `placeholder` y pasa a hint, con el mismo texto. Solo se muestra cuando la versión es nueva, como hoy.

### 2.3 Lo que ya rige y se repite aquí para tenerlo junto

- Las tablas se apilan (`.table--apilable`), y ninguna página se desplaza de lado.
- Un `.segmented` que no cabe se desplaza de lado dentro de su caja, sin partir sus etiquetas, con el elegido a la vista.
- Ningún renglón de un texto o de una línea del editor queda con un solo signo de puntuación.
