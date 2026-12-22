---
name: hook-ts-patterns-en-edit
description: El hook ts-patterns corre tras cada Edit de una spec y bloquea por números mágicos, parámetros mutados y regex sin ejemplo; un Write o un cambio por node/sed no lo dispara
metadata:
  type: feedback
---

Tras cada `Edit` sobre un archivo `.ts` de `frontend/e2e/`, el hook `typescript-patterns-enforcer` revisa el archivo entero y avisa de cada violación, aunque la línea editada esté bien. Reglas que más saltan en las specs: números distintos de 0 y 1 fuera de una constante, un parámetro reasignado (`version.contenido.columnas = ...` dentro de un `forEach`), y una regex sin comentario encima con una entrada que case, una que no, y un enlace a regex101 con el patrón y los ejemplos ya cargados.

**Why:** en T-HI-F33 el hook bloqueó `hi-b10-veto-aceptacion.spec.ts` por líneas que ya estaban antes de mi cambio. Hubo que corregirlas para seguir. `Write` no lo dispara, así que `hi-f33` escrito con `Write` no tuvo aviso y hay que revisar sus números a mano.

**How to apply:** antes de dar una spec por lista, busca a mano números fuera de 0 y 1 en código (no en comentarios ni en nombres de prueba), mutaciones de parámetros y regex; pon cada número como constante con nombre, devuelve un valor nuevo en vez de mutar, y deja la regex con su comentario y su enlace. Si escribes con `node` o `sed`, el hook no se entera: revísalo tú. Recuerda que los spec de este worktree van en CRLF, y que un `Edit` puede dejar líneas en LF (ver [[feedback_write_lf_y_crlf_en_specs]]).
