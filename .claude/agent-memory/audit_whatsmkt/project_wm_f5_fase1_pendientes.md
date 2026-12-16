---
name: project-wm-f5-fase1-pendientes
description: Huecos abiertos en la fase 1 de la aceptación de T-WM-F5 (grupo A): la falsa sin endpoints de guardado, el catálogo sin variables de cartera, el foco tras guardar con Guardar apagado, y el nombre Funcion del corte
metadata:
  type: project
---

En la fase 1 de la aceptación de T-WM-F5 (grupo A, 2026-12-15) quedaron estos huecos que la fase 2 debe cerrar antes de dar veredicto:

- **La API falsa de mensajes no tiene los dos endpoints nuevos** (`resumen-guardado`, `guardar-con-columnas`) ni sus guiones de error. Mis pruebas los fuerzan con `e2e/api-falsa-whatsmkt-guardado-aceptacion.ts`; el caso normal (resumen y guardado sin error) lo debe responder la falsa del dev. Por qué: el corte dice que la falsa es del dev y la prueba la usa por su interfaz.
- **El catálogo de `whatsmkt.mensaje` de la falsa solo da las macros y el enlace**, sin las variables de cartera (`catalogoDelMensaje` las descarta). Las pruebas insertan «Monto de la cuota» (`campo.monto_cuota`, variable `monto_cuota`), así que la falsa debe servirla.
- **Criterio 13, foco:** el corte pide que el foco vuelva al «Guardar» del panel tras confirmar. Tras guardar, el texto queda igual a lo guardado y «Guardar» se apaga (ya lo prueba el existente en la línea 155 de `whatsmkt-mensajes.spec.ts`). Un botón apagado no tiene foco. Es duda de diseño: se lleva a leader_architec, no se decide aquí.
- **Nombre `Funcion`:** el corte importa `Funcion` de `lib/expresion.ts`; ese archivo exporta `LlamadaFuncion`. Las pruebas usan `LlamadaFuncion`; `tsc` pasa con el módulo del dev, así que la firma cuadra.
- **Clave `whatsmkt.codigo.definicion_desactualizada_sinDefinicion`:** la pide diseño; la prueba de i18n la exige. El espejo del backend no la rechaza (solo mira que cada código del enum tenga clave).
- **Criterio 9 sin API falsa en vivo:** el cruce aviso-resumen está en Vitest contra una tabla escrita a mano con la regla de B11; el cruce con el resumen real es el caso de dos pastillas (`MACRO2` reusa la 3, `Monto de la cuota` es nueva) en el e2e de la fase 2.

**Why:** son huecos entre la falsa del dev, el criterio de diseño y el corte; sin anotarlos, la fase 2 los encuentra como fallos sin causa.

**How to apply:** al abrir la fase 2, revisar primero estos cuatro puntos con el coordinator (la falsa lista, el catálogo, la decisión de foco y la clave sinDefinicion) antes de correr las pruebas.
