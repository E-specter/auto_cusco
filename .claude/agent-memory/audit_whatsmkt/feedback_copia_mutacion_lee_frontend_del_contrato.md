---
name: copia-mutacion-lee-frontend-del-contrato
description: La copia de mutacion del backend debe llevar frontend/src/lib/contrato-api.d.ts; el test de contrato lo lee desde la raiz (T-WM-B17)
metadata:
  type: feedback
---

El test de contrato de T-WM-B17 (`test_whatsmkt_contacto_contrato_aceptacion.py`) lee `ROOT / "frontend" / "src" / "lib" / "contrato-api.d.ts"`, con `ROOT = parents[2]`. Una copia de mutacion que solo trae `backend/` y `contratos/` falla la linea de base con `FileNotFoundError` y tapa todo lo demas.

**Why:** en la primera corrida de mutaciones la base salio en rojo (1 fallo) por la copia, no por el codigo. Parecia un hallazgo y no lo era.

**How to apply:** al armar la copia de mutacion del backend, copiar tambien ese archivo a la misma ruta relativa. Exigir que la linea de base salga en verde antes de leer cualquier fallo de mutante (ya lo pide `feedback_copia_mutacion_incluye_lo_que_lee_fuera_de_backend` de audit_herramientas).
