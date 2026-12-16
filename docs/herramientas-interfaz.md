# Reglas de interfaz de Herramientas: Supervisores, Calendario laboral y Datos de contacto

Reglas vinculantes de tres pantallas de Herramientas que no tenían regla propia: Supervisores (`/supervisores`), Calendario laboral (`/calendario`) y Datos de contacto (`/contacto`, nueva por D-2). Columnas de carga sigue en [motor-texto-enriquecido-interfaz.md](motor-texto-enriquecido-interfaz.md).

Esta regla complementa [interfaz-comun.md](interfaz-comun.md) y no repite sus criterios. Lo que ya está construido y no se nombra aquí sigue como está. Sale de la propuesta T-UX-1 ([design_ui/T-UX-1-propuesta.md](design_ui/T-UX-1-propuesta.md), §5.7 y §5.8), contrastada con el código de `frontend/src/pages/supervisores.astro` y `calendario.astro`.

Responsable: leader_designer. Lo implementa dev_frontend_herramientas, por medio de coordinator_herramientas. Se aplica en la entrega de pulido.

---

## 1. Supervisores (`/supervisores`)

Sirve para mantener la lista de supervisores que toda campaña toma por defecto, en todos los canales (RF-38): sus procedencias en orden y, de cada supervisor, su número de contacto y su procedencia. El documento de cada supervisor lo asigna el sistema al guardar.

### 1.0 Estructura

En este orden:

1. **Encabezado de página** (`interfaz-comun.md` §3.1):
   - `h1` «Supervisores» (`nav.supervisores`);
   - la introducción `supervisores.intro`, con el texto nuevo de §1.4, que dice también que sin un supervisor no se crea ninguna campaña.
2. **`AvisoVolver`** (§3.8), solo si se llegó desde un canal con `volver`, como hoy.
3. **Sin conexión** (§3.9), en lugar de todo lo que sigue.
4. **El panel de la lista,** sin `panel__head`:
   - se quita el `h2` «Supervisores por defecto» (SU-4): la introducción ya dice «por defecto»;
   - la `section` toma su nombre del `h1`, con `aria-labelledby`.

   Dentro del panel, en orden:
   1. **Estado vacío.** Solo si la lista guardada no tiene supervisores: `notice--info` (§3.4) con `supervisores.vacio`. Hoy es `notice--warning`, que a la vista se lee como error.
   2. **Fieldset «Procedencias, en orden»** (`supervisores.procedencias`):
      - su hint, con el texto nuevo;
      - la lista ordenada, con un campo por procedencia y sus acciones de fila (`interfaz-comun.md` §2.1);
      - «Agregar procedencia».
   3. **Fieldset «Supervisores»** (`supervisores.lista`):
      - el hint nuevo `supervisores.documento.hint`, bajo la leyenda;
      - la tabla «# · Número de contacto · Procedencia · Documento · Acciones»;
      - «Agregar supervisor».
   4. **El error de validación,** `field__error` con `role="alert"`, como hoy.
   5. **El pie de guardado** (§3.2):
      - «Guardar supervisores»;
      - «Descartar cambios», con la clave común de §3.10 en lugar de `mowaMes.descartar`;
      - el estado.

      Se fija al pie de la pantalla solo mientras hay cambios sin guardar.
5. **Los diálogos,** sin cambios: descartar al volver a un canal con cambios, y el error genérico.

### 1.1 Estados

| Estado | Qué se ve |
|---|---|
| Cargando | El contenido oculto, como hoy |
| Sin conexión | §3.9 |
| Sin supervisores guardados | El `notice--info` de §1.0.4.1, con los dos fieldsets. «Agregar supervisor» lleva el foco al primer campo de la fila nueva. |
| Con la lista guardada y sin cambios | Sin aviso. El documento de cada fila es el guardado, y el pie queda en su lugar. |
| Con cambios sin guardar | El pie fijo. La columna Documento dice «Se asigna al guardar» (`supervisores.documento.pendiente`) en lugar de «—». Se quita el hint suelto `supervisores.documentosPendientes`, porque la celda ya lo dice. |
| Guardando | El botón con su spinner, como hoy, y `aria-busy` |
| Error de validación | La lista de problemas en el `field__error`, con las claves `supervisores.problema.*` de hoy. El foco va al campo del primer problema. |
| Error de la API | El diálogo de error genérico, con `mensajeDeError`, como hoy |

