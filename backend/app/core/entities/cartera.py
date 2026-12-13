"""Entidades de seleccion, filtrado, segmentacion y metricas de cartera.

Cubre RF-04 a RF-06, RF-08 y RF-25 a RF-28. La cartera de una fecha es el
contenido de su version vigente (docs/versionado-sabanas.md).
"""

from dataclasses import dataclass, field
from decimal import Decimal
from enum import StrEnum
from typing import Any

# Clave reservada para segmentar por los dias de atraso contra la tabla de rangos (RF-50). Empieza
# con `@`: ningun campo, base o adicional, puede llamarse asi. Fuera de la tabla hay dos grupos mas.
SEGMENTO_CALCULADO = "@segmento_calculado"
MAS_DE_120 = "mas_de_120"
SIN_DATO = "sin_dato"


class TipoDato(StrEnum):
    """Tipo logico de un campo de cartera; decide que operadores admite."""

    TEXTO = "texto"
    NUMERO = "numero"
    FECHA = "fecha"
    BOOLEANO = "booleano"


class Operador(StrEnum):
    IGUAL = "igual"
    DISTINTO = "distinto"
    MAYOR = "mayor"
    MAYOR_IGUAL = "mayor_igual"
    MENOR = "menor"
    MENOR_IGUAL = "menor_igual"
    CONTIENE = "contiene"
    EMPIEZA_CON = "empieza_con"
    EN = "en"
    NO_EN = "no_en"  # «no es ninguno de»: un producto sin valor queda incluido
    ENTRE = "entre"
    VACIO = "vacio"
    NO_VACIO = "no_vacio"


_COMUNES = (
    Operador.IGUAL,
    Operador.DISTINTO,
    Operador.EN,
    Operador.NO_EN,
    Operador.VACIO,
    Operador.NO_VACIO,
)
_ORDENABLES = (
    Operador.MAYOR,
    Operador.MAYOR_IGUAL,
    Operador.MENOR,
    Operador.MENOR_IGUAL,
    Operador.ENTRE,
)

OPERADORES_POR_TIPO: dict[TipoDato, frozenset[Operador]] = {
    TipoDato.TEXTO: frozenset((*_COMUNES, Operador.CONTIENE, Operador.EMPIEZA_CON)),
    TipoDato.NUMERO: frozenset((*_COMUNES, *_ORDENABLES)),
    TipoDato.FECHA: frozenset((*_COMUNES, *_ORDENABLES)),
    TipoDato.BOOLEANO: frozenset((Operador.IGUAL, Operador.VACIO, Operador.NO_VACIO)),
}

# Los operadores de lista (uno o mas valores, con elemento vacio posible en un texto).
OPERADORES_DE_LISTA = frozenset((Operador.EN, Operador.NO_EN))

# Cuantos valores necesita cada operador. None = uno o mas.
VALORES_POR_OPERADOR: dict[Operador, int | None] = {
    Operador.IGUAL: 1,
    Operador.DISTINTO: 1,
    Operador.MAYOR: 1,
    Operador.MAYOR_IGUAL: 1,
    Operador.MENOR: 1,
    Operador.MENOR_IGUAL: 1,
    Operador.CONTIENE: 1,
    Operador.EMPIEZA_CON: 1,
    Operador.EN: None,
    Operador.NO_EN: None,
    Operador.ENTRE: 2,
    Operador.VACIO: 0,
    Operador.NO_VACIO: 0,
}


class Funcion(StrEnum):
    """Funciones simples de RF-27: nada mas complejo, para no saturar el tiempo real."""

    SUMA = "suma"
    CONTEO = "conteo"
    PROMEDIO = "promedio"
    MINIMO = "minimo"
    MAXIMO = "maximo"


