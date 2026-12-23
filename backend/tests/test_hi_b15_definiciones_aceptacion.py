"""T-HI-B15, criterios 5 a 25 y 44: definiciones por bloques, reglas de plataforma y validacion.

Todo entra por HTTP (`TestClient`) sobre el repositorio en memoria. Las plataformas y el contexto
del speech son de prueba (`hi_b15_comun.plataformas_de_prueba`), salvo WhatsMKT, que es la de la
aplicacion. Lo que se afirma de cada problema es su `codigo_contexto`, `segmento`, `columna` y
`campo`, no su texto.
"""

import json

import pytest

from app.core.entities.definiciones_columnas import MAXIMO_COLUMNAS, MAXIMO_VARIANTES
from tests.hi_b15_comun import (
    BACKEND,
    PALABRA_PROHIBIDA,
    aplicacion,
    columna,
    fijas_de_prueba,
    guardada,
    peticion,
    plataformas_de_prueba,
    registro_contextos_de_prueba,
    texto,
    variable,
)

SEGMENTOS_FINANCIEROS = ["preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120"]
CALCULADO: dict = {}  # el criterio por defecto: Segmento Financiero, con `excluir`
CAMPO_EXCLUIR = {"criterio": {"tipo": "campo", "campo": "region"}, "politica": "excluir"}
CAMPO_DEFECTO = {"criterio": {"tipo": "campo", "campo": "region"}, "politica": "usar_por_defecto"}
COLUMNA = columna("a", 0, texto("x"))


def bloque(segmento, columnas, speech=None) -> dict:
    return {"segmento": segmento, "speech": speech, "columnas": list(columnas)}


def definicion(*bloques, nombre="SMS", segmentacion=None, plataforma=None, **extra) -> dict:
    """Un pedido de bloques: `columnas` va vacia, como manda el corte."""
    cuerpo: dict = {"nombre": nombre, "columnas": [], "bloques": list(bloques), **extra}
    if segmentacion is not None:
        cuerpo["segmentacion"] = segmentacion
    if plataforma is not None:
        cuerpo["plataforma"] = plataforma
    return cuerpo


def con_fijas(*resto) -> list[dict]:
    """Las dos fijas de `prueba_speech` (orden 0 y 1) mas las columnas que se pasan."""
    return [*fijas_de_prueba(), *resto]


def problemas(respuesta) -> list[dict]:
    return respuesta.json().get("problemas", [])


def con(lista: list[dict], **filtro) -> list[dict]:
    return [p for p in lista if all(p.get(clave) == valor for clave, valor in filtro.items())]


def speech_app(**extra):
    """La aplicacion con las plataformas de prueba y el contexto que valida el speech."""
    return aplicacion(
        plataformas=plataformas_de_prueba(), contextos=registro_contextos_de_prueba(), **extra
    )


def x(n: int, texto_: str = "hola", **extra) -> dict:
    """La columna `X{n}` del resto, con orden `n + 1`: la 1.ª despues de las fijas es la `X1`."""
    return columna(f"X{n}", n + 1, texto(texto_), **extra)


# --- Criterio 5: seis bloques por Segmento Financiero ---------------------------------------------


def test_5_seis_bloques_por_segmento_financiero_se_guardan_y_vuelven_iguales() -> None:
    bloques = [
        bloque(s, [columna(f"c{j}", j, texto(f"{s}-{j}")) for j in range(n + 1)])
        for n, s in enumerate(SEGMENTOS_FINANCIEROS)
    ]
    with aplicacion() as (client, _, _):
        creada = client.post(
            "/definiciones-columnas", json=definicion(*bloques, segmentacion=CALCULADO)
        )
        assert creada.status_code == 201, creada.text
        id_ = creada.json()["id"]
        leida = client.get(f"/definiciones-columnas/{id_}").json()

    contenido = leida["version"]["contenido"]
    assert contenido == creada.json()["version"]["contenido"]
    assert [b["segmento"] for b in contenido["bloques"]] == SEGMENTOS_FINANCIEROS
    assert [len(b["columnas"]) for b in contenido["bloques"]] == [1, 2, 3, 4, 5, 6]
    assert contenido["columnas"] == []


# --- Criterio 6: un bloque global sin speech es la forma de siempre -------------------------------


def test_6_un_bloque_global_sin_speech_se_guarda_como_columnas() -> None:
    with aplicacion() as (client, _, _):
        creada = client.post(
            "/definiciones-columnas", json=definicion(bloque(None, [COLUMNA]), nombre="global")
        )

    assert creada.status_code == 201, creada.text
    contenido = creada.json()["version"]["contenido"]
    assert "bloques" not in contenido
    assert [c["nombre"] for c in contenido["columnas"]] == ["a"]


