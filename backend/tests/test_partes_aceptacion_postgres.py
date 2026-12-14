"""Aceptacion de T-NUC-F7 con PostgreSQL real: varias vigentes por fecha, una por parte.

Criterios 1 (desde el borrador), 2, 7 a 25, 31 y 32, por la API (`TestClient`) con el servicio real
y la base de pruebas. Solo corren con AUTO_CUSCO_DB_TESTS=1 (conftest.py se niega a correr contra
una base que no sea la de pruebas). Usan fechas de 2099 y datos sinteticos, y borran lo que crean.

La migracion (criterios 26 a 28) la corre leader_architec con los comandos del informe; aqui solo
se comprueba la forma que deja (columnas e indice) cuando la base ya esta migrada.

La regla del nombre de la primera (V-12) va con dos filas puestas a mano en `carga`, sin pasar por
la API, para la lista de `GET /cargas/partes` y para la herencia de una subida nueva.
"""

import io
import os
import threading
from collections.abc import Callable
from datetime import UTC, date, datetime
from functools import partial

import openpyxl
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, text
from sqlalchemy.exc import IntegrityError

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga
from app.core.services.ingesta_sabana.partes import normalizar_parte
from app.main import app
from tests.mapeador_postgres_comun import sentencias_de_limpieza
from tests.test_mapeador_ciclo import SABANA
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "pg7-"
FECHA = date(2099, 12, 1)
ANTES = date(2099, 11, 30)
ANTES_2 = date(2099, 11, 29)
ANTES_3 = date(2099, 11, 28)
FECHAS = (ANTES_3, ANTES_2, ANTES, FECHA)
AHORA = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
ALFA, BETA, GAMMA = "Pg7 Alfa", "Pg7 Beta", "Pg7 Gamma"
RONDAS = 3  # la carrera de dos fijaciones se repite: una sola ronda puede no darla
ORIGENES = {
    "recordado": "recordado",
    "coincide": "coincide",
    "parecido": "parecido_aceptado",
    "sin_coincidencia": "manual",
}
CABECERA_EXTRA = {ALFA: "Columna Alfa", BETA: "Columna Extra Beta"}


def P(*numeros: int) -> list[str]:
    """Pagares sinteticos de 18 digitos."""
    return [f"{n:018d}" for n in numeros]


def _libro(pagares: list[str], *, analista: str, extra: str | None = None) -> bytes:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    cabeceras = [*CABECERAS_10_09, *([extra] if extra else [])]
    hoja.append(cabeceras)
    for pagare in pagares:
        fila = _fila_sintetica(Pagare=pagare, Analista=analista)
        hoja.append([*fila, *(["x"] if extra else [])])
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


def _limpiar() -> None:
    with get_engine().begin() as cx:
        for fecha in FECHAS:
            for sentencia in sentencias_de_limpieza(fecha, PREFIJO, (SABANA,)):
                cx.execute(sentencia)


@pytest.fixture
def cliente():
    _limpiar()
    try:
        yield TestClient(app)
    finally:
        _limpiar()


def _subir(
    cliente: TestClient,
    parte: str | None,
    pagares: list[str],
    *,
    fecha: date = FECHA,
    confirmar: bool | None = None,
    extra: str | None = None,
) -> dict:
    """Sube una sabana con esa parte y devuelve el detalle de la version (`GET /cargas/{id}`)."""
    datos = {"fecha_corte": fecha.isoformat()}
    if parte is not None:
        datos["parte"] = parte
    if confirmar is not None:
        datos["confirmar_identico"] = "true" if confirmar else "false"
    analista = f"ANALISTA {(parte or 'Completa').strip().upper()}"
    contenido = _libro(pagares, analista=analista, extra=extra)
    respuesta = cliente.post(
        "/cargas", data=datos, files={"archivo": (f"{PREFIJO}sabana.xlsx", contenido)}
    )
    assert respuesta.status_code == 202, respuesta.text
    return _version(cliente, respuesta.json()["id"])


def _version(cliente: TestClient, carga_id: int) -> dict:
    respuesta = cliente.get(f"/cargas/{carga_id}")
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def _versiones(cliente: TestClient, fecha: date = FECHA) -> list[dict]:
    respuesta = cliente.get("/cargas", params={"fecha_corte": fecha.isoformat(), "limite": 200})
    assert respuesta.status_code == 200, respuesta.text
    return sorted(respuesta.json(), key=lambda v: v["version"])


