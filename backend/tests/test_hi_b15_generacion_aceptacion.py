"""T-HI-B15, criterios 26 a 43: generacion por bloques, archivos y la API de cargas y de texto.

Todo entra por HTTP con `TestClient` sobre la cartera sintetica (`hi_b15_comun.CarteraSintetica`) y
el repositorio en memoria. Las definiciones de `prueba_speech` se arman con los helpers de
`test_hi_b15_definiciones_aceptacion` (solo se importan funciones, ningun test).

La regla de agrupar se afirma por lo que sale: el numero de archivo, sus segmentos, sus cabeceras y
sus filas, y las cuentas de la seleccion completa.
"""

import csv
import io
import re
from contextlib import contextmanager

import openpyxl
import pytest

from app.api.texto_enriquecido import obtener_servicio_texto, registro_de_contextos
from app.core.services.previsualizar_texto import PrevisualizacionTextoService
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.main import app
from tests.hi_b15_comun import (
    FECHA_CORTE,
    FECHA_ENVIO,
    FORMATO_FINANCIERO,
    CarteraSintetica,
    aplicacion,
    columna,
    guardada,
    peticion,
    plataformas_de_prueba,
    texto,
    variable,
)
from tests.test_hi_b15_definiciones_aceptacion import (
    CAMPO_DEFECTO,
    CAMPO_EXCLUIR,
    bloque,
    con_fijas,
    definicion,
    speech_app,
    x,
)

REGIONES = ("CUSCO", "PUNO", "CUSCO", "PUNO", "CUSCO", "PUNO", "CUSCO", None, "PUNO")
VARIABLE_OBLIGATORIA = {
    "tipo": "variable",
    "nombre": "telefono",
    "funciones": [],
    "obligatoria": True,
}


@contextmanager
def app_completa(consulta=None, plataformas=None, contextos=None):
    """La API con la cartera sustituida y tambien el servicio de texto enriquecido (RF-47)."""
    with aplicacion(consulta=consulta, plataformas=plataformas, contextos=contextos) as (
        client,
        cartera,
        servicio,
    ):
        app.dependency_overrides[obtener_servicio_texto] = lambda: PrevisualizacionTextoService(
            registro_de_contextos(CatalogoCartera()), cartera
        )
        try:
            yield client, cartera, servicio
        finally:
            app.dependency_overrides.pop(obtener_servicio_texto, None)


def guardar(client, cuerpo: dict) -> int:
    respuesta = client.post("/definiciones-columnas", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def previa(client, id_: int, version: int | None = None, **extra) -> dict:
    respuesta = client.post(
        "/archivos-carga/previsualizacion",
        json=peticion(definicion_guardada=guardada(id_, version), **extra),
    )
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def descarga(client, id_: int, formato: str = "xlsx", version: int | None = None, **extra):
    return client.post(
        "/archivos-carga",
        json=peticion(definicion_guardada=guardada(id_, version), formato=formato, **extra),
    )


def region_de(numero: str) -> str | None:
    """La region del producto de la cartera sintetica a partir de su telefono."""
    indice = 0 if numero == "51" else int(numero[-3:])
    return REGIONES[indice % len(REGIONES)]


def indice_de(numero: str) -> int:
    return 0 if numero == "51" else int(numero[-3:])


def con_speech(region: str | None, speech: str | None, *resto) -> dict:
    return bloque(region, con_fijas(*resto), speech=speech)


# --- Criterio 26: cada producto sale con el contenido de su segmento ----------------------------


def test_26_cada_producto_sale_con_el_contenido_de_su_segmento() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "para cusco")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "para puno")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        id_ = guardar(client, cuerpo)
        archivos = previa(client, id_)["archivos"]

    cusco, puno = archivos
    assert cusco["segmentos"] == ["CUSCO"] and puno["segmentos"] == ["PUNO"]
    for fila in cusco["filas"]:
        assert region_de(fila["número"]) == "CUSCO"
        assert fila["X1"] == "para cusco"
    for fila in puno["filas"]:
        assert region_de(fila["número"]) == "PUNO"
        assert fila["X1"] == "para puno"