def test_6_una_version_nueva_con_un_global_sin_speech_no_da_500_con_revisor() -> None:
    """Con revisor de cambios: una version nueva con un solo bloque global, sin error."""
    revisados: list = []

    def revisor(cambio):
        revisados.append(cambio)
        return []

    with aplicacion(plataformas=plataformas_de_prueba(revisor=revisor)) as (client, _, _):
        base = client.post(
            "/definiciones-columnas",
            json={"nombre": "con revisor", "columnas": [COLUMNA], "plataforma": "prueba_revisada"},
        )
        assert base.status_code == 201, base.text
        id_ = base.json()["id"]
        version = client.post(
            f"/definiciones-columnas/{id_}/versiones",
            json={"columnas": [], "bloques": [bloque(None, [COLUMNA])]},
        )

    assert version.status_code == 201, version.text
    assert "bloques" not in version.json()["version"]["contenido"]
    assert len(revisados) == 1


# --- Criterio 7: un bloque global con speech ----------------------------------------------------


def test_7_un_bloque_global_con_speech_se_guarda_con_segmento_nulo() -> None:
    with speech_app() as (client, _, _):
        creada = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque(None, con_fijas(x(1)), speech="Hola [$X1$]"),
                nombre="global con speech",
                plataforma="prueba_speech",
            ),
        )

    assert creada.status_code == 201, creada.text
    (unico,) = creada.json()["version"]["contenido"]["bloques"]
    assert unico.get("segmento") is None
    assert unico["speech"] == "Hola [$X1$]"


# --- Criterio 8: cada combinacion rechazada responde 400 con su campo ----------------------------


def _casos_8() -> dict[str, dict]:
    """Un pedido por cada combinacion rechazada de la seccion 1. Todos llevan `bloques` y campo."""
    cols = [COLUMNA]
    return {
        "bloques_vacia": {"nombre": "n", "columnas": [], "bloques": []},
        "bloques_y_columnas": {"nombre": "n", "columnas": cols, "bloques": [bloque(None, cols)]},
        "sin_segmentacion_dos_globales": definicion(bloque(None, cols), bloque(None, cols)),
        "sin_segmentacion_con_segmento": definicion(bloque("1_a_8", cols)),
        "segmento_repetido": definicion(
            bloque("1_a_8", cols), bloque("1_a_8", cols), segmentacion=CALCULADO
        ),
        "segmento_fuera_de_la_tabla": definicion(bloque("zona_x", cols), segmentacion=CALCULADO),
        "comun_con_excluir": definicion(bloque(None, cols), segmentacion={"politica": "excluir"}),
        "campo_sin_bloque_segmentado": definicion(bloque(None, cols), segmentacion=CAMPO_DEFECTO),
    }


@pytest.mark.parametrize("caso", sorted(_casos_8()))
def test_8_cada_combinacion_rechazada_responde_400_con_su_campo(caso: str) -> None:
    with aplicacion() as (client, _, servicio):
        respuesta = client.post("/definiciones-columnas", json=_casos_8()[caso])

    assert respuesta.status_code == 400, respuesta.text
    assert respuesta.json()["codigo"] == "definicion_invalida"
    assert con(problemas(respuesta), campo="bloques"), respuesta.text
    assert servicio.listar() == []


def test_8_bloques_que_no_es_lista_da_422_como_columnas() -> None:
    """Forma invalida del campo (no una lista): lo rechaza el modelo, como `columnas`."""
    cuerpo = {"nombre": "n", "columnas": [], "bloques": {"segmento": None}}
    with aplicacion() as (client, _, servicio):
        respuesta = client.post("/definiciones-columnas", json=cuerpo)

    assert respuesta.status_code == 422, respuesta.text
    assert servicio.listar() == []


def test_8_mas_de_cincuenta_bloques_se_rechaza_con_limite_excedido() -> None:
    cols = [COLUMNA]
    bloques = [bloque(f"R{i}", cols) for i in range(MAXIMO_VARIANTES + 1)]
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                *bloques,
                segmentacion={
                    "criterio": {"tipo": "campo", "campo": "region"},
                    "politica": "usar_por_defecto",
                },
            ),
        )

    assert respuesta.status_code == 400
    assert con(problemas(respuesta), codigo="limite_excedido", campo="bloques")


# --- Criterio 9: bloque_sin_columnas nombra el segmento -----------------------------------------


