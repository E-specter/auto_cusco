"""Funcion pura que compara las cabeceras de dos versiones (V-9, T-NUC-F4). Sin base ni archivos."""

from app.core.entities.carga import CabeceraRenombrada, FormatoCarga
from app.core.services.ingesta_sabana.comparacion_cabeceras import comparar_formatos


def _formato(cabeceras: list[str], columnas: dict[str, int] | None = None) -> FormatoCarga:
    """`columnas` es `{campo_destino: posicion base 1}`, como lo guarda `describir_mapeo`."""
    return FormatoCarga(
        fila_cabecera=1,
        cabeceras_originales=cabeceras,
        huella_formato="h",
        mapeo={"columnas": columnas or {}},
    )


def test_agregada_quitada_y_renombrada_con_el_texto_del_archivo() -> None:
    vigente = _formato(["Pagare", "Días Atraso", "Observación"], {"pagare": 1, "dias_atraso": 2})
    nueva = _formato(
        ["Pagare", "DIAS DE ATRASO", "Teléfono Alterno"], {"pagare": 1, "dias_atraso": 2}
    )

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.agregadas == ("Teléfono Alterno",)
    assert diferencia.quitadas == ("Observación",)
    assert diferencia.renombradas == (CabeceraRenombrada("Días Atraso", "DIAS DE ATRASO"),)


def test_renombrada_no_figura_ademas_como_agregada_ni_quitada() -> None:
    vigente = _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2})
    nueva = _formato(["Pagare", "Saldo Capital"], {"pagare": 1, "saldo": 2})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.renombradas == (CabeceraRenombrada("Saldo", "Saldo Capital"),)
    assert diferencia.agregadas == ()
    assert diferencia.quitadas == ()


def test_solo_orden_tildes_mayusculas_o_espacios_deja_los_tres_grupos_vacios() -> None:
    vigente = _formato(["Región", "Teléfono", "Pagare"], {"pagare": 3})
    nueva = _formato(["PAGARE ", "telefono", "  region"], {"pagare": 1})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.agregadas == diferencia.quitadas == diferencia.renombradas == ()


def test_columna_destino_que_cambia_de_posicion_sin_cambiar_de_cabecera_no_es_renombrada() -> None:
    vigente = _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2})
    nueva = _formato(["Saldo", "Pagare"], {"pagare": 2, "saldo": 1})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.renombradas == ()


def test_cabecera_nueva_sin_columna_destino_es_agregada_y_la_que_desaparece_es_quitada() -> None:
    vigente = _formato(["Pagare", "Viejo", "Saldo"], {"pagare": 1, "saldo": 3})
    # `saldo` cambio de origen a la vez: solo esa forma el par renombrado.
    nueva = _formato(["Pagare", "Nuevo", "Saldo Capital"], {"pagare": 1, "saldo": 3})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.agregadas == ("Nuevo",)
    assert diferencia.quitadas == ("Viejo",)
    assert diferencia.renombradas == (CabeceraRenombrada("Saldo", "Saldo Capital"),)


def test_no_es_renombrada_si_la_cabecera_de_antes_sigue_en_la_nueva() -> None:
    vigente = _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2})
    # `saldo` ahora sale de otra columna, pero la de antes sigue en el archivo.
    nueva = _formato(["Pagare", "Saldo", "Capital"], {"pagare": 1, "saldo": 3})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.renombradas == ()
    assert diferencia.agregadas == ("Capital",)
    assert diferencia.quitadas == ()


def test_no_es_renombrada_si_la_cabecera_de_ahora_ya_estaba_en_la_vigente() -> None:
    vigente = _formato(["Pagare", "Saldo", "Capital"], {"pagare": 1, "saldo": 2})
    nueva = _formato(["Pagare", "Capital"], {"pagare": 1, "saldo": 2})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.renombradas == ()
    assert diferencia.quitadas == ("Saldo",)
    assert diferencia.agregadas == ()


