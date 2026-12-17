---
name: corte-de-ganchos-casos-de-prueba
description: al fijar la página de prueba de un gancho, pedir casos que distingan (parcial, una sola pieza) y comprobar que los tokens que nombra la regla existen
metadata:
  type: feedback
---

En un corte de ganchos de un componente común, como T-HI-F22, los casos `?param=` de la página de prueba tienen que permitir probar cada criterio, no solo el camino feliz.

**Why:** en T-HI-F22, el audit no pudo probar tres criterios en su fase 1:
- «las otras píldoras siguen igual», porque `sinFunciones` se aplicaba a todas;
- «un objeto sin un campo queda como sin gancho», porque no había un caso parcial;
- el color de error, porque §14 nombraba `--color-error-text`, un token que no existe; el que existe es `--color-danger-text`.

Corregirlos a mitad del corte costó un mensaje al dev y una vuelta de criterios.

**How to apply:**
- Por cada criterio de tipo «con X, lo demás no cambia», define en el corte un caso que aplique X a una sola pieza, y un caso parcial.
- Antes de lanzar, haz grep en `frontend/src/styles/tokens.css` de cada token que nombre la regla.
- Si un token no existe, pídelo a leader_designer antes de lanzar al dev y al audit.

Relacionado: [[token-no-es-px]].

**También en P-1 (2026-12-17):** si el corte describe una página de prueba, fija el anidado exacto (qué va dentro del `form` y qué fuera). Decía «cada panel es un `form`», el dev puso el `h2` fuera y 29 pruebas del audit fallaron por su localizador, no por el código.