### 1.2 Campos

- **Procedencia:** texto, de 80 caracteres como máximo, obligatorio y sin repetirse en la lista. Su nombre accesible es «Procedencia {n}».
- **Número de contacto:**
  - texto con `inputmode="numeric"`, de 20 caracteres como máximo, como hoy;
  - su nombre accesible cambia a `supervisores.numero`, con el texto nuevo de §1.4.
- **Procedencia del supervisor:** un `select` con las procedencias de la lista, como hoy.
- **Documento:** de solo lectura, en `mono`.

### 1.3 Acciones de fila

Siguen `interfaz-comun.md` §2.1, en el orden subir, bajar y quitar. «Quitar» usa la clave común de §3.10 en lugar de `mowaMes.quitar`, y su nombre accesible sigue siendo `supervisores.quitar`.

### 1.4 Textos (es / en)

| Clave | es | en | |
|---|---|---|---|
| `supervisores.intro` | Van por defecto en todas las campañas, de todos los canales. Sin al menos un supervisor no se puede crear ninguna campaña. | They go by default in every campaign, in every channel. No campaign can be created without at least one supervisor. | cambia |
| `supervisores.vacio` | Todavía no hay supervisores. Agrega al menos uno para poder crear campañas. | There are no supervisors yet. Add at least one to be able to create campaigns. | cambia |
| `supervisores.procedencias.hint` | El orden decide la numeración de los documentos: primero los de la primera procedencia, luego los de la siguiente. | The order sets how documents are numbered: first those of the first origin, then those of the next. | cambia |
| `supervisores.col.numero` | Número de contacto | Contact number | cambia |
| `supervisores.numero` | Número de contacto del supervisor {n} | Contact number of supervisor {n} | cambia |
| `supervisores.documento.hint` | El documento lo asigna el sistema al guardar, en el orden de las procedencias. | The system assigns the document on save, following the order of the origins. | nueva |
| `supervisores.documento.pendiente` | Se asigna al guardar | Assigned on save | nueva |

Dejan de usarse `supervisores.title` y `supervisores.documentosPendientes`. Se borran de es y en en el mismo corte, y corren los espejos i18n del backend.

### 1.5 A 360 px

- **La tabla se apila** (`.table--apilable`), como hoy. Cada celda lleva su etiqueta, y la de Documento dice «Documento».
- **Las acciones de fila** siguen `interfaz-comun.md` §2.1.
- **El pie fijo** sigue §3.2: «Guardar supervisores» y «Descartar cambios» van en su fila, sin encogerse.

### 1.6 Accesibilidad

- **Los dos grupos** son `fieldset` con `legend`.
- **El hint de Documento** se une a la tabla con `aria-describedby`.
- **El estado** va en `role="status"` y el error en `role="alert"`, como hoy.
- **Al quitar una fila,** el foco va a la fila siguiente, o a «Agregar supervisor» si era la última, nunca a `body`. No se comprobó si la lista ya lo hace; si no, se ajusta en el corte.

### 1.7 Pruebas mínimas

- **Sin supervisores guardados:**
  - el aviso es `notice--info` y no `notice--warning`;
  - con uno guardado, el aviso no está.
- **Con cambios sin guardar:**
  - Documento dice «Se asigna al guardar» en todas las filas;
  - el pie queda fijo al desplazarse, a 1280 y a 360;
  - al guardar, aparecen los documentos y el pie vuelve a su lugar.
