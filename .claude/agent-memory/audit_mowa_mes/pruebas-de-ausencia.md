---
name: pruebas-de-ausencia
description: Cómo escribir la prueba de «ya no existe la clave / el marcador / la regla» sin que se encuentre a sí misma ni pase en vacío
metadata:
  type: feedback
---

Para un criterio del tipo «ningún archivo de src, e2e ni tests nombra la clave X», el barrido puede encontrar su propio archivo.

Qué hacer:

- **Armar las agujas con partes** (`['mowaMes', 'config', 'pantallasNuevas'].join('.')`), para que el archivo de la prueba no contenga el literal.
- **Excluir por ruta** el archivo de la prueba y su hermano de Playwright (`resolve(...)` a ambos lados de la comparación).
- **Guardia de volumen:** exigir un mínimo de archivos recorridos (`> 100`), para que un barrido que no encontró nada no pase en verde.
- **Guardia de lectura:** en la hoja de estilos, comprobar que hay al menos una llave `{` antes del `not.toContain`.

**Why:** en T-MM-F14 el criterio 5 pide que ningún archivo nombre las claves retiradas ni el marcador. Sin la exclusión, la prueba se marcaría a sí misma; sin el mínimo, un `readdirSync` sobre una carpeta mal resuelta daría verde. Esto es una regla de diseño de mis pruebas, no del proyecto.

**How to apply:** en cualquier criterio de «no queda rastro de X», usar estas cuatro piezas. La prueba de la clave en los diccionarios (`Object.keys(es)` no contiene la clave) es la más simple y va aparte.

Ver también [[hook-ts-patterns-en-pruebas]].
