# T-HI-F27 — Pantalla Datos de contacto (`/contacto`) y Herramientas como desplegable

Corte de frontend del módulo herramientas, base de T-UX-3, en la entrega de integración (2026-12-16). Lee la API de [T-HI-B11](T-HI-B11.md) y va en su misma rama.

## Objetivo

La pantalla del WhatsApp de contacto único (D-2) y su entrada en la barra, al final del desplegable Herramientas.

- **Reglas:** [herramientas-interfaz.md](../../../herramientas-interfaz.md) §3 (§3.0 a §3.4), [interfaz-comun.md](../../../interfaz-comun.md) §1.5 (solo el desplegable Herramientas y su entrada «Datos de contacto»), §3.1, §3.2, §3.4, §3.8 y §3.9.
- **Complejidad:** normal.
- **Base:** la misma rama y worktree que T-HI-B11: `hi-b11-f27`, `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-b11-f27`.

## Interfaz pública

- **Ruta** `/contacto` (`frontend/src/pages/contacto.astro`).
- **API:** `GET /contacto` y `PUT /contacto` con `{ "whatsapp": string | null }`; un número inválido vuelve `400 { detail, codigo: "telefono_invalido" }`. Los tipos salen de `contrato-api.d.ts`.
- **Marcado que prueba el audit,** además de roles y nombres accesibles:
  - el campo: `input type="tel"`, `inputmode="numeric"`, `autocomplete="off"`, con su `label`, y el hint y el error unidos por `aria-describedby`;
  - el error, en un `.field__error`;
  - el aviso sin número, en un `.notice.notice--info`;
  - el pie, `.pie-guardado`, con `data-cambios` en su contenedor cuando hay cambios, y el estado en `role="status"`;
  - «Dónde se usa»: enlaces a `/mowa-mes/configuracion?volver=/contacto` y `/whatsmkt/configuracion?volver=/contacto` (con `volver` codificado o no: el audit compara la URL ya resuelta).
- **Barra** (`lib/navegacion.ts`): la sección `herramientas` pasa a un solo módulo desplegable `herramientas` («Herramientas», `nav.herramientas`), sin prefijo, con Columnas de carga, Supervisores, Calendario laboral y Datos de contacto, en ese orden. `ModuloNav.prefijo` pasa a opcional: sin prefijo, el módulo está activo si alguno de sus enlaces lo está.

## Claves i18n

De `herramientas-interfaz.md` §3.3, con sus textos es y en tal cual: `nav.contacto`, `contacto.title`, `contacto.intro`, `contacto.whatsapp.title`, `contacto.whatsapp.numero`, `contacto.whatsapp.hint`, `contacto.whatsapp.vacio`, `contacto.whatsapp.dondeSeUsa`. De `interfaz-comun.md` §1.5: `nav.herramientas` («Herramientas» / «Tools»).

Se reusan: `nav.mowaMes` y `nav.whatsmkt` para los nombres de los enlaces de «Dónde se usa»; `console.offline.*` para sin conexión; `textoEnriquecido.codigo.telefono_invalido` para el error del campo, en el navegador y desde la API.

**Claves provisionales, pendientes de leader_designer.** El pie de §3.2 nombra sus textos en es, pero no tiene claves comunes. Este corte las crea así:

| Clave | es | en |
|---|---|---|
| `common.guardar` | Guardar | Save |
| `common.descartar` | Descartar cambios | Discard changes |
| `common.pie.sinCambios` | Sin cambios | No changes |
| `common.pie.cambios` | Cambios sin guardar | Unsaved changes |
| `common.pie.guardado` | Guardado {hora} | Saved {hora} |

`common.descartar` es el nombre que fija §3.10; este corte no migra `mowaMes.descartar`. Las claves van junto a las de su grupo (`nav.*` con `nav.*`, `common.*` con `common.*`, `contacto.*` tras `calendario.*`), nunca al final.

## Criterios de aceptación

