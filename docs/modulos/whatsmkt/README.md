# Módulo whatsmkt

Es el conector de campañas de WhatsApp por WhatsMKT. Cubre la configuración, los mensajes, las campañas con sus archivos y adjuntos, la programación y el seguimiento con su informe.

## Dónde está

- **Backend:**
  - `backend/app/core/services/plataformas/whatsmkt/`;
  - `backend/app/adapters/output/plataformas/whatsmkt/`;
  - `backend/app/api/whatsmkt*.py`: configuración, adjuntos, campañas, programación y seguimiento.
- **Frontend:**
  - `frontend/src/pages/whatsmkt/`;
  - `frontend/src/lib/api-whatsmkt.ts`;
  - las specs `frontend/e2e/whatsmkt-*.spec.ts`, con sus APIs falsas `api-falsa-whatsmkt*.ts`.
- **Documentos:**
  - [requerimientos-whatsmkt.md](../../requerimientos-whatsmkt.md), que tiene los RF-WM;
  - [whatsmkt-interfaz.md](../../whatsmkt-interfaz.md);
  - [plan.md](plan.md), [tareas.md](tareas.md) y el [historial/](historial/).
  - Las tareas hechas están en el [tablero archivado](../../agents/historial/tasks-hasta-2026-12-10.md), en las filas `T-WM`.
- **Datos reales:** los ejemplos de `data/whatsmkt/` solo se leen por su estructura y con conteos.

## Dónde quedó (2026-12-11)

- **En main hasta la fase A3 del motor:** el mensaje ya usa el editor común en el contexto `whatsmkt.mensaje`, sin funciones (T-WM-B9, B9b y F4; el último commit es `d23a8ce`).
- **La fase B** (RF-WM-45 a 52) suma al mensaje las variables de la cartera con sus funciones. Insertar una variable crea una columna macro o reusa una idéntica. Las reglas:
  - una columna existente nunca se modifica;
  - hay un tope de 5 macros por mensaje;
  - el guardado es conjunto: primero la definición y después el mensaje, con reintento ante el 409.
- **El plan de la fase B** está en el §6 de [plan.md](plan.md).
- **Auditoría de completitud:** las 24 filas hechas tienen su commit. Quedan dos pedidos a medias: ir y volver a la configuración (T-WM-F8, con su regla ya escrita en el §5 de la interfaz) y la lista con tope de 500 campañas (T-WM-B12).
- **T-WM-F7 (2026-12-10):** el error del texto de la foto con medidas incorrectas está corregido en la rama `fix-wm-f7`. `textoDeErrorAdjunto` llena `ancho` y `alto`, y si falta un parámetro muestra el `detail` del servidor. Las specs del audit cubren los errores de la foto y de `adjunto_peso`. Corte: [cortes/T-WM-F7.md](cortes/T-WM-F7.md); las tareas cerradas desde hoy están en [historial/tareas-hechas.md](historial/tareas-hechas.md).
- **T-WM-F8 (2026-12-11):** ir y volver a la configuración desde la campaña, en la rama `feat-wm-f8`. «Editar en la configuración» va en cada fila de mensajes y junto al `select` global; la configuración acepta `?volver=` con su aviso y la confirmación de descartar, y `?ir=` lleva al segmento, a los mensajes globales o al WhatsApp. Corte: [cortes/T-WM-F8.md](cortes/T-WM-F8.md). Quedan como deuda la carrera al montar los mensajes (T-WM-F9) y el viaje encadenado configuración → herramienta → configuración (T-WM-F10).

## Qué sigue

La fase B, en este orden: D2 y B10 en paralelo, después B11, y al final F5 y F6 en serie. Detalle en [tareas.md](tareas.md).
