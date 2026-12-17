"""POST /whatsmkt/campanas/previsualizacion, sin base (T-WM-B4a; RF-WM-35).

El servicio real sobre dobles en memoria: se prueba la traduccion HTTP (forma, cortes en 20 y 100
con el total exacto, problemas con 200, errores 404 y 400, contrato). Telefonos 900000xxx.
"""

from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.adapters.persistence.repositorio_contacto_postgres import RepositorioContactoPostgres
from app.api import whatsmkt_campanas
from app.api.whatsmkt_campanas import (
    EXCLUSIONES_EN_PREVIA,
    FILAS_DE_MUESTRA,
    obtener_servicio_previa_whatsmkt,
)
from app.main import app
from tests.ayudas.previa_whatsmkt_falsos import (
    DEFINICION_ID,
    MENSAJES_POR_SEGMENTO,
    TextosFalsos,
    servicio_de_previa,
    textos_por_segmento,
)
from tests.test_whatsmkt_contactos import SUPERVISORES, definicion, producto

RUTA = "/whatsmkt/campanas/previsualizacion"


@pytest.fixture
def cliente():
    textos = TextosFalsos()
    # Usa las dos macros de la definicion y no usa [whatsapp]: ningun problema del mensaje.
    textos.agregar(10, "Hola [$MACRO1$] [$MACRO2$]")
    textos_por_segmento(textos, "Hola [$MACRO1$] [$MACRO2$]")
    estado = {
        "productos": [],
        "plataforma": "whatsmkt",
        "supervisores": SUPERVISORES,
        "textos": textos,
    }
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = lambda: servicio_de_previa(
        estado["productos"],
        definicion(),
        plataforma=estado["plataforma"],
        supervisores=estado["supervisores"],
        textos=estado["textos"],
    )
    try:
        yield TestClient(app), estado
    finally:
        app.dependency_overrides.clear()


def cuerpo(**cambios) -> dict:
    base = {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-02",
        "cantidad": 1000,
        "definicion": {"id": DEFINICION_ID},
        "modo": "global",
        # La B4a no prueba el mensaje: elige uno valido para toda campana.
        "mensaje": {"texto_guardado_id": 10},
        "mensajes": MENSAJES_POR_SEGMENTO,
    }
    return {**base, **cambios}


def pedir(cliente, productos, **cambios):
    client, estado = cliente
    estado["productos"] = productos
    return client.post(RUTA, json=cuerpo(**cambios))


# --- La forma ---------------------------------------------------------------------------------


def test_una_campana_global_trae_cifras_cabeceras_muestra_y_exclusiones(cliente) -> None:
    respuesta = pedir(cliente, [producto(1, titular="Ana"), producto(2, telefono=None)])

    assert respuesta.status_code == 200
    cuerpo_ = respuesta.json()
    [campana] = cuerpo_["campanas"]
    assert campana["segmento"] is None and campana["etiqueta_segmento"] is None
    assert (campana["cantidad"], campana["productos"], campana["supervisores"]) == (3, 1, 2)
    assert campana["cabeceras"] == [
        {"nombre": "número", "etiqueta": None},
        {"nombre": "[$MARCRO1$]", "etiqueta": "Nombres del titular"},
        {"nombre": "[$MARCRO2$]", "etiqueta": None},
    ]
    assert [(f["supervision"], f["celdas"][0]) for f in campana["muestra"]] == [
        (True, "51900000902"),
        (True, "51900000901"),
        (False, "51900000001"),
    ]
    assert campana["muestra"][2]["celdas"] == ["51900000001", "Ana", f"{1:018d}"]
    assert campana["total_exclusiones"] == 1
    assert campana["exclusiones"] == [
        {
            "codigo": "sin_telefono",
            "fila": 2,
            "pagare": f"{2:018d}",
            "detalle": "El producto no tiene telefono",
            "macro": None,
            "etiqueta": None,
            "segmento": None,  # campana global
        }
    ]
    assert campana["macros_renumeradas"] is False  # el mensaje usa las dos macros
    assert cuerpo_["problemas"] == []
    assert (cuerpo_["disponibles"], cuerpo_["solicitados"]) == (2, 1000)
    assert cuerpo_["total_exclusiones"] == 1
    assert cuerpo_["total_exclusiones_sin_campana"] == 0


