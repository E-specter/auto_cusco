---
name: copia-head-incluir-frontend-i18n
description: La copia git archive de HEAD para correr pruebas debe incluir frontend/src/i18n; sin eso la prueba de criterio 21 de guardado falla por el archivo que falta, no por el código
metadata:
  type: feedback
---

Al correr mis pruebas contra una copia de `HEAD` (`git archive HEAD backend contratos`), la copia tiene que traer también `frontend/src/i18n`. `test_whatsmkt_guardado_aceptacion.py` lee `es.json` del frontend (criterio 21); sin esa carpeta falla con `FileNotFoundError`, y eso no dice nada del código.

**Why:** en la corrida de T-WM-B15 fase 1 esa prueba salió roja solo por la copia (26 fallos, uno de ellos así). Confundir un fallo de la copia con uno de la regla cuesta una vuelta de turno.

**How to apply:** al armar la copia de base, incluir `frontend/src/i18n` (o cualquier carpeta que una prueba lea por ruta relativa al repo). Antes de leer un fallo, mirar si es `FileNotFoundError` sobre una ruta del repo.