- **Textos:** la cabecera dice «Número de contacto», y no queda ningún `h2` «Supervisores por defecto».
- **Claves comunes:** «Descartar cambios» y «Quitar» ya no usan claves `mowaMes.*` (por `grep` en el markup y el script).
- **A 360:** nada desborda, y las acciones de fila cumplen §2.1.
- **axe** en claro y oscuro, a 360 y a 1280, vacía y con cambios.
- **Capturas para leader_designer,** en la ronda de la entrega:
  - vacía, y con dos supervisores y cambios sin guardar;
  - en claro y oscuro, a 1280 y a 360, en es y en.

---

## 2. Calendario laboral (`/calendario`)

Sirve para ver qué días no son gestionables en un año y registrar las excepciones: los días decretados no laborables y los feriados de ley que ese año no se aplican (RF-MM-08 y RF-70). Cada cambio se guarda al confirmarlo, sin un «Guardar» aparte.

### 2.0 Estructura

En este orden:

1. **Encabezado de página** (§3.1):
   - `h1` «Calendario laboral» (`nav.calendario`);
   - la introducción `calendario.intro`, con el texto nuevo de §2.4, que suma que cada cambio se guarda al confirmarlo (CL-3).
2. **`AvisoVolver`** (§3.8) y **sin conexión** (§3.9), como hoy.
3. **Panel «Feriados y días no laborables»** (`calendario.title`). Su `panel__head` lleva:
   1. el título;
   2. el año, como hoy: ‹ 2026 ›, con `output` en `aria-live="polite"`;
   3. **«Volver a {año}»,** nuevo y como botón terciario (`btn--quiet btn--sm`). Solo se muestra si el año elegido no es el actual (CL-4);
   4. **«Agregar día no laborable»** (`btn--primary btn--sm`, icono `calendar-plus`). Se mueve aquí desde el pie del panel (CL-1).
4. **El cuerpo del panel:**
   1. **El siguiente día gestionable,** como `notice--info` corto: `calendario.siguiente`, con el mismo texto de hoy. Se calcula desde hoy, así que se muestra con cualquier año elegido;
   2. **la tabla** «Fecha · Día · Descripción · Origen · Acción», o el estado vacío `calendario.vacio`.

   El pie del panel desaparece.
5. **Los diálogos,** sin cambios: agregar un día o retirar un feriado, y el error genérico.

### 2.1 Las acciones de cada fila

| Origen | Acción | Estilo | Confirmación |
|---|---|---|---|
| Feriado de ley | «Retirar este año» | **terciario** (`btn--quiet btn--sm`); hoy lleva borde (CL-2) | El diálogo de retirar, con su motivo, como hoy |
| Retirado este año | «Restaurar» | `btn--sm` | Ninguna, como hoy |
| Agregado | «Quitar» | `btn--sm btn--danger`, como hoy | Ninguna, como hoy: se vuelve a agregar si hace falta |

Los nombres accesibles siguen siendo los `calendario.accion.*.aria`, que nombran la fecha.

### 2.2 Estados

| Estado | Qué se ve |
|---|---|
| Cargando o sin conexión | Como hoy |
| Año sin días registrados | `calendario.vacio`. «Agregar día no laborable» sigue en la cabecera. |
| Al cambiar de año | La tabla cambia, el `output` anuncia el año y «Volver a {año}» aparece o desaparece |
| En el diálogo | `calendario.error.fecha` y `calendario.error.descripcion` en el `field__error`. El 409 muestra `calendario.error.repetida`. Lo demás usa `mensajeDeError`. Todo como hoy. |
| Después de confirmar | El diálogo se cierra, la tabla se actualiza y el foco vuelve a quien abrió el diálogo, que es «Agregar día no laborable» o el «Retirar este año» de su fila |

### 2.3 Campos del diálogo

Sin cambios:
- Fecha, con `type="date"`, obligatoria;
- Descripción o Motivo, de 200 caracteres como máximo, obligatorio.

### 2.4 Textos (es / en)