def test_26_cambiar_un_bloque_no_cambia_las_filas_de_los_otros() -> None:
    cusco = con_speech("CUSCO", "Hola [$X1$]", x(1, "para cusco"))
    puno = con_speech("PUNO", "Adios [$X1$]", x(1, "para puno"))
    cambiada = con_speech("PUNO", "Adios [$X1$]", x(1, "para puno"), x(2, "agregada"))
    with speech_app() as (client, _, _):
        id_ = guardar(
            client, definicion(cusco, puno, segmentacion=CAMPO_EXCLUIR, plataforma="prueba_speech")
        )
        version = client.post(
            f"/definiciones-columnas/{id_}/versiones",
            json={"columnas": [], "segmentacion": CAMPO_EXCLUIR, "bloques": [cusco, cambiada]},
        )
        assert version.status_code == 201, version.text
        antes = previa(client, id_, version=1)["archivos"][0]
        despues = previa(client, id_, version=2)["archivos"][0]

    assert antes["cabeceras"] == despues["cabeceras"]
    assert antes["filas"] == despues["filas"]


# --- Criterio 27: mismo speech y estructura, un archivo en el orden de la seleccion -------------


def test_27_mismo_speech_y_estructura_dan_un_archivo_en_orden_de_seleccion() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "para cusco")),
        con_speech("PUNO", "Hola [$X1$]", x(1, "para puno")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        id_ = guardar(client, cuerpo)
        # Sin `archivo` la descarga solo funciona con un unico archivo: si fueran dos, daria 400.
        respuesta = descarga(client, id_, formato="csv")

    assert respuesta.status_code == 200, respuesta.text
    filas = list(csv.DictReader(io.StringIO(respuesta.content.decode("utf-8"))))
    # Sin el producto 7 (region vacia, excluido): el orden de la seleccion, 0 a 6 y el 8.
    assert [f["número"] for f in filas] == [
        "51",
        *[f"51900000{i:03d}" for i in (1, 2, 3, 4, 5, 6, 8)],
    ]
    for fila in filas:
        esperado = "para cusco" if region_de(fila["número"]) == "CUSCO" else "para puno"
        assert fila["X1"] == esperado


# --- Criterio 28: que separa y que no, cada cosa por su cuenta ---------------------------------

BASE_A = con_speech("CUSCO", "Hola [$X1$]", x(1, "uno"))
CASOS_28 = {
    "speech_con_un_espacio": (BASE_A, con_speech("PUNO", "Hola [$X1$] ", x(1, "dos")), 2),
    "encabezado": (BASE_A, con_speech("PUNO", "Hola [$X1$]", columna("otro", 2, texto("dos"))), 2),
    "orden_de_columnas": (
        con_speech("CUSCO", "[$X1$] [$X2$]", x(1, "a"), x(2, "b")),
        con_speech(
            "PUNO", "[$X1$] [$X2$]", columna("X2", 2, texto("b")), columna("X1", 3, texto("a"))
        ),
        2,
    ),
    "tipo": (
        BASE_A,
        con_speech("PUNO", "Hola [$X1$]", columna("X1", 2, texto("7"), tipo="numero")),
        2,
    ),
    "formato_de_fecha_que_el_tipo_aplica": (
        con_speech(
            "CUSCO",
            "Hola [$X1$]",
            columna(
                "X1",
                2,
                variable("fecha_vencimiento_cuota"),
                tipo="fecha",
                formato_fecha="dd/mm/aaaa",
            ),
        ),
        con_speech(
            "PUNO",
            "Hola [$X1$]",
            columna(
                "X1",
                2,
                variable("fecha_vencimiento_cuota"),
                tipo="fecha",
                formato_fecha="aaaa-mm-dd",
            ),
        ),
        2,
    ),
    "celda_de_texto": (BASE_A, con_speech("PUNO", "Hola [$X1$]", x(1, "uno", celda_texto=True)), 2),
    "contenido_no_separa": (BASE_A, con_speech("PUNO", "Hola [$X1$]", x(1, "dos")), 1),
    "valor_por_defecto_no_separa": (
        BASE_A,
        con_speech("PUNO", "Hola [$X1$]", x(1, "uno", valor_por_defecto="sin dato")),
        1,
    ),
    "etiqueta_no_separa": (
        BASE_A,
        con_speech("PUNO", "Hola [$X1$]", x(1, "uno", etiqueta="Otra")),
        1,
    ),
    "formato_que_el_tipo_no_aplica_no_separa": (
        BASE_A,
        con_speech(
            "PUNO", "Hola [$X1$]", columna("X1", 2, texto("uno"), formato_fecha="dd/mm/aaaa")
        ),
        1,
    ),
    "columna_que_el_speech_no_usa_no_separa": (
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno"), x(2, "x")),
        con_speech("PUNO", "Hola [$X1$]", x(1, "uno"), x(2, "otra")),
        1,
    ),
    "orden_numerico_no_separa": (
        BASE_A,
        con_speech("PUNO", "Hola [$X1$]", columna("X1", 7, texto("dos"))),
        1,
    ),
    "formato_financiero_que_el_tipo_aplica": (
        con_speech(
            "CUSCO",
            "Hola [$X1$]",
            columna(
                "X1",
                2,
                variable("saldo_capital_pendiente"),
                tipo="financiero",
                formato_financiero=FORMATO_FINANCIERO,
            ),
        ),
        con_speech(
            "PUNO",
            "Hola [$X1$]",
            columna(
                "X1",
                2,
                variable("saldo_capital_pendiente"),
                tipo="financiero",
                formato_financiero={**FORMATO_FINANCIERO, "decimales": 0},
            ),
        ),
        2,
    ),
    "speech_con_regex_distinto": (
        con_speech("CUSCO", "Costo (1+1)* [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Costo (1+1)*. [$X1$]", x(1, "uno")),
        2,
    ),
    "speech_con_regex_igual_no_separa": (
        con_speech("CUSCO", "Costo (1+1)* [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Costo (1+1)* [$X1$]", x(1, "dos")),
        1,
    ),
}


@pytest.mark.parametrize("caso", sorted(CASOS_28))
def test_28_separan_o_no_segun_lo_que_cuenta_para_el_archivo(caso: str) -> None:
    a, b, esperados = CASOS_28[caso]
    with speech_app() as (client, _, _):
        # La validacion da `archivos` siempre (la carga de un solo archivo no lo trae).
        validacion = client.post(
            "/definiciones-columnas/validacion",
            json=definicion(a, b, segmentacion=CAMPO_EXCLUIR, plataforma="prueba_speech"),
        )

    assert validacion.status_code == 200, validacion.text
    assert validacion.json()["problemas"] == [], validacion.text
    assert len(validacion.json()["archivos"]) == esperados


# --- Criterio 29: con speech salen las fijas y las nombradas; sin speech, todas ----------------


def test_29_con_speech_salen_solo_las_fijas_y_las_que_nombra_y_sin_speech_todas() -> None:
    con = con_speech("CUSCO", "Hola [$X1$]", x(1, "uno"), columna("X2", 3, VARIABLE_OBLIGATORIA))
    sin = bloque(
        "PUNO", con_fijas(x(1, "dos"), columna("X2", 3, VARIABLE_OBLIGATORIA)), speech=None
    )
    with speech_app() as (client, _, _):
        id_ = guardar(
            client, definicion(con, sin, segmentacion=CAMPO_EXCLUIR, plataforma="prueba_speech")
        )
        archivos = previa(client, id_)["archivos"]

    cusco, puno = archivos
    assert cusco["cabeceras"] == ["número", "anexo", "X1"]
    assert puno["cabeceras"] == ["número", "anexo", "X1", "X2"]


def test_29_un_error_en_una_columna_que_no_sale_no_cuenta_y_uno_que_sale_si() -> None:
    no_sale = con_speech(
        "CUSCO", "Hola [$X1$]", x(1, "uno"), columna("X2", 3, VARIABLE_OBLIGATORIA)
    )
    sale = con_speech(
        "CUSCO", "Hola [$X1$] [$X2$]", x(1, "uno"), columna("X2", 3, VARIABLE_OBLIGATORIA)
    )
    with speech_app() as (client, _, _):
        sin_error = previa(
            client,
            guardar(
                client,
                definicion(
                    no_sale,
                    nombre="sin error",
                    segmentacion=CAMPO_EXCLUIR,
                    plataforma="prueba_speech",
                ),
            ),
        )
        con_error = previa(
            client,
            guardar(
                client,
                definicion(
                    sale, nombre="con error", segmentacion=CAMPO_EXCLUIR, plataforma="prueba_speech"
                ),
            ),
        )

    assert sin_error["errores"] == []
    assert [e["fila"] for e in con_error["errores"]] == [1]  # el producto 0 no tiene telefono


# --- Criterio 30: excluir y usar_por_defecto con el producto sin segmento ----------------------


def test_30_con_excluir_el_producto_sin_segmento_sale_en_exclusiones() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        respuesta = previa(client, guardar(client, cuerpo))

    assert [(e["pagare"], e["codigo"]) for e in respuesta["exclusiones"]] == [
        ("P000000000000007", "sin_segmento")
    ]
    assert respuesta["excluidos"] == 1


def test_30_con_usar_por_defecto_el_comun_se_agrupa_con_el_que_coincide() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        con_speech(None, "Hola [$X1$]", x(1, "comun")),
        segmentacion=CAMPO_DEFECTO,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        respuesta = previa(client, guardar(client, cuerpo))

    assert [a["segmentos"] for a in respuesta["archivos"]] == [["CUSCO", None], ["PUNO"]]
    assert respuesta["exclusiones"] == [] and respuesta["excluidos"] == 0
    assert "51900000007" in [f["número"] for f in respuesta["archivos"][0]["filas"]]


# --- Criterio 31: criterio por campo, el valor sin bloque sigue la politica ---------------------


def test_31_con_criterio_por_campo_y_excluir_el_valor_sin_bloque_no_sale() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        respuesta = previa(client, guardar(client, cuerpo))

    assert respuesta["generados"] == 4 and respuesta["excluidos"] == 5
    assert {e["codigo"] for e in respuesta["exclusiones"]} == {"sin_segmento"}


def test_31_con_criterio_por_campo_y_usar_por_defecto_el_valor_sin_bloque_usa_el_comun() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech(None, "Hola [$X1$]", x(1, "comun")),
        segmentacion=CAMPO_DEFECTO,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        id_ = guardar(client, cuerpo)
        respuesta = previa(client, id_)
        validacion = client.post("/definiciones-columnas/validacion", json=cuerpo).json()

    # Un solo grupo (el comun se agrupa con CUSCO): la carga es de un archivo, sin `archivos`.
    assert validacion["archivos"] == [{"numero": 1, "segmentos": ["CUSCO", None]}]
    assert respuesta["generados"] == 9 and respuesta["excluidos"] == 0


# --- Criterio 32: generados + excluidos = min(disponibles, solicitados), sumando archivos -------


def test_32_la_cuenta_de_la_seleccion_suma_todos_los_archivos() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        respuesta = previa(client, guardar(client, cuerpo), cantidad=8)

    assert respuesta["generados"] + respuesta["excluidos"] == min(respuesta["disponibles"], 8)
    assert respuesta["generados"] == sum(a["generados"] for a in respuesta["archivos"])


# --- Criterio 33: cada archivo con sus filas y su cuenta sobre toda la seleccion ---------------


def _cartera_de_30() -> CarteraSintetica:
    return CarteraSintetica(dias=(0,) * 30, regiones=("CUSCO",) * 22 + ("PUNO",) * 8)


def test_33_un_archivo_cuyos_productos_van_despues_de_los_20_primeros_trae_sus_filas() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app(consulta=_cartera_de_30()) as (client, _, _):
        respuesta = previa(client, guardar(client, cuerpo), cantidad=30)

    cusco, puno = respuesta["archivos"]
    assert (cusco["generados"], len(cusco["filas"])) == (22, 20)
    assert (puno["generados"], len(puno["filas"])) == (8, 8)
    assert [f["número"] for f in puno["filas"]] == [f"51900000{i:03d}" for i in range(22, 30)]
    assert respuesta["disponibles"] == 30 and respuesta["generados"] == 30


def test_33_un_archivo_sin_filas_no_se_lista_y_no_cambia_el_numero_de_los_demas() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("OTRO", "Vacio [$X1$]", x(1, "nadie")),  # sin productos en la seleccion
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        respuesta = previa(client, guardar(client, cuerpo))

    # OTRO es el 2 de la definicion y no tiene productos: no se lista; PUNO sigue siendo el 3.
    assert [(a["numero"], a["segmentos"]) for a in respuesta["archivos"]] == [
        (1, ["CUSCO"]),
        (3, ["PUNO"]),
    ]


# --- Criterio 34: contar no evalua las columnas de todos los productos --------------------------


def test_34_un_error_fuera_de_las_20_primeras_filas_de_su_archivo_no_aparece() -> None:
    def cuerpo() -> dict:
        return definicion(
            con_speech("CUSCO", "Hola [$X1$]", columna("X1", 2, VARIABLE_OBLIGATORIA)),
            con_speech("PUNO", "Adios [$X1$]", columna("X1", 2, VARIABLE_OBLIGATORIA)),
            segmentacion=CAMPO_EXCLUIR,
            plataforma="prueba_speech",
        )

    sin_telefono_lejos = CarteraSintetica(
        dias=(0,) * 25, regiones=("CUSCO",) * 25, sin_telefono=frozenset({24})
    )
    sin_telefono_cerca = CarteraSintetica(
        dias=(0,) * 25, regiones=("CUSCO",) * 25, sin_telefono=frozenset({3})
    )
    with speech_app(consulta=sin_telefono_lejos) as (client, _, _):
        lejos = previa(client, guardar(client, cuerpo()), cantidad=25)
    with speech_app(consulta=sin_telefono_cerca) as (client, _, _):
        cerca = previa(client, guardar(client, cuerpo()), cantidad=25)

    assert lejos["errores"] == []
    assert [e["fila"] for e in cerca["errores"]] == [4]  # el control: dentro de las 20 si se evalua


# --- Criterio 35: un solo archivo por bloques, con la forma de hoy y solo la muestra -----------


def test_35_con_un_solo_archivo_la_previsualizacion_tiene_la_forma_de_hoy() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    consulta = CarteraSintetica(dias=(0,) * 60, regiones=("CUSCO",) * 60)
    with speech_app(consulta=consulta) as (client, _, _):
        respuesta = client.post(
            "/archivos-carga/previsualizacion",
            json=peticion(definicion_guardada=guardada(guardar(client, cuerpo)), cantidad=60),
        )

    assert respuesta.status_code == 200, respuesta.text
    cuerpo_json = respuesta.json()
    assert "archivos" not in cuerpo_json
    assert cuerpo_json["disponibles"] == 60
    assert all(desplazamiento + limite <= 20 for desplazamiento, limite in consulta.paginas)


# --- Criterio 36: cada archivo se descarga por separado, con lo anunciado -----------------------


def test_36_cada_archivo_se_descarga_con_sus_cabeceras_filas_y_nombre_anunciados() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        id_ = guardar(client, cuerpo)
        archivos = previa(client, id_)["archivos"]
        for archivo in archivos:
            respuesta = descarga(client, id_, archivo=archivo["numero"])
            assert respuesta.status_code == 200, respuesta.text
            assert respuesta.headers["x-carga-generados"] == str(archivo["generados"])
            assert archivo["nombre_archivo"] in respuesta.headers["content-disposition"]
            hoja = openpyxl.load_workbook(io.BytesIO(respuesta.content)).active
            filas = [[celda for celda in fila] for fila in hoja.iter_rows(values_only=True)]
            assert filas[0] == archivo["cabeceras"]
            assert len(filas) - 1 == archivo["generados"]
            assert str(filas[1][0]) == archivo["filas"][0]["número"]


def test_36_una_definicion_de_120_caracteres_con_dos_archivos_da_dos_nombres_distintos() -> None:
    nombre = "N" * 120
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
        nombre=nombre,
    )
    with speech_app() as (client, _, _):
        archivos = previa(client, guardar(client, cuerpo))["archivos"]

    # El nombre que anuncia la carga es el de `nombre_de_archivo`: los espacios pasan a `_`.
    nombres = [a["nombre_archivo"] for a in archivos]
    assert nombres[0].startswith("1_CUSCO_") and nombres[1].startswith("2_PUNO_"), nombres
    assert len(set(nombres)) == 2
    assert all(len(n.rsplit(".", 1)[0]) <= 80 for n in nombres), nombres


