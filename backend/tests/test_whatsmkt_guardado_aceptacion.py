"""Aceptacion de T-WM-B11 (fase 1): `[$MACROn$]` solo con digitos ASCII, y el codigo nuevo.

Criterios 20 y 21 del corte, en el nucleo, sin dobles: `marcadores_del_texto`, `renumerar` y
`validar_tope_macros` (modulo `mensaje`), `vista`, `CodigoWhatsmkt` y los textos de es/en. Los
digitos no ASCII se escriben con escapes (`١`), no como caracter. Escrito desde el corte.
Datos sinteticos.
"""

import json
from pathlib import Path

from app.core.entities.whatsmkt import CodigoWhatsmkt
from app.core.services.plataformas.whatsmkt.mensaje import (
    marcadores_del_texto,
    renumerar,
    validar_tope_macros,
    vista,
)

RAIZ = Path(__file__).resolve().parents[2]
DIGITO_ARABE_UNO = "١"  # digito arabe-indico uno: \d lo acepta, [0-9] no
DIGITO_ARABE_SEIS = "٦"  # digito arabe-indico seis
CLAVE_CODIGO = "whatsmkt.codigo.definicion_desactualizada"
TEXTO_ES = (
    "La definición {nombreCitado} cambió mientras tanto: ahora está en la versión {version}. "
    "Revisa el resumen: los números de columna pueden ser otros."
)


# --- Criterio 20: `[$MACROn$]` solo con digitos ASCII -------------------------------------------


def test_criterio_20_un_digito_no_ascii_no_es_macro() -> None:
    assert marcadores_del_texto(f"Hola [$MACRO{DIGITO_ARABE_UNO}$]").macros == ()


def test_criterio_20_un_digito_no_ascii_tras_el_primero_no_cambia_el_numero() -> None:
    # Con \d, "1" + digito arabe se lee como 11: la prueba pide que no se lea ni como 1 ni como 11.
    assert marcadores_del_texto(f"[$MACRO1{DIGITO_ARABE_UNO}$]").macros == ()


def test_criterio_20_los_marcadores_ascii_siguen_contando() -> None:
    # En orden de aparicion (T-WM-B15, D1): el 12 se nombra antes que el 3.
    assert marcadores_del_texto("[$MACRO12$] [$MACRO3$]").macros == (12, 3)


def test_criterio_20_el_tope_no_cuenta_un_digito_no_ascii() -> None:
    cinco = " ".join(f"[$MACRO{n}$]" for n in range(1, 6))
    validar_tope_macros(f"{cinco} [$MACRO{DIGITO_ARABE_SEIS}$]")  # no debe lanzar


def test_criterio_20_renumerar_deja_el_digito_no_ascii_como_esta() -> None:
    texto = f"[$MACRO{DIGITO_ARABE_SEIS}$] [$MACRO1$]"

    assert renumerar(texto, [6, 1]) == f"[$MACRO{DIGITO_ARABE_SEIS}$] [$MACRO2$]"


def test_criterio_20_la_vista_deja_el_digito_no_ascii_como_esta() -> None:
    texto = f"[$MACRO{DIGITO_ARABE_UNO}$]"

    assert vista(texto, ["Ana"]) == texto


# --- Criterio 21: CodigoWhatsmkt con 31 codigos y el texto en es y en -------------------------
# T-WM-B17 quita `whatsapp_invalido` (nadie lo emite: el numero sale de `contacto`), asi que el
# conteo pasa de 32 a 31. Antes de T-WM-B17 eran 32.


def test_criterio_21_codigo_whatsmkt_tiene_31_codigos_con_definicion_desactualizada() -> None:
    assert len(CodigoWhatsmkt) == 31  # 32 menos whatsapp_invalido (T-WM-B17)
    assert CodigoWhatsmkt("definicion_desactualizada") == "definicion_desactualizada"


def test_criterio_21_la_clave_existe_en_es_y_en_con_el_texto_de_17_9() -> None:
    for idioma in ("es", "en"):
        textos = json.loads(
            (RAIZ / "frontend" / "src" / "i18n" / f"{idioma}.json").read_text(encoding="utf-8")
        )
        assert CLAVE_CODIGO in textos, f"falta {CLAVE_CODIGO} en {idioma}.json"
        assert textos[CLAVE_CODIGO].strip(), f"la clave esta vacia en {idioma}.json"
    es = json.loads((RAIZ / "frontend" / "src" / "i18n" / "es.json").read_text(encoding="utf-8"))
    assert es[CLAVE_CODIGO] == TEXTO_ES