def _vigentes(cliente: TestClient, fecha: date = FECHA) -> dict[str, int]:
    """La asignacion de la fecha: nombre de la parte -> version vigente."""
    return {v["parte"]: v["version"] for v in _versiones(cliente, fecha) if v["vigente"]}


def _fijar(cliente: TestClient, carga_id: int):
    return cliente.post(f"/cargas/{carga_id}/vigente")


def _eliminar(cliente: TestClient, carga_id: int, *, confirmar: bool):
    return cliente.delete(
        f"/cargas/{carga_id}",
        params={"dejar_fecha_sin_vigente": "true" if confirmar else "false"},
    )


def _partes_de_prueba(cliente: TestClient) -> list[dict]:
    respuesta = cliente.get("/cargas/partes")
    assert respuesta.status_code == 200, respuesta.text
    return [p for p in respuesta.json() if p["parte"].startswith("Pg7 ")]


def _total_cartera(cliente: TestClient, fecha: date = FECHA) -> int:
    respuesta = cliente.get("/cartera", params={"fecha_corte": fecha.isoformat(), "limite": 5000})
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()["total"]


def _asignaciones(analisis: dict) -> list[dict]:
    """Lo que manda la pantalla sin tocar nada, con los parecidos aceptados."""
    return [
        {"indice": c["indice"], "campo": c["sugerido"], "origen": ORIGENES[c["estado"]]}
        for c in analisis["columnas"]
    ]


def _fijar_en_hilo(carga_id: int):
    return TestClient(app).post(f"/cargas/{carga_id}/vigente")


def en_paralelo(*peticiones: Callable[[], object]) -> list:
    """Lanza cada peticion en su hilo y las suelta a la vez (una barrera)."""
    barrera = threading.Barrier(len(peticiones))
    respuestas: list = [None] * len(peticiones)
    errores: list[Exception] = []

    def correr(indice: int, peticion: Callable[[], object]) -> None:
        try:
            barrera.wait(timeout=30)
            respuestas[indice] = peticion()
        except Exception as error:
            errores.append(error)

    hilos = [
        threading.Thread(target=correr, args=(i, peticion)) for i, peticion in enumerate(peticiones)
    ]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(timeout=60)
    assert not errores, errores
    return respuestas


# --- Criterio 1: desde el borrador, sin parte queda en «Completa», y con parte, con esa parte ---


@pytest.mark.parametrize(
    ("datos_extra", "parte_esperada"),
    [({}, "Completa"), ({"parte": ALFA}, ALFA)],
    ids=["sin_parte", "con_parte"],
)
def test_confirmar_borrador_guarda_la_parte_o_completa(
    cliente, datos_extra, parte_esperada
) -> None:
    analisis = cliente.post(
        f"/mapeador/{SABANA}/borradores",
        files={
            "archivo": (
                f"{PREFIJO}borrador.xlsx",
                _libro(P(1, 2), analista="ANALISTA BORRADOR"),
            )
        },
    )
    assert analisis.status_code == 201, analisis.text
    borrador = analisis.json()

    respuesta = cliente.post(
        "/cargas/desde-borrador",
        json={
            "borrador_id": borrador["borrador_id"],
            "fecha_corte": FECHA.isoformat(),
            "asignaciones": _asignaciones(borrador),
        }
        | datos_extra,
    )

    assert respuesta.status_code == 202, respuesta.text
    detalle = _version(cliente, respuesta.json()["id"])
    assert (detalle["parte"], detalle["bloqueo"]) == (parte_esperada, None)


# --- Criterio 2: el nombre que se guarda es el de la primera version ---------------------------


def test_nombres_que_solo_difieren_en_forma_guardan_el_de_la_primera(cliente) -> None:
    primera = _subir(cliente, "Pg7 Vencida", P(1))
    segunda = _subir(cliente, "  PG7 VENCIDA ", P(2))
    tercera = _subir(cliente, "pg7 véncida", P(3))

    assert [primera["parte"], segunda["parte"], tercera["parte"]] == ["Pg7 Vencida"] * 3


# --- Regla «el nombre de la primera» (V-12) con dos ortografias puestas a mano en la base ------

CLAVE_EPSILON = "pg7 epsilon"


