# T-HI-B9 — Versión base al guardar una versión de columnas, y validar sin escribir

Corte de backend del módulo herramientas (2026-12-16), rescatado el 2026-12-19.

## Objetivo

Cerrar el límite conocido de T-WM-B11 ([cortes de whatsmkt](../../whatsmkt/cortes/T-WM-B11.md), «Límite conocido»): un guardado del constructor de columnas que cae entre la comprobación y la escritura de un guardado conjunto de WhatsMKT no se detecta, porque `agregar_version` no tiene versión base. Y dar una forma pública de validar una definición sin escribirla, para que `GuardadoDeMensajeService` deje de usar `_validar`, que es privado.

- **RF:** RF-51 (versionado de definiciones), RF-72 (reglas de la plataforma al validar).
- **Complejidad:** alta (concurrencia). Lleva mutación.
- **Base:** rama `feat-hi-b9`, desde `main`.

## Interfaz pública

Todo en el núcleo. **La API HTTP y `contratos/openapi.json` no cambian:** `POST /definiciones-columnas/{id}/versiones` sigue sin versión base. El 409 que ve un usuario lo arma quien llama al servicio (WhatsMKT, con su `definicion_desactualizada`).

- **Excepción nueva** en `app.core.entities.definiciones_columnas`:
  ```python
  class VersionVigenteCambio(Exception):
      def __init__(self, definicion_id: int, version_base: int, vigente: int) -> None: ...
      # atributos: definicion_id, version_base, vigente
  ```
- **Servicio** `DefinicionesColumnasService` (`app/core/services/definiciones_columnas/servicio.py`):
  - `agregar_version(definicion_id: int, dato: Any, version_base: int | None = None) -> VistaDefinicion`;
  - `validar_version(definicion: DefinicionGuardada, dato: Any) -> None`: valida `dato` como versión nueva de `definicion` (su nombre y su plataforma), igual que `agregar_version`, sin escribir nada. Lanza `DefinicionInvalida` con todos los problemas.
- **Puerto** `RepositorioDefinicionesPort.agregar_version(definicion_id: int, contenido: Mapping[str, Any], version_base: int | None = None) -> VersionDefinicion | None`. Con `version_base`, compara con la vigente **dentro del mismo bloqueo** de la definición que ya toma, y lanza `VersionVigenteCambio` si no coincide.
- El repositorio en memoria de las pruebas (`backend/tests/definiciones_memoria.py`) sigue la misma regla.

## Criterios de aceptación

1. Sin `version_base`, `agregar_version` se comporta como hoy: la versión siguiente queda vigente.
2. Con `version_base` igual al número de la vigente, guarda la versión `vigente + 1` y la devuelve como vigente.
3. Con `version_base` distinta de la vigente (menor o mayor), lanza `VersionVigenteCambio` con `definicion_id`, la `version_base` pedida y el número de la vigente de ahora.
4. En el caso 3 no se escribe nada: la definición conserva sus versiones y su `actualizado_en`.
5. Con una definición que no existe, `agregar_version` lanza `DefinicionNoEncontrada`, con o sin `version_base`.
6. Si el dato es inválido, lanza `DefinicionInvalida` aunque `version_base` esté desactualizada, y no escribe nada.
7. **Concurrencia (`@postgres`):** dos `agregar_version` a la vez, desde conexiones distintas, con la misma `version_base` igual a la vigente: exactamente una guarda (`vigente + 1`) y la otra recibe `VersionVigenteCambio` con `vigente` igual al número que guardó la primera. Ninguna versión queda con número repetido ni salteado.
8. **Postgres,** caso simple: los criterios 2 a 4 se cumplen también con `RepositorioDefinicionesPostgres`.
9. `validar_version` con un dato válido devuelve `None` y no escribe: las versiones y `actualizado_en` no cambian.
10. `validar_version` con un dato inválido lanza `DefinicionInvalida` con los mismos problemas que `agregar_version` daría para ese dato y esa definición: entre ellos, un nombre distinto al de la definición, una plataforma distinta a la suya y una regla de su plataforma que no se cumple (RF-72).
11. `POST /definiciones-columnas/{id}/versiones` responde como hoy (201, 400, 404), y la prueba que compara `contratos/openapi.json` con la API sigue en verde sin regenerarlo.
12. El código de WhatsMKT no cambia en este corte: sus pruebas sin base siguen en verde con el puerto nuevo.

## Capas

