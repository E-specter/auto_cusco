---
name: panel-anidado-y-h2-en-specs
description: SelectorSeleccion trae su propio panel y h2 «Selección»; dentro de Base queda oculto pero cuenta en toHaveText de h2.panel__title
metadata:
  type: feedback
---

Con el selector dentro del panel Base, `h2.panel__title` devuelve Base y Selección (oculto con display:none). Los specs que listan los h2 deben incluir ambos.

**Why:** `toHaveText([...])` cuenta los elementos del DOM, vean o no. Además `raiz.inert = true` se conserva al cerrar el formulario: whatsmkt-crear espera `inert` en `[data-selector]`, no en su ancestro.
**How to apply:** no quitar `raiz.inert`; si cambias la lista de h2, actualiza campana.spec. El audit puede esperar `canal.contacto.*` en todas las claves del bloque aunque el corte pida `textoEnriquecido.codigo.telefono_invalido`: avisar, no editar su prueba.