def _insertar_epsilon(motor, parte: str, version: int) -> int:
    """Una version terminada y sin vigencia, con esa ortografia (la clave se normaliza sola)."""
    with motor.begin() as cx:
        return cx.execute(
            insert(Carga.__table__)
            .values(
                fecha_corte=FECHA,
                version=version,
                vigente=False,
                estado="terminada",
                nombre_archivo=f"{PREFIJO}epsilon.xlsx",
                huella_archivo=f"{PREFIJO}epsilon-{version}".ljust(64, "0"),
                tamano_bytes=1,
                parte=parte,
                parte_clave=normalizar_parte(parte),
            )
            .returning(Carga.__table__.c.id)
        ).scalar_one()


def test_lista_de_partes_muestra_la_ortografia_de_la_version_de_menor_id(cliente) -> None:
    motor = get_engine()
    primera_id = _insertar_epsilon(motor, "pg7 epsilon", 1)
    segunda_id = _insertar_epsilon(motor, "Pg7 Épsilon", 2)
    assert primera_id < segunda_id  # la premisa: la de menor id es la que se guardo primero

    respuesta = cliente.get("/cargas/partes")

    assert respuesta.status_code == 200, respuesta.text
    epsilon = [p for p in respuesta.json() if normalizar_parte(p["parte"]) == CLAVE_EPSILON]
    assert epsilon == [{"parte": "pg7 epsilon", "versiones": 2}]


def test_subida_nueva_con_la_clave_hereda_la_ortografia_de_la_primera(cliente) -> None:
    motor = get_engine()
    _insertar_epsilon(motor, "pg7 epsilon", 1)
    _insertar_epsilon(motor, "Pg7 Épsilon", 2)

    nueva = _subir(cliente, "  PG7 EPSILON ", P(1, 2))

    assert (nueva["estado"], nueva["parte"]) == ("terminada", "pg7 epsilon")


# --- Criterio 4 (base): la lista de partes sale de las versiones reales -----------------------


def test_lista_de_partes_con_versiones_de_cualquier_estado(cliente) -> None:
    assert _partes_de_prueba(cliente) == []

    _subir(cliente, ALFA, P(1))
    _subir(cliente, BETA, P(2))
    _subir(cliente, ALFA, P(3))

    assert _partes_de_prueba(cliente) == [
        {"parte": ALFA, "versiones": 2},
        {"parte": BETA, "versiones": 1},
    ]


# --- Criterio 5 (base): el filtro `parte` con la base -----------------------------------------


def test_filtro_parte_en_la_base_compara_por_la_clave_normalizada(cliente) -> None:
    alfa = _subir(cliente, ALFA, P(1))
    _subir(cliente, BETA, P(2))
    alfa_otra = _subir(cliente, "  PG7  álfa ", P(3))

    respuesta = cliente.get("/cargas", params={"parte": " pg7   ALFA "})

    assert sorted((v["id"], v["parte"]) for v in respuesta.json()) == sorted(
        [(alfa["id"], ALFA), (alfa_otra["id"], ALFA)]
    )


# --- Criterio 7: la primera version de una parte queda vigente sola ---------------------------


def test_la_primera_de_una_parte_queda_vigente_aunque_otra_ya_tenga(cliente) -> None:
    alfa = _subir(cliente, ALFA, P(1, 2))

    beta = _subir(cliente, BETA, P(3))

    assert (beta["estado"], beta["vigente"], beta["bloqueo"]) == ("terminada", True, None)
    assert _vigentes(cliente) == {ALFA: alfa["version"], BETA: beta["version"]}


# --- Criterio 8: una version nueva de una parte con vigente queda sin vigencia (V-4) ----------


def test_una_version_nueva_de_una_parte_con_vigente_queda_sin_vigencia(cliente) -> None:
    alfa_1 = _subir(cliente, ALFA, P(1))
    alfa_2 = _subir(cliente, ALFA, P(2))

    assert (alfa_2["estado"], alfa_2["vigente"]) == ("terminada", False)
    assert _vigentes(cliente) == {ALFA: alfa_1["version"]}


# --- Criterio 9: cambiar la vigente de una parte no toca la de las otras ----------------------


def test_fijar_una_version_de_una_parte_retira_solo_la_vigente_de_esa_parte(cliente) -> None:
    alfa_1 = _subir(cliente, ALFA, P(1))
    beta_1 = _subir(cliente, BETA, P(2))
    alfa_2 = _subir(cliente, ALFA, P(3))

    respuesta = _fijar(cliente, alfa_2["id"])

    assert respuesta.status_code == 200, respuesta.text
    assert _vigentes(cliente) == {ALFA: alfa_2["version"], BETA: beta_1["version"]}
    assert _version(cliente, alfa_1["id"])["vigente"] is False


