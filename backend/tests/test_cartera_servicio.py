"""Pruebas del caso de uso de consulta de cartera, con un repositorio en memoria."""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from app.core.entities.cartera import (
    SEGMENTO_CALCULADO,
    ConsultaInvalida,
    Filtro,
    Funcion,
    Grupo,
    Indicador,
    MetricasCartera,
    Operador,
    Orden,
    Recorte,
    SinVersionVigente,
)
from app.core.services.seleccion_cartera.servicio import (
    CANTIDAD_MAXIMA,
    LIMITE_MAXIMO,
    ConsultaCarteraService,
)

FECHA = date(2026, 9, 10)


class RepositorioFalso:
    def __init__(self, total: int = 3, vigente: bool = True) -> None:
        self.total = total
        self.vigente = vigente
        self.consultas: list[tuple] = []

    def hay_version_vigente(self, fecha_corte):
        return self.vigente

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        self.consultas.append((fecha_corte, filtros, orden, limite, desplazamiento))
        filas = [{"pagare": f"{i:018d}"} for i in range(min(limite, self.total))]
        return self.total, filas

    def metricas(self, fecha_corte, filtros, indicadores, recorte=None):
        self.consultas.append((fecha_corte, filtros, indicadores, recorte))
        cuentas = self.total if recorte is None else min(self.total, recorte.cantidad)
        return MetricasCartera(
            cuentas=cuentas,
            capital_total=Decimal("1000.00"),
            cuota_minima=Decimal("10.00"),
            cuota_maxima=Decimal("500.00"),
            cuentas_por_segmento={"preventiva": cuentas},
            adicionales={i.nombre: Decimal("1") for i in indicadores},
        )

    def segmentar(self, fecha_corte, campo, filtros, recorte=None):
        self.consultas.append((fecha_corte, campo, filtros, recorte))
        return [Grupo(valor="CUSCO SUR", cuentas=2, capital=Decimal("800.00"))]


def _servicio(**kwargs):
    repositorio = RepositorioFalso(**kwargs)
    return ConsultaCarteraService(repositorio), repositorio


def test_consultar_pasa_los_filtros_al_repositorio() -> None:
    servicio, repositorio = _servicio()
    filtro = Filtro("region", Operador.IGUAL, ("CUSCO SUR",))

    pagina = servicio.consultar(FECHA, [filtro], Orden("dias_atraso", descendente=True), limite=2)

    assert [f["pagare"] for f in pagina.filas] == ["0" * 17 + "0", "0" * 17 + "1"]
    assert repositorio.consultas == [(FECHA, (filtro,), Orden("dias_atraso", True), 2, 0)]


def test_top_n_avisa_cuando_no_alcanzan_los_productos() -> None:
    servicio, _ = _servicio(total=3)

    suficiente = servicio.consultar(FECHA, limite=3)
    insuficiente = servicio.consultar(FECHA, limite=10)

    assert suficiente.suficiente
    assert not insuficiente.suficiente
    assert insuficiente.total == 3


def test_una_fecha_sin_version_vigente_no_tiene_cartera() -> None:
    servicio, _ = _servicio(vigente=False)

    with pytest.raises(SinVersionVigente):
        servicio.consultar(FECHA)


def test_la_consulta_se_valida_antes_de_llegar_al_repositorio() -> None:
    servicio, repositorio = _servicio()

    with pytest.raises(ConsultaInvalida):
        servicio.consultar(FECHA, [Filtro("inventado", Operador.IGUAL, ("x",))])
    with pytest.raises(ConsultaInvalida):
        servicio.consultar(FECHA, orden=Orden("inventado"))
    with pytest.raises(ConsultaInvalida):
        servicio.consultar(FECHA, limite=0)
    with pytest.raises(ConsultaInvalida):
        servicio.consultar(FECHA, limite=LIMITE_MAXIMO + 1)
    with pytest.raises(ConsultaInvalida):
        servicio.consultar(FECHA, desplazamiento=-1)
    assert repositorio.consultas == []


def test_metricas_con_indicadores_adicionales() -> None:
    servicio, _ = _servicio()
    indicador = Indicador("capital promedio", Funcion.PROMEDIO, "saldo_capital_pendiente")

    metricas = servicio.metricas(FECHA, indicadores=[indicador])

    assert metricas.cuentas == 3
    assert metricas.capital_total == Decimal("1000.00")
    assert metricas.cuentas_por_segmento == {
        "preventiva": 3, "1_a_8": 0, "9_a_30": 0, "31_a_60": 0, "61_a_90": 0, "91_a_120": 0
    }  # fmt: skip
    assert metricas.adicionales == {"capital promedio": Decimal("1")}


