"""Catalogo canonico de codigos de incidencia de la ingesta.

Fuente unica para el backend, para el frontend (que traduce cada codigo a una
frase) y para cualquier reporte futuro. Las severidades no van aqui: el mismo
codigo puede emitirse con severidad distinta segun el contexto (por ejemplo,
una clave vacia bloquea la fila, pero en la columna duplicada del pagare es
solo una advertencia).

tests/test_codigos_incidencia.py falla si la ingesta emite un codigo que no
este en esta lista, o si aqui sobra uno que ya nadie emite. Al agregar un
codigo nuevo hay que sumarlo aqui y a frontend/src/i18n/{es,en}.json.
"""

import re
from typing import Final

CODIGOS_INCIDENCIA: Final[frozenset[str]] = frozenset(
    {
        # Cabeceras del archivo (regla N-1)
        "cabecera_desconocida",
        "cabecera_duplicada",
        "columna_faltante",
        # Solo con un mapeo confirmado (RF-60): UNA advertencia con la lista, no una por campo
        "columnas_opcionales_ausentes",
        # Lectura del archivo (RF-57)
        "valor_no_escalar",
        # Clave del producto
        "clave_vacia",
        "clave_no_texto",
        "pagare_repetido",
        "pagare_duplicado_distinto",
        # Documento de identidad (regla N-3)
        "documento_vacio",
        "documento_formato_invalido",
        "documento_solo_ceros",
        "dni_completado_con_ceros",
        "ruc_invalido",
        # Telefono (regla N-4)
        "telefono_vacio",
        "telefono_invalido",
        # Tipos de dato
        "fecha_invalida",
        "booleano_invalido",
        "monto_invalido",
        "valor_no_convertible",  # un campo adicional (RF-64): el valor no es de su tipo
        "entero_invalido",
        "vencimiento_operativo_vacio",
        "vencimiento_operativo_invalido",
        # Consistencia entre campos (regla N-8)
        "cuotas_inconsistentes",
        "dias_atraso_difiere_entidad",
        "dias_atraso_no_cuadra",
    }
)


_DETALLE_NO_CUADRA = "dias_atraso {dias}; a la fecha de corte van {calculados} dias"
_LEER_NO_CUADRA = re.compile(r"^dias_atraso -?\d+; a la fecha de corte van (-?\d+) dias$")


def detalle_dias_atraso_no_cuadra(dias: int, calculados: int) -> str:
    """Detalle de `dias_atraso_no_cuadra`; la tabla no guarda parametros, se leen de aqui."""
    return _DETALLE_NO_CUADRA.format(dias=dias, calculados=calculados)


# shortcut: parametros se reconstruye del detalle; si otro código necesita parámetros, pasar a una columna JSON con migración  # noqa: E501
def calculados_de_detalle(detalle: str) -> int | None:
    """Inversa de `detalle_dias_atraso_no_cuadra`: los dias calculados, o None si no se lee."""
    encontrado = _LEER_NO_CUADRA.match(detalle)
    return int(encontrado.group(1)) if encontrado else None