# --- Criterio 37: archivo_no_elegido y archivo_inexistente, sin marcar la version --------------


def test_37_sin_archivo_con_varios_o_fuera_de_rango_se_rechaza_y_no_marca_la_version() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "dos")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, servicio):
        id_ = guardar(client, cuerpo)
        sin_archivo = descarga(client, id_)
        fuera = descarga(client, id_, archivo=9)
        assert servicio.obtener(id_).version.usada is False

    assert sin_archivo.status_code == 400
    assert sin_archivo.json()["codigo_contexto"] == "archivo_no_elegido"
    assert sin_archivo.json()["archivos"] == 2
    assert sin_archivo.json()["codigo"] == "definicion_invalida"
    assert fuera.status_code == 400 and fuera.json()["codigo_contexto"] == "archivo_inexistente"


def test_37_un_archivo_de_la_definicion_sin_productos_da_archivo_inexistente() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        con_speech("OTRO", "Vacio [$X1$]", x(1, "nadie")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        respuesta = descarga(client, guardar(client, cuerpo), archivo=2)

    assert respuesta.status_code == 400
    assert respuesta.json()["codigo_contexto"] == "archivo_inexistente"


def test_37_con_un_solo_archivo_se_puede_omitir_y_si_no_tiene_productos_sale_vacio() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app(consulta=CarteraSintetica(dias=(0,) * 4, regiones=("PUNO",) * 4)) as (
        client,
        _,
        _,
    ):
        respuesta = descarga(client, guardar(client, cuerpo))

    assert respuesta.status_code == 200
    hoja = openpyxl.load_workbook(io.BytesIO(respuesta.content)).active
    assert hoja.max_row == 1  # solo la cabecera
    assert respuesta.headers["x-carga-generados"] == "0"


def test_37_la_descarga_correcta_marca_la_version_usada() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, servicio):
        id_ = guardar(client, cuerpo)
        assert descarga(client, id_).status_code == 200
        assert servicio.obtener(id_).version.usada is True


