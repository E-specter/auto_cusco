---
name: feedback_dd_por_fila_datos_copiables
description: En la lista de datos de MES con botón Copiar hay dos dd por fila; leer el valor por .mm-subir__valor, nunca dd.nth(i)
metadata:
  type: feedback
---

En las listas de datos de MES con botón de copiar (`pintarDatosCopiables`, usada en «Para subir a MES» y en «Datos del formulario de MES»), cada fila trae `dt`, un `dd` con el valor y un `dd` con el botón de copiar. El `dt` sí es uno por fila, pero los `dd` son dos.

**Why:** en T-MM-F17 (fase 2) mis pruebas leían el valor con `dd.nth(indice)`. Con ese selector caían en el `dd` del botón en los índices impares, así que habrían fallado aunque el código estuviera bien. Lo vi al leer el código del dev, antes de correr nada.

**How to apply:** para leer el valor de un dato, usa `.mm-subir__valor` (un nodo por fila, con el texto exacto del dato). Para contar datos, usa `dt`. Para el botón, `getByRole('button', { name: 'Copiar <dato>', exact: true })`. Vale para cualquier prueba nueva de esa lista, aunque el selector parezca de sentido común.
