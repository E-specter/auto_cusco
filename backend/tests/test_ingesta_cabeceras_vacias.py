"""Una cabecera vacia se guarda como `""`, no como `"None"` (T-NUC-B2). Sin base de datos."""

import pytest

from app.core.entities.carga import EstadoCarga
from app.core.services.ingesta_sabana.cabeceras import huella_formato
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from tests.test_ingesta_mapeo_explicito import FECHA, INICIO, Entorno, xlsx
from tests.test_ingesta_servicio import FECHA as FECHA_SERVICIO
from tests.test_ingesta_servicio import LectorFalso, _hoja, _servicio
from tests.test_sabana_cabeceras import CABECERAS_10_09


def _formato_guardado(cabeceras: list):
    servicio, repo = _servicio(_hoja(["x"] * len(cabeceras), cabeceras=cabeceras))
    carga = servicio.registrar_carga(FECHA_SERVICIO, "a.xlsb", b"a").carga
    servicio.procesar_carga(carga.id)
    return repo.cargas[carga.id]["formato"]


@pytest.mark.parametrize("vacio", [None, "   ", "NULL"])
def test_una_cabecera_vacia_intercalada_y_otra_al_final_se_guardan_como_texto_vacio(vacio) -> None:
    cabeceras = [*CABECERAS_10_09[:3], vacio, *CABECERAS_10_09[3:], vacio]

    formato = _formato_guardado(cabeceras)

    esperadas = [*CABECERAS_10_09[:3], "", *CABECERAS_10_09[3:], ""]
    assert formato.cabeceras_originales == esperadas


def test_una_cabecera_que_de_verdad_se_llama_none_se_conserva() -> None:
    cabeceras = [*CABECERAS_10_09, "None"]

    assert _formato_guardado(cabeceras).cabeceras_originales[-1] == "None"


def test_la_huella_de_formato_guardada_no_cambia_con_cabeceras_vacias() -> None:
    cabeceras = [*CABECERAS_10_09[:3], None, *CABECERAS_10_09[3:], None]

    assert _formato_guardado(cabeceras).huella_formato == huella_formato(cabeceras)


def _libro(cabeceras: list) -> bytes:
    return xlsx([cabeceras, ["000000000000000001", "UNO", "x", "900000001"]])


def _leyendo(entorno: Entorno, cabeceras: list) -> IngestaSabanaService:
    """El mismo repositorio, con un lector que entrega `None` en la cabecera vacia."""
    celdas = ["000000000000000001", "UNO", "x", "900000001"][: len(cabeceras)]
    lector = LectorFalso(_hoja(celdas, cabeceras=cabeceras))
    return IngestaSabanaService(entorno.repo, lector, lambda: INICIO)


def test_una_version_con_mapeo_guardado_sobre_una_cabecera_vacia_termina_y_la_guarda_vacia() -> (
    None
):
    entorno = Entorno()
    carga = entorno.confirmar("a.xlsx", _libro(["Pagare", "Titular", "", "Teléfono"]))

    resultado = _leyendo(entorno, ["Pagare", "Titular", None, "Teléfono"]).procesar_carga(carga.id)

    assert resultado.estado is EstadoCarga.TERMINADA
    formato = entorno.repo.cargas[carga.id]["formato"]
    assert formato.cabeceras_originales == ["Pagare", "Titular", "", "Teléfono"]


def test_el_camino_del_mapeo_guardado_invalido_tambien_guarda_la_cabecera_vacia() -> None:
    entorno = Entorno()
    carga = entorno.confirmar("a.xlsx", _libro(["Pagare", "Titular", "", "Teléfono"]))

    resultado = _leyendo(entorno, ["Pagare", "Otro", None, "Teléfono"]).procesar_carga(carga.id)

    assert resultado.estado is EstadoCarga.FALLIDA
    formato = entorno.repo.cargas[carga.id]["formato"]
    assert formato.cabeceras_originales == ["Pagare", "Otro", "", "Teléfono"]


def test_la_comparacion_no_inventa_una_cabecera_none_por_una_columna_vacia() -> None:
    entorno = Entorno()
    con = entorno.ingesta.registrar_carga(FECHA, "a.xlsx", b"con").carga
    sin = entorno.ingesta.registrar_carga(
        FECHA, "a.xlsx", xlsx([["Pagare", "Titular", "Teléfono"], ["000000000000000001", "U", "9"]])
    ).carga
    _leyendo(entorno, ["Pagare", "Titular", None, "Teléfono"]).procesar_carga(con.id)
    entorno.ingesta.procesar_carga(sin.id)

    diferencia = entorno.ingesta.comparar_cabeceras(sin.id).frente_dia.diferencia

    assert diferencia.agregadas == diferencia.quitadas == diferencia.renombradas == ()