def test_una_macro_vacia_trae_su_numero_y_etiqueta(cliente) -> None:
    respuesta = pedir(cliente, [producto(1), producto(2, titular=None)])

    [exclusion] = respuesta.json()["campanas"][0]["exclusiones"]
    assert exclusion["codigo"] == "macro_vacia"
    assert (exclusion["macro"], exclusion["etiqueta"]) == (1, "Nombres del titular")


def test_por_segmento_trae_una_campana_por_segmento_con_su_etiqueta(cliente) -> None:
    respuesta = pedir(
        cliente, [producto(1, 20), producto(2, -3), producto(3, 5)], modo="por_segmento"
    )

    assert [
        (c["segmento"], c["etiqueta_segmento"], c["productos"])
        for c in respuesta.json()["campanas"]
    ] == [
        ("preventiva", "Preventiva", 1),
        ("1_a_8", "1 a 8 días", 1),
        ("9_a_30", "9 a 30 días", 1),
    ]


def test_cada_campana_por_segmento_trae_los_limites_de_su_rango(cliente) -> None:
    productos = [producto(1, -3), producto(2, 5), producto(3, 20), producto(4, 45)]

    respuesta = pedir(cliente, productos, modo="por_segmento")

    assert [
        (c["segmento"], c["segmento_desde"], c["segmento_hasta"])
        for c in respuesta.json()["campanas"]
    ] == [("preventiva", None, 0), ("1_a_8", 1, 8), ("9_a_30", 9, 30), ("31_a_60", 31, 60)]


def test_una_campana_global_trae_los_limites_nulos(cliente) -> None:
    [campana] = pedir(cliente, [producto(1, 5)]).json()["campanas"]

    assert (campana["segmento_desde"], campana["segmento_hasta"]) == (None, None)


def test_con_mas_de_120_dias_el_producto_queda_fuera_con_sin_dias_atraso(cliente) -> None:
    respuesta = pedir(cliente, [producto(1, 5), producto(2, 500)], modo="por_segmento")

    cuerpo_ = respuesta.json()
    assert [c["segmento"] for c in cuerpo_["campanas"]] == ["1_a_8"]
    assert [e["codigo"] for e in cuerpo_["exclusiones_sin_campana"]] == ["sin_dias_atraso"]


def test_una_clave_de_antes_en_los_mensajes_responde_el_422_de_validacion(cliente) -> None:
    mensajes = {"tramo_2": {"texto_guardado_id": 10}}

    respuesta = pedir(cliente, [producto(1, 5)], modo="por_segmento", mensajes=mensajes)

    assert respuesta.status_code == 422
    assert isinstance(respuesta.json()["detail"], list)


# --- Los cortes -------------------------------------------------------------------------------


def test_la_muestra_corta_en_20_y_las_exclusiones_en_100_con_el_total_exacto(cliente) -> None:
    validos = [producto(i) for i in range(1, 31)]
    sin_telefono = [producto(i, telefono=None) for i in range(31, 151)]

    respuesta = pedir(cliente, validos + sin_telefono)

    [campana] = respuesta.json()["campanas"]
    assert len(campana["muestra"]) == FILAS_DE_MUESTRA == 20
    assert campana["cantidad"] == 32  # 30 productos y 2 supervisores: la muestra no la acota
    assert campana["total_exclusiones"] == 120
    assert len(campana["exclusiones"]) == EXCLUSIONES_EN_PREVIA == 100
    assert [e["fila"] for e in campana["exclusiones"]] == list(range(31, 131))
    assert respuesta.json()["total_exclusiones"] == 120


def test_con_exactamente_20_filas_y_100_exclusiones_no_se_corta_nada(cliente) -> None:
    validos = [producto(i) for i in range(1, 19)]  # 18 + 2 supervisores = 20
    sin_telefono = [producto(i, telefono=None) for i in range(19, 119)]

    [campana] = pedir(cliente, validos + sin_telefono).json()["campanas"]

    assert (len(campana["muestra"]), campana["cantidad"]) == (20, 20)
    assert (len(campana["exclusiones"]), campana["total_exclusiones"]) == (100, 100)