| Clave | es | en | |
|---|---|---|---|
| `calendario.intro` | Días gestionables: de lunes a sábado, sin feriados. Los feriados de ley se calculan solos; aquí registras los días no laborables decretados y los feriados que un año no aplican. Cada cambio se guarda al confirmarlo. | Working days run Monday to Saturday, without holidays. Statutory holidays are computed automatically; here you record decreed non-working days and holidays that do not apply in a given year. Each change is saved when you confirm it. | cambia |
| `calendario.anioActual` | Volver a {anio} | Back to {anio} | nueva |

### 2.5 A 360 px

La cabecera del panel se parte en tres filas, en este orden:
1. el título;
2. el año, con «Volver a {año}» al lado si se muestra;
3. «Agregar día no laborable», alineado al inicio y a su ancho natural, sin encogerse.

La tabla se apila (`.table--apilable`), como hoy, y la acción de cada fila queda a su ancho natural.

### 2.6 Accesibilidad

- **Los chevrones del año** conservan su `aria-label` y su `title`.
- **«Volver a {año}»** lleva el año en su texto visible.
- **Al ocultarse «Volver a {año}»** con el foco puesto en él, el foco pasa al `output` del año (con `tabindex="-1"`), nunca a `body`.
- **El aviso del siguiente día** no es una región viva: no cambia mientras se está en la pantalla.

### 2.7 Pruebas mínimas

- **«Agregar día no laborable»:** está en la cabecera del panel y no al pie, a 1280 y a 360. A 360 su caja queda dentro de la primera pantalla después de desplazar hasta el panel.
- **«Retirar este año»** es terciario: sin borde visible, en claro y oscuro.
- **«Volver a {año}»:**
  - no está en el año actual;
  - aparece al pasar a otro año;
  - al pulsarlo, vuelve al año actual, desaparece y el foco queda en el año.
- **Agregar un día:** cerrar el diálogo devuelve el foco a «Agregar día no laborable».
- **La introducción** dice que cada cambio se guarda al confirmarlo.
- **axe** en claro y oscuro, a 360 y a 1280.
- **Capturas para leader_designer,** en la ronda de la entrega: el año actual y otro año, en claro y oscuro, a 1280 y a 360, en es y en.

---

## 3. Datos de contacto (`/contacto`)

**D-2, decisión del dueño del 2026-12-16:** hay un solo WhatsApp de contacto para todos los canales, aquí en Herramientas, y cada campaña puede usar otro. Reemplaza al «WhatsApp de contacto» de la configuración de MOWA MES (`mowaMes.plataforma.whatsapp`) y al de la configuración de WhatsMKT (`whatsmkt.configuracion.whatsapp`). Los dos paneles se van de sus configuraciones (`mowa-mes-interfaz.md` §0.3 y `whatsmkt-interfaz.md` §0.3).

**Por qué una pantalla propia:** es un dato de todos los canales, como los supervisores y el calendario. Konnexia lo va a usar también. Una pantalla «Datos de contacto» deja lugar para otros datos de contacto con el cliente que vengan, como un correo o un número de devolución de llamada, sin cambiar la barra. Va en el desplegable Herramientas, al final: Columnas de carga · Supervisores · Calendario laboral · Datos de contacto (`interfaz-comun.md` §1.5).

**Necesita backend.** Hoy cada configuración guarda su `whatsapp_contacto` en su propio repositorio. El corte lo define leader_architec. Hay una pregunta abierta para él y el dueño: **si al migrar los dos valores de hoy son distintos, cuál queda**. La interfaz no lo resuelve sola, ni muestra dos números.

### 3.0 Estructura

1. **Encabezado de página** (`interfaz-comun.md` §3.1): `h1` «Datos de contacto» (`contacto.title`) y la intro `contacto.intro`.
2. **Sin conexión** (§3.9), en lugar de lo que sigue.
3. **Panel «WhatsApp de contacto»** (`contacto.whatsapp.title`), con:
   - el campo «Número» (`contacto.whatsapp.numero`);
   - su hint `contacto.whatsapp.hint`, que dice qué hace el número y que una campaña puede usar otro;
   - el pie de guardado (§3.2), con «Guardar» y «Descartar cambios».