def test_dos_indicadores_no_pueden_llamarse_igual() -> None:
    servicio, _ = _servicio()
    repetidos = [
        Indicador("total", Funcion.CONTEO),
        Indicador("total", Funcion.SUMA, "monto_cuota"),
    ]

    with pytest.raises(ConsultaInvalida):
        servicio.metricas(FECHA, indicadores=repetidos)


def test_segmentar_por_un_atributo() -> None:
    servicio, _ = _servicio()

    segmentacion = servicio.segmentar(FECHA, "region")

    assert segmentacion.campo == "region"
    assert segmentacion.grupos[0].cuentas == 2
    with pytest.raises(ConsultaInvalida):
        servicio.segmentar(FECHA, "campo_inventado")


class RepositorioPorSegmento(RepositorioFalso):
    """Devuelve lo que el SQL: solo los grupos con cuentas, en cualquier orden, sin limites."""

    def __init__(self, grupos: list[Grupo]) -> None:
        super().__init__()
        self.grupos = grupos

    def segmentar(self, fecha_corte, campo, filtros, recorte=None):
        super().segmentar(fecha_corte, campo, filtros, recorte)
        return self.grupos


def _calculado(*grupos: tuple[str, int]) -> list[Grupo]:
    return [Grupo(valor, cuentas, Decimal(cuentas * 100)) for valor, cuentas in grupos]


def test_segmento_calculado_trae_los_seis_rangos_en_orden_con_ceros_y_limites() -> None:
    repositorio = RepositorioPorSegmento(_calculado(("9_a_30", 2), ("preventiva", 1)))
    servicio = ConsultaCarteraService(repositorio)

    segmentacion = servicio.segmentar(FECHA, SEGMENTO_CALCULADO)

    assert segmentacion.campo == SEGMENTO_CALCULADO
    assert [(g.valor, g.cuentas, g.desde, g.hasta) for g in segmentacion.grupos] == [
        ("preventiva", 1, None, 0),
        ("1_a_8", 0, 1, 8),
        ("9_a_30", 2, 9, 30),
        ("31_a_60", 0, 31, 60),
        ("61_a_90", 0, 61, 90),
        ("91_a_120", 0, 91, 120),
    ]
    assert [g.capital for g in segmentacion.grupos] == [
        Decimal(100), Decimal(0), Decimal(200), Decimal(0), Decimal(0), Decimal(0)
    ]  # fmt: skip
    # La clave reservada llega tal cual al repositorio: no pasa por el catalogo de campos.
    assert repositorio.consultas == [(FECHA, SEGMENTO_CALCULADO, (), None)]


def test_segmento_calculado_agrega_al_final_mas_de_120_y_sin_dato_solo_con_cuentas() -> None:
    con_fuera = RepositorioPorSegmento(_calculado(("sin_dato", 1), ("mas_de_120", 3)))
    sin_fuera = RepositorioPorSegmento(_calculado(("1_a_8", 1)))

    con = ConsultaCarteraService(con_fuera).segmentar(FECHA, SEGMENTO_CALCULADO)
    sin = ConsultaCarteraService(sin_fuera).segmentar(FECHA, SEGMENTO_CALCULADO)

    assert [g.valor for g in con.grupos][-2:] == ["mas_de_120", "sin_dato"]
    assert [(g.desde, g.hasta) for g in con.grupos][-2:] == [(None, None), (None, None)]
    assert len(con.grupos) == 8
    assert len(sin.grupos) == 6
    assert "mas_de_120" not in [g.valor for g in sin.grupos]


def test_resumen_segmenta_por_el_calculado_en_el_universo_y_en_la_seleccion() -> None:
    servicio = ConsultaCarteraService(RepositorioPorSegmento(_calculado(("91_a_120", 2))))

    resumen = servicio.resumen(FECHA, cantidad=2, segmento=SEGMENTO_CALCULADO)

    for bloque in (resumen.universo, resumen.seleccion):
        assert bloque.segmentacion.campo == SEGMENTO_CALCULADO
        assert len(bloque.segmentacion.grupos) == 6
        assert sum(g.cuentas for g in bloque.segmentacion.grupos) == 2


