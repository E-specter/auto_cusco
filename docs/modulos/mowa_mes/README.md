# Módulo mowa_mes

Es el conector de SMS por MOWA MES, el primer conector del proyecto. Cubre la configuración, el speech, las campañas con sus descartadas y pendientes, la conciliación y el seguimiento.

## Dónde está

- **Backend:**
  - `backend/app/core/services/plataformas/mowa_mes/`;
  - `backend/app/adapters/output/plataformas/mowa_mes/`;
  - `backend/app/api/mowa_mes*.py`.
- **Frontend:**
  - `frontend/src/pages/mowa-mes/`;
  - las specs `frontend/e2e/mowa-mes-*.spec.ts`, con `api-falsa-mowa-mes.ts`, `api-falsa-gsm7.ts` y `fixtures-gsm7.ts`.
- **Documentos:**
  - [requerimientos-mowa-mes.md](../../requerimientos-mowa-mes.md) y RF-37 a RF-41 de [atomics-requirements.md](../../atomics-requirements.md);
  - [mowa-mes.md](../../mowa-mes.md) y [mowa-mes-interfaz.md](../../mowa-mes-interfaz.md);
  - [plan.md](plan.md), [tareas.md](tareas.md) y el [historial/](historial/), con las revisiones y los planes por corte C2 a C11.
  - Las tareas hechas están en el [tablero archivado](../../agents/historial/tasks-hasta-2026-12-10.md), en la sección «Módulo `mowa_mes`» y en las filas `T-MM`.
- **Claves de prueba:** el GSM-7 y su prueba de oro, y los ids de MES sintéticos, que van en `990000xxx`.

## Dónde quedó (2026-12-10)

El conector está completo en main. El speech usa el editor común desde la fase A2 del motor.

## Qué sigue

Una tarea chica de interfaz: quitar el aviso de transición de la configuración (T-MM-F14). Un pedido nuevo del usuario abre una fila en [tareas.md](tareas.md).