@dataclass(frozen=True)
class Filtro:
    """Un filtro. `valores` lleva los valores ya convertidos al tipo del campo.

    En `en` y `no_en` de un campo de TEXTO, `None` es un ELEMENTO VACIO de la lista: «(vacio)», el
    producto sin valor (en la cartera el texto vacio es siempre NULL, nunca ""). Va en cualquier
    posicion y se conserva en el orden en que se escribio. En ningun otro operador ni tipo es
    valido.
    """

    campo: str
    operador: Operador
    valores: tuple[Any, ...] = ()


@dataclass(frozen=True)
class Orden:
    campo: str
    descendente: bool = False


@dataclass(frozen=True)
class Indicador:
    """Indicador adicional definido por el usuario (RF-27)."""

    nombre: str
    funcion: Funcion
    campo: str | None = None  # CONTEO puede no llevar campo


@dataclass(frozen=True)
class PaginaCartera:
    """Resultado de una seleccion, con el aviso de insuficiencia de RF-08."""

    total: int
    filas: tuple[dict[str, Any], ...]
    limite: int
    desplazamiento: int = 0

    @property
    def suficiente(self) -> bool:
        """False cuando se pidieron mas productos de los que hay disponibles."""
        return self.total >= self.limite + self.desplazamiento


@dataclass(frozen=True)
class MetricasCartera:
    """Indicadores minimos de RF-26 mas los adicionales de RF-27."""

    cuentas: int
    capital_total: Decimal
    cuota_minima: Decimal | None
    cuota_maxima: Decimal | None
    cuentas_por_segmento: dict[str, int]
    adicionales: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class Grupo:
    """`desde` y `hasta` solo los llevan los grupos del segmento calculado (limites de dias)."""

    valor: Any
    cuentas: int
    capital: Decimal
    desde: int | None = None
    hasta: int | None = None


@dataclass(frozen=True)
class ValorDeFiltro:
    """Un valor distinto de un campo de texto y cuantos productos lo tienen. `valor` es None para
    «(vacio)»: los productos sin valor."""

    valor: str | None
    cantidad: int


@dataclass(frozen=True)
class ValoresCartera:
    """La lista de valores de un campo de texto para el filtro (RF-67).

    `ofrece_lista` se decide sobre la FECHA entera, no sobre lo filtrado: es False si el campo tiene
    mas de `umbral` valores distintos, y entonces `valores` va vacio (nunca se devuelve un valor de
    un campo que lo supera: nombres, documentos, telefonos). Con lista, `valores` sale por cantidad
    descendente, con desempate alfabetico y «(vacio)» siempre al final.
    """

    campo: str
    umbral: int
    ofrece_lista: bool
    valores: tuple[ValorDeFiltro, ...]


@dataclass(frozen=True)
class Segmentacion:
    """Analisis por atributo (RF-06): cuentas y capital por cada valor del campo."""

    campo: str
    grupos: tuple[Grupo, ...]


@dataclass(frozen=True)
class Recorte:
    """Los primeros `cantidad` productos segun `orden`, con desempate por pagare (RF-08)."""

    orden: Orden | None
    cantidad: int


@dataclass(frozen=True)
class BloqueResumen:
    """Metricas de un conjunto de productos y, si se pidio, su segmentacion."""

    metricas: MetricasCartera
    segmentacion: Segmentacion | None = None


@dataclass(frozen=True)
class ResumenCartera:
    """El universo filtrado y la seleccion recortada, lado a lado (RF-08, RF-26 a RF-28).

    `seleccion` es None cuando no se pidio cantidad.
    """

    disponibles: int
    solicitados: int | None
    universo: BloqueResumen
    seleccion: BloqueResumen | None

    @property
    def suficiente(self) -> bool:
        """False cuando se pidieron mas productos de los que cumplen los filtros."""
        return self.solicitados is None or self.disponibles >= self.solicitados


class ConsultaInvalida(Exception):
    """La consulta pide un campo, operador o valor que no existe o no aplica."""


class SinVersionVigente(Exception):
    def __init__(self, fecha_corte: Any) -> None:
        super().__init__(f"La fecha {fecha_corte} no tiene una version vigente de sabana")
        self.fecha_corte = fecha_corte
