---
name: estado-en-cada-consumidor
description: un mutante sobre un estado (nombre de versión, valor escrito) necesita prueba en cada punto que lo consume (salida, cambio de versión), no solo en uno; sobrevivió en M-3 y se cerró
metadata:
  type: feedback
---

Un mutante que hace que un cambio de estado no cuente (p. ej. el nombre de la versión que se edita ignorado en `hayCambiosSpeech`) sobrevivió con las pruebas de salida, porque solo había pruebas de salida con cambios en contenido, no en nombre. Lo mató la prueba de cambio de versión del guardado, pero solo esa.

**Why:** en M-3 la mutación S8 pasó la prueba de salida sin fallar. El fallo estaba en que el criterio 21 y el 24 solo ejercitaban los paneles de contenido. Se añadió el caso «nombre» a la salida (criterios 21 y 24), y ahora S8 muere en las dos suites.

**How to apply:** al escribir pruebas de auditoría, para cada variable de estado que alimenta una decisión (sucio, cambios), comprobar que existe un caso por cada consumidor: salida, recarga, cambio de versión, guardado. Un solo consumidor deja el mutante vivo en los demás.

Relacionado: la sonda de caché de atrás-adelante no se puede hacer con este arnés (ver [[referencia-bfcache-playwright]]).
