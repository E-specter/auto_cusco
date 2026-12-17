# T-WM-B17 — WhatsMKT usa el WhatsApp de contacto compartido

- **Origen:** D-2, decisión del dueño del 2026-12-16 (T-UX-3). Encargo de leader_architec.
- **Estado:** terminado y sin commitear. Faltan las `@postgres`, que corre leader_architec, y el OK del dueño.
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wm-b17`, rama `feat-wm-b17`, adelantada a `e0839b4` (`entrega-integracion`).
- **Complejidad:** alta (migración y contrato).
- **Regla:** [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §0.3, §5 y §7; [herramientas-interfaz.md](../../../herramientas-interfaz.md) §3 y §3.3; [interfaz-comun.md](../../../interfaz-comun.md) §3.8.
- **Modelo:** [T-MM-B19](../../mowa_mes/cortes/T-MM-B19.md), ya en esta base.

## Interfaz pública

- **Lectura:** todo lo que hoy lee `whatsapp_contacto` de la configuración de WhatsMKT lee `RepositorioContactoPort.obtener_whatsapp()`. Hoy son la previsualización (el valor de la campaña, el ejemplo del mensaje y `sin_whatsapp`), la API de la configuración y la vista previa de los mensajes en la pantalla, que pasa a `GET /contacto` (`lib/api-contacto.ts`).
- **Configuración:** `ConfiguracionWhatsmkt`, su tabla, su `GET` y su escritura pierden `whatsapp_contacto`. Se regeneran `contratos/openapi.json` y `contrato-api.d.ts`.
- **Constructor:** `PrevisualizacionWhatsmktService(archivos, repositorio, contacto, definiciones, supervision, textos, programacion)`, con `contacto: RepositorioContactoPort` obligatorio, después de `repositorio`. Las dependencias de FastAPI le pasan `RepositorioContactoPostgres`. La configuración no recibe ese puerto, porque ya no usa el número.
- **`PUT /whatsmkt/configuracion`** con `whatsapp_contacto` en el cuerpo, válido o no: lo ignora, como toda clave desconocida. Responde 200, no lo devuelve y no cambia el compartido.
- **`whatsapp_invalido`:** nadie lo emite ya. Sale de `CodigoWhatsmkt`, junto con su clave `whatsmkt.codigo.whatsapp_invalido` en es y en.
- **Campaña:** `whatsmkt_campana.whatsapp_contacto` **no se toca**. La campaña conserva el número con que se creó, y su ficha y su detalle leen ese.
- **Migración** `d4f8b1e6a273_whatsmkt_sin_whatsapp_de_contacto.py`: cuelga de `a7d3e1c8f025` (T-GES-B1), por orden de leader_architec. Un solo bloque SQL, el mismo con conexión y con `--sql`, y autocontenida.
  - **Subida:** si la columna tiene un número que no es el de `contacto`, también si `contacto` está vacío o sin fila, se detiene antes de cambiar nada. El mensaje nombra las dos pantallas, dice cómo resolverlo y no imprime ningún número. Si no, quita la columna.
  - **Bajada:** crea la columna nula, la llena con el de `contacto` y después pone su CHECK, `ck_whatsmkt_configuracion_whatsapp_valido`.
- **Pantalla:**
  - el panel «WhatsApp de contacto» sale de la configuración;
  - `whatsmkt.configuracion.sinWhatsapp` se pinta con `pintarConEnlace(elemento, t(clave), { texto, href })` (`lib/texto-con-enlace.ts`), hacia `/contacto?volver=/whatsmkt/configuracion`. La etiqueta es `canal.contacto.enlace`, que ya existe. El enlace dentro del aviso lleva la regla común de `ui.css` (T-HI-F30);
  - «Configurar el WhatsApp de contacto» de la campaña lleva a `/contacto?volver=…`, y `?ir=whatsapp` deja de reconocerse;
  - con `?volver=/contacto`, `AvisoVolver` pone solo los textos `contacto.volver.*`. Está siempre en el DOM: en las pruebas se mira con `toBeHidden()`.
- **Claves que salen,** si nadie más las usa: `whatsmkt.configuracion.whatsapp`, `.whatsapp.hint`, `.whatsapp.numero` y `whatsmkt.configuracion.guardarWhatsapp`. `whatsmkt.configuracion.sinWhatsapp` cambia de texto (§3.3).

## Criterios de aceptación

**Backend**

1. Con un número en `contacto`, la previsualización, el ejemplo del mensaje y la campaña nueva lo usan.
2. Sin número, con un mensaje que usa `[whatsapp]`, sale `sin_whatsapp` y no se puede crear; sin `[whatsapp]`, se crea.
3. Cambiar el de `contacto` no cambia una campaña ya creada: ni su mensaje, ni su ficha, ni su detalle.
4. El `GET` y la escritura de la configuración ya no llevan `whatsapp_contacto`, y el contrato regenerado coincide.
5. Guardar la configuración de WhatsMKT, también con `whatsapp_contacto` en el cuerpo, responde 200 y no cambia el número de `contacto`.

**Migración (`@postgres`, las corre leader_architec)**

6. Con el mismo número en los dos lados, o con la columna vacía, sube.
7. Con números distintos, con `contacto` vacío o sin fila, y un número en la columna: falla, no cambia nada y el mensaje no trae ningún número.
8. El SQL de `--sql` lleva la misma regla y se detiene en los mismos casos.
9. La bajada recrea la columna con su CHECK y el número de `contacto`. Subir, bajar a `a7d3e1c8f025` **por su nombre** y volver a subir deja el esquema igual, y termina en `head`. Las pruebas de la migración de T-HI-B11 y de T-MM-B19 siguen valiendo: suben desde antes de todas y escriben en las columnas viejas. Ninguna prueba supone que esta revisión es la cabeza: hay una sola, y esta está en su cadena.
10. La columna `whatsmkt_campana.whatsapp_contacto` y sus valores no cambian.

**Pantalla**

11. La configuración no tiene el panel ni su formulario, y la pregunta por cambios sin guardar sigue funcionando con los demás.
12. Sin número y con un mensaje habilitado que lleva el enlace de WhatsApp, se ve el aviso donde dice §0.3, con «Datos de contacto» como enlace real, en es y en.
13. «Así lo verá el cliente» usa el número compartido; sin número, sigue el texto de hoy.
14. Desde la campaña, «Configurar el WhatsApp de contacto» va a `/contacto` y se vuelve a la campaña con su selección.
15. Con `?volver=/contacto`, se ve el aviso de Datos de contacto; con la ruta de la campaña, el de hoy.
16. axe sin violaciones en la configuración con el aviso a la vista, en claro y oscuro, a 360 y a 1280.

## Capas

Núcleo con dobles, API, contrato con `npm run tipos`, `@postgres`, espejos i18n del backend, Vitest, Playwright de la configuración, los mensajes, la campaña y la vuelta, axe, y mutación de la migración y de la lectura.

## Reparto

- **audit:** actualiza las pruebas de aceptación que hoy fijan el número en la configuración, entre ellas `test_whatsmkt_guardado_contexto_campana_aceptacion.py`, `test_whatsmkt_macros_campana_aceptacion.py`, `test_whatsmkt_rangos_aceptacion.py` y `test_whatsmkt_lote_campana_postgres_aceptacion.py`.
- **dev:** `whatsmkt-whatsapp-definicion.spec.ts`, `whatsmkt-mensajes.spec.ts`, `whatsmkt-accesibilidad.spec.ts` y las APIs falsas, si no son del audit.

## Fuera del corte

- El bloque de otro número por campaña (`interfaz-comun.md` §4.2.1), el reordenamiento de §0.3, T-WM-F10 y T-WM-F14: van en el pulido.

## Mutación

Todas en copias y solo con las pruebas de aceptación, salvo donde se dice.

- **Migración, sin base:** sin la comprobación, el `DROP` antes, la bajada sin llenar, la bajada sin CHECK, tocar `whatsmkt_campana` y `down_revision` equivocada. Mueren todas. `<>` en vez de `IS DISTINCT FROM` la mata la unitaria `test_whatsmkt_sin_whatsapp_migracion.py`; la de aceptación, solo con base.
- **Lectura y API:** la previa, la campaña, el ejemplo y `sin_whatsapp` sin el puerto, y el `PUT` que vuelve a guardar el número. Mueren todas. La dependencia de FastAPI sin `RepositorioContactoPostgres` la mata la prueba del dev en `test_api_whatsmkt_campanas.py`.
- **Pantalla:** el aviso siempre visible, el aviso que cuenta los mensajes deshabilitados, el enlace de la campaña a la configuración y el arranque que se traga el error de `GET /contacto`. Mueren todas.
- **PostgreSQL,** corridas por leader_architec el 2026-12-16, cada una en un esquema temporal. Mueren las 6, en las pruebas previstas. Todas en `test_whatsmkt_contacto_postgres_aceptacion.py`:
  - **P1,** `<>` en vez de `IS DISTINCT FROM`: los casos `contacto_sin_numero` y `contacto_sin_fila` de `test_la_subida_falla_sin_mostrar_numeros_y_sin_cambiar_nada` y de `test_el_sql_de_la_subida_contra_la_base_falla_sin_numeros`;
  - **P2,** sin la comprobación: todos los casos de esas dos pruebas;
  - **P3,** el `DROP` antes de la comprobación: los mismos, con otro `sqlstate` (42703);
  - **P4,** la bajada sin llenar: `test_la_baja_por_nombre_recrea_la_columna_con_su_check[con_numero_de_contacto]`;
  - **P5,** la bajada sin CHECK: los dos casos de esa prueba;
  - **P6,** la subida toca `whatsmkt_campana`: `test_la_columna_de_la_campana_y_sus_valores_no_cambian_al_subir_ni_al_bajar`.
  - Poner el CHECK antes de llenar es equivalente en la base, porque `contacto` tiene la misma regla. Lo fija la prueba del orden del SQL.

## Cierre

- **Fecha:** 2026-12-17.
- **dev_backend_whatsmkt:**
  - en `backend/app/`: `adapters/persistence/modelos.py`, `adapters/persistence/repositorio_whatsmkt_postgres.py`, `api/whatsmkt.py`, `api/whatsmkt_campanas.py`, `core/entities/whatsmkt.py`, `core/services/plataformas/whatsmkt/configuracion.py` y `previa.py`;
  - `backend/migrations/versions/d4f8b1e6a273_whatsmkt_sin_whatsapp_de_contacto.py` (nuevo), `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts`;
  - en `backend/tests/`: `ayudas/campanas_whatsmkt_falsas.py`, `ayudas/previa_whatsmkt_falsos.py`, `test_whatsmkt_sin_whatsapp_migracion.py` (nuevo), `test_api_whatsmkt.py`, `test_api_whatsmkt_campanas.py`, `test_api_whatsmkt_campanas_crear.py`, `test_api_whatsmkt_campanas_leer.py`, `test_api_whatsmkt_campanas_mensaje.py`, `test_api_whatsmkt_programacion.py`, `test_api_whatsmkt_seguimiento.py`, `test_codigos_whatsmkt.py`, `test_whatsmkt_crear.py`, `test_whatsmkt_lote_unido.py`, `test_whatsmkt_mensaje_postgres.py` y `test_whatsmkt_previa_mensaje.py`.
- **dev_frontend_whatsmkt,** en `frontend/`:
  - `src/pages/whatsmkt/configuracion.astro`, `src/scripts/whatsmkt-campana.ts`, `src/scripts/whatsmkt-mensajes.ts`, `src/lib/whatsmkt-vuelta.ts`, `src/i18n/es.json` y `src/i18n/en.json`;
  - en `e2e/`: `api-falsa-whatsmkt.ts`, `whatsmkt-accesibilidad.spec.ts`, `whatsmkt-campana.spec.ts`, `whatsmkt-configuracion.spec.ts`, `whatsmkt-ir-volver-configuracion.spec.ts`, `whatsmkt-mensajes.spec.ts` y `whatsmkt-whatsapp-definicion.spec.ts`;
  - en `tests/nucleo/`: `api-whatsmkt-adjuntos.test.ts`, `whatsmkt-campana.test.ts`, `whatsmkt-destino-configuracion.test.ts`, `whatsmkt-f1b1.test.ts` y `whatsmkt-ir-configuracion.test.ts`.
- **audit_whatsmkt:**
  - en `backend/tests/`: `test_whatsmkt_contacto_servicios_aceptacion.py`, `test_whatsmkt_contacto_api_aceptacion.py`, `test_whatsmkt_contacto_contrato_aceptacion.py`, `test_whatsmkt_contacto_migracion_aceptacion.py` y `test_whatsmkt_contacto_postgres_aceptacion.py` (nuevos); `test_whatsmkt_guardado_aceptacion.py`, `test_whatsmkt_guardado_contexto_campana_aceptacion.py`, `test_whatsmkt_macros_aceptacion.py`, `test_whatsmkt_macros_campana_aceptacion.py` y `test_whatsmkt_rangos_aceptacion.py`;
  - `frontend/e2e/whatsmkt-contacto-aceptacion.spec.ts` (nuevo).
- **coordinator_whatsmkt:** este archivo, `README.md`, `tareas.md` e `historial/tareas-hechas.md`.
- **Veredicto del audit:** los criterios 1 a 5 y 11 a 16, en verde. El 3 con los repositorios reales y del 6 al 10, en verde en la corrida con base de leader_architec.
- **Corridas:**
  - backend sin base, la suite completa sobre `ea0b5b3`: 6143 en verde y 557 saltadas. Sobre `e0839b4`, el conjunto del corte con espejos i18n, contrato y datos sintéticos: 1527 en verde y 183 saltadas;
  - sobre `e0839b4`: Vitest completo, 2266 en verde; Playwright, 846 en verde (todas las `whatsmkt-*`, `aviso-enlace` y las `hi-f30-*`); `tsc --noEmit` y `astro check`, sin errores;
  - `interfaz-360` y las `hi-f28-*`, en verde antes de traer T-GES-B1 y T-HI-F30; no se repitieron.
  - por leader_architec, sobre `321949c`: las 557 `@postgres` del sistema en verde y `alembic check` sin cambios.
- **Decisión del coordinator:** si falla `GET /contacto` al abrir la configuración, sale el diálogo de error, como en MOWA MES. Pintar el resto haría que la vista previa dijera «(sin WhatsApp configurado)» sin saberlo.
- **Capturas y OK del dueño:** al cerrar la entrega.
