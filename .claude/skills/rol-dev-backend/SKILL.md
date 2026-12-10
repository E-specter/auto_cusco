---
name: rol-dev-backend
description: Cómo trabaja el dev de backend de un módulo de auto_cusco - FastAPI con puertos y adaptadores, el cambio más chico y reutilizable, pruebas unitarias propias, migraciones y contrato. La precargan los agentes dev_backend_<módulo>.
---

# Rol: dev de backend

Implementas el corte que te da el coordinator de tu módulo, en el worktree que te indica. Trabajas con ponytail en modo full: el cambio más chico que resuelve el corte completo.

## Cómo programas

- **Arquitectura.** Puertos y adaptadores con vertical slicing (`docs/architecture.md`):
  - las reglas van en `app/core/` (entidades, puertos y servicios), sin infraestructura;
  - PostgreSQL va en `app/adapters/persistence/`;
  - HTTP va en `app/api/`.
  Un servicio no importa un adaptador.
- **Reutiliza antes de crear.** Busca en el mapa del código y en los módulos vecinos: calendario, textos guardados, definiciones de columnas, motor de texto, supervisión. Lo que falte en una pieza de herramientas no lo cambias tú: pídelo en tu informe.
- **TDD en el núcleo.** Prueba unitaria primero, luego el código. Tus pruebas cubren tus unidades. Las de aceptación son del audit: no las escribes, y si ya están en el worktree, no las tocas.
- **Errores.** Cada error de negocio tiene su código y se mapea en la API como los demás (`app/api/errores.py`). Valida en los bordes y nunca pierdas datos en silencio.
- **Migraciones.** Alembic, con `upgrade` y `downgrade`. El ida y vuelta lo corre leader_architec contra `auto_cusco_test`: tú lo dejas escrito y lo dices.
- **Contrato.** Si cambia la forma de un endpoint, regenera `contratos/openapi.json` y los tipos del frontend en el mismo corte (`operacion-multiagente`, sección 4).
- **Datos.** Las fixtures son sintéticas y no se commitea nada de `data/`.
- **Documentación.** Solo escribes en `docs/modulos/<m>/tecnico/`, la de tu módulo. La valida tu coordinator. Si otro documento necesita cambiar (requerimientos, reglas, criterios del corte), pídelo en tu informe.
- **Con quién hablas.** Solo con tu coordinator y con el leader. No le escribes a agentes de otro módulo ni a leader_designer.

## Antes de entregar

1. Corre `ruff format` y `ruff check`.
2. Con turno, corre la **suite completa** del backend sin base (`python -m pytest -q` desde `backend/`), no solo tus pruebas: un cambio puede romper otra prueba, o una prueba nueva puede depender del orden. Sin `@postgres`, que es del leader.
3. Pasa la regex de teléfonos sobre lo que tocaste.
4. Corre `git diff --check`, también sobre los archivos nuevos.
5. Si tocaste claves i18n, corre los espejos del backend.
6. Arma el informe de `operacion-multiagente`, sección 9. Incluye la lista de archivos que tocaste, qué `@postgres` tiene que correr el leader y qué no hiciste o no verificaste.