def test_9_bloque_sin_columnas_nombra_el_segmento_del_bloque_vacio() -> None:
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", []), bloque("PUNO", [COLUMNA]), segmentacion=CAMPO_EXCLUIR
            ),
        )

    assert respuesta.status_code == 400
    vacios = con(problemas(respuesta), codigo_contexto="bloque_sin_columnas")
    assert [(p["segmento"], p["columna"], p["campo"]) for p in vacios] == [
        ("CUSCO", None, "columnas")
    ]


@pytest.mark.parametrize("politica", ["excluir", "usar_por_defecto"])
def test_9_un_rango_del_criterio_calculado_sin_bloque_se_informa_con_su_segmento(
    politica: str,
) -> None:
    """Todo rango de la tabla necesita bloque, tambien con `excluir`: el que falta sale nombrado."""
    bloques = [bloque(s, [COLUMNA]) for s in SEGMENTOS_FINANCIEROS[:-1]]
    segmentacion = {"politica": politica}
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas", json=definicion(*bloques, segmentacion=segmentacion)
        )

    assert respuesta.status_code == 400
    sin_bloque = con(
        problemas(respuesta), codigo_contexto="bloque_sin_columnas", segmento="91_a_120"
    )
    assert len(sin_bloque) == 1, respuesta.text
    assert sin_bloque[0]["campo"] == "columnas"
    assert sin_bloque[0]["columna"] is None


def test_9_la_politica_usar_por_defecto_sin_bloque_comun_se_informa_con_segmento_nulo() -> None:
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", [COLUMNA]), bloque("PUNO", [COLUMNA]), segmentacion=CAMPO_DEFECTO
            ),
        )

    assert respuesta.status_code == 400
    comun = con(problemas(respuesta), codigo_contexto="bloque_sin_columnas", segmento=None)
    assert comun and comun[0]["campo"] == "columnas"


# --- Criterio 10: los topes valen por bloque ----------------------------------------------------


def _columnas(n: int) -> list[dict]:
    return [columna(f"c{j}", j, texto("x")) for j in range(n)]


def test_10_cien_columnas_en_cada_uno_de_dos_bloques_se_aceptan() -> None:
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", _columnas(MAXIMO_COLUMNAS)),
                bloque("PUNO", _columnas(MAXIMO_COLUMNAS)),
                segmentacion=CAMPO_EXCLUIR,
            ),
        )

    assert respuesta.status_code == 201, respuesta.text


def test_10_ciento_una_columnas_en_un_bloque_se_rechaza_y_dice_cual() -> None:
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", _columnas(MAXIMO_COLUMNAS + 1)),
                bloque("PUNO", _columnas(1)),
                segmentacion=CAMPO_EXCLUIR,
            ),
        )

    assert respuesta.status_code == 400
    limite = con(problemas(respuesta), codigo="limite_excedido")
    assert limite and {p["segmento"] for p in limite} == {"CUSCO"}


# --- Criterio 11: nombres y ordenes repetidos entre bloques, no dentro de uno --------------------


def test_11_dos_bloques_pueden_repetir_nombres_y_ordenes() -> None:
    par = [columna("a", 0, texto("x")), columna("b", 1, texto("y"))]
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(bloque("CUSCO", par), bloque("PUNO", par), segmentacion=CAMPO_EXCLUIR),
        )

    assert respuesta.status_code == 201, respuesta.text


@pytest.mark.parametrize(
    "par",
    [
        [columna("a", 0, texto("x")), columna("a", 1, texto("y"))],
        [columna("a", 0, texto("x")), columna("b", 0, texto("y"))],
    ],
    ids=["nombre_repetido", "orden_repetido"],
)
def test_11_dentro_de_un_bloque_no_se_repiten_nombre_ni_orden(par: list[dict]) -> None:
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", par), bloque("PUNO", [COLUMNA]), segmentacion=CAMPO_EXCLUIR
            ),
        )

    assert respuesta.status_code == 400
    assert con(problemas(respuesta), segmento="CUSCO")


# --- Criterio 12: problemas de dos bloques, con la columna del pedido ---------------------------


def test_12_problemas_en_dos_bloques_salen_juntos_con_su_segmento_y_columna_del_pedido() -> None:
    malo = lambda orden: columna("m", orden, variable("no_existe"))  # noqa: E731
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", [COLUMNA, malo(1)]),
                # El orden del pedido no es el `orden`: la columna mala va en la posicion 0.
                bloque("PUNO", [malo(5), columna("ok", 2, texto("y"))]),
                segmentacion=CAMPO_EXCLUIR,
            ),
        )

    assert respuesta.status_code == 400
    lista = problemas(respuesta)
    en_cusco = con(lista, segmento="CUSCO", columna=1, campo="expresion")
    en_puno = con(lista, segmento="PUNO", columna=0, campo="expresion")
    assert en_cusco and en_cusco[0]["codigo"] == "variable_desconocida"
    assert en_puno and en_puno[0]["codigo"] == "variable_desconocida"