1. `/contacto` muestra el `h1` «Datos de contacto» y la intro `contacto.intro`.
2. Sin API, se ve el bloque sin conexión, con «Reintentar», en lugar del panel.
3. Mientras carga, el campo está inactivo, con su etiqueta y su hint.
4. Sin número, el campo está vacío y se ve `contacto.whatsapp.vacio` en un `notice--info`. No hay ningún `notice--danger`.
5. Con número, el campo lo muestra y no hay aviso.
6. Sin cambios, el estado del pie dice «Sin cambios» y «Guardar» está inactivo. Al escribir, dice «Cambios sin guardar», «Guardar» se activa y el contenedor lleva `data-cambios`.
7. Con un número válido, «Guardar» envía `PUT /contacto {"whatsapp": "900000123"}` y el estado dice «Guardado {hora}».
8. Un número de 8 dígitos, o uno que no empieza con 9, muestra el error al salir del campo y al guardar: el texto de `textoEnriquecido.codigo.telefono_invalido`, en `.field__error`, unido por `aria-describedby`, y el foco queda en el campo. No se envía ningún `PUT`.
9. Si la API responde `400` con `telefono_invalido`, se ve el mismo error en el campo, con el foco en él.
10. Vaciar el campo y guardar envía `{"whatsapp": null}` y aparece el aviso sin número.
11. «Descartar cambios» devuelve el campo al valor guardado y el estado a «Sin cambios».
12. Salir de la página con cambios sin guardar pide confirmación (`beforeunload`).
13. Bajo el panel va `contacto.whatsapp.dondeSeUsa` con dos enlaces, «MOWA MES» y «WhatsMKT», a su configuración con `?volver=/contacto`.
14. La barra tiene el botón «Herramientas» con Columnas de carga, Supervisores, Calendario laboral y Datos de contacto. En `/contacto` y en `/supervisores` el botón está marcado como activo y, abierto, el enlace de la página lleva `aria-current="page"`.
15. A 360 px, el campo ocupa todo el ancho, y los enlaces de «Dónde se usa» van en renglones, sin «·» al inicio de un renglón.
16. axe sin fallos en `/contacto`, sin número y con número, en claro y oscuro, a 360 y a 1280; y con Herramientas abierto, a 360 y a 1280.
17. En en, todos los textos de la pantalla salen de `en.json`.

## Capas

- Núcleo del frontend (Vitest): la regla de activo sin prefijo de `navegacion.ts` y la validación del número, si queda en `lib/`.
- Extremo a extremo (Playwright, contra la API falsa de los e2e): 1 a 15 y 17. Accesibilidad (axe): 16.
- `astro check`, `tsc --noEmit`, `npm run tipos`.
- Espejos i18n del backend (toca es/en): `test_i18n_*`, `test_codigos_*`, `test_espejo_i18n.py`, `test_datos_sinteticos.py`.
- De otros módulos: las specs que usan un enlace de Herramientas en la barra.
- **Sin capturas ni ronda de diseño:** ciclo por entrega.

## Fuera del corte

- Mostrar `AvisoVolver` en las configuraciones de MOWA MES y WhatsMKT al llegar con `?volver=/contacto`: necesita que `lib/volver.ts` acepte `/contacto` y una línea propia en cada configuración. Va con la adopción de cada módulo.
- Quitar el campo de WhatsApp de las dos configuraciones y cambiar `mowaMes.plataforma.sinWhatsapp` y `whatsmkt.configuracion.sinWhatsapp`: adopción.
- El resto de §1.5 (Sábanas, Konnexia, Consultas), `SinConexion.astro` (§3.9) y la migración de `mowaMes.descartar` a `common.descartar` (§3.10).

## Cierre

- **Worktree y rama:** los de T-HI-B11.
- **Archivos del dev** (dev_frontend_herramientas):
  - nuevos: `frontend/src/pages/contacto.astro`, `frontend/src/lib/api-contacto.ts`, `frontend/src/styles/contacto.css`;
  - cambiados: `frontend/src/lib/navegacion.ts`, `frontend/src/styles/ui.css` (`.pie-guardado`), `frontend/src/i18n/es.json`, `frontend/src/i18n/en.json`, `frontend/tests/nucleo/navegacion.test.ts`, `frontend/e2e/navegacion.spec.ts`, `frontend/e2e/interfaz-360.spec.ts`, `frontend/e2e/mowa-mes-configuracion-sin-aviso.spec.ts` (de MOWA MES: solo abre el desplegable antes de buscar los enlaces).
- **Archivos del audit:** `frontend/e2e/api-falsa-contacto-hi-f27.ts`, `frontend/e2e/hi-f27-contacto-aceptacion.spec.ts`, `frontend/e2e/hi-f27-herramientas-aceptacion.spec.ts`, `frontend/e2e/hi-f27-contacto-axe-aceptacion.spec.ts`.
- **coordinator_herramientas:** este archivo.
- **Documentos técnicos validados:** ninguno.
- **Capas corridas:** Vitest completo (2210 en verde); Playwright, las 3 specs del corte y 10 que ya existían de lo que toca (350 en verde), con axe; `contrato:comprobar`, `npm run tipos`, `astro check`; espejos i18n del backend. **No corridas:** Playwright completo y las capturas, que van por entrega.
- **Audit:** aprobado, criterios 1 a 17. Sin mutación: no es crítico.
- **Límites conocidos:** el pie no reserva `scroll-padding-block-end` (§3.2), porque el formulario tiene un solo campo; hace falta cuando otra pantalla use `.pie-guardado`. La página toma la validación de `lib/whatsmkt.ts`.
- **Diseño:** pendiente, en la ronda de la entrega.
- **OK del dueño:** pendiente.