# --- Criterio 38: proteger_formulas y la celda de texto rigen en cada archivo -------------------


@pytest.mark.parametrize("proteger", [True, False], ids=["protegido", "sin_proteger"])
def test_38_proteger_formulas_rige_en_cada_archivo(proteger: bool) -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "=1+1")),
        con_speech("PUNO", "Adios [$X1$]", x(1, "=2+2")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
        proteger_formulas=proteger,
    )
    with speech_app() as (client, _, _):
        id_ = guardar(client, cuerpo)
        for numero, valor in ((1, "=1+1"), (2, "=2+2")):
            csv_texto = descarga(client, id_, formato="csv", archivo=numero).content.decode("utf-8")
            celdas = [fila["X1"] for fila in csv.DictReader(io.StringIO(csv_texto))]
            assert celdas and all(c == (f"'{valor}" if proteger else valor) for c in celdas)


def test_38_la_celda_de_texto_rige_en_cada_archivo() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "1234", celda_texto=True)),
        con_speech("PUNO", "Adios [$X1$]", x(1, "5678", celda_texto=True)),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        id_ = guardar(client, cuerpo)
        for numero in (1, 2):
            hoja = openpyxl.load_workbook(
                io.BytesIO(descarga(client, id_, archivo=numero).content)
            ).active
            indice = [c.value for c in hoja[1]].index("X1") + 1
            assert hoja.cell(row=2, column=indice).number_format == "@"


