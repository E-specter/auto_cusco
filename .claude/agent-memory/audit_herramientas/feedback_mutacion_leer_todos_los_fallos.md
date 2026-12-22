---
name: mutacion-leer-todos-los-fallos
description: Al resumir una mutación, lista todos los títulos fallidos del log con grep; un head -N corta la lista y puede hacer parecer que una prueba sobrevive
metadata:
  type: feedback
---

Al leer el log de una corrida de mutación, saca todos los títulos fallidos con `grep -E "^\s+[0-9]+\) "` y cuenta con el resumen de Playwright (`N failed`). No uses `head -40` sobre la salida con el error de cada prueba: cada fallo ocupa unas 4 líneas y la lista se corta.

**Why:** en T-HI-F33, con M2 (quitar la espera de `irDespues`), la lista cortada mostró 10 fallos y el resumen decía 12. Pensé que «dos pulsaciones» sobrevivía y tuve que correr un diagnóstico para descubrir que sí falla (el foco queda en el nombre).

**How to apply:** tras cada mutación, compara el número de `N failed` con los títulos listados antes de afirmar qué pruebas la matan o si una sobrevive. La tabla de mutaciones debe salir de esos títulos completos.