# --- Criterio 10: eliminar la vigente de una parte pide la confirmacion -----------------------


def test_eliminar_la_vigente_de_una_parte_pide_confirmacion_aunque_otra_tenga(cliente) -> None:
    alfa_1 = _subir(cliente, ALFA, P(1))
    beta_1 = _subir(cliente, BETA, P(2))

    sin_confirmar = _eliminar(cliente, alfa_1["id"], confirmar=False)
    assert sin_confirmar.status_code == 409, sin_confirmar.text
    assert _version(cliente, alfa_1["id"])["vigente"] is True

    confirmada = _eliminar(cliente, alfa_1["id"], confirmar=True)
    assert confirmada.status_code == 204, confirmada.text
    assert _vigentes(cliente) == {BETA: beta_1["version"]}


# --- Criterio 11: tras eliminar, la proxima de esa parte queda vigente sola -------------------


def test_tras_eliminar_la_vigente_de_una_parte_la_siguiente_queda_vigente(cliente) -> None:
    alfa_1 = _subir(cliente, ALFA, P(1))
    beta_1 = _subir(cliente, BETA, P(2))
    assert _eliminar(cliente, alfa_1["id"], confirmar=True).status_code == 204

    alfa_2 = _subir(cliente, ALFA, P(3))

    assert alfa_2["vigente"] is True
    assert _vigentes(cliente) == {ALFA: alfa_2["version"], BETA: beta_1["version"]}


# --- Criterio 12: la base impide dos vigentes de la misma parte y fecha -----------------------


def _insertar_vigente(motor, parte: str, version: int) -> None:
    with motor.begin() as cx:
        cx.execute(
            insert(Carga.__table__).values(
                fecha_corte=FECHA,
                version=version,
                vigente=True,
                estado="terminada",
                nombre_archivo=f"{PREFIJO}indice.xlsx",
                huella_archivo=f"{PREFIJO}{parte}-{version}".ljust(64, "0"),
                tamano_bytes=1,
                parte=parte,
                parte_clave=parte.casefold(),
            )
        )


def test_la_base_impide_dos_vigentes_de_una_parte_y_permite_una_por_parte(cliente) -> None:
    motor = get_engine()
    _insertar_vigente(motor, ALFA, 1)

    with pytest.raises(IntegrityError):
        _insertar_vigente(motor, ALFA, 2)

    _insertar_vigente(motor, BETA, 3)
    assert _vigentes(cliente) == {ALFA: 1, BETA: 3}


# --- Criterio 13: V-13, la version queda bloqueada, sin vigencia y con su aviso ---------------


def test_version_que_comparte_pagares_con_otra_parte_queda_bloqueada(cliente) -> None:
    _subir(cliente, ALFA, P(1, 2, 3))

    beta = _subir(cliente, BETA, P(3, 4))

    assert (beta["estado"], beta["vigente"], beta["bloqueo"]) == (
        "terminada",
        False,
        [{"parte": ALFA, "pagares": 1}],
    )
    assert _vigentes(cliente) == {ALFA: 1}


# --- Criterio 14: una entrada por parte, de la que mas comparte a la que menos -----------------


def test_bloqueo_trae_una_entrada_por_parte_de_mas_a_menos_pagares(cliente) -> None:
    _subir(cliente, ALFA, P(1, 2, 3))
    _subir(cliente, BETA, P(4, 5))

    gamma = _subir(cliente, GAMMA, P(1, 2, 4))  # 2 con ALFA, 1 con BETA

    assert gamma["bloqueo"] == [{"parte": ALFA, "pagares": 2}, {"parte": BETA, "pagares": 1}]


def test_bloqueo_con_empate_ordena_por_nombre_de_parte(cliente) -> None:
    _subir(cliente, ALFA, P(1))
    _subir(cliente, BETA, P(2))

    gamma = _subir(cliente, GAMMA, P(1, 2))  # 1 con ALFA y 1 con BETA

    assert gamma["bloqueo"] == [{"parte": ALFA, "pagares": 1}, {"parte": BETA, "pagares": 1}]


# --- Criterio 15: fijar una version bloqueada responde 409 y no cambia nada ------------------


