# Reglas de interfaz de la portada (`/`)

Reglas vinculantes de la portada. Hoy habla solo de la ingesta: el titular, el párrafo, el diagrama y la única salida van a Sábanas. Quien entra a «mandar la campaña de hoy» no encuentra por dónde seguir (PO-1). Esta regla la convierte en la entrada al trabajo del día.

Esta regla complementa [interfaz-comun.md](interfaz-comun.md) y no repite sus criterios. Lo que ya está construido y no se nombra aquí sigue como está. Sale de la propuesta T-UX-1 ([design_ui/T-UX-1-propuesta.md](design_ui/T-UX-1-propuesta.md), §5.2), contrastada con `frontend/src/pages/index.astro`.

Responsable: leader_designer. Lo implementa dev_frontend_herramientas, por medio de coordinator_herramientas, en la entrega de pulido (corte P-9 de la propuesta, §8).

**Si Reportes trae un tablero,** puede que la portada pase a ser ese tablero (§5.2 de la propuesta). Se decide al escribir la regla de Reportes. Hasta entonces vale esta.

## 0. Estructura

1. **Encabezado** (`hero`, como hoy, sin `page__head`: es la portada):
   - la insignia de estado (`data-latest`), como hoy: cuántas fechas no tienen vigente, o si todas la tienen;
   - el `h1` y la línea de qué se hace en la aplicación (`welcome.headline` y `welcome.subcopy`, que cambian en §3), sin la explicación del versionado.
2. **«Hoy»** (§1): el último corte y la acción «Subir sábana».
3. **«Los pasos del día»** (§2): una lista de tarjetas con enlace, en el orden del trabajo.
4. **Cifras** (PO-2): «Último corte» y «Fechas sin vigente». «Versiones registradas» y «Fechas con vigente» se van. La primera no dice nada del día, y la segunda es el complemento de «Fechas sin vigente».
5. **«Cómo se versiona una sábana»:** el diagrama de hoy, más chico y al final, como explicación secundaria.
   - Va dentro de un `<details>` cerrado, con ese texto en el resumen (`welcome.diagram.title`, que cambia).
   - Su texto de respaldo en el marcado coincide con `es.json` (PO-3): hoy `welcome.diagram.n5.note` dice «métricas» en el marcado y «métricas e historial» en `es.json`.

**Qué cambia frente a hoy:**
- el titular y su línea;
- el bloque «Hoy»;
- los pasos del día;
- las cifras;
- el diagrama, plegado al final.

El botón «Abrir la consola de cargas» se va: su lugar lo toman «Subir sábana» en «Hoy» y la tarjeta de Sábanas.

## 1. «Hoy»

Un `section` con `h2` «Hoy» (`welcome.hoy.title`). Usa dos datos de la API, sin nada nuevo en el backend:
- las versiones, que la página ya pide (`listarVersiones`);
- **si hoy es un día gestionable**, con un solo pedido al calendario que ya existe.

**Cómo se sabe si hoy es gestionable.** La API no tiene una consulta «¿hoy es gestionable?». Tiene `GET /calendario/siguiente-dia-gestionable?desde=`, que da el primer día gestionable posterior a `desde` (`siguienteDiaGestionable` de `lib/api-calendario.ts`). Entonces:
1. **hoy** es la fecha de hoy en `America/Lima` (`ZONA_HORARIA`), como fecha ISO; **ayer** es hoy menos un día de calendario;
2. se pide `siguienteDiaGestionable(ayer)`;
3. si la respuesta es hoy, hoy es gestionable y se espera su sábana. Si es otra fecha, hoy es domingo, feriado o día no laborable, y no se espera nada.

**La sábana de un día trae como fecha de corte ese mismo día** (`versionado-sabanas.md` §4.1, confirmado por el dueño el 2026-12-16). Por eso, en un día gestionable sin ninguna versión con la fecha de hoy, falta la sábana de hoy.

Los estados, en orden de prioridad (vale el primero que se cumpla):

| Estado | Qué dice | Acción |
|---|---|---|
| Cargando | La línea con `.skeleton`, como las cifras de hoy | «Subir sábana», activa |
| Sin conexión | «No se pudo consultar la API. Los pasos de abajo siguen disponibles.» (`welcome.hoy.sinConexion`), en `notice--danger` | Ninguna |
| Sin cortes | «Todavía no se subió ninguna sábana.» (`welcome.hoy.sinCortes`), neutro (`interfaz-comun.md` §3.4) | «Subir sábana» |
| **Falta la de hoy:** hoy es gestionable y ninguna versión tiene la fecha de hoy | «Falta la sábana de hoy, {hoy}. El último corte vigente es el {fecha}.» (`welcome.hoy.falta`), en `notice--warning` | «Subir sábana» (`.btn--primary`) |
| **La de hoy sin vigente:** hay versiones con la fecha de hoy y ninguna vigente | «La sábana de hoy está subida, pero todavía no tiene una versión vigente.» (`welcome.hoy.hoySinVigente`), en `notice--warning` | «Ir a Sábanas» |
| Con cortes, ninguno vigente | «Hay sábanas subidas, pero ninguna fecha tiene una versión vigente.» (`welcome.hoy.sinVigente`), en `notice--warning` | «Ir a Sábanas» |
| Con un corte vigente | «Último corte vigente: {fecha}» (`welcome.hoy.ultimo`), con la fecha en el formato de la aplicación. Si es el de hoy, sin aviso | «Subir sábana» (`.btn--primary`) |

