---
name: stub-de-pagina-por-pathname
description: Para responder una página de otro canal en un e2e, route con predicado de pathname; una regex sobre la URL también captura las llamadas /api de esa página
metadata:
  type: feedback
---

Cuando una spec necesita que otra página del canal responda algo (p. ej. la campaña, al volver desde la configuración), el stub se hace con un predicado sobre el pathname exacto: `page.route((url) => url.pathname === '/whatsmkt/campana', ...)`. No con una regex como `/\/whatsmkt\/campana/`.

**Why:** esa regex también casa `/api/whatsmkt/campanas/previsualizacion`, la llamada de la campaña a la API. El stub de `herramientas-volver.spec.ts` usa la regex y funciona solo porque esa spec no llama a esa API; en otra spec el mismo stub devolvería HTML a una llamada JSON y el fallo parecería ajeno.

**How to apply:** al escribir un stub de página, comparar el pathname completo. Si la spec llama también a la API de esa página, el predicado por pathname es obligatorio. Relacionado con [[feedback-specs-hook-patrones]].
