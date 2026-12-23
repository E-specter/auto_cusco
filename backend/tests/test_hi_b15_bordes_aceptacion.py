"""T-HI-B15, casos de borde que los criterios 1 a 44 no nombran: producto sin dias, seleccion vacia,
orden de los bloques, marcadores de dos cifras y segmentos con tildes o muy largos.

Todo entra por HTTP con `TestClient` sobre la cartera sintetica y el repositorio en memoria, como
el resto de las pruebas de T-HI-B15. El telefono de prueba es 900000xxx.
"""

import csv
import io

from tests.definiciones_memoria import RepositorioEnMemoria
from tests.hi_b15_comun import CarteraSintetica, aplicacion, guardada, nuevo_servicio, peticion
from tests.test_hi_b15_definiciones_aceptacion import (
    CAMPO_EXCLUIR,
    SEGMENTOS_FINANCIEROS,
    bloque,
    con_fijas,
    definicion,
    speech_app,
    x,
)
from tests.test_hi_b15_generacion_aceptacion import descarga, guardar, previa

RANGOS = tuple(SEGMENTOS_FINANCIEROS)


def _cabeceras(respuesta) -> list[str]:
    return list(csv.DictReader(io.StringIO(respuesta.content.decode("utf-8"))).fieldnames or [])


def test_borde_producto_sin_dias_sale_excluido_y_no_da_error() -> None:
    """Un producto sin `dias_atraso` no cae en ningun rango: sale con `sin_segmento`, sin 500."""
    consulta = CarteraSintetica(dias=(0, None, 8), regiones=("CUSCO",) * 3)
    # Todo rango de la tabla necesita bloque (criterio 9): los seis, con el mismo speech.
    cuerpo = definicion(
        *[bloque(s, con_fijas(x(1, "uno")), speech="Hola [$X1$]") for s in RANGOS],
        segmentacion={},
        plataforma="prueba_speech",
    )
    with speech_app(consulta=consulta) as (client, _, _):
        id_ = guardar(client, cuerpo)
        cargada = previa(client, id_)

    assert [(e["pagare"], e["codigo"]) for e in cargada["exclusiones"]] == [
        ("P000000000000001", "sin_segmento")
    ]
    assert cargada["generados"] == 2