- **Si falla el pedido al calendario** y las versiones sí llegaron, «Hoy» no afirma que falte nada. Sigue con los estados que no lo necesitan, desde «La de hoy sin vigente».
- **Falta la de hoy, sin ningún corte vigente:** el texto omite la segunda frase y dice solo «Falta la sábana de hoy, {hoy}.» (`welcome.hoy.faltaSinUltimo`).
- **Una fecha con varias partes** (V-11) cuenta como subida en cuanto tiene una versión de cualquier parte. Que falte una parte no se avisa aquí: lo dice Sábanas.
- **«Subir sábana»** lleva a `/cargas`. No abre el diálogo de subida: Sábanas decide.

## 2. «Los pasos del día»

Un `section` con `h2` «Los pasos del día» (`welcome.pasos.title`) y una `ol` de tarjetas. Cada tarjeta lleva:
- su nombre como enlace, con el mismo texto que la barra (`nav.*`);
- una línea de qué se hace ahí.

| # | Tarjeta | Enlace | Línea |
|---|---|---|---|
| 1 | Sábanas (`nav.cargas`) | `/cargas` | `welcome.paso.sabanas` |
| 2 | Cartera (`nav.cartera`) | `/cartera` | `welcome.paso.cartera` |
| 3 | Generar carga (`nav.generarCarga`) | `/generar-carga` | `welcome.paso.generar` |
| 4 | Canales (`nav.seccion.canales`) | uno por canal: «MOWA MES» → `/mowa-mes/campana` y «WhatsMKT» → `/whatsmkt/campana` | `welcome.paso.canales` |

- **El paso 4 tiene un enlace por canal,** con el nombre del canal (`nav.mowaMes`, `nav.whatsmkt`). Konnexia se suma cuando exista su pantalla, como en la barra (`interfaz-comun.md` §1.5): nunca un enlace a una ruta vacía.
- **Toda la tarjeta no es un enlace:** el enlace es el nombre. Así la tarjeta de canales puede llevar dos sin anidarlos.
- **El número** del paso se ve, con el número de la `ol`. Las tarjetas no llevan icono.
- **Desde 64rem,** las cuatro tarjetas van en una fila. **Entre 48 y 64rem,** en dos por fila. **Debajo de 48rem,** una debajo de la otra.
- **Siempre se ven,** también sin conexión. No dependen de la API.

## 3. Textos (es / en)

| Clave | es | en | |
|---|---|---|---|
| `welcome.headline` | El trabajo de cobranza del día, en orden. | The day's collections work, in order. | cambia; deja de llevar `<br />` y pasa de `data-i18n-html` a `data-i18n` |
| `welcome.subcopy` | Sube la sábana, arma la selección y saca las cargas y las campañas de cada canal. Cada paso tiene su pantalla. | Upload the sheet, build the selection and produce the loads and campaigns for each channel. Each step has its own screen. | cambia |
| `welcome.hoy.title` | Hoy | Today | nueva |
| `welcome.hoy.ultimo` | Último corte vigente: {fecha} | Latest current cut-off: {fecha} | nueva |
| `welcome.hoy.falta` | Falta la sábana de hoy, {hoy}. El último corte vigente es el {fecha}. | Today's sheet, {hoy}, is missing. The latest current cut-off is {fecha}. | nueva |
| `welcome.hoy.faltaSinUltimo` | Falta la sábana de hoy, {hoy}. | Today's sheet, {hoy}, is missing. | nueva |
| `welcome.hoy.hoySinVigente` | La sábana de hoy está subida, pero todavía no tiene una versión vigente. | Today's sheet is uploaded, but it has no current version yet. | nueva |
| `welcome.hoy.sinVigente` | Hay sábanas subidas, pero ninguna fecha tiene una versión vigente. | Sheets have been uploaded, but no date has a current version. | nueva |
| `welcome.hoy.sinCortes` | Todavía no se subió ninguna sábana. | No sheet has been uploaded yet. | nueva |
| `welcome.hoy.sinConexion` | No se pudo consultar la API. Los pasos de abajo siguen disponibles. | The API could not be reached. The steps below are still available. | nueva |
| `welcome.hoy.subir` | Subir sábana | Upload sheet | nueva |
| `welcome.pasos.title` | Los pasos del día | The day's steps | nueva |
| `welcome.paso.sabanas` | Sube la sábana del día y elige la versión que vale. | Upload the day's sheet and choose the version that counts. | nueva |
| `welcome.paso.cartera` | Arma la selección del día y guárdala. | Build the day's selection and save it. | nueva |
| `welcome.paso.generar` | Saca el archivo para una plataforma con una selección guardada. | Produce the file for a platform from a saved selection. | nueva |
| `welcome.paso.canales` | Crea la campaña de cada canal y sigue cómo va. | Create each channel's campaign and follow how it goes. | nueva |
| `welcome.stat.ultima` | Último corte | Latest cut-off | cambia |
| `welcome.stat.sinVigente` | Fechas sin vigente | Dates with no current version | nueva |
| `welcome.diagram.title` | Cómo se versiona una sábana | How a sheet is versioned | cambia |

