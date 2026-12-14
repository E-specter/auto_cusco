"""Entidades del versionado de sabanas por fecha de corte.

Diseno y reglas V-1 a V-14 en docs/versionado-sabanas.md.
"""

from dataclasses import dataclass, field
from datetime import date, datetime
from enum import StrEnum
from typing import Any


class EstadoCarga(StrEnum):
    """Estado de procesamiento de una version (la ingesta corre en segundo plano)."""

    EN_COLA = "en_cola"
    PROCESANDO = "procesando"
    TERMINADA = "terminada"  # unica que puede ser vigente (V-5)
    FALLIDA = "fallida"


class EventoAuditoria(StrEnum):
    """Eventos que se registran sin datos de la sabana (V-8).

    Por ahora sin usuario: la app aun no tiene autenticacion (decision C-3).
    """

    CARGA_CREADA = "carga_creada"
    PROCESAMIENTO_TERMINADO = "procesamiento_terminado"
    PROCESAMIENTO_FALLIDO = "procesamiento_fallido"
    VIGENTE_ASIGNADA = "vigente_asignada"
    VIGENTE_RETIRADA = "vigente_retirada"
    CARGA_ELIMINADA = "carga_eliminada"


# V-12: la parte de una version subida sin indicarla, y el largo maximo de su nombre.
PARTE_POR_DEFECTO = "Completa"
LARGO_MAXIMO_PARTE = 40

# Decision C-1: al procesar una nueva version de una fecha que ya tiene vigente,
# la opcion preseleccionada es mantener la vigente actual.
REEMPLAZAR_VIGENTE_POR_DEFECTO = False


class CargaError(Exception):
    """Operacion de versionado no permitida."""


class CargaNoEncontrada(CargaError):
    def __init__(self, carga_id: int) -> None:
        super().__init__(f"No existe la carga {carga_id}")
        self.carga_id = carga_id


class CargaNoProcesable(CargaError):
    """La version no esta en cola: ya se proceso, se esta procesando o fallo."""


class VigenciaNoPermitida(CargaError):
    """Solo una version terminada puede ser vigente (V-5)."""


class EliminacionNoPermitida(CargaError):
    """Para eliminar la version vigente de su parte hay que elegir otra o confirmarlo (V-8)."""


@dataclass(frozen=True)
class PagaresCompartidos:
    """V-13: cuantos pagares de una version estan en la vigente de otra parte de su fecha."""

    parte: str  # el nombre guardado de esa otra parte
    pagares: int


class PagareEnOtraParte(CargaError):
    """V-13: la version comparte pagares con la vigente de otra parte de su fecha, asi que no
    puede quedar vigente. `partes` va de la que mas comparte a la que menos (empate: por nombre)."""

    def __init__(self, fecha_corte: date, partes: list[PagaresCompartidos]) -> None:
        super().__init__("La version comparte pagares con la vigente de otra parte de la fecha")
        self.fecha_corte = fecha_corte
        self.partes = partes


@dataclass(frozen=True)
class ParteCarga:
    """Una parte con versiones (V-12): su nombre guardado y cuantas versiones tiene."""

    parte: str
    versiones: int


class CodigoErrorCarga(StrEnum):
    """`codigo` del cuerpo de un 409 de `/cargas` con causa propia.

    Un valor por linea: las pruebas espejo del contrato leen esta clase.
    """

    ARCHIVO_IDENTICO = "archivo_identico"  # V-6: la fecha ya tiene este mismo archivo
    PAGARE_EN_OTRA_PARTE = "pagare_en_otra_parte"  # V-13


@dataclass(frozen=True)
class VersionIdentica:
    """Una version de la fecha con la misma huella que el archivo que se quiere registrar."""

    id: int
    version: int
    nombre_archivo: str
    creado_en: datetime
    vigente: bool
    estado: EstadoCarga
    parte: str = PARTE_POR_DEFECTO


class ArchivoIdentico(CargaError):
    """V-6: el archivo es identico a versiones de la misma fecha y el registro no se confirmo."""

    def __init__(self, fecha_corte: date, versiones: list[VersionIdentica]) -> None:
        super().__init__("El archivo es identico a otra version de la misma fecha")
        self.fecha_corte = fecha_corte
        self.versiones = versiones


@dataclass(frozen=True)
class NuevaCarga:
    fecha_corte: date
    version: int
    nombre_archivo: str
    huella_archivo: str  # SHA-256 hex del archivo (V-6)
    tamano_bytes: int
    hoja: str
    # Como se lee el archivo al procesarlo (formato, hoja, separador y codificacion).
    opciones_lectura: dict[str, Any] = field(default_factory=dict)
    # El mapeo de encabezados confirmado (RF-60): una asignacion por columna; `None` = mapear por
    # nombre y alias, como siempre.
    asignaciones: list[dict[str, Any]] | None = None
    # V-12: el nombre de la parte (el de la primera version de esa clave) y su forma normalizada.
    parte: str = PARTE_POR_DEFECTO
    parte_clave: str = "completa"


