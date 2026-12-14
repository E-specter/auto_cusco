"""El nombre de una parte de una asignacion y su forma normalizada (V-12)."""

import unicodedata


def normalizar_parte(parte: str) -> str:
    """La clave de una parte: sin tildes ni otras marcas combinantes (la «n» con tilde pasa a «n»),
    en minusculas y con los blancos colapsados a un espacio, sin blancos en los extremos.
    Mayusculas, tildes y espacios no distinguen partes."""
    descompuesto = unicodedata.normalize("NFKD", parte)
    sin_marcas = "".join(c for c in descompuesto if not unicodedata.combining(c))
    return " ".join(sin_marcas.casefold().split())