# --- Criterio 13: variantes u origen dentro de un bloque ----------------------------------------


@pytest.mark.parametrize(
    "columna_mala",
    [
        columna(
            "a",
            0,
            texto("x"),
            variantes=[{"segmento": "1_a_8", "expresion": {"nodos": [texto("y")]}}],
        ),
        columna("a", 0, texto("x"), origen=0),
    ],
    ids=["variantes", "origen"],
)
def test_13_una_columna_de_bloque_con_variantes_o_origen_se_rechaza(columna_mala: dict) -> None:
    with aplicacion() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", [columna_mala]),
                bloque("PUNO", [COLUMNA]),
                segmentacion=CAMPO_EXCLUIR,
            ),
        )

    assert respuesta.status_code == 400
    assert con(problemas(respuesta), segmento="CUSCO", columna=0)


# --- Criterio 14: versiones con y sin bloques, ambas generables ---------------------------------


def test_14_una_version_con_bloques_sobre_una_de_siempre_deja_la_anterior_intacta_y_generable() -> (
    None
):
    with aplicacion() as (client, _, _):
        base = client.post(
            "/definiciones-columnas", json={"nombre": "de siempre", "columnas": [COLUMNA]}
        )
        id_ = base.json()["id"]
        original = base.json()["version"]["contenido"]
        version = client.post(
            f"/definiciones-columnas/{id_}/versiones",
            json={
                "columnas": [],
                "segmentacion": CAMPO_DEFECTO,
                "bloques": [bloque(None, [COLUMNA]), bloque("CUSCO", [COLUMNA])],
            },
        )
        assert version.status_code == 201, version.text
        anterior = client.get(f"/definiciones-columnas/{id_}", params={"version": 1}).json()
        generada = client.post(
            "/archivos-carga/previsualizacion",
            json=peticion(definicion_guardada=guardada(id_, 1)),
        )

    assert anterior["version"]["contenido"] == original
    assert generada.status_code == 200 and generada.json()["cabeceras"] == ["a"]


def test_14_y_al_reves_una_version_de_siempre_sobre_una_con_bloques() -> None:
    with aplicacion() as (client, _, _):
        base = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque(None, [COLUMNA]),
                bloque("CUSCO", [COLUMNA]),
                segmentacion=CAMPO_DEFECTO,
                nombre="con bloques",
            ),
        )
        id_ = base.json()["id"]
        original = base.json()["version"]["contenido"]
        version = client.post(
            f"/definiciones-columnas/{id_}/versiones",
            json={"columnas": [COLUMNA]},
        )
        assert version.status_code == 201, version.text
        anterior = client.get(f"/definiciones-columnas/{id_}", params={"version": 1}).json()
        generada = client.post(
            "/archivos-carga/previsualizacion",
            json=peticion(definicion_guardada=guardada(id_, 1)),
        )

    assert anterior["version"]["contenido"] == original
    assert generada.status_code == 200


# --- Criterio 15: duplicar sale identico, con y sin bloques -------------------------------------


@pytest.mark.parametrize("con_bloques", [False, True], ids=["sin_bloques", "con_bloques"])
def test_15_duplicar_con_otro_nombre_deja_el_mismo_contenido(con_bloques: bool) -> None:
    if con_bloques:
        original = definicion(
            bloque("CUSCO", con_fijas(x(1)), speech="Hola [$X1$]"),
            bloque("PUNO", con_fijas(x(1, "adios")), speech=None),
            segmentacion=CAMPO_EXCLUIR,
            nombre="origen",
            plataforma="prueba_speech",
        )
        contexto = speech_app()
    else:
        original = {"nombre": "origen", "columnas": [COLUMNA], "proteger_formulas": False}
        contexto = aplicacion()

    with contexto as (client, _, _):
        creada = client.post("/definiciones-columnas", json=original)
        assert creada.status_code == 201, creada.text
        lectura = client.get(f"/definiciones-columnas/{creada.json()['id']}").json()
        copia = {
            **lectura["version"]["contenido"],
            "nombre": "copia",
            "plataforma": lectura["plataforma"],
        }
        duplicada = client.post("/definiciones-columnas", json=copia)
        assert duplicada.status_code == 201, duplicada.text
        leida_copia = client.get(f"/definiciones-columnas/{duplicada.json()['id']}").json()

    assert leida_copia["version"]["contenido"] == lectura["version"]["contenido"]
    assert ("bloques" in leida_copia["version"]["contenido"]) is con_bloques


# --- Criterio 16: la plataforma con speech guarda sus speeches; el nucleo no importa ninguna ----