# --- Criterio 39: la previsualizacion de texto evalua cada fila con su bloque ------------------


def _producto_de(mensaje: str) -> int:
    return int(re.search(r"Titular de prueba (\d+)", mensaje).group(1))


def test_39_la_previsualizacion_de_texto_evalua_cada_fila_con_su_bloque_por_campo() -> None:
    bloques = [
        bloque("CUSCO", [columna("mensaje", 0, texto("Cusco "), variable("titular"))]),
        bloque("PUNO", [columna("mensaje", 0, texto("Puno "), variable("titular"))]),
    ]
    # El producto 1 no tiene region y cae en los cinco primeros: sale excluido.
    regiones = ("CUSCO", None, "PUNO", "CUSCO", "PUNO")
    with app_completa(consulta=CarteraSintetica(regiones=regiones)) as (client, _, _):
        respuesta = client.post(
            "/texto-enriquecido/previsualizacion",
            json={
                "contexto": "cartera",
                "definicion": {
                    "nombre": "texto",
                    "columnas": [],
                    "bloques": bloques,
                    "segmentacion": CAMPO_EXCLUIR,
                },
                "muestra": {
                    "tipo": "primeros_de_seleccion",
                    "fecha_corte": FECHA_CORTE,
                    "cantidad": 5,
                    "fecha_envio": FECHA_ENVIO,
                },
            },
        )

    assert respuesta.status_code == 200, respuesta.text
    filas = respuesta.json()["filas"]
    excluidas = [f for f in filas if f["excluida"] is not None]
    assert len(excluidas) == 1
    incluidas = [f for f in filas if f["excluida"] is None]
    productos = [_producto_de(f["columnas"][0]["texto"]) for f in incluidas]
    assert productos == [0, 2, 3, 4]  # el producto 1 no tiene region: sale excluido
    for fila in incluidas:
        valor = fila["columnas"][0]["texto"]
        esperado = "Cusco" if regiones[_producto_de(valor)] == "CUSCO" else "Puno"
        assert valor.startswith(esperado)