# --- Problemas con 200 ------------------------------------------------------------------------


def test_sin_supervisores_es_un_problema_con_200_y_la_previa_igual_viene(cliente) -> None:
    client, estado = cliente
    estado["supervisores"] = ()

    respuesta = pedir(cliente, [producto(1)])

    assert respuesta.status_code == 200
    cuerpo_ = respuesta.json()
    assert [p["codigo"] for p in cuerpo_["problemas"]] == ["sin_supervisores"]
    assert isinstance(cuerpo_["problemas"][0]["detalle"], str)
    assert cuerpo_["campanas"][0]["supervisores"] == 0


def test_sin_productos_es_un_problema_con_200(cliente) -> None:
    respuesta = pedir(cliente, [producto(1, telefono=None)])

    assert respuesta.status_code == 200
    cuerpo_ = respuesta.json()
    assert cuerpo_["campanas"] == []
    assert [p["codigo"] for p in cuerpo_["problemas"]] == ["sin_productos"]
    assert cuerpo_["total_exclusiones"] == cuerpo_["total_exclusiones_sin_campana"] == 1


def test_una_definicion_que_no_es_de_whatsmkt_es_un_problema_con_200(cliente) -> None:
    client, estado = cliente
    estado["plataforma"] = "mowa_mes"

    respuesta = pedir(cliente, [producto(1)])

    assert respuesta.status_code == 200
    assert respuesta.json()["campanas"] == []
    assert [p["codigo"] for p in respuesta.json()["problemas"]] == ["definicion_no_whatsmkt"]


def test_sin_dias_de_atraso_es_exclusion_solo_por_segmento(cliente) -> None:
    productos = [producto(1, None), producto(2, 5)]

    por_segmento = pedir(cliente, productos, modo="por_segmento").json()
    global_ = pedir(cliente, productos, modo="global").json()

    [sin_dias] = por_segmento["exclusiones_sin_campana"]
    assert (sin_dias["codigo"], sin_dias["fila"]) == ("sin_dias_atraso", 1)
    assert por_segmento["total_exclusiones_sin_campana"] == 1
    assert global_["total_exclusiones"] == 0 and global_["campanas"][0]["productos"] == 2


# --- La fecha de envio ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("dias", "envio", "segmento"),
    [
        (0, "2026-11-02", "preventiva"),
        (0, "2026-11-03", "1_a_8"),
        (7, "2026-11-03", "1_a_8"),
        (7, "2026-11-04", "9_a_30"),
    ],
)
def test_la_fecha_de_envio_cambia_el_segmento_en_los_bordes(cliente, dias, envio, segmento) -> None:
    respuesta = pedir(cliente, [producto(1, dias)], modo="por_segmento", fecha_envio=envio)

    assert [c["segmento"] for c in respuesta.json()["campanas"]] == [segmento]


def test_un_domingo_no_se_rechaza_pero_la_previa_trae_el_problema_con_la_sugerida(
    cliente,
) -> None:
    respuesta = pedir(cliente, [producto(1, 3)], modo="por_segmento", fecha_envio="2026-11-08")

    assert respuesta.status_code == 200
    cuerpo_ = respuesta.json()
    [problema] = [p for p in cuerpo_["problemas"] if p["codigo"] == "fecha_no_gestionable"]
    assert problema["parametros"] == {"fecha": "2026-11-08", "sugerida": "2026-11-09"}
    assert problema["segmento"] is None
    assert [c["segmento"] for c in cuerpo_["campanas"]] == ["9_a_30"]


def test_una_fecha_de_envio_anterior_al_corte_responde_400_con_su_codigo(cliente) -> None:
    respuesta = pedir(cliente, [producto(1)], fecha_envio="2026-11-01")

    assert respuesta.status_code == 400
    cuerpo_ = respuesta.json()
    assert cuerpo_["codigo"] == "fecha_envio_anterior"
    assert (cuerpo_["fecha_envio"], cuerpo_["fecha_corte"]) == ("2026-11-01", "2026-11-02")


