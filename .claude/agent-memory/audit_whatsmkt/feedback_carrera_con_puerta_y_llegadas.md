---
name: carrera-con-puerta-y-llegadas
description: Para probar un candado en una carrera, contar cuantas escrituras llegan a la puerta mientras la primera la retiene, no esperar un tiempo fijo; prueba deterministica sin sleep frágil (T-WM-B11 criterio 14)
metadata:
  type: feedback
---

Una prueba de carrera con candado se decide por la **llegada**: un doble de escritura cuenta las entradas y se detiene en un `threading.Event` (la puerta). La prueba espera a que llegue la primera, lanza la segunda y mira durante una ventana corta (1 s) si la segunda entra a la escritura. Con el candado, la segunda se queda fuera; sin el, entra y el contador pasa a 2.

**Why:** en T-WM-B11 (criterio 14) el candado es `threading.Lock` y la comparacion de version es lo que da el 409. Si la prueba solo mirara el resultado final, podria pasar por suerte; contando llegadas, el fallo al quitar el candado es determinista.

**How to apply:**
- Doble de escritura: incrementa un contador bajo su propio lock, marca `primera_llego` y espera la puerta con `timeout` (nunca sin plazo, para que una prueba colgada falle).
- Hilos `daemon=True`, `join(PLAZO)`, un `TestClient(app)` por hilo.
- Afirmar primero "la segunda no llego a escribir" y despues los codigos (200 y 409) y el estado de la base.
- Quitar el candado: la prueba falla por la llegada. Quitar solo la comparacion de version: falla por el 200 de la segunda.

Relacionado: [[feedback_verde_en_fase_1_no_es_veredicto]] (la mutacion de la fase 2 es la que confirma que la prueba muerde).
