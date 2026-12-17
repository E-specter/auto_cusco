---
name: criterios-y-corridas-lecciones
description: Cuatro tropiezos al escribir criterios y dar corridas por buenas (criterio que choca con «Fuera del corte», turno agotado que sale con 0, contraste en :hover, turno huérfano tras un límite de uso)
metadata:
  type: feedback
---

- Releer cada criterio contra «Fuera del corte» antes de lanzar.
  **Why:** en T-HI-F30 el criterio 9 pedía el foco en la línea del editor, que el mismo corte dejaba fuera; el audit escribió una prueba imposible.
- Dar una corrida por buena solo si su log trae el resultado de las pruebas, no por el código de salida.
  **Why:** un bucle de espera del turno que se agota puede salir con 0 sin haber corrido nada.
- En un corte de color, pedir el contraste también en `:hover` y `:focus`.
  **Why:** en CO-1 el reposo cumplía y el `:hover` quedaba en 4,36:1.
- Tras un límite de uso, revisar primero los logs y el turno; una tanda cortada se repite entera.
  **How to apply:** un turno huérfano se suelta solo si no quedan procesos y leader_architec lo pide.

Ver [[migracion-nueva-y-cabeza-alembic]].
