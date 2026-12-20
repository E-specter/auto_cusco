# T-WM-B15 — Las macros del archivo, por orden de aparición, y el uso de cada macro por mensaje

- **Origen:** decisiones del dueño del 2026-12-15 (RF-WM-53 modificado; RF-WM-50 y RF-WM-56). Se hizo el 2026-12-16 en otra sesión, se revirtió con el resto de ese trabajo y el dueño pidió rescatarla el 2026-12-19, en su propio PR.
- **Complejidad:** alta. Cambia el contrato de la API (un `GET` nuevo) y la numeración del archivo, que es un formato de plataforma: lleva mutación.
- **RF y regla:**
  - [requerimientos-whatsmkt.md](../../../requerimientos-whatsmkt.md): RF-WM-53 (orden de aparición), RF-WM-16 (las campañas creadas no cambian), RF-WM-50 (qué mensajes usan cada macro).
  - [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §14, §17.8 y §17.12.
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmb15`, rama `feat-wm-b15`, sobre `main` (`147249f`).
- **Incluye** el backend de T-WM-F6 (el `GET` del uso). La pantalla de F6 va en su propio corte.
- **No incluye T-WM-B16:** necesita un punto de extensión en el constructor de herramientas (ver «Fuera del corte»).

## Lo que hay hoy

- `mensaje.marcadores_del_texto(texto).macros` da las macros usadas **de menor a mayor**, y `previa.py` (`macros_de`) se las pasa así a `ArchivoContactosService.armar`. El archivo y el mensaje renumerado siguen el orden de la definición (T-WM-F12).
- `ArchivoContactos.renumeradas` es verdadero solo si el archivo deja fuera alguna macro de la definición.
- No hay forma de saber qué mensajes usan cada macro.

## Decisiones del coordinator

- **D1. Orden de aparición.** Las columnas de macro del archivo van en el orden en que el texto guardado nombra cada `[$MACROn$]` por primera vez. Una repetida conserva su primer lugar. Lo demás de T-WM-F12 no cambia: D2 (sin mensaje, todas las macros en el orden de la definición y sin renumerar), D3 (una macro inexistente no entra, y su marcador queda tal cual), D5 (`macro_vacia` da el número en el archivo), D6 (encabezados).
- **D2. `renumeradas`** es verdadero cuando las macros del archivo no son exactamente 1, 2, …, k de la definición en ese orden: deja fuera alguna **o** cambia el orden. Así el aviso `whatsmkt.macros.renumeradas` («…numeradas desde 1 en el orden en que aparecen…») sale siempre que un número del archivo difiere del de la definición.
- **D3. Las campañas ya creadas no cambian.** Su archivo, su mensaje y su `macros_renumeradas` están guardados: no hay migración ni recálculo.
- **D4. El uso no depende de la definición.** Un `[$MACROn$]` del mensaje es una posición, no una columna: el `GET` dice qué mensajes usan cada número `n`, y la pantalla lo cruza con la definición que muestre. Sin parámetros.
- **D5. Qué se cuenta.** La versión vigente de cada mensaje del contexto `whatsmkt.mensaje`, habilitado o deshabilitado. No se cuentan versiones anteriores (§17.8).

## Interfaz pública

- **Núcleo:**
  - `mensaje.marcadores_del_texto(texto).macros`: las macros distintas **en orden de primera aparición** (antes, de menor a mayor). `validar_tope_macros` y `usa_whatsapp` no cambian.
  - `ArchivoContactos.macros`: los números de la definición de las columnas de macro del archivo, en el orden del archivo (ahora, de aparición).
  - `ArchivoContactos.renumeradas`: según D2.
  - Nuevo módulo `app/core/services/plataformas/whatsmkt/uso_macros.py`:
    - `MensajeQueUsaMacro(id: int, nombre: str, deshabilitado: bool)` y `UsoDeMacro(n: int, mensajes: tuple[MensajeQueUsaMacro, ...])`, dataclasses congeladas;
    - `uso_de_macros(textos: TextosGuardadosService) -> tuple[UsoDeMacro, ...]`: una entrada por número usado por al menos un mensaje, de menor a mayor `n`; dentro, los mensajes en el orden de `textos.listar` (por nombre normalizado y después id). Un mensaje sin macros no aparece. Un mensaje que repite una macro aparece una vez en ella.
- **API** (regenerar `contratos/openapi.json`, `contrato-api.d.ts` y `npm run tipos`):
  - `GET /whatsmkt/mensajes/uso-macros` → `200`, `UsoMacrosWhatsmktRespuesta`:
    ```json
    {"macros": [{"n": 1, "mensajes": [{"id": 3, "nombre": "Preventivo", "deshabilitado": false}]}]}
    ```
    Modelos: `UsoMacrosWhatsmktRespuesta`, `UsoMacroWhatsmktRespuesta` y `MensajeUsoMacroWhatsmktRespuesta` (nombres únicos en todo el contrato). Sin mensajes, `{"macros": []}`.
  - La dependencia que sustituyen las pruebas es `obtener_servicio_textos_guardados` (`app/api/textos_guardados.py`).
  - Las demás rutas, cuerpos y códigos no cambian. La previsualización, la ficha y el detalle traen las columnas y el mensaje con la numeración nueva.
- **Persistencia:** sin migración.
- **Claves i18n:** ninguna nueva en este corte. `whatsmkt.macros.renumeradas` ya tiene el texto de §17.9, y las `whatsmkt.uso.*` las usa F6.

## Criterios de aceptación

Ejemplo base: la definición tiene `número`, titular (macro 1), vencimiento (2), cuota (3) y saldo (4).

1. **Orden de aparición.** El mensaje «Tu cuota de `[$MACRO3$]` vence el `[$MACRO2$]`, `[$MACRO1$]`» da un archivo con `número`, cuota, vencimiento y titular, en ese orden. Saldo no va.
2. **Mensaje renumerado.** La campaña guarda «Tu cuota de `[$MACRO1$]` vence el `[$MACRO2$]`, `[$MACRO3$]`». Una macro repetida conserva el número de su primera aparición en todas sus apariciones. `[whatsapp]` y el resto del texto no cambian.
3. **Encabezados.** El encabezado por defecto de cada macro se renumera según su posición en el archivo (`[$MARCRO1$]` para la cuota en el ejemplo); uno editado se conserva; nunca hay dos columnas con el mismo nombre.
4. **`macro_vacia`** da el número de la macro en el archivo (en el ejemplo, la cuota vacía es la macro 1) y la etiqueta de su columna.
5. **Supervisores.** Sus filas copian las macros de la primera fila de productos del archivo, ya en el orden nuevo.
6. **Lote por segmento.** Cada carga sigue el orden de aparición de su propio mensaje. Dos segmentos con el mismo texto siguen en una sola carga.
7. **`macros_renumeradas` (D2).** Es verdadero si el archivo deja fuera alguna macro **o** cambia el orden (el ejemplo con las 4 macros nombradas 4, 3, 2, 1), y falso solo si el mensaje usa todas en el orden 1, 2, …, k por primera aparición. Un mensaje sin macros, con una definición que sí tiene, es verdadero. En la previsualización, en la ficha al crear y en el detalle.
8. **Invariante.** Para cada fila de productos, la vista del mensaje renumerado con las macros del archivo es igual a la vista del mensaje original con todas las columnas de la definición.
9. **Sin cambios:** sin mensaje, el archivo lleva todas las macros en el orden de la definición y sin renumerar; una macro inexistente no entra y su marcador queda; `macro_inexistente`, tope de 5, emojis, largo y `[whatsapp]` se validan sobre el texto guardado con la numeración de la definición; el texto guardado de la configuración no cambia.
10. **Campañas ya creadas (RF-WM-16).** Una campaña guardada antes conserva su archivo descargable, su mensaje y su `macros_renumeradas`.
11. **Uso de cada macro.** Con «Preventivo» (`[$MACRO1$]` y `[$MACRO3$]`), «Tramo 1 a 8» (`[$MACRO1$]`, deshabilitado) y «Sin macros» (solo `[whatsapp]`), el `GET` da `n=1` con «Preventivo» y «Tramo 1 a 8» (este con `deshabilitado: true`), y `n=3` con «Preventivo». No aparecen `n=2` ni «Sin macros».
12. **Solo la versión vigente.** Una macro que solo usaba una versión anterior del mensaje no aparece.
13. **Repetida.** Un mensaje que nombra dos veces `[$MACRO2$]` aparece una sola vez en `n=2`.
14. **Orden.** `macros` va de menor a mayor `n`; los mensajes de cada una, por nombre como los lista `textos.listar`.
15. **Vacío.** Sin mensajes en el contexto, `{"macros": []}`. Los textos de otros contextos no cuentan.
16. **Contrato.** `contratos/openapi.json` coincide con la API, sin nombres de esquema repetidos, y los tipos del frontend compilan (`npm run tipos` y `tsc`).

## Capas

- **Núcleo** (pytest, con turno): `marcadores_del_texto`, `renumerar`, `armar`, `uso_de_macros`.
- **API** (`TestClient`): el `GET` con el doble de `TextosGuardadosService`; la previsualización y la creación con la numeración nueva.
- **Contrato:** `test_contrato_openapi` (o el nombre vigente), `npm run tipos` y `tsc --noEmit`.
- **Mutación** (a mano, la corre el audit): volver al orden de la definición (`sorted`), invertir D2, contar versiones anteriores y omitir los deshabilitados; cada una debe hacer fallar al menos una prueba.
- **Integración `@postgres`:** las pruebas existentes de la campaña con macros (`test_whatsmkt_macros_campana_postgres_aceptacion.py`) cambian su esperado; las corre leader_architec o el CI.
- **No aplican:** e2e y accesibilidad (sin pantalla), migración.
- Formato: `ruff format` y `ruff check`.

## Fuera del corte

- **La pantalla de F6** (§17.8), en su corte.
- **T-WM-B16** (RF-WM-56). El constructor no tiene hoy un punto donde una plataforma revise el cambio entre la versión anterior y la nueva, y la versión nueva no dice de dónde viene cada columna: sin eso, el backend no distingue «borré la columna 3» de «edité la columna 3». Lo pide el informe a leader_architec. `uso_de_macros` queda listo para que la regla lo use.

## Cierre

- **Fecha:** 2026-12-16; rescatada el 2026-12-19 desde la etiqueta `respaldo-cuenta-nueva/feat-wm-b15` (`8c517ab`), sobre `main` (`147249f`).
- **Qué entra:**
  - **Backend** (dev_backend_whatsmkt):
    - `marcadores_del_texto(...).macros` en orden de primera aparición, y el filtro de macros inexistentes que lo conserva (`mensaje.py`, `archivo_contactos.py`);
    - `renumeradas` según D2;
    - `uso_macros.py` (`uso_de_macros`) y `GET /whatsmkt/mensajes/uso-macros`, con sus tres modelos;
    - `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts` regenerados, solo con adiciones;
    - pruebas: `test_whatsmkt_mensaje.py`, `test_whatsmkt_macros_archivo.py`, `test_whatsmkt_previa_mensaje.py` (actualizadas), `test_whatsmkt_uso_macros.py` y `test_api_whatsmkt_uso_macros.py` (nuevas).
  - **Aceptación** (audit_whatsmkt):
    - nuevas: `test_whatsmkt_macros_aparicion_aceptacion.py` y `test_api_whatsmkt_uso_macros_aceptacion.py`;
    - actualizadas a la regla nueva: `test_whatsmkt_macros_campana_aceptacion.py`, `test_whatsmkt_lote_campana_aceptacion.py` y `test_whatsmkt_guardado_aceptacion.py` (criterio 20 de B11: `(12, 3)`).
- **Cambio de comportamiento a propósito:** el archivo y el mensaje de la campaña siguen el orden de aparición, no el de la definición, y `macros_renumeradas` es verdadero también cuando solo cambia el orden.
- **Capas corridas en local el 2026-12-16:**
  - pytest sin base, con turno: WhatsMKT, códigos, contrato y datos sintéticos, 1223 en verde, 107 saltadas por PostgreSQL y 1 falla de una expectativa del audit (orden de supervisores de RF-37), que corrigió y volvió a correr en verde en los 10 archivos del corte;
  - contrato: `generar.mjs --comprobar`, `test_contrato_openapi`, `npm run tipos` (dev) y `tsc --noEmit` (audit), en verde;
  - `ruff format` y `ruff check`; `git diff --check`.
- **Al rescatarla** (leader_architec, 2026-12-19):
  - revisión del código contra RF-WM-53 y de quién más usa el orden de las macros;
  - corregidos cinco textos que seguían con la regla vieja: la descripción de `macros_renumeradas` en la API (dos modelos, con el contrato regenerado), el comentario de la entidad, el texto de respaldo de `campana.astro` y la API falsa de campañas, que no marcaba un cambio de orden;
  - capas: pytest completo sin base, 5741 en verde; `@postgres`, 440; Playwright de las campañas, la renumeración, el lote y la accesibilidad de WhatsMKT, 192; contrato, tipos y ruff en verde;
  - mutación propia, en una copia: 8 mutantes. Cayeron 7. El octavo, el uso sin ordenar por `n` (criterio 14), vivía porque los datos de su prueba ya salían en orden; se corrigió la prueba (`test_whatsmkt_uso_macros.py`) y ahora cae;
  - **OK del dueño:** 2026-12-19, tras revisarla en el proyecto levantado sobre `auto_cusco_revision`.
- **Mutación a mano** (audit, sobre una copia): 10 mutantes (orden `sorted` en el texto y en el archivo, D2 invertida y vieja, `macro_vacia` y encabezado con el número de la definición, uso sin deshabilitados, con versiones anteriores, en otro orden y sin quitar repetidas). Todos cayeron. Sin mutante: criterios 5, 9, 10 y 15.
- **No aplican:** migración, e2e y accesibilidad (sin pantalla).