# --- Errores ----------------------------------------------------------------------------------


def test_una_definicion_que_no_existe_responde_404(cliente) -> None:
    respuesta = pedir(cliente, [producto(1)], definicion={"id": 99})

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "definicion_no_encontrada"


def test_una_version_que_no_existe_responde_404(cliente) -> None:
    respuesta = pedir(cliente, [producto(1)], definicion={"id": DEFINICION_ID, "version": 7})

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "version_no_encontrada"


def test_un_filtro_mal_escrito_responde_400(cliente) -> None:
    respuesta = pedir(cliente, [producto(1)], filtros=["sin_forma"])

    assert respuesta.status_code == 400
    assert isinstance(respuesta.json()["detail"], str)


@pytest.mark.parametrize(
    "cambios",
    [{"cantidad": 0}, {"modo": "otro"}, {"definicion": {}}, {"fecha_corte": "ayer"}],
)
def test_un_pedido_mal_formado_responde_el_422_de_validacion(cliente, cambios) -> None:
    respuesta = pedir(cliente, [producto(1)], **cambios)

    assert respuesta.status_code == 422
    assert isinstance(respuesta.json()["detail"], list)


# --- Contrato ---------------------------------------------------------------------------------


def test_el_contrato_declara_la_previsualizacion() -> None:
    esquema = app.openapi()
    operacion = esquema["paths"][RUTA]["post"]

    assert operacion["responses"]["200"]["content"]["application/json"]["schema"]["$ref"].endswith(
        "/PrevisualizacionCampanasWhatsmktRespuesta"
    )
    assert {"400", "404"} <= set(operacion["responses"])
    schemas = esquema["components"]["schemas"]
    respuesta = schemas["PrevisualizacionCampanasWhatsmktRespuesta"]
    assert {"campanas", "problemas", "total_exclusiones"} <= set(respuesta["required"])
    # B4b le suma campos; estos nombres no cambian.
    campana = schemas["CampanaPrevistaWhatsmktRespuesta"]
    assert {"segmento", "cantidad", "total_exclusiones", "exclusiones", "muestra"} <= set(
        campana["required"]
    )


def test_el_archivo_trae_solo_las_macros_del_mensaje_y_dice_que_se_renumero(cliente) -> None:
    _, estado = cliente
    estado["textos"].agregar(12, "Pagare [$MACRO2$]")

    respuesta = pedir(
        cliente, [producto(1, titular="Ana")], mensaje={"texto_guardado_id": 12}, mensajes={}
    )

    [campana] = respuesta.json()["campanas"]
    assert campana["cabeceras"] == [
        {"nombre": "número", "etiqueta": None},
        {"nombre": "[$MARCRO1$]", "etiqueta": None},
    ]
    assert campana["muestra"][2]["celdas"] == ["51900000001", f"{1:018d}"]
    assert campana["macros_renumeradas"] is True
    assert campana["mensaje_ejemplo"] == f"Pagare {1:018d}"


def test_la_dependencia_real_le_pasa_a_la_previa_el_repositorio_de_contacto(monkeypatch) -> None:
    # Sin base: el motor y los demas repositorios son dobles; la previa se sustituye por un
    # registro de sus argumentos. Los tests de la API sustituyen la dependencia y no ven esto.
    recibidos = []
    monkeypatch.setattr(whatsmkt_campanas, "get_engine", lambda: MagicMock())
    monkeypatch.setattr(whatsmkt_campanas, "RepositorioWhatsmktPostgres", MagicMock())
    monkeypatch.setattr(whatsmkt_campanas, "RepositorioTextosGuardadosPostgres", MagicMock())
    monkeypatch.setattr(whatsmkt_campanas, "ArchivoContactosService", MagicMock())
    monkeypatch.setattr(
        whatsmkt_campanas,
        "PrevisualizacionWhatsmktService",
        lambda *args: recibidos.append(args),
    )

    obtener_servicio_previa_whatsmkt(*(MagicMock() for _ in range(4)))

    (argumentos,) = recibidos
    assert any(isinstance(a, RepositorioContactoPostgres) for a in argumentos)
