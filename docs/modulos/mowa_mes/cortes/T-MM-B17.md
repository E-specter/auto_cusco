# T-MM-B17 — Las sustituciones de dependencias que se fugan entre pruebas

Corte de mowa_mes que lleva coordinator_mowa_mes. Solo pruebas del backend: el producto no cambia.

- **Complejidad:** baja.
- **Base:** `main` (`6ee308b`), rama `fix-mm-b17`, worktree `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_mmb17`.
- **Sin audit:** la aceptación es la corrida con base en una sola sesión, que hace leader_architec.

## Problema

37 pruebas `@postgres` fallan si corren en la misma sesión de pytest que la suite sin base, y solas pasan:

- `test_mowa_mes_campanas_postgres.py`: 24;
- `test_mowa_mes_descartadas_postgres.py`: 11;
- `test_mowa_mes_conciliacion_v2_postgres.py`: 2.

Los errores: «No existe la version de speech», «No existe la campana», conteos distintos y `limite_mensual_excedido` que falta.

## Causa

- Varias pruebas usan un helper de otro archivo que pone `app.dependency_overrides`, pero no heredan la limpieza de ese archivo: un `autouse` solo vale en su módulo. Dos ejemplos:
  - `test_api_mowa_mes_conciliacion_v2.py` usa `_cliente` de `test_api_mowa_mes_campanas.py`;
  - `test_mowa_mes_archivados_campana.py` usa `_campanas_api` de `test_api_mowa_mes_adicionales.py`.
- Las sustituciones quedan puestas, y las `@postgres` que corren después hablan con servicios en memoria.
- Primera vuelta: se parcharon `conciliacion_v2` y `speech_v2` cada uno por su lado, y las 37 fallas siguieron. Lo encontró leader_architec con un registro temporal de la prueba que termina sin vaciar las sustituciones.

## Arreglo

Un fixture `autouse` al final de `backend/tests/conftest.py`, `restaurar_dependencias`. Después de cada prueba, deja `app.dependency_overrides` como estaba antes. Vale para toda la suite, así que el patrón no puede repetirse en otro archivo. Los dos parches locales de la primera vuelta se revierten.

## Criterios de aceptación

1. Tras cada prueba de la suite, `app.dependency_overrides` vuelve a lo que tenía antes de esa prueba.
2. No quedan parches locales de la primera vuelta en `conciliacion_v2` ni en `speech_v2`.
3. La suite sin base sigue en verde.
4. La suite completa con base, en una sola sesión, pasa entera contra `auto_cusco_test`. La corre leader_architec.

## Capas

- Sin base, con turno: la suite completa.
- `ruff format` y `ruff check`.
- Suite con base en una sola sesión: solo leader_architec.

## Fuera del corte

- El producto, el contrato y quitar las limpiezas locales que ya existían en otros archivos. Siguen siendo correctas, aunque ahora sobran.

## Cierre

- **Qué entró:**
  - el fixture `autouse` `restaurar_dependencias` al final de `backend/tests/conftest.py`, con el texto que comprobó leader_architec;
  - los parches locales de la primera vuelta, en `conciliacion_v2` y `speech_v2`, se revirtieron.
- **Vueltas:** dos. En la primera se parcharon los dos archivos por su lado, y las 37 fallas siguieron en la corrida con base. leader_architec halló la causa general y el arreglo en la raíz.
- **Audit:** no hubo, por decisión de leader_architec. Tampoco hay prueba nueva que romper a propósito.
- **Verificación del dev:**
  - suite sin base: 5498 pasan, 431 skipped, 0 fallan;
  - `ruff format`, `ruff check` y `git diff --check`: limpios.
- **Verificación final (leader_architec):** suite completa con base en una sola sesión, contra `auto_cusco_test`, con este mismo `conftest.py` y el arreglo de B14: 5929 de 5929, y la base queda en `head`.
- **OK del dueño:** 2026-12-15. Solo cambian pruebas, así que no hubo revisión con el túnel. Va en un solo PR con T-WM-B14, que su verificación final necesita.
