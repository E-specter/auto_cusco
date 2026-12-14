"""Puerto de persistencia de versiones de sabana (docs/versionado-sabanas.md)."""

from collections.abc import Iterable
from contextlib import AbstractContextManager
from datetime import date
from typing import Any, Protocol

from app.core.entities.carga import (
    CargaDetalle,
    DatosCarga,
    EstadoCarga,
    EventoAuditoria,
    FilaParaGuardar,
    FormatoCarga,
    NuevaCarga,
    PagaresCompartidos,
    ParteCarga,
    ResumenProcesamiento,
    VersionIdentica,
)
from app.core.entities.sabana import Incidencia, Severidad
from app.core.ports.repositorio_mapeador_port import SesionMapeadorPort


class SesionCargasPort(SesionMapeadorPort, Protocol):
    """Operaciones dentro de una transaccion.

    Todo lo hecho en una sesion se confirma junto al salir sin error, o se
    revierte completo si ocurre cualquier excepcion. Incluye las del mapeador (borradores y
    recordados) para confirmar un borrador en una sola transaccion.
    """

    def bloquear_fecha(self, fecha_corte: date) -> None:
        """Serializa las operaciones sobre una fecha (numero de version y vigencia)
        hasta el fin de la transaccion."""
        ...

    def siguiente_version(self, fecha_corte: date) -> int: ...

    def versiones_con_huella(self, fecha_corte: date, huella_archivo: str) -> list[VersionIdentica]:
        """V-6: todas las versiones de la fecha con esa huella, de cualquier estado, por version."""
        ...

    def crear_carga(self, nueva: NuevaCarga) -> DatosCarga: ...

    def guardar_archivo(self, carga_id: int, contenido: bytes) -> None: ...

    def obtener_carga(self, carga_id: int) -> DatosCarga | None: ...

    def obtener_detalle(self, carga_id: int) -> CargaDetalle | None: ...

    def listar(
        self,
        fecha_corte: date | None = None,
        limite: int = 50,
        desplazamiento: int = 0,
        parte_clave: str | None = None,
    ) -> list[CargaDetalle]:
        """Versiones ordenadas de la mas reciente a la mas antigua; con `parte_clave`, solo las de
        esa parte."""
        ...

    def parte_guardada(self, parte_clave: str) -> str | None:
        """El nombre de la primera version existente (de cualquier fecha) con esa clave de parte,
        o None si no hay ninguna (V-12)."""
        ...

    def listar_partes(self) -> list[ParteCarga]:
        """Cada parte con versiones, una vez, de la de la version de mayor id a la de menor id."""
        ...

    def tomar_para_procesar(self, carga_id: int) -> DatosCarga | None:
        """Pasa la version de en_cola a procesando. None si no estaba en cola."""
        ...

    def obtener_archivo(self, carga_id: int) -> bytes: ...

    def guardar_filas(self, carga_id: int, filas: Iterable[FilaParaGuardar]) -> int:
        """Guarda las filas consumiendo el iterable una sola vez. Devuelve cuantas guardo."""
        ...

    def guardar_incidencias(self, carga_id: int, incidencias: Iterable[Incidencia]) -> int: ...

    def listar_incidencias(
        self,
        carga_id: int,
        severidad: Severidad | None = None,
        limite: int = 100,
        desplazamiento: int = 0,
    ) -> list[Incidencia]: ...

    def contar_incidencias(self, carga_id: int, severidad: Severidad | None = None) -> int: ...

    def finalizar_carga(
        self,
        carga_id: int,
        estado: EstadoCarga,
        resumen: ResumenProcesamiento,
        formato: FormatoCarga | None = None,
        motivo_fallo: str | None = None,
    ) -> None: ...

    def id_vigente(self, fecha_corte: date, parte_clave: str) -> int | None:
        """La vigente de esa parte en esa fecha (V-11), o None."""
        ...

    def id_vigente_anterior(self, fecha_corte: date, parte_clave: str) -> int | None:
        """La vigente de esa parte en la mayor fecha anterior a `fecha_corte` en que la tenga."""
        ...

    def pagares_compartidos(
        self, carga_id: int, fecha_corte: date, parte_clave: str
    ) -> list[PagaresCompartidos]:
        """V-13: una entrada por cada OTRA parte de la fecha cuya vigente comparte pagares con la
        version, de la que mas comparte a la que menos (empate: por nombre). Solo cuentan las
        vigentes; la vigente de la propia parte no. Va tras `bloquear_fecha`."""
        ...

    def guardar_bloqueo(self, carga_id: int, bloqueo: list[PagaresCompartidos] | None) -> None:
        """Guarda la foto de V-13 de la version; None la borra."""
        ...

    def obtener_formato(self, carga_id: int) -> FormatoCarga | None:
        """Las cabeceras y el mapeo guardados (V-9). None si la version aun no los tiene."""
        ...

    def marcar_vigente(self, carga_id: int, vigente: bool) -> None: ...

    def eliminar_carga(self, carga_id: int) -> None:
        """Borra la version con sus filas, incidencias y archivo. La auditoria sobrevive (V-8)."""
        ...

    def reencolar_interrumpidas(self) -> list[int]:
        """Devuelve a la cola las versiones que quedaron en procesando y devuelve sus ids."""
        ...

    def ids_en_cola(self) -> list[int]:
        """Ids de las versiones en_cola, de la mas vieja a la mas nueva (id ascendente)."""
        ...

    def auditar(
        self,
        carga: DatosCarga,
        evento: EventoAuditoria,
        filas_total: int | None = None,
        detalle: dict[str, Any] | None = None,
    ) -> None: ...


class RepositorioCargasPort(Protocol):
    def transaccion(self) -> AbstractContextManager[SesionCargasPort]:
        """Abre una transaccion: confirma al salir sin error, revierte si hay excepcion."""
        ...