def test_39_con_criterio_calculado_cada_rango_da_su_fila_con_su_texto() -> None:
    """Con `ejemplos_por_segmento` sale una fila por rango, con su `segmento` y su texto."""
    rangos = ("preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120")
    bloques = [bloque(s, [columna("mensaje", 0, texto(f"texto-{s}"))]) for s in rangos]
    with app_completa() as (client, _, _):
        respuesta = client.post(
            "/texto-enriquecido/previsualizacion",
            json={
                "contexto": "cartera",
                "definicion": {
                    "nombre": "calc",
                    "columnas": [],
                    "bloques": bloques,
                    "segmentacion": {},
                },
                "muestra": {"tipo": "ejemplos_por_segmento"},
            },
        )

    assert respuesta.status_code == 200, respuesta.text
    filas = respuesta.json()["filas"]
    assert [(f["segmento"], f["columnas"][0]["texto"]) for f in filas] == [
        (s, f"texto-{s}") for s in rangos
    ]
    assert all(f["excluida"] is None for f in filas)


# --- Criterio 40: muestra.segmento da solo las filas de ese segmento ----------------------------


def test_40_muestra_segmento_encuentra_las_filas_despues_de_las_cinco_primeras() -> None:
    regiones = ("PUNO",) * 10 + ("CUSCO",) * 20
    consulta = CarteraSintetica(dias=(0,) * 30, regiones=regiones)
    bloques = [
        bloque("CUSCO", [columna("mensaje", 0, texto("c"), variable("titular"))]),
        bloque("PUNO", [columna("mensaje", 0, texto("p"), variable("titular"))]),
    ]
    with app_completa(consulta=consulta) as (client, cartera, _):
        respuesta = client.post(
            "/texto-enriquecido/previsualizacion",
            json={
                "contexto": "cartera",
                "definicion": {
                    "nombre": "seg",
                    "columnas": [],
                    "bloques": bloques,
                    "segmentacion": CAMPO_EXCLUIR,
                },
                "muestra": {
                    "tipo": "primeros_de_seleccion",
                    "fecha_corte": FECHA_CORTE,
                    "cantidad": 3,
                    "segmento": "CUSCO",
                },
            },
        )

    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert [_producto_de(f["columnas"][0]["texto"]) for f in cuerpo["filas"]] == [10, 11, 12]
    assert cuerpo["disponibles"] == 30