4. **Dónde se usa:** una línea bajo el panel, con enlaces con vuelta (`interfaz-comun.md` §3.8, `?volver=/contacto`) a la configuración de cada canal que lo usa: «Lo usan los mensajes de MOWA MES y de WhatsMKT» (`contacto.whatsapp.dondeSeUsa`). Konnexia se suma cuando exista. Al llegar, esa configuración muestra su AvisoVolver con el texto de Datos de contacto (`contacto.volver.*`); eso lo hace cada canal al adoptar T-UX-3.

### 3.1 Estados

| Estado | Qué se ve |
|---|---|
| Cargando | El campo inactivo, con su etiqueta y su hint |
| Sin número | El campo vacío y un `notice--info` (§3.4, no rojo): «Todavía no hay un WhatsApp de contacto. Los mensajes que lo usan no se pueden enviar hasta que lo agregues.» (`contacto.whatsapp.vacio`) |
| Con número | El campo con el número; sin aviso |
| Cambios sin guardar | El pie de guardado fijo (§3.2) |
| Guardado | El estado del pie dice «Guardado {hora}» |

### 3.2 Campo y validación

- **El campo** es `input type="tel"`, `inputmode="numeric"` y `autocomplete="off"`. Acepta solo el número de 9 dígitos que empieza con 9, la misma validación de hoy en las dos configuraciones.
- **Se valida** al salir del campo y al guardar. El error va en `field__error`, unido por `aria-describedby`, y el foco vuelve al campo. El código de la API es 400 `telefono_invalido`, y su texto es el común, `textoEnriquecido.codigo.telefono_invalido`: «El teléfono no es válido: debe tener 9 dígitos y empezar con 9.» Sirve tal cual (confirmado en T-HI-F27): el panel y el campo ya dicen que es el WhatsApp, y el texto dice qué corregir. La validación en el navegador usa el mismo texto.
- **Vaciar el campo y guardar** quita el número. El aviso «Sin número» aparece, y los canales vuelven a avisar donde hoy lo hacen (`mowaMes.plataforma.sinWhatsapp` y `whatsmkt.configuracion.sinWhatsapp`, que pasan a nombrar esta pantalla, en §3.3).

### 3.3 Textos (es / en)

| Clave | es | en | |
|---|---|---|---|
| `nav.contacto` | Datos de contacto | Contact details | nueva |
| `contacto.title` | Datos de contacto | Contact details | nueva |
| `contacto.intro` | Los datos de contacto que ven los clientes en los mensajes de todos los canales. | The contact details customers see in the messages of every channel. | nueva |
| `contacto.whatsapp.title` | WhatsApp de contacto | Contact WhatsApp | nueva |
| `contacto.whatsapp.numero` | Número | Number | nueva |
| `contacto.whatsapp.hint` | Número de 9 dígitos que empieza con 9. Donde un mensaje lleva el enlace de WhatsApp, se escribe https://wa.me/+51 y el número. Una campaña puede usar otro sin cambiar este. | A 9-digit number starting with 9. Wherever a message carries the WhatsApp link, https://wa.me/+51 and the number are written. A campaign can use another one without changing this one. | nueva |
| `contacto.whatsapp.vacio` | Todavía no hay un WhatsApp de contacto. Los mensajes que lo usan no se pueden enviar hasta que lo agregues. | There is no contact WhatsApp yet. Messages that use it cannot be sent until you add it. | nueva |
| `contacto.whatsapp.dondeSeUsa` | Lo usan los mensajes de: | Used by the messages of: | nueva |
| `mowaMes.plataforma.sinWhatsapp` | Sin WhatsApp de contacto, los segmentos del speech que lo usan no se pueden generar. Agrégalo en {enlace}. | Without a contact WhatsApp, the speech segments that use it cannot be generated. Add it in {enlace}. | cambia; «Datos de contacto» es un enlace con vuelta |
| `whatsmkt.configuracion.sinWhatsapp` | Sin WhatsApp de contacto, los mensajes que usan el enlace de WhatsApp no se pueden enviar. Agrégalo en {enlace}. | Without a contact WhatsApp, messages that use the WhatsApp link cannot be sent. Add it in {enlace}. | cambia; igual |
| `mowaMes.speech.faltaWhatsapp` | Falta el WhatsApp de contacto y hay segmentos que usan [whatsapp]: no se pueden generar hasta que lo agregues en {enlace}. | The contact WhatsApp is missing and some segments use [whatsapp]: they cannot be generated until you add it in {enlace}. | cambia (T-MM-F20) |
| `mowaMes.campana.whatsapp.hint` | Número de 9 dígitos. Vacío: se usa el de Datos de contacto. | A 9-digit number. Empty: the one in Contact details is used. | cambia (T-MM-F20); sale en el pulido, con el bloque de `interfaz-comun.md` §4.2.1 |
| `canal.contacto.enlace` | Datos de contacto | Contact details | nueva; la crea el primer canal que adopte (T-MM-F20) |