@dataclass(frozen=True)
class DatosCarga:
    """Datos de una version sin su contenido (filas, archivo, incidencias)."""

    id: int
    fecha_corte: date
    version: int
    estado: EstadoCarga
    vigente: bool
    nombre_archivo: str
    huella_archivo: str
    hoja: str
    opciones_lectura: dict[str, Any] = field(default_factory=dict)
    asignaciones: list[dict[str, Any]] | None = None
    parte: str = PARTE_POR_DEFECTO
    parte_clave: str = "completa"


@dataclass(frozen=True)
class CargaDetalle:
    """Vista completa de una version, para listados y consultas de estado."""

    id: int
    fecha_corte: date
    version: int
    estado: EstadoCarga
    vigente: bool
    nombre_archivo: str
    huella_archivo: str
    tamano_bytes: int
    hoja: str
    creado_en: datetime
    procesado_en: datetime | None = None
    huella_formato: str | None = None
    filas_total: int | None = None
    filas_ingestadas: int | None = None
    incidencias_error: int = 0
    incidencias_advertencia: int = 0
    incidencias_info: int = 0
    motivo_fallo: str | None = None
    parte: str = PARTE_POR_DEFECTO
    # V-13: foto del momento en que termino de procesarse; None en toda otra version.
    bloqueo: tuple[PagaresCompartidos, ...] | None = None


@dataclass(frozen=True)
class FilaParaGuardar:
    """Fila normalizada lista para persistir.

    `valores` usa los nombres de columna de la tabla de filas; `extras` guarda
    las columnas del archivo que no estan en el catalogo (normalmente None). `adicionales` (RF-64)
    es nombre tecnico -> valor ya normalizado a su tipo (texto, decimal canonico o fecha ISO); None
    si la carga no asigno ningun campo adicional, y entonces la columna queda NULL.
    """

    numero_fila: int
    valores: dict[str, Any]
    extras: dict[str, Any] | None = None
    adicionales: dict[str, str] | None = None


@dataclass(frozen=True)
class FormatoCarga:
    """Trazabilidad del formato del archivo (V-9)."""

    fila_cabecera: int
    cabeceras_originales: list[str]
    huella_formato: str
    mapeo: dict[str, Any]


@dataclass(frozen=True)
class CabeceraRenombrada:
    antes: str
    ahora: str


@dataclass(frozen=True)
class DiferenciaCabeceras:
    """Lo que cambio en las cabeceras de una version frente a otra (V-9), con el texto del archivo
    (no el normalizado)."""

    agregadas: tuple[str, ...] = ()
    quitadas: tuple[str, ...] = ()
    renombradas: tuple[CabeceraRenombrada, ...] = ()
    solo_orden: bool = False  # las mismas cabeceras en otro orden: los tres grupos van vacios


@dataclass(frozen=True)
class ComparacionCabeceras:
    """La diferencia de una version consultada frente a la vigente `carga_id` de su parte."""

    carga_id: int
    fecha_corte: date
    version: int
    diferencia: DiferenciaCabeceras


@dataclass(frozen=True)
class CabecerasVersion:
    """Las dos comparaciones de una version (V-14): contra la vigente de su parte en su dia y en la
    ultima fecha anterior en que esa parte tenga una."""

    frente_dia: ComparacionCabeceras | None
    frente_anterior: ComparacionCabeceras | None


@dataclass
class ResumenProcesamiento:
    filas_total: int = 0
    filas_ingestadas: int = 0
    incidencias_error: int = 0
    incidencias_advertencia: int = 0
    incidencias_info: int = 0


@dataclass(frozen=True)
class CargaRegistrada:
    carga: DatosCarga
    # V-6: otras versiones de la misma fecha con un archivo identico.
    versiones_identicas: list[int]


@dataclass(frozen=True)
class ResultadoProcesamiento:
    carga_id: int
    estado: EstadoCarga
    vigente: bool
    resumen: ResumenProcesamiento
    motivo_fallo: str | None = None
    # Version que era vigente para la parte al terminar de procesar (None si no habia).
    id_vigente_actual: int | None = None

    @property
    def requiere_confirmacion(self) -> bool:
        """V-4: la parte ya tenia otra vigente, asi que hay que preguntar al usuario."""
        return (
            self.estado is EstadoCarga.TERMINADA
            and not self.vigente
            and self.id_vigente_actual is not None
        )
