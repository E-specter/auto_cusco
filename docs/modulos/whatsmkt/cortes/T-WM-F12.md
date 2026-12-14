# T-WM-F12 — El archivo de cada campaña lleva solo las macros de su mensaje

- **Origen:** pedido del dueño del 2026-12-13, al revisar T-WM-F11.
- **Complejidad:** alta. Suma una columna con migración (`whatsmkt_campana.macros_renumeradas`) y cambia el contrato de la API.
- **RF y regla:**
  - [requerimientos-whatsmkt.md](../../../requerimientos-whatsmkt.md): RF-WM-53 (nuevo), RF-WM-15 y RF-WM-17 ampliados (commit `f3c2677`).
  - [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §14 (commit `4b17647`).
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmf12`, rama `feat-wm-f12`, sobre `feat-wm-f11` (`fa72fe4`).

## Lo que hay hoy

- `ArchivoContactosService.armar` (`archivo_contactos.py`) arma cada archivo con TODAS las columnas de la definición, y `_exclusion` revisa `macro_vacia` en todas, antes de asignar el segmento.
- La previsualización (`previa.py`) resuelve el mensaje de cada campaña después de armar los archivos. La creación (`crear.py`) guarda `mensaje.texto` tal cual en `mensaje_texto`.
- La campaña muestra el aviso de más de 5 macros bajo la tabla de la definición (`whatsmkt.archivo.cincoMacros`).

## Decisiones del coordinator

- **D1. El mensaje se conoce antes de armar.** `armar` recibe, por campaña (clave de segmento, o `None` en la global), las macros que usa su mensaje. La resolución es perezosa: un segmento sin productos no resuelve su mensaje, para no sumar un 404 que hoy no existe.
- **D2. Campaña sin mensaje** (`sin_mensaje`): su archivo lleva todas las macros de la definición, sin renumerar, y `macro_vacia` las revisa todas, como hoy. Esa campaña no se crea, y la muestra sigue siendo útil.
- **D3. Macro inexistente** (`macro_inexistente`): el archivo lleva las macros usadas que existen. El marcador inexistente queda tal cual en el texto renumerado. Esa campaña tampoco se crea.
- **D4. Las validaciones del mensaje no cambian:** `macro_inexistente`, emojis, largo y `[whatsapp]` se validan sobre el texto guardado, con la numeración de la definición.
- **D5. Número de `macro_vacia`:** el parámetro `macro` de la exclusión es el número de la macro **en el archivo** de esa campaña, el mismo que muestra su muestra (RF-WM-17). La `etiqueta` es la de la columna.
- **D6. Encabezados.** Un encabezado por defecto (`[$MARCROk$]`, con k su posición en la definición) pasa a `[$MARCROj$]`, con j su posición en el archivo. Uno editado se conserva. Si el renombrado chocara con otro encabezado del archivo, se conserva el original: el archivo nunca tiene dos columnas con el mismo nombre.
- **D7. El booleano se guarda.** Columna nueva `whatsmkt_campana.macros_renumeradas`, `boolean NOT NULL`, `server_default false`. Las campañas viejas quedan en falso sin tocar sus datos. Derivarlo exigiría cargar la definición en cada lectura.

## Interfaz pública

- **Núcleo:**
  - `mensaje.renumerar(texto: str, macros_del_archivo: Sequence[int]) -> str`. `macros_del_archivo` son los números de la definición, en el orden del archivo. Cada `[$MACROn$]` con n en la lista pasa a `[$MACRO{posición + 1}$]`; uno que no está en la lista queda tal cual; `[whatsapp]` y el resto del texto no cambian.
  - `ArchivoContactos.macros: tuple[int, ...]`: los números de la definición de las columnas de macro del archivo, en orden.
  - `ArchivoContactos.renumeradas: bool`: el archivo deja fuera al menos una macro de la definición.
  - `MensajeDeCampana.texto`: el texto renumerado. El texto guardado de la configuración sigue en su versión, sin cambios.
- **API** (regenerar `contratos/openapi.json` y los tipos):
  - `CampanaPrevistaWhatsmktRespuesta.macros_renumeradas: bool`. `cabeceras` y `muestra` traen solo las columnas del archivo de esa campaña.
  - `FichaWhatsmktRespuesta.macros_renumeradas: bool`, en la respuesta de crear (`ficha`) y en el detalle del seguimiento (`DetalleCampanaWhatsmktRespuesta.ficha`). `ficha.mensaje` va renumerado.
  - Las rutas, los cuerpos de entrada y los códigos de error no cambian.
- **Persistencia:** migración nueva, cabeza sobre `f6a2c9e4b138`, que suma `macros_renumeradas`. Reversible.
- **Claves i18n** (§14.6):
  - nuevas: `whatsmkt.macros.renumeradas` y `whatsmkt.previa.cincoMacros` (con `{n}`);
  - se retira: `whatsmkt.archivo.cincoMacros`.

## Criterios de aceptación

Ejemplo base: la definición tiene `número`, titular (macro 1), vencimiento (2), cuota (3) y saldo (4).

1. **Archivo global.** Con un mensaje que usa `[$MACRO1$]`, `[$MACRO2$]` y `[$MACRO4$]`, el archivo lleva `número`, titular, vencimiento y saldo, en ese orden.
2. **Orden de la definición.** Si el texto nombra `[$MACRO4$]` antes que `[$MACRO1$]`, las columnas siguen el orden de la definición.
3. **Mensaje renumerado.** La campaña guarda el mensaje con `[$MACRO4$]` → `[$MACRO3$]`. Un marcador repetido se renumera en todas sus apariciones. `[whatsapp]` y el resto del texto no cambian.
4. **La configuración no cambia.** La versión del texto guardado que usó la campaña conserva su contenido, con la numeración de la definición.
5. **Mensaje sin macros.** El archivo lleva solo `número`, también en las filas de supervisión, y `macros_renumeradas` es verdadero si la definición tiene macros.
6. **Lote por segmento.** Cada campaña tiene sus columnas, según el mensaje de su segmento. Dos segmentos con mensajes distintos dan archivos con columnas distintas.
7. **Supervisores.** Sus filas copian las macros de la primera fila de productos de ese archivo, ya reducida.
8. **Encabezados (D6).** El por defecto se renumera según su posición en el archivo; el editado se conserva; nunca hay dos columnas con el mismo nombre.
9. **`macro_vacia`** solo cuenta las macros que usa el mensaje de la campaña. Una macro vacía que el mensaje no usa no excluye. Con valor por defecto, se usa ese valor y no excluye. El parámetro `macro` es el número en el archivo y `etiqueta` la de la columna (D5).
10. **Orden de las exclusiones:** `sin_telefono`, `telefono_invalido`; después, en el modo por segmento, `sin_dias_atraso`; al final, `macro_vacia`. Un producto sin rango con una macro usada vacía sale como `sin_dias_atraso` (antes salía como `macro_vacia`: cambio a propósito).
11. **Invariante.** Para cada fila de productos, `vista(mensaje renumerado, macros de la fila en el archivo)` es igual a `vista(mensaje original, macros de la fila con todas las columnas de la definición)`. El `mensaje_ejemplo` de la previsualización no cambia respecto de antes.
12. **Previsualización:** `cabeceras` y `muestra` traen solo las columnas del archivo de esa campaña; `macros_renumeradas` es verdadero cuando el archivo deja fuera alguna macro de la definición, y falso cuando el mensaje las usa todas.
13. **Ficha:** al crear y en el detalle del seguimiento, `ficha.mensaje` va renumerado y `ficha.macros_renumeradas` dice lo que se guardó.
14. **Campañas viejas:** su archivo se descarga igual, su mensaje no cambia y `macros_renumeradas` es falso. No hay migración de datos más allá de la columna con su valor por defecto.
15. **Sin cambios:** `macro_inexistente` se valida contra la definición sobre el texto guardado; el tope de 5 macros de RF-WM-47; emojis, largo y `[whatsapp]`; la vista previa del editor de la configuración.
16. **Campaña sin mensaje (D2):** su archivo lleva todas las macros de la definición, y `macros_renumeradas` es falso. Un segmento sin productos no resuelve su mensaje.
17. **Filas guardadas:** las filas de la campaña (`FilaNueva.macros`) son las macros del archivo, en su orden.
18. **Migración:** `upgrade`, `downgrade -1`, `upgrade` limpios; tras subir, una campaña existente queda con `macros_renumeradas` falso.
19. **Previsualización en pantalla (§14.1 y 14.2):** la muestra lleva el nombre del archivo y debajo la etiqueta; el aviso `whatsmkt.macros.renumeradas` va bajo «Muestra» solo si la campaña se renumeró; en el lote por segmento cambia al cambiar de campaña.
20. **Ficha y detalle en pantalla:** «Texto del mensaje» renumerado, «Copiar» copia ese texto, y el aviso va debajo como `.field__hint`, también a 360. No va en una campaña vieja.
21. **Más de 5 macros (§14.3):** el aviso `whatsmkt.previa.cincoMacros` va bajo la muestra de una campaña cuyo archivo lleva más de 5 macros, con `{n}` lleno; no va con una definición de 7 macros cuyo mensaje usa 3; bajo la tabla de la definición ya no hay aviso. No bloquea.
22. **Lo que no cambia en pantalla (§14.4):** la tabla de la definición y el bloque de «Mensaje» siguen con la numeración de la definición.
23. **axe** sin violaciones en claro, oscuro y 360, en la previsualización y en la ficha de una campaña renumerada.

## Capas

- **Núcleo:** pytest con dobles (archivo de contactos, previa, crear, mensaje).
- **Propiedades:** el proyecto no tiene Hypothesis. El invariante del criterio 11 se cubre con casos generados con `random` y semilla fija, datos sintéticos.
- **Mutación a mano:** el audit rompe la renumeración, el orden de exclusiones y el filtro de macros.
- **API:** `TestClient`.
- **Contrato:** `openapi.json` regenerado, `npm run tipos`, `tsc`.
- **PostgreSQL** (`@postgres`, `-ConBase`) y la ida y vuelta de la migración: las corre leader_architec.
- **Frontend:** Vitest, Playwright con axe y capturas. Espejos i18n del backend (`test_i18n_*`, `test_codigos_*`, `test_datos_sinteticos.py`).

## Fuera del corte

- Migrar campañas viejas.
- Mostrar el mensaje renumerado en la previsualización (§14.1).
- Cambiar la configuración o su editor.

## Cierre

- **Fecha:** 2026-12-13. Rama `feat-wm-f12`, sobre `fa72fe4`, `f3c2677` y `4b17647`.
- **Qué entra:**
  - **Backend** (dev_backend_whatsmkt):
    - `mensaje.renumerar`;
    - `ArchivoContactosService.armar(..., macros_de=None)`, con `ArchivoContactos.macros` y `renumeradas`;
    - el nuevo orden de exclusiones;
    - el mensaje renumerado en la previsualización y en la creación;
    - la migración `a8c3e7f1d052`, que suma `whatsmkt_campana.macros_renumeradas`;
    - `macros_renumeradas` en `CampanaPrevistaWhatsmktRespuesta` y en `FichaWhatsmktRespuesta`;
    - el contrato regenerado.
  - **Frontend** (dev_frontend_whatsmkt):
    - los avisos `whatsmkt.macros.renumeradas` (previsualización, ficha y detalle) y `whatsmkt.previa.cincoMacros`;
    - se retira `whatsmkt.archivo.cincoMacros`;
    - las APIs falsas con la definición de 4 macros;
    - la spec `whatsmkt-macros-archivo.spec.ts` y los estados de axe.
  - **Aceptación** (audit_whatsmkt):
    - `test_whatsmkt_macros_campana_aceptacion.py`;
    - `test_whatsmkt_macros_campana_postgres_aceptacion.py`;
    - `whatsmkt-macros-archivo-aceptacion.spec.ts`.
- **Cambio de comportamiento a propósito:** un producto sin rango con una macro usada vacía sale como `sin_dias_atraso`; antes salía como `macro_vacia` (criterio 10).
- **Capas corridas:**
  - backend sin base: suite completa en verde (dev), y en el audit, WhatsMKT, códigos, i18n, datos sintéticos y contrato, 999 en verde y 86 saltadas por PostgreSQL;
  - migración en SQL offline;
  - `ruff`;
  - `npm run tipos` y `astro check` sin errores;
  - Vitest: 1713;
  - Playwright de WhatsMKT con axe: 109 + 137 del dev y 16 del audit.
- **Mutación a mano:** 10 mutaciones (8 de backend y 2 de frontend), todas atrapadas por al menos dos pruebas.
- **Propiedades:** con `random` y semilla fija, porque el proyecto no tiene Hypothesis. Se corrieron 400 casos sobre `renumerar` y 120 sobre el archivo real.
- **leader_architec, verificación final** sobre el worktree, con turno:
  - backend: `@postgres` 363 sobre `auto_cusco_test` y 5253 sin base, en la r1 y otra vez después de la r2;
  - `ruff`, `diff --check`, fin de línea y teléfonos: limpios;
  - `npm run contrato:comprobar`, `tsc --noEmit` y `astro check` (291 archivos): sin errores;
  - Vitest: 1713;
  - Playwright completo de la r1: 1967 de 1968. Falló una vez `whatsmkt-biblioteca.spec.ts:153`, que no toca este corte. Repetida 3 veces, la spec dio 63 de 63;
  - después de la r2, todas las specs de WhatsMKT: 475 en verde;
  - la migración `a8c3e7f1d052` sobre `auto_cusco_revision`: subida, bajada y subida, y `alembic check` sin diferencias.
- **Sin correr:** el Playwright completo después de la r2, que solo cambió APIs falsas y specs de WhatsMKT, ya corridas; y la regresión visual, que no está configurada.
- **Capturas:** `evidencias/whatsmkt/T-WM-F12/r1/`, 6 PNG en claro. La fila r1 está en `evidencias/INDICE.md` del worktree.
- **Veredicto del audit:**
  - **r1:** aprobado, con dos reservas de interfaz: el nombre del encabezado y la posición de los avisos. leader_designer las cerró: `[$MARCROn$]`, y las posiciones están bien.
  - **r2:** aprobado.
    - Las cabeceras de su spec pasan a `[$MARCROn$]`, y sus `.py` usan el literal en vez de `ENCABEZADO_MACRO`.
    - Pruebas nuevas: el ejemplo sin marcadores y «La macro 3 (Saldo)».
    - Roturas atrapadas: el ejemplo sin renumerar (`previa.py`), el encabezado sin la errata (`plataforma.py`), `macro_vacia` con el número de la definición (`archivo_contactos.py`) y el número corrido en pantalla (`lib/whatsmkt.ts`).
    - Su spec dio 18 de 18 y sus pytest 50 de 50.
- **Diseño:**
  - **r1, retoques (3):** el encabezado es `[$MARCROn$]`, el ejemplo de la API falsa no estaba renumerado, y `macro_vacia` usaba el número de la definición en la API falsa del seguimiento.
  - **r2** (`evidencias/whatsmkt/T-WM-F12/r2/`, 2 PNG): los corrigió el dev de frontend, solo en las APIs falsas y las specs. El backend ya los hacía bien. Veredicto: **aprobado**.
    - leader_designer corrigió su §14 en `6cde042` y `55990c2`.
    - Dejó dos notas sin pedido:
      - las capturas futuras deben empezar bajo la barra fija;
      - en el detalle del seguimiento, el anillo de foco rodea todo el panel. Pasaba antes de F12 y queda como [T-WM-P2](../tareas.md).
- **OK del dueño:** 2026-12-13, tras revisarlo a mano sobre `auto_cusco_revision` (con sus sábanas reales), por un túnel.
  - Dejó dos observaciones para el corte siguiente, [T-WM-F13](../tareas.md) («el lote es una campaña»):
    - los supervisores reciben un solo mensaje por lote, en el primer archivo en el orden de los rangos;
    - los segmentos con el mismo mensaje salen en un solo archivo y una sola campaña, que dice a qué segmentos corresponde.
  - Los adjuntos siguen siendo uno por lote.
