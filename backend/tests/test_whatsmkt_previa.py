"""Previsualizacion de los archivos de la campana de WhatsMKT, sin base (T-WM-B4a; RF-WM-35).

El servicio real sobre dobles en memoria (`tests/ayudas/previa_whatsmkt_falsos.py`). Telefonos
sinteticos 900000xxx.
"""

from datetime import date

import pytest

from app.core.entities.definiciones_columnas import DefinicionNoEncontrada, VersionNoEncontrada
from app.core.entities.whatsmkt import CodigoWhatsmkt, ModoCampana
from app.core.services.plataformas.whatsmkt.archivo_contactos import SeleccionCampana
from app.core.services.plataformas.whatsmkt.previa import MensajePedido, PeticionPrevia
from tests.ayudas.previa_whatsmkt_falsos import (
    DEFINICION_ID,
    TextosFalsos,
    pedidos_por_segmento,
    servicio_de_previa,
    textos_por_segmento,
)
from tests.test_whatsmkt_contactos import CORTE, definicion, producto

GLOBAL, POR_SEGMENTO = ModoCampana.GLOBAL, ModoCampana.POR_SEGMENTO
MENSAJE = MensajePedido(10)


def previa(productos, modo=GLOBAL, *, fecha_envio=CORTE, version=None, corte=CORTE, **servicio):
    peticion = PeticionPrevia(
        SeleccionCampana(fecha_corte=corte, fecha_envio=fecha_envio, cantidad=1000),
        DEFINICION_ID,
        version,
        modo,
        mensaje=MENSAJE,
        mensajes_por_segmento=pedidos_por_segmento(),
    )
    textos = TextosFalsos()
    # Usa las dos macros de la definicion (el archivo las lleva todas) y no usa [whatsapp]:
    # ningun problema del mensaje.
    textos.agregar(10, "Hola [$MACRO1$] [$MACRO2$]")
    textos_por_segmento(textos, "Hola [$MACRO1$] [$MACRO2$]")
    return servicio_de_previa(productos, definicion(), textos=textos, **servicio).previsualizar(
        peticion
    )


def codigos(problemas) -> list[CodigoWhatsmkt]:
    return [p.codigo for p in problemas]


# --- Global y por segmento --------------------------------------------------------------------


def test_en_modo_global_sale_una_campana_sin_segmento() -> None:
    resultado = previa([producto(1, 20), producto(2, -3), producto(3, 5)])

    [campana] = resultado.campanas
    assert campana.segmento is None
    assert (campana.archivo.productos, campana.archivo.supervisores) == (3, 2)
    assert campana.archivo.cantidad == 5  # con los supervisores (S-WM-4)
    assert resultado.problemas == ()


def test_por_segmento_sale_una_campana_por_segmento_con_productos() -> None:
    resultado = previa(
        [producto(1, 20), producto(2, -3), producto(3, 5), producto(4, 20)], POR_SEGMENTO
    )

    assert [
        (c.segmento.clave, c.segmento.etiqueta, c.archivo.productos) for c in resultado.campanas
    ] == [
        ("preventiva", "Preventiva", 1),
        ("1_a_8", "1 a 8 días", 1),
        ("9_a_30", "9 a 30 días", 2),
    ]
    # Los supervisores van una sola vez: en la primera campana (T-WM-F13).
    assert [c.archivo.supervisores for c in resultado.campanas] == [2, 0, 0]


def test_las_cabeceras_traen_la_etiqueta_de_cada_columna() -> None:
    [campana] = previa([producto(1)]).campanas

    assert [(h.nombre, h.etiqueta) for h in campana.cabeceras] == [
        ("número", None),
        ("[$MARCRO1$]", "Nombres del titular"),
        ("[$MARCRO2$]", None),
    ]


def test_disponibles_y_solicitados_salen_de_la_seleccion() -> None:
    resultado = previa([producto(1), producto(2)])

    assert (resultado.disponibles, resultado.solicitados) == (2, 1000)


# --- Exclusiones ------------------------------------------------------------------------------