def test_fijar_una_version_bloqueada_responde_409_y_no_cambia_ninguna_vigente(cliente) -> None:
    _subir(cliente, ALFA, P(1, 2, 3))
    beta = _subir(cliente, BETA, P(3, 4))

    respuesta = _fijar(cliente, beta["id"])

    assert respuesta.status_code == 409, respuesta.text
    cuerpo = respuesta.json()
    assert set(cuerpo) >= {"detail", "codigo", "fecha_corte", "partes"}
    assert cuerpo["codigo"] == "pagare_en_otra_parte"
    assert cuerpo["fecha_corte"] == FECHA.isoformat()
    assert cuerpo["partes"] == [{"parte": ALFA, "pagares": 1}]
    assert _vigentes(cliente) == {ALFA: 1}


# --- Criterio 16: la vigente de la propia parte no cuenta --------------------------------------


def test_la_vigente_de_la_propia_parte_no_bloquea_al_terminar_ni_al_elegir(cliente) -> None:
    alfa_1 = _subir(cliente, ALFA, P(1, 2, 3))
    # Identica a la primera: la confirmacion de V-6 la deja pasar; V-4 la deja sin vigencia.
    alfa_2 = _subir(cliente, ALFA, P(1, 2, 3), confirmar=True)

    assert (alfa_2["estado"], alfa_2["vigente"], alfa_2["bloqueo"]) == ("terminada", False, None)
    respuesta = _fijar(cliente, alfa_2["id"])

    assert respuesta.status_code == 200, respuesta.text
    assert _vigentes(cliente) == {ALFA: alfa_2["version"]}
    assert _version(cliente, alfa_1["id"])["vigente"] is False


# --- Criterio 17: una no vigente de otra parte no bloquea -------------------------------------


def test_comparar_con_una_no_vigente_de_otra_parte_no_bloquea(cliente) -> None:
    beta_1 = _subir(cliente, BETA, P(1, 2))  # vigente de BETA
    beta_2 = _subir(cliente, BETA, P(5, 6))  # V-4: no vigente, con 5 y 6

    alfa = _subir(cliente, ALFA, P(5, 6))  # ALFA no tiene vigente: V-3 sola

    assert (alfa["vigente"], alfa["bloqueo"]) == (True, None)
    assert _version(cliente, beta_2["id"])["vigente"] is False
    assert _vigentes(cliente) == {BETA: beta_1["version"], ALFA: alfa["version"]}


# --- Criterios 18 y 32: el bloqueo es una foto, y la fijacion en vivo lo levanta --------------


def test_bloqueada_que_pasa_a_vigente_queda_con_bloqueo_nulo(cliente) -> None:
    alfa = _subir(cliente, ALFA, P(1, 2, 3))
    beta = _subir(cliente, BETA, P(3, 4))
    assert beta["bloqueo"] == [{"parte": ALFA, "pagares": 1}]

    assert _eliminar(cliente, alfa["id"], confirmar=True).status_code == 204
    assert _version(cliente, beta["id"])["bloqueo"] == [{"parte": ALFA, "pagares": 1}]  # la foto

    respuesta = _fijar(cliente, beta["id"])

    assert respuesta.status_code == 200, respuesta.text
    detalle = _version(cliente, beta["id"])
    assert (detalle["vigente"], detalle["bloqueo"]) == (True, None)


def test_el_409_se_calcula_en_vivo_y_la_version_sin_bloqueo_recibe_el_409(cliente) -> None:
    _subir(cliente, ALFA, P(1, 2))
    _subir(cliente, BETA, P(5, 6))
    alfa_2 = _subir(cliente, ALFA, P(5, 6))  # V-4: sin bloqueo, comparte con BETA

    assert (alfa_2["vigente"], alfa_2["bloqueo"]) == (False, None)
    respuesta = _fijar(cliente, alfa_2["id"])

    assert respuesta.status_code == 409, respuesta.text
    assert respuesta.json()["partes"] == [{"parte": BETA, "pagares": 2}]


# --- Criterio 19: dos fijaciones simultaneas de partes distintas, con pagares compartidos ------