def test_16_una_plataforma_con_speech_y_bloques_guarda_sus_speeches() -> None:
    with speech_app() as (client, _, _):
        creada = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", con_fijas(x(1)), speech="Hola [$X1$]"),
                bloque("PUNO", con_fijas(x(1)), speech="Adios [$X1$]"),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert creada.status_code == 201, creada.text
    speeches = [b["speech"] for b in creada.json()["version"]["contenido"]["bloques"]]
    assert speeches == ["Hola [$X1$]", "Adios [$X1$]"]


def test_16_el_nucleo_no_importa_ninguna_plataforma() -> None:
    """El constructor de columnas y sus servicios no conocen una plataforma concreta."""
    nucleo = BACKEND / "app" / "core"
    prohibidos = ("services.plataformas", "plataformas.whatsmkt", "plataformas.mowa_mes")
    culpables = []
    for ruta in sorted(nucleo.rglob("*.py")):
        if "plataformas" in ruta.relative_to(nucleo).parts:
            continue
        codigo = ruta.read_text(encoding="utf-8")
        for prohibido in prohibidos:
            if prohibido in codigo:
                culpables.append(f"{ruta.relative_to(BACKEND)}: {prohibido}")
    assert culpables == []


# --- Criterio 17: WhatsMKT no admite bloques, al crear ni al versionar -------------------------


def test_17_una_definicion_whatsmkt_con_bloques_se_rechaza_al_crear_y_al_versionar() -> None:
    """Bloques por segmento; un bloque global sin speech es la forma de siempre (criterio 6)."""
    plataforma = [
        columna("número", 0, texto("51"), celda_texto=True),
        columna("MARCRO1", 1, texto("hola")),
    ]
    por_segmento = [bloque("CUSCO", plataforma), bloque("PUNO", plataforma)]
    with aplicacion(plataformas=plataformas_de_prueba()) as (client, _, _):
        alta = client.post(
            "/definiciones-columnas",
            json=definicion(
                *por_segmento,
                nombre="wa alta",
                segmentacion=CAMPO_EXCLUIR,
                plataforma="whatsmkt",
            ),
        )
        base = client.post(
            "/definiciones-columnas",
            json={"nombre": "wa base", "columnas": plataforma, "plataforma": "whatsmkt"},
        )
        assert base.status_code == 201, base.text
        version = client.post(
            f"/definiciones-columnas/{base.json()['id']}/versiones",
            json={"columnas": [], "segmentacion": CAMPO_EXCLUIR, "bloques": por_segmento},
        )

    for respuesta in (alta, version):
        assert respuesta.status_code == 400, respuesta.text
        assert con(problemas(respuesta), codigo_contexto="plataforma_sin_bloques", campo="bloques")


# --- Criterio 18: un speech sin plataforma que lo lleve ----------------------------------------


@pytest.mark.parametrize(
    "plataforma",
    [None, "prueba_sin_speech"],
    ids=["sin_plataforma", "plataforma_sin_speech"],
)
def test_18_un_speech_sin_plataforma_o_con_una_que_no_lo_lleva_da_plataforma_sin_speech(
    plataforma,
) -> None:
    with speech_app() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(bloque(None, [COLUMNA], speech="Hola"), plataforma=plataforma),
        )

    assert respuesta.status_code == 400
    assert con(problemas(respuesta), codigo_contexto="plataforma_sin_speech", campo="speech")


# --- Criterio 19: el contexto valida cada speech ------------------------------------------------


def test_19_el_contexto_valida_cada_speech_y_su_rechazo_lleva_segmento_y_speech() -> None:
    espias: list[str] = []
    with aplicacion(
        plataformas=plataformas_de_prueba(), contextos=registro_contextos_de_prueba(espias)
    ) as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", con_fijas(x(1)), speech=f"Hola {PALABRA_PROHIBIDA} [$X1$]"),
                bloque("PUNO", con_fijas(x(1)), speech=None),
                bloque("OTRO", con_fijas(x(1)), speech="   "),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert respuesta.status_code == 400
    rechazos = con(problemas(respuesta), codigo_contexto="speech_prohibido")
    assert [(p["segmento"], p["campo"]) for p in rechazos] == [("CUSCO", "speech")]
    assert espias == [f"Hola {PALABRA_PROHIBIDA} [$X1$]"]


def test_19_un_speech_valido_se_guarda_tal_cual_y_el_nulo_o_en_blanco_como_null() -> None:
    with speech_app() as (client, _, _):
        creada = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", con_fijas(x(1)), speech="  Hola  [$X1$] "),
                bloque("PUNO", con_fijas(x(1)), speech="   "),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert creada.status_code == 201, creada.text
    cusco, puno = creada.json()["version"]["contenido"]["bloques"]
    assert cusco["speech"] == "  Hola  [$X1$] "
    assert puno.get("speech") is None


