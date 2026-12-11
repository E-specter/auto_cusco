---
name: mutaciones-crlf-y-rollback
description: Trampas al romper codigo a proposito en el worktree (CRLF, Thread.start() devuelve None) y al observar estado de un doble dentro de transaccion
metadata:
  type: feedback
---

Al hacer mutaciones de prueba en un worktree de auto_cusco:

- Los archivos de la copia de trabajo usan CRLF. Un reemplazo con saltos de linea LF no encuentra nada y el script falla sin mutar. Traduce `\n` a `\r\n` en el texto antiguo y el nuevo antes de contar coincidencias.
- Una mutacion que deja `x = threading.Thread(...).start()` deja x en None, y el `join` lanza AttributeError que el lifespan traga con su except. La prueba parece pasar por una razon falsa. Guarda el objeto Thread, luego `start()` y `join()` por separado.
- Antes de dar una prueba por debil, confirma que la mutacion se aplico de verdad (grep de la linea cambiada). Si una prueba pasa con una mutacion que deberia romperla, el primer sospechoso es la mutacion.

**Why:** en T-NUC-B1 la mutacion de join parecio dejar la prueba de arranque no bloqueado sin caer; era la mutacion, no la prueba.

**How to apply:** restaura siempre desde una copia previa fuera del repo y compara hashes (sin el asterisco de sha256sum). No uses git checkout sobre trabajo del dev sin commit.

Tambien: el RepositorioEnMemoria de tests/test_ingesta_servicio.py restaura su __dict__ al fallar `transaccion()`. Un registro de llamadas guardado como atributo de instancia se pierde si la consulta falla dentro de la transaccion. Guardalo como atributo de clase o fuera de __dict__.