def test_las_exclusiones_van_a_la_campana_de_su_segmento() -> None:
    productos = [
        producto(1, 5),
        producto(2, 5, telefono=None),  # 1_a_8
        producto(3, 20),
        producto(4, 20, titular=None),  # 9_a_30
        producto(5, 20, telefono="12345"),  # 9_a_30
    ]

    resultado = previa(productos, POR_SEGMENTO)

    por_segmento = {c.segmento.clave: c for c in resultado.campanas}
    assert [e.codigo for e in por_segmento["1_a_8"].exclusiones] == [CodigoWhatsmkt.SIN_TELEFONO]
    assert [e.fila for e in por_segmento["9_a_30"].exclusiones] == [4, 5]
    assert resultado.exclusiones_sin_campana == ()
    assert resultado.total_exclusiones == 3


def test_en_modo_global_todas_las_exclusiones_son_de_la_unica_campana() -> None:
    resultado = previa([producto(1), producto(2, 20, telefono=None), producto(3, titular=None)])

    [campana] = resultado.campanas
    assert [e.fila for e in campana.exclusiones] == [2, 3]
    assert resultado.exclusiones_sin_campana == ()


def test_las_exclusiones_de_un_segmento_sin_productos_no_se_pierden() -> None:
    # El unico producto de `9_a_30` se excluye: no hay campana de ese segmento.
    resultado = previa([producto(1, 5), producto(2, 20, telefono=None)], POR_SEGMENTO)

    assert [c.segmento.clave for c in resultado.campanas] == ["1_a_8"]
    assert [(e.fila, e.codigo) for e in resultado.exclusiones_sin_campana] == [
        (2, CodigoWhatsmkt.SIN_TELEFONO)
    ]
    assert resultado.total_exclusiones == 1


# --- sin_dias_atraso --------------------------------------------------------------------------


def test_sin_dias_de_atraso_se_excluye_solo_en_modo_por_segmento() -> None:
    productos = [producto(1, None), producto(2, 5)]

    por_segmento = previa(productos, POR_SEGMENTO)
    global_ = previa(productos, GLOBAL)

    [exclusion] = por_segmento.exclusiones_sin_campana
    assert (exclusion.fila, exclusion.codigo) == (1, CodigoWhatsmkt.SIN_DIAS_ATRASO)
    assert exclusion.pagare == f"{1:018d}"
    assert [c.archivo.productos for c in por_segmento.campanas] == [1]
    # En modo global no aplica: el producto sale en el archivo.
    assert global_.total_exclusiones == 0
    assert global_.campanas[0].archivo.productos == 2


def test_sin_dias_de_atraso_y_otra_exclusion_reporta_la_del_catalogo_una_sola_vez() -> None:
    # Sin telefono Y sin dias: un solo codigo por producto, el del catalogo (RF-WM-15).
    resultado = previa([producto(1, None, telefono=None), producto(2, 5)], POR_SEGMENTO)

    assert [e.codigo for e in resultado.exclusiones_sin_campana] == [CodigoWhatsmkt.SIN_TELEFONO]


def test_las_exclusiones_van_en_el_orden_de_las_filas() -> None:
    productos = [
        producto(1, None),
        producto(2, 5, telefono=None),
        producto(3, None),
        producto(4, 5),
    ]

    resultado = previa(productos, POR_SEGMENTO)

    assert [e.fila for e in resultado.exclusiones_sin_campana] == [1, 3]
    assert [e.fila for e in resultado.campanas[0].exclusiones] == [2]


# --- Problemas --------------------------------------------------------------------------------


def test_sin_supervisores_es_un_problema_y_la_previa_igual_se_arma() -> None:
    resultado = previa([producto(1)], supervisores=())

    assert codigos(resultado.problemas) == [CodigoWhatsmkt.SIN_SUPERVISORES]
    assert isinstance(resultado.problemas[0].detalle, str)
    [campana] = resultado.campanas
    assert (campana.archivo.supervisores, campana.archivo.productos) == (0, 1)


