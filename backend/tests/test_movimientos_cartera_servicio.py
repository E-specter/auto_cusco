"""Nucleo de las entradas y salidas de cuentas entre cortes (T-NUC-F3, RF-03), con un doble.

El doble resuelve lo mismo que la base: las vigentes de cada fecha (una por parte, T-NUC-F7) y los
pagares de cada una. Las consultas reales se prueban en `test_movimientos_cartera_postgres.py`.
"""

from datetime import date
from decimal import Decimal

import pytest

from app.core.entities.cartera import SinVersionVigente
from app.core.entities.movimientos_cartera import (
    CorteAnterior,
    FilaMovimiento,
    ListaMovimientos,
    SinCorteAnterior,
)
from app.core.services.movimientos_cartera.servicio import MovimientosCarteraService
from app.core.services.movimientos_cartera.tabla import (
    CABECERAS,
    ENTRO,
    SALIO,
    tabla_de_movimientos,
)

D1, D2, D3 = date(2099, 1, 5), date(2099, 1, 7), date(2099, 1, 9)


def _fila(pagare: str, atraso: int | None = 1, capital: str | None = "10.50") -> FilaMovimiento:
    return FilaMovimiento(
        pagare,
        atraso,
        None if capital is None else Decimal(capital),
        Decimal("5.00"),
    )


class RepositorioFalso:
    """`cortes[fecha]`: un dict de pagares (una parte) o una lista de ellos (una por parte)."""

    def __init__(self, cortes: dict[date, dict[str, FilaMovimiento] | list]) -> None:
        self.vigentes: dict[date, tuple[int, ...]] = {}
        self.filas: dict[int, dict[str, FilaMovimiento]] = {}
        for fecha, partes in cortes.items():
            for parte in partes if isinstance(partes, list) else [partes]:
                self.filas[len(self.filas) + 1] = parte
                self.vigentes[fecha] = (*self.vigentes.get(fecha, ()), len(self.filas))

    def versiones_vigentes(self, fecha_corte):
        return self.vigentes.get(fecha_corte, ())

    def corte_anterior(self, fecha_corte):
        anteriores = [f for f in self.vigentes if f < fecha_corte]
        if not anteriores:
            return None
        return CorteAnterior(max(anteriores), self.vigentes[max(anteriores)])

    def _union(self, ids):
        return {p: f for i in ids for p, f in self.filas[i].items()}

    def _sin_par(self, lado, otro):
        propias, ajenas = self._union(lado), self._union(otro)
        return [f for p, f in sorted(propias.items()) if p not in ajenas]

    def contar(self, actual, anterior):
        return len(self._sin_par(actual, anterior)), len(self._sin_par(anterior, actual))

    def listar(self, lista, actual, anterior, limite, desplazamiento):
        lado, otro = (
            (actual, anterior) if lista is ListaMovimientos.ENTRARON else (anterior, actual)
        )
        filas = self._sin_par(lado, otro)[desplazamiento:]
        return filas if limite is None else filas[:limite]


def _dos_cortes():
    return {
        D1: {"A": _fila("A", 3), "B": _fila("B", 4), "C": _fila("C", 5)},
        D2: {"B": _fila("B", 40), "C": _fila("C", 50), "D": _fila("D", 6), "E": _fila("E", 7)},
    }


def _servicio_de(cortes) -> MovimientosCarteraService:
    return MovimientosCarteraService(RepositorioFalso(cortes))


def test_entraron_son_los_de_la_fecha_que_no_estan_en_la_anterior() -> None:
    pagina = _servicio_de(_dos_cortes()).movimientos(D2, ListaMovimientos.ENTRARON, 50, 0)

    assert [f.pagare for f in pagina.filas] == ["D", "E"]
    assert (pagina.entraron, pagina.salieron) == (2, 1)
    assert pagina.fecha_anterior == D1


def test_salieron_son_los_de_la_anterior_con_sus_valores_de_la_anterior() -> None:
    pagina = _servicio_de(_dos_cortes()).movimientos(D2, ListaMovimientos.SALIERON, 50, 0)

    assert [(f.pagare, f.dias_atraso) for f in pagina.filas] == [("A", 3)]
    assert pagina.lista is ListaMovimientos.SALIERON


def test_los_conteos_no_cambian_con_la_lista_ni_con_la_pagina() -> None:
    servicio = _servicio_de(_dos_cortes())

    a = servicio.movimientos(D2, ListaMovimientos.ENTRARON, 1, 1)
    b = servicio.movimientos(D2, ListaMovimientos.SALIERON, 50, 0)

    assert (a.entraron, a.salieron) == (b.entraron, b.salieron) == (2, 1)
    assert [f.pagare for f in a.filas] == ["E"]
    assert (a.limite, a.desplazamiento) == (1, 1)