# --- Criterio 20: speech_columna_inexistente y speech_columnas_desordenadas ---------------------


@pytest.mark.parametrize(
    ("speech", "resto", "esperado"),
    [
        ("Hola [$X3$]", [x(1)], [("speech_columna_inexistente", {"n": 3})]),
        ("Hola [$X0$]", [x(1)], [("speech_columna_inexistente", {"n": 0})]),
        (
            "[$X3$] [$X4$]",
            [x(1)],
            [("speech_columna_inexistente", {"n": 3}), ("speech_columna_inexistente", {"n": 4})],
        ),
        ("[$X2$] [$X1$]", [x(1), x(2)], [("speech_columnas_desordenadas", None)]),
    ],
    ids=["inexistente_3", "n_cero", "dos_inexistentes", "desordenadas"],
)
def test_20_el_speech_con_columnas_inexistentes_o_desordenadas_se_rechaza(
    speech, resto, esperado
) -> None:
    with speech_app() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", con_fijas(*resto), speech=speech),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert respuesta.status_code == 400
    lista = con(problemas(respuesta), segmento="CUSCO", campo="speech")
    for codigo, parametros in esperado:
        hallados = con(lista, codigo_contexto=codigo)
        assert hallados, f"falta {codigo}: {respuesta.text}"
        if parametros is not None:
            # Puede haber varios de un mismo codigo (uno por n): basta con que salga el pedido.
            assert any(h.get("parametros") == parametros for h in hallados), respuesta.text


@pytest.mark.parametrize(
    ("speech", "resto"),
    [
        ("[$X1$] [$X2$]", [x(1), x(2), x(3)]),  # la columna 3 no la usa y va al final
        ("[$X1$] [$X2$] [$X1$]", [x(1), x(2)]),  # un marcador repetido no desordena
    ],
    ids=["columna_final_sin_usar", "marcador_repetido"],
)
def test_20_una_columna_al_final_sin_usar_y_un_marcador_repetido_se_aceptan(speech, resto) -> None:
    with speech_app() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", con_fijas(*resto), speech=speech),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert respuesta.status_code == 201, respuesta.text


# --- Criterio 21: fijas que no admiten variantes ------------------------------------------------


def _fijas_con_anexo(anexo: str, *, etiqueta: str | None = None, numero: str = "51") -> list[dict]:
    fijas = fijas_de_prueba()
    fijas[0] = columna("número", 0, texto(numero), variable("telefono"), celda_texto=True)
    fijas[1] = columna("anexo", 1, texto(anexo), **({"etiqueta": etiqueta} if etiqueta else {}))
    return [*fijas, x(1)]


def test_21_una_fija_sin_variantes_que_difiere_en_un_bloque_se_rechaza_y_nombra_el_bloque() -> None:
    with speech_app() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", _fijas_con_anexo("1010")),
                bloque("PUNO", _fijas_con_anexo("1011")),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert respuesta.status_code == 400
    varia = con(problemas(respuesta), codigo_contexto="plataforma_columna_fija_varia")
    assert [(p["segmento"], p["columna"], p["campo"], p.get("nombre")) for p in varia] == [
        ("PUNO", 1, "plataforma", "anexo")
    ]


def test_21_si_solo_cambia_la_etiqueta_se_acepta() -> None:
    with speech_app() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", _fijas_con_anexo("1010")),
                bloque("PUNO", _fijas_con_anexo("1010", etiqueta="Anexo de Puno")),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert respuesta.status_code == 201, respuesta.text


def test_21_con_admite_variantes_verdadero_la_fija_puede_variar() -> None:
    with speech_app() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", _fijas_con_anexo("1010", numero="51")),
                bloque("PUNO", _fijas_con_anexo("1010", numero="52")),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
            ),
        )

    assert respuesta.status_code == 201, respuesta.text


# --- Criterio 22: fijas y tipo del resto, por bloque -------------------------------------------


def test_22_las_reglas_de_fijas_y_de_tipo_del_resto_se_revisan_en_cada_bloque() -> None:
    sin_fija = [columna("X1", 0, texto("hola"))]
    tipo_malo = [
        columna("número", 0, texto("51"), variable("telefono"), celda_texto=True),
        columna("X1", 1, texto("hola"), tipo="numero"),
    ]
    with speech_app() as (client, _, _):
        respuesta = client.post(
            "/definiciones-columnas",
            json=definicion(
                bloque("CUSCO", sin_fija),
                bloque("PUNO", tipo_malo),
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_tipada",
            ),
        )

    assert respuesta.status_code == 400
    lista = problemas(respuesta)
    # Estos dos son `codigo` de la plataforma (no `codigo_contexto`), como en el formato de hoy.
    assert con(lista, codigo="plataforma_columna_fija_ausente", segmento="CUSCO")
    assert con(lista, codigo="plataforma_tipo_del_resto", segmento="PUNO", columna=1)


