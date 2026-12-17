# T-HI-B12 — Guardar una versión usa siempre la firma completa del repositorio

Corte de backend del módulo herramientas, en la entrega de integración (2026-12-16). Quita el `shortcut:` que dejó T-HI-B10, porque los dobles de WhatsMKT ya aceptan los argumentos nuevos (T-WM-B16).

- **Complejidad:** normal. Es una limpieza interna: sin contrato, sin migración y sin cambio de comportamiento.
- **Base:** rama `hi-b12`, desde `entrega-integracion` `dc6ba0b`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-b12`.

## Qué cambia

`DefinicionesColumnasService.agregar_version` llama siempre a `RepositorioDefinicionesPort.agregar_version(definicion_id, contenido, version_base=…, bajo_bloqueo=…)`, con `version_base` en `None` si el cliente no la mandó y con `bajo_bloqueo` siempre puesto. Salen el `shortcut:` y el diccionario `extra`.

## Criterios de aceptación

1. Sin versión base, sin `origen` y sin revisor, el repositorio recibe `version_base=None` y un `bajo_bloqueo` que se puede llamar, y la versión se guarda igual que antes.
2. Con versión base, con `origen` o con revisor, todo sigue como en T-HI-B10: el 409, el rango y los repetidos de `origen`, y el veto, sin escribir.
3. No queda ningún `shortcut:` en `definiciones_columnas/`, ni un doble de `RepositorioDefinicionesPort.agregar_version` con la firma de antes.

## Capas

- pytest sin base: `test_definiciones_*`, `test_api_definiciones_*`, `test_codigos_texto_enriquecido.py` y todas las `test_whatsmkt_*` y `test_api_whatsmkt_*`.
- `ruff format` y `ruff check`.
- `@postgres`, para leader_architec: `test_definiciones_version_origen_postgres.py` y `test_definiciones_b10_postgres_aceptacion.py`.
- Sin mutación.

## Fuera del corte

- Los dobles de WhatsMKT: todos aceptan ya la firma completa y no se tocan.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-b12`, `hi-b12`.
- **dev_backend_herramientas:** `backend/app/core/services/definiciones_columnas/servicio.py` y `backend/tests/test_definiciones_version_origen.py`.
- **audit_herramientas:** `backend/tests/test_definiciones_version_base_aceptacion.py`, el único doble que seguía con la firma de antes.
- **coordinator_herramientas:** este archivo.
- **Veredicto del audit:** los tres criterios en verde. Encontró dos faltas de formato, ya corregidas.
- **Corridas:** pytest sin base, 1484 en verde y 166 saltadas por `@postgres`; tras corregir el formato, 47 de los dos archivos tocados. `ruff format --check` y `ruff check` limpios en `app` y `tests`.
- **`@postgres`,** por leader_architec, con la rama adelantada a `e0839b4`: las 538 del sistema en verde y `alembic check` sin cambios.
- La prueba nueva del dev falla con el servicio de antes.
- **Efecto:** todo guardado lee la versión base bajo el bloqueo, también sin `origen` ni revisor: una consulta más por guardado.
- **OK del dueño:** al cerrar la entrega.