- Núcleo con dobles (servicio y repositorio en memoria): criterios 1 a 6, 9 y 10.
- Integración `@postgres` contra `auto_cusco_test`: criterios 7 y 8. **Las corre leader_architec**, al cerrar.
- API con `TestClient`: criterio 11. Contrato: la prueba del `openapi.json`.
- Mutación (concurrencia): el audit rompe la comparación del servicio y del repositorio en memoria y corre sus pruebas. Para el repositorio postgres (sacar la comparación del bloqueo, quitar `with_for_update`, comparar con `>=`), deja la lista de mutaciones y el resultado esperado, y leader_architec las corre con la `@postgres`.
- `ruff format` y `ruff check`.
- De otros módulos: las pruebas de whatsmkt que usan `agregar_version` o `definiciones_memoria.py` (`test_whatsmkt_guardado*.py`, `test_api_whatsmkt_*`).

## Fuera del corte

- `version_base` en el cuerpo de `POST /definiciones-columnas/{id}/versiones` y un 409 HTTP propio de Columnas: pediría un código nuevo, sus textos y la pantalla.
- La adopción en `GuardadoDeMensajeService` (pasar `version_base` y usar `validar_version`): entra con T-WM-B16.

## Mutación

Servicio y repositorio en memoria (audit, fase 2): 14 mutaciones, 13 mueren y 1 es equivalente (comparar con `len(versiones)`: la numeración es contigua). La que sobrevivía (guardar sin mover `actualizado_en`) murió al fortalecer el criterio 2.

Repositorio postgres, para leader_architec con las `@postgres` (revisadas a ojo, sin correr):

- **P1:** comparar con una lectura de la vigente anterior al `with_for_update`. La mata `test_criterio_7_la_version_base_espera_el_bloqueo…` (bloqueo retenido desde otra conexión); la de dos hilos, solo a veces.
- **P2:** quitar `.with_for_update()`. La misma prueba.
- **P3:** `>=` en vez de `!=`. La mata el criterio 8.
- **P4:** ignorar `version_base` en el repositorio. Criterios 7 y 8.
- **P5:** comparar después del insert, dentro del mismo `begin()`: equivalente (el `raise` deshace la transacción).
- **P6:** `with_for_update(nowait=True)` o `skip_locked=True`. La prueba del bloqueo retenido.
- **P7:** quitar `actualizado_en=clock_timestamp()`. Hoy sobrevive con postgres: el criterio 8 solo lo mira en el fallo. Falta la aserción de `actualizado_en` mayor tras guardar en `test_criterio_8`; el audit no la sumó porque no puede correrla.

## Cierre

- **dev_backend_herramientas:** `backend/app/core/entities/definiciones_columnas.py`, `backend/app/core/ports/repositorio_definiciones_port.py`, `backend/app/adapters/persistence/repositorio_definiciones_postgres.py`, `backend/app/core/services/definiciones_columnas/servicio.py`, `backend/tests/definiciones_memoria.py`, `backend/tests/test_definiciones_version_base.py`, `backend/tests/test_definiciones_version_base_postgres.py`.
- **audit_herramientas:** `backend/tests/test_definiciones_version_base_aceptacion.py`, `backend/tests/test_definiciones_version_base_postgres_aceptacion.py`.
- **coordinator_herramientas:** este archivo.
- **Veredicto del audit:** aprobado con observaciones. Criterios 1 a 6 y 9 a 12 en verde (288 pruebas del corte y de whatsmkt, 0 fallos; contrato sin regenerar). Los criterios 7 y 8 son `@postgres`: quedan para leader_architec, con P1 a P7.
- **Atajo:** sin `version_base`, el servicio llama al repositorio con dos argumentos (comentario `shortcut:`), porque tres dobles de whatsmkt tienen la firma vieja. Se quita cuando whatsmkt adopte `version_base`.
- **Fuera:** la adopción en `GuardadoDeMensajeService` y los tres dobles de whatsmkt.
- **Al rescatarla** (leader_architec, 2026-12-19, desde la etiqueta `respaldo-cuenta-nueva/hi-b9`, sin cambios en el código del producto):
  - **capas:** pytest completo sin base, 5769 en verde; `@postgres`, 448; ruff en verde. Después se sumó el caso de la base 0 a dos pruebas, y se repitieron las cuatro de la versión base, 38 en verde;
  - **mutación propia:** 9 mutantes en una copia, con las `@postgres` del corte. Cayeron 8; tomar la base 0 como ausente sobrevivía, y cae con el caso nuevo;
  - **sin pantalla:** no hay capturas ni nada que revisar a mano; el comportamiento visible no cambia hasta T-HI-B10 y T-WM-B16;
  - **OK del dueño:** 2026-12-21. No tiene pantalla: el dueño la aprobó con el informe de las pruebas.