# --- Criterio 23: validar no escribe y da los mismos problemas que guardar --------------------


def test_23_la_validacion_no_escribe_y_da_los_problemas_de_guardar_salvo_los_del_nombre() -> None:
    malo = columna("m", 0, variable("no_existe"))
    cuerpo = definicion(
        bloque("CUSCO", con_fijas(x(1), x(2))),
        bloque("PUNO", [malo]),
        # El speech de CUSCO nombra la columna 3, que no existe: un problema del speech.
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    cuerpo["bloques"][0]["speech"] = "Hola [$X3$]"
    with speech_app() as (client, _, servicio):
        validacion = client.post("/definiciones-columnas/validacion", json=cuerpo)
        assert validacion.status_code == 200, validacion.text
        assert servicio.listar() == [], "validar no debe guardar nada"
        guardado = client.post("/definiciones-columnas", json={**cuerpo, "nombre": ""})
        assert guardado.status_code == 400
        assert servicio.listar() == []

    sin_nombre = [p for p in problemas(guardado) if p.get("campo") != "nombre"]
    assert validacion.json()["problemas"] == sin_nombre
    assert validacion.json()["problemas"], "el caso debe traer problemas"


def test_23_un_problema_del_speech_no_se_confunde_con_uno_de_una_columna() -> None:
    cuerpo = definicion(
        bloque("CUSCO", con_fijas(x(1))),
        bloque("PUNO", con_fijas(columna("m", 2, variable("no_existe")))),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    cuerpo["bloques"][0]["speech"] = "Hola [$X3$]"
    with speech_app() as (client, _, _):
        lista = client.post("/definiciones-columnas/validacion", json=cuerpo).json()["problemas"]

    del_speech = con(lista, campo="speech")
    de_columna = con(lista, campo="expresion")
    assert [(p["segmento"], p["columna"]) for p in del_speech] == [("CUSCO", None)]
    assert [(p["segmento"], p["columna"]) for p in de_columna] == [("PUNO", 2)]


# --- Criterio 24: los dos avisos ----------------------------------------------------------------


def test_24_los_dos_avisos_salen_aparte_y_la_definicion_se_guarda_igual() -> None:
    puno = con_fijas(
        columna("X1", 2, texto("  ")),  # vacia y la usa el speech: aviso
        columna("X2", 3, texto(""), valor_por_defecto="sin dato"),  # vacia con valor: no avisa
        columna("X3", 4, texto("")),  # vacia y el speech no la usa: no avisa
    )
    cuerpo = definicion(
        bloque("CUSCO", con_fijas(x(1))),  # sin speech: aviso
        bloque("PUNO", puno, speech="Hola [$X1$] [$X2$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        validacion = client.post("/definiciones-columnas/validacion", json=cuerpo).json()
        guardada_ = client.post("/definiciones-columnas", json=cuerpo)

    assert validacion["problemas"] == []
    avisos = validacion["avisos"]
    sin_speech = con(avisos, codigo_contexto="bloque_sin_speech")
    vacia = con(avisos, codigo_contexto="speech_columna_vacia")
    assert [(p["segmento"], p["columna"], p["campo"]) for p in sin_speech] == [
        ("CUSCO", None, "speech")
    ]
    assert [(p["segmento"], p["columna"], p["campo"], p["nombre"]) for p in vacia] == [
        ("PUNO", 2, "expresion", "X1")
    ]
    assert vacia[0]["parametros"] == {"n": 1}
    assert len(avisos) == 2
    assert guardada_.status_code == 201, guardada_.text
    assert "avisos" not in guardada_.json()


def test_24_una_plataforma_sin_speech_no_da_avisos() -> None:
    cuerpo = definicion(
        bloque("CUSCO", [COLUMNA], speech=None),
        bloque("PUNO", [columna("a", 0, texto(" "))]),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_sin_speech",
    )
    with speech_app() as (client, _, _):
        validacion = client.post("/definiciones-columnas/validacion", json=cuerpo).json()

    assert validacion["avisos"] == []


# --- Criterio 25: archivos de la validacion = los de la carga guardada --------------------------


def _grupos_con_region_extra() -> dict:
    # CUSCO y PUNO comparten speech y estructura: un archivo. OTRO tiene otro speech: otro archivo,
    # sin productos. El contenido de la columna no separa (el corte, seccion 5).
    return definicion(
        bloque("CUSCO", con_fijas(x(1, "uno")), speech="Hola [$X1$]"),
        bloque("PUNO", con_fijas(x(1, "uno")), speech="Hola [$X1$]"),
        bloque("OTRO", con_fijas(x(1, "dos")), speech="Adios [$X1$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )


def test_25_archivos_coincide_con_los_grupos_y_los_numeros_de_la_carga() -> None:
    cuerpo = _grupos_con_region_extra()
    with speech_app() as (client, _, _):
        validacion = client.post("/definiciones-columnas/validacion", json=cuerpo).json()
        guardada_ = client.post("/definiciones-columnas", json=cuerpo)
        assert guardada_.status_code == 201, guardada_.text
        id_ = guardada_.json()["id"]
        previa = client.post(
            "/archivos-carga/previsualizacion",
            json=peticion(definicion_guardada=guardada(id_), cantidad=9),
        )

    assert validacion["archivos"] == [
        {"numero": 1, "segmentos": ["CUSCO", "PUNO"]},
        {"numero": 2, "segmentos": ["OTRO"]},
    ]
    listados = previa.json()["archivos"]
    assert [(a["numero"], a["segmentos"]) for a in listados] == [(1, ["CUSCO", "PUNO"])]


def test_25_se_informa_tambien_con_un_problema_en_otro_bloque() -> None:
    limpio = _grupos_con_region_extra()
    con_error = _grupos_con_region_extra()
    # El problema va en PUNO, otro bloque distinto de CUSCO: los archivos no cambian.
    con_error["bloques"][1]["columnas"].append(columna("m", 3, variable("no_existe")))
    with speech_app() as (client, _, _):
        archivos_limpios = client.post("/definiciones-columnas/validacion", json=limpio).json()[
            "archivos"
        ]
        con_problema = client.post("/definiciones-columnas/validacion", json=con_error).json()

    assert con_problema["problemas"]
    assert con_problema["archivos"] == archivos_limpios


def test_25_va_vacia_si_la_definicion_no_se_puede_leer() -> None:
    cuerpo = definicion(
        bloque("CUSCO", con_fijas(x(1))),
        segmentacion={"criterio": {"tipo": "desconocido"}, "politica": "excluir"},
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        validacion = client.post("/definiciones-columnas/validacion", json=cuerpo)

    assert validacion.status_code == 200
    assert validacion.json()["archivos"] == []
    assert validacion.json()["avisos"] == []


# --- Criterio 44: contrato regenerado y sin codigos nuevos ---------------------------------------

CODIGOS_TEXTO_DE_HOY = {
    "expresion_invalida",
    "definicion_invalida",
    "sintaxis_invalida",
    "referencia_vacia",
    "variable_desconocida",
    "funcion_desconocida",
    "parametro_invalido",
    "tipo_incompatible",
    "limite_excedido",
    "no_se_puede_escribir_como_texto",
    "sin_segmento",
    "variable_obligatoria_vacia",
    "argumento_vacio",
    "division_por_cero",
    "no_es_numero",
    "no_es_fecha",
    "telefono_invalido",
    "resultado_fuera_de_rango",
    "valor_no_convertible",
    "sin_cota_variable",
    "sin_cota_funcion",
    "contexto_desconocido",
    "producto_no_encontrado",
    "sin_version_vigente",
    "definicion_no_encontrada",
    "version_no_encontrada",
    "nombre_repetido",
    "seleccion_no_encontrada",
    "fecha_envio_anterior",
    "plataforma_desconocida",
    "plataforma_columna_fija_ausente",
    "plataforma_columna_fija_movida",
    "plataforma_tipo_de_columna_fija",
    "plataforma_tipo_del_resto",
    "plataforma_columnas_de_mas",
    "texto_guardado_invalido",
    "texto_guardado_no_encontrado",
    "texto_guardado_usado",
    "texto_guardado_deshabilitado",
    "contexto_guardado_desconocido",
    "regla_del_contexto",
    "proximos_fuera_de_rango",
    "funcion_no_admitida",
    "version_desactualizada",
    "regla_de_la_plataforma",
}


def test_44_el_contrato_de_la_api_esta_regenerado() -> None:
    from app.api import contrato

    publicado = json.loads(
        (BACKEND.parent / "contratos" / "openapi.json").read_text(encoding="utf-8")
    )
    assert publicado == contrato.generar()


def test_44_no_hay_ningun_codigo_de_texto_nuevo() -> None:
    from app.core.entities.texto_enriquecido import CodigoTexto

    assert {c.value for c in CodigoTexto} == CODIGOS_TEXTO_DE_HOY
