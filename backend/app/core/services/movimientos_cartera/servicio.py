"""Caso de uso: que pagares entraron y salieron entre el corte activo y el anterior (RF-03).

Se compara la asignacion de cada fecha: la union de sus versiones vigentes, una por parte (V-14).
El corte anterior es la ultima fecha anterior que tenga alguna version vigente, no el dia calendario
anterior. Nada se guarda: cambiar la vigente de cualquier parte de las dos fechas cambia el
resultado siguiente.
"""

from datetime import date

from app.core.entities.cartera import SinVersionVigente
from app.core.entities.movimientos_cartera import (
    ListadoMovimientos,
    ListaMovimientos,
    PaginaMovimientos,
    SinCorteAnterior,
)
from app.core.ports.repositorio_movimientos_cartera_port import RepositorioMovimientosCarteraPort


class MovimientosCarteraService:
    def __init__(self, repositorio: RepositorioMovimientosCarteraPort) -> None:
        self._repositorio = repositorio

    def movimientos(
        self, fecha_corte: date, lista: ListaMovimientos, limite: int, desplazamiento: int
    ) -> PaginaMovimientos:
        """Los conteos de las dos listas y la pagina de `lista`. Sin corte anterior, todo vacio."""
        actual = self._vigente(fecha_corte)
        anterior = self._repositorio.corte_anterior(fecha_corte)
        if anterior is None:
            return PaginaMovimientos(fecha_corte, None, 0, 0, lista, limite, desplazamiento, ())
        entraron, salieron = self._repositorio.contar(actual, anterior.carga_ids)
        filas = self._repositorio.listar(lista, actual, anterior.carga_ids, limite, desplazamiento)
        return PaginaMovimientos(
            fecha_corte,
            anterior.fecha_corte,
            entraron,
            salieron,
            lista,
            limite,
            desplazamiento,
            tuple(filas),
        )

    def listado_completo(self, fecha_corte: date) -> ListadoMovimientos:
        """Las dos listas enteras. Sin corte anterior, `SinCorteAnterior`."""
        actual = self._vigente(fecha_corte)
        anterior = self._repositorio.corte_anterior(fecha_corte)
        if anterior is None:
            raise SinCorteAnterior(fecha_corte)
        return ListadoMovimientos(
            fecha_corte,
            anterior.fecha_corte,
            tuple(
                self._repositorio.listar(
                    ListaMovimientos.ENTRARON, actual, anterior.carga_ids, None, 0
                )
            ),
            tuple(
                self._repositorio.listar(
                    ListaMovimientos.SALIERON, actual, anterior.carga_ids, None, 0
                )
            ),
        )

    def _vigente(self, fecha_corte: date) -> tuple[int, ...]:
        vigentes = self._repositorio.versiones_vigentes(fecha_corte)
        if not vigentes:
            raise SinVersionVigente(fecha_corte)
        return vigentes
