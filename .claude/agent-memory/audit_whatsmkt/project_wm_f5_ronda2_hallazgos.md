---
name: project-wm-f5-ronda2-hallazgos
description: Hallazgos de la ronda 2 de la aceptación de T-WM-F5 grupo A: la lista de definicion_invalida muestra la frase del servidor en lugar del texto del constructor (criterio 18); H1 y foco cubiertos; M10a y M10b
metadata:
  type: project
---

Estado al cierre de la ronda 2 (2026-12-15), grupo A de T-WM-F5, en `feat-wm-b11-f5`:

- **Criterio 18: resuelto en la ronda 3** (ver [[project_wm_f5_ronda3_veredicto]]). El texto de abajo describe el fallo de la ronda 2. §17.7 (y su línea 1280) pide que cada problema de `definicion_invalida` lleve «el texto de su código en el constructor» y la frase del servidor como respaldo. `mostrarInvalida` usa `textoDeProblema` (`lib/plataformas-texto.ts`), que traduce solo códigos `plataforma_*`; `referencia_vacia` y `funcion_desconocida` salen con la frase del servidor. Lo correcto es `traducirPorPrefijo('textoEnriquecido.codigo', codigo, detalle)`, que ya usa `lib/generar-carga-mensajes.ts`. La clave del alert sí está bien (`whatsmkt.guardado.definicionInvalida`).
- **H1 (criterio 26) cubierto.** La prueba 26 falla con la rotura (el resumen queda oculto y el foco sale) y pasa con el arreglo. La prueba 14 no lo atrapa: pasa con la rotura.
- **Criterio 13 (foco al select) cubierto** por la prueba 13: la rotura que lleva el foco a un campo del panel la atrapa.
- **M10 (Escape guarda):** la rotura solo en el camino de Escape la atrapa únicamente la 12a; 12b y 12c no pulsan Escape. Una rotura en todo cierre la atrapan 12a, 12b, 12c, 17 y 18.

**Why:** el coordinator preguntó por qué 12b y 12c no atraparon M10. La respuesta es el camino que cubren, no su debilidad.

**How to apply:** al revisar la ronda 3 del grupo A, comprobar primero el texto de la lista de `definicion_invalida` (criterio 18), y después que la prueba 26 siga fallando con H1. Relacionado: [[project_wm_f5_fase1_pendientes]], [[feedback_contar_emisiones_por_origen]].