**El enlace `{enlace}`** (confirmado en T-MM-F20, 2026-12-16): su etiqueta es `canal.contacto.enlace`, la misma de `interfaz-comun.md` §4.2.1, no `nav.contacto`. Una es el nombre de la pantalla en la barra y la otra un enlace dentro de una frase: hoy dicen lo mismo, pero si la barra acorta su nombre, las frases no cambian. Lleva a `/contacto?volver=<ruta de la configuración>`. El texto se parte en `{enlace}` y en ese lugar va un `<a>` real, con `textContent`: nunca HTML en la traducción. Hoy ningún texto usa `{enlace}`, así que el primer corte deja esa función en `lib/` para que la usen también §4.2.1 y WhatsMKT. Vale para los tres avisos: `mowaMes.plataforma.sinWhatsapp`, `mowaMes.speech.faltaWhatsapp` y, cuando adopte, `whatsmkt.configuracion.sinWhatsapp`. Los dos de MOWA MES pueden verse a la vez en la configuración: cada uno lleva su enlace, porque están en bloques distintos.

Se dejan de usar, al migrar: `mowaMes.plataforma.whatsapp`, `mowaMes.plataforma.whatsapp.hint`, `whatsmkt.configuracion.whatsapp`, `whatsmkt.configuracion.whatsapp.hint`, `whatsmkt.configuracion.whatsapp.numero` y `whatsmkt.configuracion.guardarWhatsapp`. Los cambios de es y en corren los espejos i18n del backend.

### 3.4 A 360 px, accesibilidad y pruebas mínimas

- **A 360:** el campo a todo el ancho, el pie de §3.2 y los enlaces de «Dónde se usa» en renglones, sin «·» al inicio de un renglón.
- **Accesibilidad:** la etiqueta es un `label` del campo. El hint y el error se unen por `aria-describedby`. El estado del pie va en `role="status"`.
- **Pruebas:**
  - con un número válido, «Guardar» lo guarda y el estado dice «Guardado»;
  - un número de 8 dígitos o que no empieza con 9 muestra el error y deja el foco en el campo;
  - sin número, el aviso es `notice--info` y no `notice--danger`;
  - la barra lleva «Datos de contacto» dentro de Herramientas, y en `/contacto` el desplegable queda marcado como activo;
  - en la configuración de MOWA MES y en la de WhatsMKT ya no hay campo de WhatsApp de contacto;
  - axe en claro y oscuro, a 360 y a 1280.
- **Capturas** para la ronda: sin número y con número, en claro y oscuro, a 1280 y a 360, en es y en. Los números son sintéticos (900000xxx).
