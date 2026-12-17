---
name: feedback_localizador_antes_de_culpar_al_codigo
description: Un «element(s) not found» en un localizador por estructura supuesta es premisa mía; mirar el marcado real antes de tocar el código
metadata:
  type: feedback
---

Un localizador escrito a partir de la estructura que yo supuse (p. ej. `form:has(#pr-uno)`, con el título dentro del formulario) falla con «element(s) not found» aunque la pantalla esté bien. En P-1 falló 29 de 71 pruebas en la primera tanda por esto: el `h2` iba en la sección, fuera del `form` que lleva campos y pie.

**Why:** el corte describe las piezas, no el árbol de nodos. La estructura exacta la escribe el dev, y yo la supuse al escribir la prueba.

**How to apply:** ante un «not found» en un localizador, primero confirmar con el marcado renderizado que el elemento existe y dónde está (un `evaluate` que cuente candidatos, o leer la página de prueba). Si la premisa era mía, se corrige la prueba y se dice en el informe. Si el elemento existe y la página no lo muestra, es del código.

Relacionado: [[feedback_leer_dom_sin_reintento]], [[feedback_summary_no_es_role_button]].
