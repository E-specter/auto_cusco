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

**Auditoría de completitud:** las 42 filas hechas tienen su commit y cada RF su prueba; no hay nada roto ni a medias. Quedaron pendientes de las revisiones C10 y C11 sin fila (ahora T-MM-B16 y T-MM-S1), dos claves sin uso y el plan viejo.

**T-MM-B17 (2026-12-14):** varias pruebas usaban helpers de otro archivo que ponen `app.dependency_overrides`, sin la limpieza de ese archivo (por ejemplo, `conciliacion_v2` y `archivados_campana`). Por eso fallaban 37 `@postgres` al correr en la misma sesión que la suite sin base. Ahora un fixture `autouse` de `backend/tests/conftest.py` restaura las sustituciones después de cada prueba.

## Qué sigue

**M-3 y T-MM-F21 (2026-12-17, T-UX-1):** la configuración tiene un panel por tema, cada uno con su «Guardar», índice, pie fijo y aviso antes de salir con cambios ([corte](cortes/M-3.md)). El panel «Plataforma» ya no existe y el tamaño máximo se escribe en MB. Verificado; faltan las capturas y el OK del dueño, que van con la entrega. **Sigue M-1, la campaña,** que enlaza a la configuración con `?volver=/mowa-mes/campana`: la configuración ya lo recibe. El bloque del WhatsApp de la campaña lo hace WhatsMKT en W-1, como pieza compartida. Después, M-2.

**T-GES-B1 (2026-12-16):** cada fila cargada guarda si se envió (`mowa_mes_fila_cargada.enviado`, migración `a7d3e1c8f025`), base del historial de gestiones ([corte](cortes/T-GES-B1.md)). Verificado, con las `@postgres`. La vista `gestion` es T-GES-B2, de herramientas.

**T-MM-B19 y F20 (2026-12-16, T-UX-3):** MOWA MES lee el WhatsApp de contacto de Herramientas › Datos de contacto y pierde su columna (migración `c5a9d2e7f418`, [corte](cortes/T-MM-B19.md)). La configuración ya no tiene el campo: avisa cuando falta el número, con un enlace de ida y vuelta ([corte](cortes/T-MM-F20.md)). Los dos están verificados; faltan las capturas y el OK del dueño, que van con la entrega.

**T-MM-F17 a F19 (2026-12-16, T-UX-2):** en la campaña, «Opciones de MES» en vez de «Herramientas» y la guardia sin cantidad en `notice--info` con texto nuevo; en el seguimiento, «Datos del formulario de MES» con «Copiar», que la campaña y el seguimiento arman con `src/scripts/mowa-mes-datos-copiables.ts` ([corte](cortes/T-MM-F17.md)). Después sigue la entrega de pulido (§0 de `mowa-mes-interfaz.md`).

**T-MM-F14 y F16 (2026-12-15):** sin el aviso de transición en la configuración y sin tres claves sin uso, y el panel Plataforma ya no desborda 2 px a 360 (grilla con `min(18rem, 100%)`). r1 y r2 aprobadas por diseño; OK del dueño el 2026-12-15 ([corte](cortes/T-MM-F14.md)).

Tareas chicas: T-MM-B16; y T-MM-F15, de prioridad baja. Un pedido nuevo del usuario abre una fila en [tareas.md](tareas.md).
