---
name: turno-encadenado-sin-exit
description: Dentro de tomar && { corrida; soltar; } no uses exit: cierra la shell y el resumen no sale; guardar el rc y hacer echo
metadata:
  type: feedback
---

En la cadena `tomar && { corrida; r=$?; soltar; exit $r; }` el `exit` cierra la shell de Bash entera. El `echo` que venía después no se ejecuta, y el resumen de la corrida se pierde, aunque el archivo de salida sí quedó escrito.

**Why:** en T-WM-B11 fase 2 la suite completa corrió y soltó el turno bien, pero el `exit $r` dentro de las llaves cortó la salida y el `tail` posterior no salió. Hubo que leer el archivo de salida aparte.

**How to apply:** para la corrida con turno, usa `tomar && { corrida; r=$?; soltar; echo "rc=$r"; }` y no pongas `exit`. Si el rc tiene que salir de la shell, pon la corrida en un subshell `( ... )`. Guarda la salida en un archivo bajo `AppData/Local/Temp` y léela con un comando aparte. Relaciona con [[feedback_turno_sondeo_acotado]].