def test_orden_agregadas_y_renombradas_de_la_consultada_y_quitadas_de_la_comparada() -> None:
    vigente = _formato(["Q2", "A1", "Q1", "B1"], {"campo_a": 2, "campo_b": 4})
    nueva = _formato(["N2", "B2", "N1", "A2"], {"campo_b": 2, "campo_a": 4})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.agregadas == ("N2", "N1")
    assert diferencia.quitadas == ("Q2", "Q1")
    assert diferencia.renombradas == (
        CabeceraRenombrada("B1", "B2"),
        CabeceraRenombrada("A1", "A2"),
    )


def test_cabeceras_vacias_no_cuentan_y_las_repetidas_cuentan_una_vez() -> None:
    vigente = _formato(["Pagare", "", "Antes"], {})
    nueva = _formato(["Pagare", "  ", "Ahora", "ahora", "Ahora "], {})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.agregadas == ("Ahora",)
    assert diferencia.quitadas == ("Antes",)


def test_sin_cabeceras_en_ninguna_no_hay_diferencias() -> None:
    diferencia = comparar_formatos(_formato([]), _formato([]))

    assert diferencia.agregadas == diferencia.quitadas == diferencia.renombradas == ()


def test_sin_cabeceras_en_la_comparada_todo_es_agregado() -> None:
    diferencia = comparar_formatos(_formato(["Pagare", "Saldo"], {"pagare": 1}), _formato([]))

    assert diferencia.agregadas == ("Pagare", "Saldo")
    assert diferencia.quitadas == diferencia.renombradas == ()


def test_mapeo_vacio_de_una_fallida_no_da_renombradas() -> None:
    # Una version fallida por un mapeo guardado invalido guarda `mapeo={}`.
    fallida = FormatoCarga(1, ["Pagare", "Saldo Capital"], "h", {})
    vigente = _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2})

    diferencia = comparar_formatos(fallida, vigente)

    assert diferencia.renombradas == ()
    assert diferencia.agregadas == ("Saldo Capital",)
    assert diferencia.quitadas == ("Saldo",)


def test_posicion_fuera_de_las_cabeceras_se_ignora() -> None:
    vigente = _formato(["Pagare"], {"pagare": 1, "saldo": 5})
    nueva = _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.renombradas == ()
    assert diferencia.agregadas == ("Saldo",)


def test_mismas_cabeceras_en_otro_orden_es_solo_orden() -> None:
    vigente = _formato(["Pagare", "Saldo", "Region"], {})
    nueva = _formato(["Region", "Pagare", "Saldo"], {})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.agregadas == diferencia.quitadas == diferencia.renombradas == ()
    assert diferencia.solo_orden is True


def test_cabeceras_identicas_en_el_mismo_orden_no_es_solo_orden() -> None:
    diferencia = comparar_formatos(_formato(["Pagare", "Saldo"]), _formato(["Pagare", "Saldo"]))

    assert diferencia.solo_orden is False


def test_con_grupos_y_ademas_otro_orden_solo_orden_es_false() -> None:
    vigente = _formato(["Pagare", "Saldo", "Viejo"], {})
    nueva = _formato(["Saldo", "Pagare", "Nuevo"], {})

    diferencia = comparar_formatos(nueva, vigente)

    assert diferencia.agregadas == ("Nuevo",)
    assert diferencia.solo_orden is False


def test_solo_tildes_o_mayusculas_en_el_mismo_orden_no_es_solo_orden() -> None:
    diferencia = comparar_formatos(
        _formato(["PAGARE ", "teléfono"]), _formato(["Pagare", "Telefono"])
    )

    assert diferencia.solo_orden is False


def test_vacias_y_repetidas_no_cuentan_para_el_orden() -> None:
    vigente = _formato(["Pagare", "", "Saldo"], {})
    nueva = _formato(["Saldo", "pagare", " ", "Saldo"], {})

    assert comparar_formatos(nueva, vigente).solo_orden is True
