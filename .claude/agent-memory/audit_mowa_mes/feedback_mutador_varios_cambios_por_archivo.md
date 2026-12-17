---
name: mutador-varios-cambios-por-archivo
description: Un driver de mutacion que aplica varios cambios al mismo archivo debe acumularlos; y cada mutacion debe imprimir su motivo, no solo el conteo
metadata:
  type: feedback
---

En el driver de mutaciones de T-MM-B19 la mutacion M6 cambiaba cuatro sitios de `mowa_mes.py`. El bucle releia el original del disco en cada cambio y guardaba solo el ultimo: la mutacion quedo en un import, y la corrida dio 34 pasadas (falso verde). Lo delato que una mutacion sobreviviera sin motivo.

**Why:** un driver que aplica cambios por separado sobre el mismo archivo mide otra cosa que la mutacion pensada; el resultado parece limpio y no lo es.

**How to apply:** acumular por archivo (`cuerpos[ruta] = cuerpos.get(ruta, leer).replace(...)`) y escribir al final. Con `-rfE --tb=line`, el mensaje del fallo no sale en el resumen: capturar las lineas `archivo.py:linea: Error: ...` para saber por que murio cada prueba. Una mutacion que sobrevive sin motivo: sospechar del driver antes que de la prueba.

Ver tambien [[feedback_error_sql_con_eco]].
