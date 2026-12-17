---
name: carrera-con-bloqueo-retenido
description: Para probar una comprobacion de version base bajo concurrencia, retener el bloqueo de la fila desde otra conexion y medir que la llamada espera; en memoria, inyectar otro guardado justo antes de la escritura. Dos hilos sueltos no fuerzan el orden
metadata:
  type: feedback
---

Dos hilos con una barrera (`threading.Barrier`) prueban que gana uno, pero no fuerzan el orden: el
hilo que llega tarde ve la vigente nueva y pasa por la rama de «ya cambio», y una mutacion que quita
el bloqueo puede seguir en verde. Para matar la mutacion de «comparar fuera del bloqueo» hace falta
que la otra escritura tenga el bloqueo mientras la llamada espera.

**Como se hizo en T-HI-B9 (fase 1, 2026-12-16):**

- PostgreSQL (`@postgres`): una conexion propia toma `SELECT ... FOR UPDATE` sobre la fila de la
  definicion e inserta la version siguiente sin confirmar. Un hilo llama `agregar_version(...,
  version_base=1)`. `hilo.join(1.0)` y `is_alive()` demuestran que espera; despues se confirma la
  otra conexion y se mira el error (debe ser el cambio, con `vigente` nueva). Sin el bloqueo, el hilo
  da `IntegrityError` al chocar con la unicidad (numero repetido), y la asercion de tipo lo mata.
- Memoria (sin base): un doble que, en su `agregar_version`, escribe primero una version ajena (sin
  base) y luego llama al `super()` con la base. Asi la comparacion se mide contra la vigente del
  momento de escribir, no contra la leida antes. Una comprobacion hecha en el servicio con lectura
  vieja deja pasar la escritura, y la aserción lo ve.

**Why:** la carrera real del corte es «otro guardado entre la comprobacion y la escritura». Con
hilos sueltos el resultado depende del planificador: la mutacion puede sobrevivir en la corrida
buena. Retener el bloqueo convierte el orden en un hecho del test.

**How to apply:**

- Antes de confiar en una prueba de concurrencia, mirar si la mutacion que debe matar cambia el
  resultado con el orden forzado. Si solo la carrera libre la mata, decirlo en la tabla como
  «no determinista».
- Tras la conexion retenida, `commit` en `finally` y `close`, para que el hilo termine aunque la
  aserción falle antes. Los hilos van `daemon=True` con `join` acotado.
- El fallo de mutacion «sin with_for_update» se ve como `IntegrityError`, no como
  `VersionVigenteCambio`: la aserción de tipo es la que lo distingue, no solo el `pytest.raises`.

Relacionado: [[feedback_logica_de_servicio_en_memoria_no_solo_pg]] (la logica del servicio tambien va
en memoria), [[feedback_mutacion_linea_base_roja_no_cuenta]].