def test_dos_fijaciones_simultaneas_de_partes_distintas_no_dejan_dos_vigentes(cliente) -> None:
    for ronda in range(RONDAS):
        if ronda:
            _limpiar()  # cada ronda empieza con la fecha sin versiones
        alfa_1 = _subir(cliente, ALFA, P(7))
        beta_1 = _subir(cliente, BETA, P(8))
        x = _subir(cliente, ALFA, P(1, 2))  # V-4: no vigente, con 1 y 2
        y = _subir(cliente, BETA, P(1, 2))  # V-4: no vigente, con 1 y 2
        assert _eliminar(cliente, alfa_1["id"], confirmar=True).status_code == 204
        assert _eliminar(cliente, beta_1["id"], confirmar=True).status_code == 204

        respuestas = en_paralelo(partial(_fijar_en_hilo, x["id"]), partial(_fijar_en_hilo, y["id"]))

        assert sorted(r.status_code for r in respuestas) == [200, 409], [r.text for r in respuestas]
        assert len(_vigentes(cliente)) == 1


# --- Criterio 20: Cartera suma las vigentes de la fecha ---------------------------------------


def test_cartera_suma_los_productos_de_todas_las_vigentes_de_la_fecha(cliente) -> None:
    _subir(cliente, ALFA, P(1, 2, 3))
    assert _total_cartera(cliente) == 3

    _subir(cliente, BETA, P(4, 5))

    assert _total_cartera(cliente) == 5
    listado = cliente.get("/cartera", params={"fecha_corte": FECHA.isoformat(), "limite": 50})
    assert len(listado.json()["productos"]) == 5
    metricas = cliente.get("/cartera/metricas", params={"fecha_corte": FECHA.isoformat()})
    assert metricas.json()["cuentas"] == 5


# --- Criterio 21: la lista de valores sigue el cambio de vigente de una parte -----------------


def _valores_de_analista(cliente: TestClient) -> dict:
    respuesta = cliente.get(
        "/cartera/valores",
        params={"fecha_corte": FECHA.isoformat(), "campo": "analista_asignacion"},
    )
    assert respuesta.status_code == 200, respuesta.text
    return {v["valor"]: v["cantidad"] for v in respuesta.json()["valores"]}


def test_la_lista_de_valores_refleja_el_cambio_de_vigente_de_una_parte(cliente) -> None:
    _subir(cliente, ALFA, P(1, 2, 3))
    _subir(cliente, BETA, P(4, 5))
    assert _valores_de_analista(cliente) == {"ANALISTA PG7 ALFA": 3, "ANALISTA PG7 BETA": 2}

    beta_2 = _subir(cliente, BETA, P(6, 7, 8))  # V-4: la vigente de BETA sigue
    assert _valores_de_analista(cliente) == {"ANALISTA PG7 ALFA": 3, "ANALISTA PG7 BETA": 2}

    assert _fijar(cliente, beta_2["id"]).status_code == 200
    assert _valores_de_analista(cliente) == {"ANALISTA PG7 ALFA": 3, "ANALISTA PG7 BETA": 3}


# --- Criterios 22 y 23: entradas y salidas, union contra union --------------------------------


def _movimientos(cliente: TestClient, lista: str) -> dict:
    respuesta = cliente.get(
        "/cartera/movimientos",
        params={"fecha_corte": FECHA.isoformat(), "lista": lista, "limite": 500},
    )
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def test_entradas_y_salidas_comparan_la_union_de_las_partes(cliente) -> None:
    _subir(cliente, ALFA, P(1, 2, 3), fecha=ANTES)
    _subir(cliente, BETA, P(4), fecha=ANTES)
    _subir(cliente, ALFA, P(1, 2), fecha=FECHA)
    _subir(cliente, BETA, P(3, 5), fecha=FECHA)  # el 3 pasa de ALFA a BETA: ni entra ni sale

    entraron = _movimientos(cliente, "entraron")
    salieron = _movimientos(cliente, "salieron")

    assert (entraron["fecha_anterior"], entraron["entraron"], entraron["salieron"]) == (
        ANTES.isoformat(),
        1,
        1,
    )
    assert [f["pagare"] for f in entraron["filas"]] == P(5)
    assert [f["pagare"] for f in salieron["filas"]] == P(4)


def test_la_fecha_anterior_es_la_ultima_con_alguna_vigente_aunque_sea_de_otra_parte(
    cliente,
) -> None:
    _subir(cliente, ALFA, P(9), fecha=ANTES_3)
    _subir(cliente, BETA, P(4), fecha=ANTES_2)  # solo BETA tiene vigente ese dia
    _subir(cliente, ALFA, P(1, 2), fecha=FECHA)
    _subir(cliente, BETA, P(3), fecha=FECHA)

    entraron = _movimientos(cliente, "entraron")

    assert entraron["fecha_anterior"] == ANTES_2.isoformat()
    assert (entraron["entraron"], entraron["salieron"]) == (3, 1)