def test_la_fecha_anterior_salta_las_fechas_sin_vigente() -> None:
    # D2 no tiene vigente (solo versiones no vigentes, o ninguna): el doble no la registra.
    cortes = {D1: {"A": _fila("A")}, D3: {"B": _fila("B")}}

    pagina = _servicio_de(cortes).movimientos(D3, ListaMovimientos.ENTRARON, 50, 0)

    assert pagina.fecha_anterior == D1


def test_una_fecha_posterior_nunca_cuenta() -> None:
    cortes = _dos_cortes() | {D3: {"Z": _fila("Z")}}

    pagina = _servicio_de(cortes).movimientos(D2, ListaMovimientos.ENTRARON, 50, 0)

    assert pagina.fecha_anterior == D1
    assert (pagina.entraron, pagina.salieron) == (2, 1)


def test_sin_corte_anterior_responde_vacio_y_sin_fecha_anterior() -> None:
    pagina = _servicio_de(_dos_cortes()).movimientos(D1, ListaMovimientos.ENTRARON, 50, 0)

    assert pagina.fecha_anterior is None
    assert (pagina.entraron, pagina.salieron, pagina.filas) == (0, 0, ())


def test_sin_vigente_en_la_fecha_es_un_error_de_negocio() -> None:
    with pytest.raises(SinVersionVigente):
        _servicio_de(_dos_cortes()).movimientos(D3, ListaMovimientos.ENTRARON, 50, 0)
    with pytest.raises(SinVersionVigente):
        _servicio_de(_dos_cortes()).listado_completo(D3)


def test_el_listado_completo_sin_corte_anterior_es_un_error_de_negocio() -> None:
    with pytest.raises(SinCorteAnterior):
        _servicio_de(_dos_cortes()).listado_completo(D1)


def test_la_tabla_lleva_primero_las_entradas_y_despues_las_salidas() -> None:
    listado = _servicio_de(_dos_cortes()).listado_completo(D2)

    tabla = tabla_de_movimientos(listado)

    assert tabla.nombre == f"entradas-salidas-{D2}-frente-{D1}"
    assert [f[CABECERAS[0]] for f in tabla.filas] == [ENTRO, ENTRO, SALIO]
    assert [f[CABECERAS[1]] for f in tabla.filas] == ["D", "E", "A"]
    assert tabla.filas[2][CABECERAS[2]] == 3  # la salida lleva su dato del corte anterior


def test_con_las_dos_listas_vacias_la_tabla_trae_solo_la_cabecera() -> None:
    cortes = {D1: {"A": _fila("A")}, D2: {"A": _fila("A")}}

    tabla = tabla_de_movimientos(_servicio_de(cortes).listado_completo(D2))

    assert tabla.filas == ()
    assert tabla.cabeceras == CABECERAS


def test_los_valores_nulos_viajan_como_nulos() -> None:
    cortes = {D1: {}, D2: {"A": _fila("A", None, None)}}

    fila = _servicio_de(cortes).movimientos(D2, ListaMovimientos.ENTRARON, 50, 0).filas[0]

    assert fila.dias_atraso is None and fila.saldo_capital_pendiente is None


# ---------- varias vigentes por fecha: unión contra unión (T-NUC-F7, V-14) ----------


def test_un_pagare_que_cambia_de_parte_entre_fechas_no_entra_ni_sale() -> None:
    cortes = {
        D1: [{"A": _fila("A"), "B": _fila("B")}, {"C": _fila("C")}],
        D2: [{"B": _fila("B")}, {"A": _fila("A"), "D": _fila("D")}],  # A pasó a la parte 2
    }

    pagina = _servicio_de(cortes).movimientos(D2, ListaMovimientos.ENTRARON, 50, 0)

    assert [f.pagare for f in pagina.filas] == ["D"]
    assert (pagina.entraron, pagina.salieron) == (1, 1)  # sale C; A y B se quedan


def test_la_fecha_anterior_es_la_ultima_con_alguna_vigente_aunque_sea_de_otra_parte() -> None:
    cortes = {D1: [{"A": _fila("A")}], D2: [{"B": _fila("B")}], D3: [{"C": _fila("C")}]}

    pagina = _servicio_de(cortes).movimientos(D3, ListaMovimientos.SALIERON, 50, 0)

    assert pagina.fecha_anterior == D2
    assert [f.pagare for f in pagina.filas] == ["B"]


def test_el_listado_completo_junta_todas_las_partes_de_cada_fecha() -> None:
    cortes = {
        D1: [{"A": _fila("A")}, {"B": _fila("B")}],
        D2: [{"B": _fila("B")}, {"E": _fila("E")}],
    }

    listado = _servicio_de(cortes).listado_completo(D2)

    assert [f.pagare for f in listado.entraron] == ["E"]
    assert [f.pagare for f in listado.salieron] == ["A"]