- **Se dejan de usar:** `welcome.cta`, `welcome.stat.fechas` y `welcome.stat.versiones`. `welcome.cta` ya había cambiado por D-1 (`cargas-interfaz.md` §0). Con esta regla se va.
- **«Ir a Sábanas»** del estado sin vigente usa `cartera.aviso.irCargas`, que ya dice eso por D-1.
- Los cambios de es y en corren los espejos i18n del backend.

## 4. A 360 px y accesibilidad

- **A 360:** «Hoy», las tarjetas y las cifras van en una columna. «Subir sábana» queda a su ancho natural, alineado al inicio. El `<details>` del diagrama, cerrado, ocupa una línea.
- **El diagrama** sigue con su `figcaption` y sus textos. Al abrir el `<details>`, el SVG escala al ancho sin desplazarse de lado.
- **Los `h2`** «Hoy» y «Los pasos del día» van bajo el `h1`, sin saltar niveles. Cada tarjeta lleva un `h3`, que es su enlace.
- **La insignia** sigue sin ser una región viva: se pinta al cargar y no cambia.
- **Los estados de «Hoy»** se pintan al cargar. No se anuncian: no cambian mientras se está en la página.

## 5. Pruebas mínimas

- **Con un corte vigente,** «Hoy» dice «Último corte vigente:» con la fecha formateada, y «Subir sábana» lleva a `/cargas`.
- **Sin cortes,** «Hoy» dice «Todavía no se subió ninguna sábana.» sin rojo.
- **Con cortes y ninguno vigente,** el aviso es `notice--warning` y la acción es «Ir a Sábanas».
- **Un día gestionable sin versión con la fecha de hoy** (el calendario falso responde hoy al pedir el siguiente después de ayer): «Falta la sábana de hoy», en `notice--warning`, con «Subir sábana».
- **Un domingo o un feriado** (el calendario responde otra fecha): no hay aviso de falta, y se ve «Último corte vigente».
- **Hoy con versiones y ninguna vigente:** «La sábana de hoy está subida, pero todavía no tiene una versión vigente», con «Ir a Sábanas».
- **El pedido al calendario** sale una sola vez, con `desde` igual a ayer en `America/Lima`. Si falla, no hay aviso de falta y el resto de «Hoy» se ve igual.
- **Sin conexión,** «Hoy» muestra su aviso, las cifras dicen «—», y las cuatro tarjetas siguen con sus enlaces.
- **Las tarjetas** están en el orden Sábanas, Cartera, Generar carga y Canales, con los mismos nombres que la barra. La de canales lleva un enlace por canal que existe.
- **Las cifras** son dos: «Último corte» y «Fechas sin vigente».
- **El diagrama** está al final, en un `<details>` cerrado, y su texto de respaldo coincide con `es.json`.
- **No queda** «consola de cargas» en la portada, en es ni en en.
- **axe** en claro y oscuro, a 360 y a 1280: con datos, sin cortes y sin conexión.
- **Capturas para leader_designer,** en la ronda de la entrega: con datos, con «Falta la sábana de hoy», sin cortes y sin conexión, en claro y oscuro, a 1280 y a 360, en es y en. Los datos son sintéticos.

## 6. Abierto

- **«Fechas sin vigente»** se cuenta sobre las últimas 200 versiones, que es lo que pide hoy la página (`listarVersiones({ limite: 200 })`). Con más de 200 versiones puede quedarse corto. Si hace falta el total exacto, se pide un conteo a la API. Lo resuelve leader_architec en el corte P-9.
- **Qué campañas salieron hoy** (PO-2) no entra: necesita consultar todos los canales. Se decide con Reportes.
