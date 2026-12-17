---
name: fixtures-importadas-entre-pruebas
description: En mowa_mes varias pruebas importan fixtures de otros archivos de prueba; si una fixture gana una dependencia, hay que importarla también
metadata:
  type: feedback
---

`tests/test_mowa_mes_speech_constantes.py` importa `cliente` de `test_api_mowa_mes_configuracion.py`. Al hacer que esa fixture dependa de una nueva (`contacto`, T-MM-B19), falló con `fixture 'contacto' not found` solo en el archivo importador.

**Why:** pytest resuelve las dependencias de una fixture importada en el módulo que la importa, no en el de origen.

**How to apply:** antes de cambiar la firma de una fixture o de un doble compartido (`RepositorioMowaMesFalso`, `Entorno`, `ContactoFalso` en `test_mowa_mes_speech.py`), `grep -rn "import.*<nombre>"` en `tests/` y corre la suite completa, no solo los archivos que tocaste.