def test_un_campo_del_catalogo_no_lleva_limites_ni_se_completa() -> None:
    servicio, _ = _servicio()

    grupos = servicio.segmentar(FECHA, "segmento_financiero").grupos

    assert [(g.valor, g.desde, g.hasta) for g in grupos] == [("CUSCO SUR", None, None)]


def test_las_metricas_completan_los_seis_rangos_y_dejan_los_fuera_de_rango_solo_con_cuentas() -> (
    None
):
    class ConFuera(RepositorioFalso):
        def metricas(self, fecha_corte, filtros, indicadores, recorte=None):
            base = super().metricas(fecha_corte, filtros, indicadores, recorte)
            contadas = {"9_a_30": 2, "sin_dato": 1}
            return replace(base, cuentas_por_segmento=contadas)

    con_fuera = ConsultaCarteraService(ConFuera())

    metricas = con_fuera.metricas(FECHA)
    bloque = con_fuera.resumen(FECHA, cantidad=2).seleccion.metricas

    assert list(metricas.cuentas_por_segmento) == [
        "preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120", "sin_dato"
    ]  # fmt: skip
    assert metricas.cuentas_por_segmento["9_a_30"] == 2
    assert metricas.cuentas_por_segmento["1_a_8"] == 0
    assert bloque.cuentas_por_segmento == metricas.cuentas_por_segmento


def test_los_campos_disponibles_traen_tipo_y_operadores() -> None:
    servicio, _ = _servicio()

    catalogo = servicio.campos_disponibles()

    assert catalogo["segmento_financiero"]["tipo"] == "texto"
    assert "igual" in catalogo["segmento_financiero"]["operadores"]


def test_resumen_sin_cantidad_trae_solo_el_universo() -> None:
    servicio, repositorio = _servicio(total=3)

    resumen = servicio.resumen(FECHA)

    assert resumen.seleccion is None
    assert resumen.universo.segmentacion is None
    assert (resumen.disponibles, resumen.solicitados, resumen.suficiente) == (3, None, True)
    assert [consulta[-1] for consulta in repositorio.consultas] == [None]  # sin recorte


def test_resumen_con_cantidad_recorta_con_el_orden_pedido() -> None:
    servicio, repositorio = _servicio(total=10)
    orden = Orden("saldo_capital_pendiente", descendente=True)
    filtro = Filtro("region", Operador.IGUAL, ("CUSCO SUR",))

    resumen = servicio.resumen(FECHA, [filtro], orden, cantidad=4, segmento="region")

    assert resumen.universo.metricas.cuentas == 10
    assert resumen.seleccion.metricas.cuentas == 4
    assert resumen.seleccion.segmentacion.campo == "region"
    # Metricas y segmentacion del universo, y luego las mismas con el recorte.
    assert [consulta[-1] for consulta in repositorio.consultas] == [
        None,
        None,
        Recorte(orden, 4),
        Recorte(orden, 4),
    ]
    assert repositorio.consultas[2][1] == (filtro,)  # el recorte se aplica sobre lo filtrado


def test_resumen_avisa_cuando_no_alcanzan_los_productos() -> None:
    servicio, _ = _servicio(total=3)

    resumen = servicio.resumen(FECHA, cantidad=500)

    assert (resumen.disponibles, resumen.solicitados) == (3, 500)
    assert not resumen.suficiente  # RF-08
    assert resumen.seleccion.metricas.cuentas == 3


@pytest.mark.parametrize(
    "peticion",
    [
        {"cantidad": 0},
        {"cantidad": CANTIDAD_MAXIMA + 1},
        {"segmento": "campo_inventado"},
        {"orden": Orden("campo_inventado")},
        {"indicadores": [Indicador("capital", Funcion.SUMA, "region")]},
        {"filtros": [Filtro("inventado", Operador.IGUAL, ("x",))]},
    ],
)
def test_resumen_valida_todo_antes_de_consultar(peticion) -> None:
    servicio, repositorio = _servicio()

    with pytest.raises(ConsultaInvalida):
        servicio.resumen(FECHA, **peticion)

    assert repositorio.consultas == []


def test_resumen_sin_version_vigente() -> None:
    servicio, _ = _servicio(vigente=False)

    with pytest.raises(SinVersionVigente):
        servicio.resumen(FECHA, cantidad=10)