def test_40_la_seleccion_deja_de_leer_al_completar_la_cantidad() -> None:
    total = 12000
    consulta = CarteraSintetica(
        dias=(0,) * total, regiones=("PUNO",) * 10 + ("CUSCO",) * 3 + ("PUNO",) * (total - 13)
    )
    bloques = [
        bloque("CUSCO", [columna("mensaje", 0, texto("c"), variable("titular"))]),
        bloque("PUNO", [columna("mensaje", 0, texto("p"), variable("titular"))]),
    ]
    with app_completa(consulta=consulta) as (client, _, _):
        respuesta = client.post(
            "/texto-enriquecido/previsualizacion",
            json={
                "contexto": "cartera",
                "definicion": {
                    "nombre": "seg",
                    "columnas": [],
                    "bloques": bloques,
                    "segmentacion": CAMPO_EXCLUIR,
                },
                "muestra": {
                    "tipo": "primeros_de_seleccion",
                    "fecha_corte": FECHA_CORTE,
                    "cantidad": 3,
                    "segmento": "CUSCO",
                },
            },
        )

    assert respuesta.status_code == 200, respuesta.text
    assert [_producto_de(f["columnas"][0]["texto"]) for f in respuesta.json()["filas"]] == [
        10,
        11,
        12,
    ]
    assert respuesta.json()["disponibles"] == total
    # Sin suponer el tamano de pagina: lo que se lee de la cartera no llega a ser toda la seleccion.
    assert consulta.paginas, "la seleccion debe leerse por la consulta de la cartera"
    assert consulta.entregadas < total, (
        "no debe leerse la seleccion entera al completar la cantidad"
    )


# --- Criterio 41: segmento null, ausente, sin productos y sin bloques --------------------------


