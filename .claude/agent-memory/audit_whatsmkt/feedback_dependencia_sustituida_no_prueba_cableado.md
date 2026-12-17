---
name: dependencia-sustituida-no-prueba-cableado
description: pruebas de API que sustituyen una dependencia de FastAPI no prueban su cableado; una mutacion en la funcion real sobrevive (T-WM-B17)
metadata:
  type: feedback
---

Una prueba que hace `app.dependency_overrides[obtener_x] = ...` no ejecuta la funcion `obtener_x`. Si esa funcion pasa a un servicio un repositorio equivocado (por ejemplo `RepositorioContactoPostgres(get_engine())` cambiado por otro), ninguna prueba de API lo nota.

**Why:** en T-WM-B17 todas las pruebas de la previa sustituyen `obtener_servicio_previa_whatsmkt`. La lectura del puerto de contacto en esa dependencia queda sin prueba que la mate; se detecto al listar las mutaciones de la migracion y su cableado.

**How to apply:** al listar mutaciones de una dependencia, grepear si alguna prueba llama a la funcion real sin override. Si ninguna lo hace, dilo como mutante sin matar y propon una prueba que la llame con dobles de sus parametros y compruebe el puerto o el resultado con la base real. No la des por cubierta por los tests de API.
