---
name: macros-nombres-reales-de-cartera
description: En las pruebas de WhatsMKT, las plantillas de columna solo aceptan campos del catalogo de cartera (ingesta_sabana/catalogo.py); `vencimiento`, `cuota` o `saldo` se rechazan con 400
metadata:
  type: feedback
---

Una definición de prueba con `plantilla="[@vencimiento]"` se rechaza con «La plantilla '[@vencimiento]' usa el campo 'vencimiento', que no existe en el producto». El catálogo de campos base viene de `CATALOGO_VENCIDA` (`backend/app/core/services/ingesta_sabana/catalogo.py`): usar nombres reales, por ejemplo `fecha_vencimiento_cuota`, `monto_cuota`, `saldo_capital_pendiente`, `titular`, `telefono`, `pagare`, `dias_atraso`.

**Why:** en la primera versión de las pruebas de T-WM-F12 casi todas las pruebas de API daban 400 por una plantilla inválida, no por la regla que probaban. El error parecía del código, y no lo era.

**How to apply:** al armar una definición o un producto de prueba, tomar los nombres del catálogo y no inventarlos. Una prueba de API que da 400 con un mensaje de plantilla es un error de la prueba: se corrige antes de leer la regla. Los encabezados por defecto de macro son `ENCABEZADO_MACRO` (`[$MARCRO{n}$]`, en `plataforma.py`): importar la constante en vez de escribir el texto.
