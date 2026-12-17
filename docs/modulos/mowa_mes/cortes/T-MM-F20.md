# T-MM-F20 — La configuración de MOWA MES sin WhatsApp de contacto

Corte de pantalla de T-UX-3 en MOWA MES. Depende de [T-MM-B19](T-MM-B19.md) y de T-HI-F28, que hace `lib/volver.ts`, `aviso-volver.ts` y los textos `contacto.volver.*`.

## Objetivo

El número se cambia solo en Herramientas › Datos de contacto. La configuración de MOWA MES pierde el campo, avisa cuando falta con un enlace de ida y vuelta, y muestra el aviso de vuelta cuando se llega desde Datos de contacto.

- **Regla:** `docs/mowa-mes-interfaz.md` §0.3, punto 3; `docs/herramientas-interfaz.md` §3.3; `docs/interfaz-comun.md` §3.8.
- **Complejidad:** normal.

## Interfaz pública

- **Rutas:** `/mowa-mes/configuracion` (con `?volver=/contacto`) y `/mowa-mes/campana`.
- **Marcadores:** `[data-sin-whatsapp]`, dentro del panel «Speech por segmento», y `[data-speech-falta-whatsapp]`, en el editor, como hoy. Cada uno lleva su `<a>` a `/contacto?volver=/mowa-mes/configuracion`. `AvisoVolver` usa los suyos (`[data-volver]`, `[data-volver-enlace]`).
- **De T-HI-F28, que se usan sin cambiarlos:** `volverValido`, `montarAvisoVolver` (con el origen `contacto` pone solo los textos `contacto.volver.*`) y `pintarConEnlace(elemento, texto, {texto, href})`, de `lib/texto-con-enlace.ts`.
- **El número compartido** se lee con `GET /contacto` (`lib/api-contacto.ts`).
- **Claves** (textos exactos en `docs/herramientas-interfaz.md` §3.3): cambian `mowaMes.plataforma.sinWhatsapp`, `mowaMes.speech.faltaWhatsapp` y `mowaMes.campana.whatsapp.hint`; es nueva `canal.contacto.enlace`; se quitan `mowaMes.plataforma.whatsapp` y `mowaMes.plataforma.whatsapp.hint`.

## Criterios de aceptación

1. `/mowa-mes/configuracion` no tiene ningún campo de WhatsApp de contacto, y «Guardar plataforma» no envía `whatsapp_contacto`.
2. Sin número compartido y con algún speech habilitado que lleva el enlace de WhatsApp, `[data-sin-whatsapp]` se ve dentro del panel «Speech por segmento», con el texto nuevo, en es y en en. «Datos de contacto» es un enlace a `/contacto?volver=/mowa-mes/configuracion`. Cambiar de idioma repinta el texto y no duplica el enlace.
3. El aviso no se ve si hay número compartido, ni si ningún speech habilitado lleva el enlace (una versión deshabilitada no cuenta).
4. Con `?volver=/contacto`, se ve `AvisoVolver` con `contacto.volver.aviso` y `contacto.volver.enlace`, que lleva a `/contacto`. Sin `volver`, con uno que no es válido o con la ruta de un canal, no se ve: la ida desde la campaña (MC-7) es del pulido.
5. `es.json` y `en.json` no tienen las claves quitadas, y nada las usa.
6. `[data-speech-falta-whatsapp]` se ve cuando hoy, con su texto nuevo y el mismo enlace. Ningún texto de la campaña ni del speech dice que el número sale de la configuración de MOWA MES o de «Plataforma».
7. El campo de WhatsApp de la campaña sigue, con el hint nuevo; vacío, la petición va con `whatsapp: null`.
8. axe sin fallos con el aviso visible, en claro y oscuro, a 360 y a 1280. A 360 no hay desplazamiento lateral.

## Capas

- `npm run tipos`, `tsc --noEmit`, `astro check`.
- Vitest y las specs de Playwright de los archivos tocados, las que ya existían y las del audit.
- Espejos i18n del backend: `test_i18n_*`, `test_codigos_*`, `test_datos_sinteticos.py`.

## Fuera del corte

El bloque completo de `interfaz-comun.md` §4.2.1, el orden de los pasos, separar «Plataforma» y el tamaño en MB: van en el pulido. Tampoco lleva confirmación al salir con cambios sin guardar: esta pantalla no tiene ninguna hoy, y el texto del aviso ya lo advierte. Se le consulta a leader_designer.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_mm-b19`, `feat-mm-b19-f20`, sobre `b861677`.
- **Archivos del dev** (dev_frontend_mowa_mes), en `frontend/`:
  - `src/pages/mowa-mes/configuracion.astro`, `src/pages/mowa-mes/campana.astro`, `src/styles/mowa-mes.css`, `src/i18n/es.json`, `src/i18n/en.json`, `src/lib/mowa-mes.ts`, `src/lib/mowa-mes-speech-administracion.ts`;
  - `tests/nucleo/api-mowa-mes.test.ts`, `tests/nucleo/mowa-mes.test.ts`, `tests/nucleo/mowa-mes-speech-administracion.test.ts`;
  - `e2e/api-falsa-mowa-mes.ts`, `e2e/api-falsa-speech-v2.ts`, `e2e/accesibilidad.spec.ts`, `e2e/mowa-mes-configuracion.spec.ts`, `e2e/mowa-mes-speech-v2.spec.ts`.
- **Archivos del audit,** en `frontend/e2e/`: `mowa-mes-contacto-aceptacion.spec.ts` (nuevo) y `mowa-mes-configuracion-sin-aviso.spec.ts` (suya, de T-MM-F14: el panel tiene un campo menos).
- **coordinator_mowa_mes:** este archivo, `docs/modulos/mowa_mes/README.md` y `docs/modulos/mowa_mes/tareas.md`.
- **Documentos técnicos validados:** ninguno.
- **Una vuelta al dev:** el enlace de los dos avisos no pasaba AA en claro (3.82:1 según los tokens). Ahora toma el color del aviso, con subrayado (7.59:1 en claro y 7.09:1 en oscuro).
- **Capas corridas:**
  - Playwright, con el código final: la aceptación (23), `mowa-mes-configuracion-sin-aviso` (9), `mowa-mes-configuracion` (39), `mowa-mes-campana` (46), `mowa-mes-ux2` (31), `mowa-mes-speech-v2` (15) y la parte de MOWA MES de `accesibilidad` (30), todas en verde;
  - Playwright, antes del arreglo de contraste: las demás `mowa-mes-*`, `interfaz-360` y `pagina` (82), `hi-f27-contacto-aceptacion`, `hi-f28-volver-contacto` e `hi-f28-contacto-salida-aceptacion` (48), en verde. Después solo cambió el color de esos dos enlaces;
  - Vitest completo: 2263 en verde. Espejos i18n del backend: 55 en verde. `tsc --noEmit` y `astro check`, con el código final, sin errores.
- **No corridas:** la suite completa de Playwright (la corre el CI), mutación (no la pide el corte) y capturas (van al cierre de la entrega).
- **Audit:** aprobado en los 8 criterios.
- **Diseño:** pendiente, con las capturas de la entrega.
- **OK del dueño:** pendiente.
