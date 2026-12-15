---
name: listener-i18n-pisa-el-conteo
description: Un span con data-i18n que además pinta un conteo se pierde al cambiar de idioma si applyTranslations corre después del listener del script; probar el cambio de idioma con conteo
metadata:
  type: feedback
---

En T-NUC-B3, `cargas.astro` pone `data-i18n="camposAdicionales.gestion.titulo"` en el span del conteo del botón «Campos adicionales». `montarGestion` registra su `languagechange` (línea 1582) antes que el de la página (`applyTranslations` en la línea 2424). Al cambiar a en, el listener del script pinta «Additional fields (3)» y después `applyTranslations` reescribe el span con el texto sin número. Resultado visible: el conteo desaparece al cambiar de idioma.

**Why:** la spec del dev pasaba al cargar en en, pero la prueba de cambio de idioma con conteo falló con «Additional fields» sin número. Mutar el listener (M3, que no repinta) lo confirmó: esas mismas dos pruebas son las que lo atrapan.

**How to apply:** cuando un texto dinámico vive en un nodo que también tiene `data-i18n`, probar siempre el cambio de idioma en el estado con dato y en el estado sin dato, y leer el orden de los listeners de `languagechange` (el de i18n y el de cada script). No basta con cargar la página en el idioma final.

Relacionado: [[feedback_prueba_abrir_para_conteo]].
