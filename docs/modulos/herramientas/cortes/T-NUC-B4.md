# T-NUC-B4 — El valor original de una incidencia sin `.0`

Corte del núcleo que lleva coordinator_herramientas, en la entrega de integración (2026-12-16). Fila en `docs/agents/tasks.md` (CG-11 de T-UX-1).

## Objetivo

Un número entero leído de Excel llega como `float` (`1234567.0`), y el «Valor original» de su incidencia se guarda y se muestra en `/cargas` con `.0`. Debe escribirse sin `.0`, con la misma regla que `normalizar_texto` (`app/core/services/ingesta_sabana/reglas.py`): un `float` entero se escribe como entero.

- **Causa:** el normalizador pasa el crudo tal cual a `Incidencia.valor_original`, y lo pasan a texto con `str()` dos lugares: `_texto` de `app/adapters/persistence/repositorio_cargas_postgres.py` (al guardar) y `app/api/cargas.py` (al responder, `valor_original=None if valor is None else str(valor)`).
- **Complejidad:** baja. Sin mutación.
- **Base:** rama `nuc-b4`, desde `entrega-integracion` `ec53646`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_nuc-b4`.

## Interfaz pública

- **Una sola función del núcleo** convierte el valor original a texto, y la usan los dos lugares de arriba. Va en `app/core/services/ingesta_sabana/reglas.py`, junto a `normalizar_texto`: `texto_de_valor_original(valor: Any) -> str | None`.
  - `None` da `None`; una `date` (o `datetime`), su `isoformat()`; un `float` entero, `str(int(valor))`; lo demás, `str(valor)`. **Sin** `strip` ni otro cambio: es el valor original.
- `GET` de las incidencias de una carga (`app/api/cargas.py`) y lo guardado en `incidencia.valor_original` dan el mismo texto.
- Sin migración, sin cambio de contrato: el campo sigue siendo `str | None`.

## Criterios de aceptación

1. `texto_de_valor_original(1234567.0)` es `"1234567"`, y `texto_de_valor_original(-5.0)` es `"-5"`.
2. Un `float` no entero queda como `str()`: `12.5` da `"12.5"`.
3. Un texto no se toca: `"1234567.0"` y `"  007 "` quedan tal cual.
4. `int`, `date` y `None` quedan como hoy: `42` da `"42"`, `date(2026, 1, 31)` da `"2026-01-31"`, `None` da `None`.
5. **Regresión, de punta a punta:** una sábana sintética con un documento numérico de 7 dígitos (`float`, como lo entrega el lector de Excel) en una celda que genera incidencia guarda y devuelve en la API `valor_original` sin `.0`. La prueba falla en `ec53646`.
6. `_texto` de la persistencia y `app/api/cargas.py` llaman a `texto_de_valor_original`; no queda otro `str()` del valor original.
7. Las incidencias ya guardadas no cambian: no hay migración ni script.

## Capas

- Núcleo: criterios 1 a 4.
- API con `TestClient` (repositorio en memoria): criterio 5, en lo que devuelve la API.
- Integración `@postgres`: criterio 5, en lo que se guarda. La corre leader_architec.
- `ruff format` y `ruff check`. Contrato: `test_contrato_openapi.py` sin regenerar.
- Datos sintéticos: el documento de la prueba no es real, y si tiene 9 dígitos sigue la regla `900000xxx`.

## Fuera del corte

- Reescribir las incidencias ya guardadas.
- Cambiar cómo el normalizador o el lector leen las celdas.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_nuc-b4`, `nuc-b4`, desde `entrega-integracion` `ec53646`.
- **dev_backend_herramientas:** `backend/app/core/services/ingesta_sabana/reglas.py` (`texto_de_valor_original`), `backend/app/adapters/persistence/repositorio_cargas_postgres.py` (se borra `_texto`), `backend/app/api/cargas.py`, `backend/tests/test_sabana_reglas.py`, `backend/tests/test_api_cargas.py` (la expectativa vieja `"98765432.0"` era el defecto), `backend/tests/test_repositorio_cargas_postgres.py` (`@postgres`).
- **audit_herramientas:** `backend/tests/test_valor_original_aceptacion.py`, `backend/tests/test_valor_original_postgres_aceptacion.py` (`@postgres`).
- **Veredicto del audit:** aprobado, salvo lo `@postgres`. Criterios 1 a 4, 6 y 7 en verde; el 5 en la API, en verde, y en rojo en `ec53646` (`'1234567.0' == '1234567'`). El lector real (`LectorCalamine`) entrega `1234567.0` como `float` en una celda entera. Sin mutación pedida; el audit hizo 5 y murieron 4: la del guardado (volver a `str()` en la persistencia) solo la mata la `@postgres`.
- **Para leader_architec:** `test_valor_original_postgres_aceptacion.py` y `test_repositorio_cargas_postgres.py -k valor_original`.
