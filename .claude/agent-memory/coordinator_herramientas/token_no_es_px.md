---
name: token-no-es-px
description: Una regla de diseño que da px junto a un token (p. ej. «16px, --space-4») puede no cuadrar; --space-4 vale 1.309rem (~21px). Revisar tokens.css antes de escribir criterios
metadata:
  type: feedback
---

Antes de copiar en un corte una cifra en px que acompaña a un token, comprueba su valor en `frontend/src/styles/tokens.css`. La escala no es de 4 en 4: `--space-3` vale 0.809rem y `--space-4`, 1.309rem.

**Por qué:** en T-NUC-B3 la regla decía «16px con --space-4». Los criterios heredaron el 16, y el audit perdió una corrida con 7 fallos que salían de la premisa, no del código.

**Cómo aplicarlo:** escribe el criterio con el token y pide que la prueba mida el token, no un número fijo. Si la cifra no coincide, va como duda para leader_designer.
