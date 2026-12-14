"""Reglas puras de la configuracion de WhatsMKT, sin base (T-WM-B1)."""

from dataclasses import replace
from datetime import date, time

import pytest

from app.core.entities.segmentacion import TABLA_RANGOS_POR_DEFECTO
from app.core.entities.whatsmkt import (
    CLAVES_SEGMENTOS,
    PLANTILLA_NOMBRE_POR_DEFECTO,
    SEGMENTOS_POR_DEFECTO,
    CodigoWhatsmkt,
    ConfiguracionWhatsmkt,
    ErrorWhatsmkt,
    Horario,
    MensajeDeSegmento,
)
from app.core.services import segmentacion
from app.core.services.plataformas.whatsmkt import configuracion, segmentos
from tests.speech_congelado import cargar_migracion

MIGRACION = cargar_migracion("b7e4c1a9d826_configuracion_segmentos_y_adjuntos_de_whatsmkt.py")


# --- Valores por defecto ------------------------------------------------------------------------


def test_la_configuracion_por_defecto_son_los_supuestos_del_documento() -> None:
    c = ConfiguracionWhatsmkt()

    assert c.horario_1 == Horario(time(8, 0), time(14, 0))
    assert c.horario_2 == Horario(time(14, 0), time(20, 0))
    assert c.plantilla_nombre == "CUZCO_Vencida ({segmento}) whatsapp {fecha_corte}"
    assert (c.tope_mensaje, c.tope_video, c.tope_audio, c.tope_pdf) == (
        4096,
        16_000_000,
        16_000_000,
        16_000_000,
    )
    assert c.definicion_defecto_id is None
    assert configuracion.configuracion_valida(c) == c  # el defecto cumple sus propias reglas


def test_las_claves_fijas_son_las_de_los_seis_rangos_de_cartera() -> None:
    assert CLAVES_SEGMENTOS == {r.clave for r in TABLA_RANGOS_POR_DEFECTO}
    assert len(CLAVES_SEGMENTOS) == 6


def test_los_segmentos_por_defecto_son_los_rangos_de_cartera_con_etiqueta_en_espanol() -> None:
    assert [(s.clave, s.etiqueta, s.desde, s.hasta) for s in SEGMENTOS_POR_DEFECTO] == [
        ("preventiva", "Preventiva", None, 0),
        ("1_a_8", "1 a 8 días", 1, 8),
        ("9_a_30", "9 a 30 días", 9, 30),
        ("31_a_60", "31 a 60 días", 31, 60),
        ("61_a_90", "61 a 90 días", 61, 90),
        ("91_a_120", "91 a 120 días", 91, 120),
    ]
    assert all(s.texto_guardado_id is None for s in SEGMENTOS_POR_DEFECTO)


def test_la_siembra_de_la_migracion_de_b1_es_la_de_s_wm_1() -> None:
    # La migracion copia los valores a proposito (no importa codigo de la app): aqui no se desvian.
    assert MIGRACION.PLANTILLA_POR_DEFECTO == PLANTILLA_NOMBRE_POR_DEFECTO
    # La siembra de B1 son los 3 segmentos de S-WM-1; T-WM-F11 los reemplaza con otra migracion.
    assert [
        (x["clave"], x["etiqueta"], x["desde"], x["hasta"], x["orden"]) for x in MIGRACION.SEGMENTOS
    ] == [
        ("preventivo", "Preventivo", None, 0, 0),
        ("tramo_2", "Tramo 2", 1, 8, 1),
        ("mayores_2", "Tramos mayores al 2", 9, None, 2),
    ]


# --- Horarios -----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("inicio", "fin"),
    [(time(8, 0), time(8, 1)), (time(0, 0), time(23, 59)), (time(13, 59), time(14, 0))],
)
def test_un_horario_con_inicio_anterior_al_fin_es_valido(inicio: time, fin: time) -> None:
    assert configuracion.horario_valido(Horario(inicio, fin))


@pytest.mark.parametrize(
    ("inicio", "fin"),
    [(time(8, 0), time(8, 0)), (time(14, 0), time(8, 0)), (time(23, 59), time(0, 0))],
)
def test_un_horario_con_inicio_igual_o_posterior_al_fin_no_es_valido(
    inicio: time, fin: time
) -> None:
    assert not configuracion.horario_valido(Horario(inicio, fin))


