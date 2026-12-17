---
name: posicion-empieza-en-uno
description: la posicion de mowa_mes_fila_cargada empieza en 1; las listas de Python van desde 0; convertir al armar SQL
metadata:
  type: feedback
---

En MOWA MES `posicion` empieza en 1 (el repositorio hace `posicion = 0` y luego `posicion += 1`
antes de insertar). Una prueba que arma `WHERE posicion = :p` a partir de un indice de lista se
equivoca por una unidad, y no falla en la lectura del codigo.

**Why:** T-GES-B1, al escribir las pruebas de filas repetidas: el `UPDATE` habria tomado la fila
equivocada.

**How to apply:** usar un helper explicito (`_posicion(indice) = indice + 1`) en cada prueba que
toque `posicion` en SQL, y nombrar los indices de lista como indices, no como posiciones.