def test_borde_seleccion_vacia_con_varios_archivos_no_lista_ninguno_y_la_descarga_no_existe() -> (
    None
):
    vacia = CarteraSintetica(dias=(), regiones=())
    dos_grupos = definicion(
        bloque("CUSCO", con_fijas(x(1, "uno")), speech="Hola [$X1$]"),
        bloque("PUNO", con_fijas(x(1, "uno")), speech="Adios [$X1$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
        nombre="dos grupos",
    )
    un_grupo = definicion(
        bloque("CUSCO", con_fijas(x(1, "uno")), speech="Hola [$X1$]"),
        bloque("PUNO", con_fijas(x(1, "uno")), speech="Hola [$X1$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
        nombre="un grupo",
    )
    with speech_app(consulta=vacia) as (client, _, _):
        id_varios = guardar(client, dos_grupos)
        id_uno = guardar(client, un_grupo)
        varios = previa(client, id_varios)
        bajada_varios = descarga(client, id_varios, archivo=1)
        bajada_uno = descarga(client, id_uno)

    # Con varios, la respuesta suma `archivos` (corte, seccion 6): sin ninguno con filas, va vacia.
    assert varios.get("archivos") == []
    assert varios["generados"] == 0 and varios["excluidos"] == 0
    assert bajada_varios.status_code == 400
    assert bajada_varios.json()["codigo_contexto"] == "archivo_inexistente"
    # Con un solo archivo, sin productos, la descarga sale vacia, como hoy.
    assert bajada_uno.status_code == 200, bajada_uno.text


def test_borde_numeracion_sigue_el_orden_de_los_bloques_del_pedido() -> None:
    """Los archivos se numeran por el primer bloque de cada grupo, en el orden del pedido."""
    puno = bloque("PUNO", con_fijas(x(1, "uno")), speech="Adios [$X1$]")
    cusco = bloque("CUSCO", con_fijas(x(1, "uno")), speech="Hola [$X1$]")

    with speech_app() as (client, _, _):
        ida = client.post(
            "/definiciones-columnas/validacion",
            json=definicion(puno, cusco, segmentacion=CAMPO_EXCLUIR, plataforma="prueba_speech"),
        ).json()["archivos"]
        vuelta = client.post(
            "/definiciones-columnas/validacion",
            json=definicion(cusco, puno, segmentacion=CAMPO_EXCLUIR, plataforma="prueba_speech"),
        ).json()["archivos"]
        id_ = guardar(
            client,
            definicion(
                puno,
                cusco,
                segmentacion=CAMPO_EXCLUIR,
                plataforma="prueba_speech",
                nombre="orden",
            ),
        )
        guardado = client.get(f"/definiciones-columnas/{id_}").json()
        cargada = previa(client, id_)

    assert ida == [{"numero": 1, "segmentos": ["PUNO"]}, {"numero": 2, "segmentos": ["CUSCO"]}]
    assert vuelta == [{"numero": 1, "segmentos": ["CUSCO"]}, {"numero": 2, "segmentos": ["PUNO"]}]
    assert [b["segmento"] for b in guardado["version"]["contenido"]["bloques"]] == ["PUNO", "CUSCO"]
    assert [(a["numero"], a["segmentos"]) for a in cargada["archivos"]] == [
        (1, ["PUNO"]),
        (2, ["CUSCO"]),
    ]


def test_borde_marcadores_de_dos_cifras_no_se_confunden_con_uno() -> None:
    """Diez columnas y un speech que las nombra todas, en orden: `[$X1$]` no casa dentro de
    `[$X10$]` y la validacion no da problemas. La cabecera trae las diez."""
    columnas = [x(n, f"v{n}") for n in range(1, 11)]
    speech = " ".join(f"[$X{n}$]" for n in range(1, 11))
    cuerpo = definicion(
        bloque("CUSCO", con_fijas(*columnas), speech=speech),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app() as (client, _, _):
        validacion = client.post("/definiciones-columnas/validacion", json=cuerpo).json()
        id_ = guardar(client, cuerpo)
        bajada = descarga(client, id_, formato="csv")

    assert validacion["problemas"] == [], validacion
    assert _cabeceras(bajada) == ["número", "anexo", *[f"X{n}" for n in range(1, 11)]]


def test_borde_segmento_con_tildes_y_largo_da_un_nombre_ascii_de_80() -> None:
    """Un segmento con tilde y otro de 90 caracteres: el nombre de archivo es ASCII, empieza por el
    numero y no pasa de 80 caracteres; el `segmentos` de la carga conserva la clave original."""
    largo = "A" * 90
    consulta = CarteraSintetica(regiones=("Cañete", largo))
    cuerpo = definicion(
        bloque("Cañete", con_fijas(x(1, "uno")), speech="Hola [$X1$]"),
        bloque(largo, con_fijas(x(1, "uno")), speech="Adios [$X1$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
    )
    with speech_app(consulta=consulta) as (client, _, _):
        id_ = guardar(client, cuerpo)
        archivos = previa(client, id_)["archivos"]

    assert [a["segmentos"] for a in archivos] == [["Cañete"], [largo]]
    nombres = [a["nombre_archivo"] for a in archivos]
    assert nombres[0].startswith("1_Canete_"), nombres
    assert nombres[1].startswith("2_AAA"), nombres
    for nombre in nombres:
        assert nombre.isascii(), nombre
        assert len(nombre.rsplit(".", 1)[0]) <= 80, nombre


def test_borde_definicion_guardada_sin_columnas_no_da_500() -> None:
    """Una definicion guardada con `columnas: []` (puesta directo en el repositorio) no da 500 ni
    en la previsualizacion ni en la descarga. Igualdad con 143582b: no verificada aqui."""
    repo = RepositorioEnMemoria()
    vacia = repo.crear("vacia guardada", {"columnas": []})
    with aplicacion(servicio=nuevo_servicio(repositorio=repo)) as (client, _, _):
        vista = client.post(
            "/archivos-carga/previsualizacion",
            json=peticion(definicion_guardada=guardada(vacia.id)),
        )
        bajada = client.post(
            "/archivos-carga",
            json=peticion(definicion_guardada=guardada(vacia.id), formato="csv"),
        )

    assert vista.status_code < 500, vista.text
    assert bajada.status_code < 500, bajada.text


def test_borde_cadena_de_postgres_en_memoria_da_dos_archivos_de_22_y_8() -> None:
    """La misma cadena que la prueba de PostgreSQL, en memoria: el speech va en `speech` (no en la
    columna), los dos archivos salen con 22 y 8 filas, y los speeches no son nulos."""
    consulta = CarteraSintetica(dias=(0,) * 30, regiones=("CUSCO",) * 22 + ("PUNO",) * 8)
    cuerpo = definicion(
        bloque("CUSCO", con_fijas(x(1, "para cusco")), speech="Hola ñandú [$X1$]"),
        bloque("PUNO", con_fijas(x(1, "para puno")), speech="Adiós [$X1$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
        nombre="cadena en memoria",
    )
    with speech_app(consulta=consulta) as (client, _, _):
        id_ = guardar(client, cuerpo)
        cargada = previa(client, id_, cantidad=30)
        leida = client.get(f"/definiciones-columnas/{id_}").json()

    cusco, puno = cargada["archivos"]
    assert (cusco["generados"], puno["generados"]) == (22, 8)
    assert len(cusco["filas"]) == 20 and len(puno["filas"]) == 8
    assert cargada["generados"] + cargada["excluidos"] == 30
    assert all(b["speech"] for b in leida["version"]["contenido"]["bloques"])