def test_sin_productos_despues_de_las_exclusiones_es_un_problema() -> None:
    resultado = previa([producto(1, telefono=None), producto(2, titular=None)])

    assert resultado.campanas == ()
    assert codigos(resultado.problemas) == [CodigoWhatsmkt.SIN_PRODUCTOS]
    assert resultado.total_exclusiones == 2
    assert len(resultado.exclusiones_sin_campana) == 2


def test_una_seleccion_vacia_es_sin_productos() -> None:
    resultado = previa([])

    assert resultado.campanas == ()
    assert codigos(resultado.problemas) == [CodigoWhatsmkt.SIN_PRODUCTOS]


def test_sin_supervisores_y_sin_productos_se_informan_los_dos() -> None:
    resultado = previa([producto(1, telefono=None)], supervisores=())

    assert codigos(resultado.problemas) == [
        CodigoWhatsmkt.SIN_SUPERVISORES,
        CodigoWhatsmkt.SIN_PRODUCTOS,
    ]


def test_una_definicion_que_no_es_de_whatsmkt_es_un_problema_y_no_arma_nada() -> None:
    for plataforma in (None, "mowa_mes"):
        resultado = previa([producto(1)], plataforma=plataforma)

        assert resultado.campanas == ()
        assert codigos(resultado.problemas) == [CodigoWhatsmkt.DEFINICION_NO_WHATSMKT]


def test_una_definicion_o_version_que_no_existe_lanza_su_error() -> None:
    servicio = servicio_de_previa([producto(1)], definicion())
    seleccion = SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE)

    with pytest.raises(DefinicionNoEncontrada):
        servicio.previsualizar(PeticionPrevia(seleccion, 99, None, GLOBAL))
    with pytest.raises(VersionNoEncontrada):
        servicio.previsualizar(PeticionPrevia(seleccion, DEFINICION_ID, 7, GLOBAL))


# --- fecha_envio tal como llega ---------------------------------------------------------------


@pytest.mark.parametrize(
    ("dias", "dias_extra", "segmento"),
    [
        (0, 0, "preventiva"),  # 0 -> preventiva
        (0, 1, "1_a_8"),  # 1 -> 1_a_8
        (7, 1, "1_a_8"),  # 8 -> 1_a_8
        (7, 2, "9_a_30"),  # 9 -> 9_a_30
        (-1, 1, "preventiva"),  # 0
        (-1, 2, "1_a_8"),  # 1
    ],
)
def test_la_fecha_de_envio_cambia_el_segmento_en_los_bordes(dias, dias_extra, segmento) -> None:
    envio = date(2026, 11, 2 + dias_extra)

    resultado = previa([producto(1, dias)], POR_SEGMENTO, fecha_envio=envio)

    assert [c.segmento.clave for c in resultado.campanas] == [segmento]


def test_un_sabado_es_dia_de_envio_y_los_dias_se_ajustan_a_el() -> None:
    sabado = date(2026, 11, 7)
    assert sabado.weekday() == 5

    resultado = previa([producto(1, 4)], POR_SEGMENTO, fecha_envio=sabado)

    assert resultado.fecha_no_gestionable is None
    assert resultado.problemas == ()
    assert [c.segmento.clave for c in resultado.campanas] == ["9_a_30"]  # 4 + 5 dias = 9


def test_un_domingo_no_es_dia_de_envio_y_la_previa_lo_dice_con_la_sugerida() -> None:
    domingo = date(2026, 11, 8)
    assert domingo.weekday() == 6

    resultado = previa([producto(1, 3)], POR_SEGMENTO, fecha_envio=domingo)

    [problema] = [p for p in resultado.problemas if p.codigo is CodigoWhatsmkt.FECHA_NO_GESTIONABLE]
    assert problema.parametros == {"fecha": "2026-11-08", "sugerida": "2026-11-09"}
    assert problema.segmento is None
    assert resultado.fecha_no_gestionable.sugerida == date(2026, 11, 9)
    # Lo demas se calcula igual: es un problema, no un error.
    assert resultado.fecha_envio == domingo
    assert [c.segmento.clave for c in resultado.campanas] == ["9_a_30"]  # 3 + 6 dias = 9