def _cuerpo_muestra(segmento_clave: dict) -> dict:
    bloques = [
        bloque("CUSCO", [columna("mensaje", 0, texto("C "), variable("titular"))]),
        bloque("PUNO", [columna("mensaje", 0, texto("P "), variable("titular"))]),
        bloque(None, [columna("mensaje", 0, texto("N "), variable("titular"))]),
    ]
    return {
        "contexto": "cartera",
        "definicion": {
            "nombre": "com",
            "columnas": [],
            "bloques": bloques,
            "segmentacion": CAMPO_DEFECTO,
        },
        "muestra": {
            "tipo": "primeros_de_seleccion",
            "fecha_corte": FECHA_CORTE,
            "cantidad": 5,  # el tope de la muestra: el producto 7 cae despues de las primeras cinco
            "fecha_envio": FECHA_ENVIO,
            **segmento_clave,
        },
    }


def test_41_segmento_nulo_da_las_del_comun_y_sin_la_clave_todas() -> None:
    with app_completa() as (client, _, _):
        comun = client.post(
            "/texto-enriquecido/previsualizacion", json=_cuerpo_muestra({"segmento": None})
        )
        todas = client.post("/texto-enriquecido/previsualizacion", json=_cuerpo_muestra({}))

    assert comun.status_code == 200 and todas.status_code == 200
    assert [_producto_de(f["columnas"][0]["texto"]) for f in comun.json()["filas"]] == [7]
    assert len(todas.json()["filas"]) == 5


def test_41_un_segmento_sin_productos_da_filas_vacias_sin_error() -> None:
    consulta = CarteraSintetica(dias=(0,) * 4, regiones=("CUSCO",) * 4)
    with app_completa(consulta=consulta) as (client, _, _):
        respuesta = client.post(
            "/texto-enriquecido/previsualizacion", json=_cuerpo_muestra({"segmento": "PUNO"})
        )

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json()["filas"] == []


def test_41_sin_bloques_el_segmento_es_un_422() -> None:
    cuerpo = {
        "contexto": "cartera",
        "definicion": {"nombre": "plana", "columnas": [columna("a", 0, texto("x"))]},
        "muestra": {
            "tipo": "primeros_de_seleccion",
            "fecha_corte": FECHA_CORTE,
            "cantidad": 3,
            "segmento": "CUSCO",
        },
    }
    with app_completa() as (client, _, _):
        respuesta = client.post("/texto-enriquecido/previsualizacion", json=cuerpo)

    assert respuesta.status_code == 422


# --- Criterio 42: maximo_columnas se publica solo si se declara --------------------------------


def test_42_maximo_columnas_se_publica_solo_si_se_declara() -> None:
    with aplicacion(plataformas=plataformas_de_prueba()) as (client, _, _):
        plataformas = {
            p["clave"]: p for p in client.get("/definiciones-columnas/plataformas").json()
        }

    assert plataformas["prueba_speech"]["speech"]["maximo_columnas"] == 3
    assert "maximo_columnas" not in plataformas["prueba_speech_sin_tope"]["speech"]
    assert "speech" not in plataformas["prueba_sin_speech"]


def test_42_el_nucleo_no_rechaza_un_speech_que_pasa_el_maximo() -> None:
    cuerpo = definicion(
        con_speech("CUSCO", "[$X1$] [$X2$] [$X3$] [$X4$] [$X5$]", x(1), x(2), x(3), x(4), x(5)),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        respuesta = client.post("/definiciones-columnas", json=cuerpo)

    assert respuesta.status_code == 201, respuesta.text


# --- Criterio 43: archivo por encima de lo que hay, con un solo archivo -----------------------


def test_43_con_un_solo_archivo_la_previsualizacion_ignora_el_numero_y_la_descarga_lo_rechaza() -> (
    None
):
    cuerpo = definicion(
        con_speech("CUSCO", "Hola [$X1$]", x(1, "uno")),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        id_ = guardar(client, cuerpo)
        vista = client.post(
            "/archivos-carga/previsualizacion",
            json=peticion(definicion_guardada=guardada(id_), archivo=9),
        )
        bajada = descarga(client, id_, archivo=9)

    assert vista.status_code == 200 and "archivos" not in vista.json()
    assert bajada.status_code == 400
    assert bajada.json()["codigo_contexto"] == "archivo_inexistente"
