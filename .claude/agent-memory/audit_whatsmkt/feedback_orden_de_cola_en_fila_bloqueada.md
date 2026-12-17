---
name: orden-de-cola-en-fila-bloqueada
description: Para decidir qué escritura llega primero a la fila de una definición (FOR UPDATE), encolar la que debe ganar con una conexión de la prueba que tiene la fila bloqueada; el orden de cola FIFO es un supuesto por verificar
metadata:
  type: feedback
---

Para fijar qué escritura gana sobre la misma fila en una prueba `@postgres` con dos conexiones:
1. una conexión de la prueba toma `SELECT ... FOR UPDATE` sobre la fila (la definición o el mensaje);
2. se lanza primero la escritura que debe ganar y se espera en la base hasta que esté detenida
   (`pg_stat_activity`, `wait_event_type = 'Lock'`, excluyendo la propia sesión);
3. se lanza la segunda y se espera a que también esté detenida;
4. se suelta la conexión de la prueba con `rollback()`, en un `finally` o al salir del bloque.

**Why:** en T-WM-B16 (criterios 23 y 24) quién recibe el 409 depende del orden de llegada a la fila. Sin fijarlo con la espera por la base, la prueba dependería del planificador. Es un supuesto, no un hecho verificado: que PostgreSQL concede la fila en orden de llegada (la espera sobre la misma tupla pasa por un bloqueo de tupla en cola). Se confirma al correr con `-ConBase`; si no se cumple, el criterio 24 sale rojo y el 23 sigue valiendo, porque acepta cualquiera de los dos ganadores.

**How to apply:** en las pruebas de concurrencia sobre una definición o un mensaje, nunca una espera fija por tiempo. Sincronizar con el conteo de sesiones en `Lock` y con plazo en cada espera. Si el criterio exige un ganador concreto, encolar primero a ese; si solo exige «gana uno», aceptar los dos. Ver también [[feedback_carrera_con_puerta_y_llegadas]].