@pytest.mark.parametrize(
    ("h1", "h2", "franjas"),
    [
        (Horario(time(9), time(8)), Horario(time(14), time(20)), ["horario_1"]),
        (Horario(time(8), time(14)), Horario(time(20), time(14)), ["horario_2"]),
        (Horario(time(8), time(8)), Horario(time(20), time(20)), ["horario_1", "horario_2"]),
    ],
)
def test_el_error_de_horario_dice_que_franja_fallo_y_si_son_las_dos_las_dos(
    h1: Horario, h2: Horario, franjas: list[str]
) -> None:
    mala = replace(ConfiguracionWhatsmkt(), horario_1=h1, horario_2=h2)

    with pytest.raises(ErrorWhatsmkt) as error:
        configuracion.configuracion_valida(mala)

    assert error.value.codigo is CodigoWhatsmkt.HORARIO_INVALIDO
    assert error.value.parametros == {"horarios": franjas}


# --- Plantilla del nombre -----------------------------------------------------------------------


@pytest.mark.parametrize(
    "plantilla",
    [
        "CUZCO ({segmento}) {fecha_corte}",
        "{fecha_corte}",
        "{segmento} {segmento}",
        "Campana fija sin variables",
    ],
)
def test_la_plantilla_con_las_variables_validas_o_sin_variables_pasa(plantilla: str) -> None:
    assert configuracion.plantilla_valida(plantilla) == plantilla


def test_la_plantilla_se_recorta_y_si_queda_vacia_vuelve_la_de_por_defecto() -> None:
    assert configuracion.plantilla_valida("  hola {segmento}  ") == "hola {segmento}"
    assert configuracion.plantilla_valida("   ") == PLANTILLA_NOMBRE_POR_DEFECTO
    assert configuracion.plantilla_valida(None) == PLANTILLA_NOMBRE_POR_DEFECTO


def test_una_variable_desconocida_se_rechaza_diciendo_cual() -> None:
    with pytest.raises(ErrorWhatsmkt) as error:
        configuracion.plantilla_valida("{segmento} {horario}")

    assert error.value.codigo is CodigoWhatsmkt.VARIABLE_INEXISTENTE
    assert error.value.parametros == {"variable": "{horario}"}


@pytest.mark.parametrize("plantilla", ["{segmento", "segmento}", "{}", "{{segmento}}"])
def test_una_llave_suelta_se_rechaza(plantilla: str) -> None:
    with pytest.raises(ErrorWhatsmkt) as error:
        configuracion.plantilla_valida(plantilla)

    assert error.value.codigo is CodigoWhatsmkt.VARIABLE_INEXISTENTE


# --- Segmentos ----------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("dias", "clave"),
    [(-5, "preventiva"), (0, "preventiva"), (1, "1_a_8"), (8, "1_a_8"), (9, "9_a_30")]
    + [(30, "9_a_30"), (31, "31_a_60"), (60, "31_a_60"), (61, "61_a_90"), (90, "61_a_90")]
    + [(91, "91_a_120"), (120, "91_a_120")],
)
def test_segmento_de_en_los_bordes(dias: int, clave: str) -> None:
    assert segmentos.segmento_de(dias, SEGMENTOS_POR_DEFECTO).clave == clave


def test_los_limites_de_una_campana_salen_de_su_clave_y_los_de_antes_son_nulos() -> None:
    assert segmentos.limites_de("preventiva") == (None, 0)
    assert segmentos.limites_de("31_a_60") == (31, 60)
    for clave in ("tramo_2", "mayores_2", "preventivo", None):
        assert segmentos.limites_de(clave) == (None, None)


def test_los_segmentos_con_mensaje_son_los_seis_en_orden_y_una_clave_ajena_se_ignora() -> None:
    guardados = [MensajeDeSegmento("9_a_30", 12), MensajeDeSegmento("tramo_2", 7)]

    con_mensaje = segmentos.segmentos_con_mensaje(guardados)

    assert [(s.clave, s.texto_guardado_id) for s in con_mensaje] == [
        ("preventiva", None),
        ("1_a_8", None),
        ("9_a_30", 12),
        ("31_a_60", None),
        ("61_a_90", None),
        ("91_a_120", None),
    ]


def test_segmento_de_con_mas_de_120_dias_no_da_segmento() -> None:
    assert segmentos.segmento_de(121, SEGMENTOS_POR_DEFECTO) is None
    assert segmentos.segmento_de(500, SEGMENTOS_POR_DEFECTO) is None


def test_segmento_de_sin_dias_no_da_segmento() -> None:
    assert segmentos.segmento_de(None, SEGMENTOS_POR_DEFECTO) is None


def test_segmento_de_con_los_dias_ajustados_de_rf_55() -> None:
    # 3 dias de atraso al corte (1 de nov): enviado el 6 son 8 dias ajustados, el 7 son 9.
    def segmento(envio: date) -> str:
        dias = segmentacion.dias_ajustados(3, date(2026, 11, 1), envio)
        return segmentos.segmento_de(dias, SEGMENTOS_POR_DEFECTO).clave

    assert segmento(date(2026, 11, 6)) == "1_a_8"
    assert segmento(date(2026, 11, 7)) == "9_a_30"
