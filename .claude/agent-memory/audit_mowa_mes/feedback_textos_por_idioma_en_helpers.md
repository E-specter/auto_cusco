---
name: textos-por-idioma-en-helpers
description: En las specs de MOWA MES que abren una pantalla en inglés, el helper de arranque no debe esperar encabezados ni regiones en español; cada nombre sale de la clave del idioma pedido
metadata:
  type: feedback
---

Un helper de arranque (`abrir`) que espera un encabezado o una región por su nombre en español rompe toda prueba que pida `idioma: 'en'`: la región no existe y el fallo parece de la pantalla.

**Why:** en T-MM-F20 (fase 2, 2026-12-17) `abrir` esperaba «Configuración de MOWA MES» y «Speech por segmento» también para el inglés. Dos pruebas de inglés fallaron por eso, no por la pantalla. El inglés es «MOWA MES settings» y «Speech by segment» (`en.json`).

**How to apply:** guardar en el mapa `TEXTOS` de cada spec el encabezado y los nombres de región de cada idioma, y usar `TEXTOS[idioma]` en el helper y en los localizadores. Antes de escribir el nombre, buscar la clave en `en.json`. Ver [[referencia-helpers-e2e-mowa-mes]].