# --- Criterios 24 y 25: cabeceras por parte ----------------------------------------------------


def _cabeceras(cliente: TestClient, carga_id: int) -> dict:
    respuesta = cliente.get(f"/cargas/{carga_id}/cabeceras")
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def test_cabeceras_comparan_con_la_misma_parte_y_saltan_las_fechas_de_otras(cliente) -> None:
    _subir(cliente, ALFA, P(1), fecha=ANTES_2)
    _subir(cliente, BETA, P(2), fecha=ANTES, extra=CABECERA_EXTRA[BETA])
    _subir(cliente, ALFA, P(3), fecha=FECHA)
    _subir(cliente, BETA, P(4), fecha=FECHA, extra=CABECERA_EXTRA[BETA])
    alfa_2 = _subir(cliente, ALFA, P(5), fecha=FECHA, extra=CABECERA_EXTRA[ALFA])  # V-4

    cabeceras = _cabeceras(cliente, alfa_2["id"])

    assert cabeceras["frente_dia"]["fecha_corte"] == FECHA.isoformat()
    assert cabeceras["frente_dia"]["agregadas"] == [CABECERA_EXTRA[ALFA]]
    assert cabeceras["frente_dia"]["quitadas"] == []
    assert cabeceras["frente_anterior"]["fecha_corte"] == ANTES_2.isoformat()
    assert cabeceras["frente_anterior"]["agregadas"] == [CABECERA_EXTRA[ALFA]]
    assert cabeceras["frente_anterior"]["quitadas"] == []


def test_cabeceras_nulas_cuando_la_parte_no_tiene_con_que_comparar(cliente) -> None:
    _subir(cliente, ALFA, P(1), fecha=ANTES_2)
    alfa_hoy = _subir(cliente, ALFA, P(2), fecha=FECHA)
    assert _cabeceras(cliente, alfa_hoy["id"])["frente_dia"] is None  # es la vigente misma

    # Otras partes con vigente en fechas anteriores; GAMMA no tiene ninguna vigente antes.
    _subir(cliente, BETA, P(3), fecha=ANTES_3)
    gamma_1 = _subir(cliente, GAMMA, P(6), fecha=FECHA)
    gamma_2 = _subir(cliente, GAMMA, P(7), fecha=FECHA)  # V-4
    assert _eliminar(cliente, gamma_1["id"], confirmar=True).status_code == 204

    cabeceras = _cabeceras(cliente, gamma_2["id"])

    assert cabeceras["frente_dia"] is None
    assert cabeceras["frente_anterior"] is None


# --- Criterio 31: la lista de versiones de la fecha trae las dos vigentes con su parte --------


def test_listado_de_la_fecha_trae_las_dos_vigentes_con_su_parte_y_version(cliente) -> None:
    alfa = _subir(cliente, ALFA, P(1, 2))
    beta = _subir(cliente, BETA, P(3))

    vigentes = [v for v in _versiones(cliente) if v["vigente"]]

    assert sorted((v["parte"], v["version"]) for v in vigentes) == sorted(
        [(ALFA, alfa["version"]), (BETA, beta["version"])]
    )
    assert all(v["bloqueo"] is None for v in vigentes)


# --- Criterio 26 (forma tras la migracion): columnas e indice ----------------------------------


def test_la_migracion_deja_las_columnas_nuevas_y_el_indice_por_parte() -> None:
    with get_engine().connect() as cx:
        columnas = {
            fila.column_name: (fila.is_nullable, fila.data_type)
            for fila in cx.execute(
                text(
                    "select column_name, is_nullable, data_type from information_schema.columns "
                    "where table_name = 'carga'"
                )
            )
        }
        indices = (
            cx.execute(
                text(
                    "select indexdef from pg_indexes where indexname = 'uq_carga_vigente_por_fecha'"
                )
            )
            .scalars()
            .all()
        )

    assert columnas["parte"] == ("NO", "text")
    assert columnas["parte_clave"] == ("NO", "text")
    assert columnas["bloqueo_vigencia"] == ("YES", "jsonb")
    assert len(indices) == 1
    assert "(fecha_corte, parte_clave)" in indices[0] and "WHERE vigente" in indices[0]
