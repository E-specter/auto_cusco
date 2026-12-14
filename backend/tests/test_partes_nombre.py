"""`normalizar_parte` (V-12): mayusculas, tildes y espacios no distinguen partes."""

import pytest

from app.core.services.ingesta_sabana.partes import normalizar_parte


@pytest.mark.parametrize(
    ("nombre", "clave"),
    [
        ("Vencida", "vencida"),
        ("  VENCIDA ", "vencida"),
        ("véncida", "vencida"),
        ("Cartera \t  de   Mañana", "cartera de manana"),
        ("Ñandú", "nandu"),
        ("Café", "cafe"),  # la tilde ya viene como marca combinante
        ("Ｐａｒｔｅ １", "parte 1"),  # NFKD: anchos completos
        ("a b", "a b"),  # espacio duro
        ("Straße", "strasse"),  # casefold, no lower
        ("Completa", "completa"),
        ("", ""),
        ("   ", ""),
    ],
)
def test_la_clave_de_una_parte(nombre: str, clave: str) -> None:
    assert normalizar_parte(nombre) == clave


def test_dos_nombres_que_solo_difieren_en_forma_tienen_la_misma_clave() -> None:
    assert normalizar_parte("Vencida") == normalizar_parte("  VÉNCIDA ")
    assert normalizar_parte("Vencida") != normalizar_parte("Vencidas")
