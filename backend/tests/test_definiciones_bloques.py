"""Bloques en la definicion (T-HI-B15): lectura y forma canonica, reglas de plataforma y speech,
agrupacion en archivos, reparto, conteo y la vista previa de un segmento. Pruebas del dev.

La plataforma `con_speech` es sintetica: ningun modulo real declara speech todavia.
"""

import pytest
from fastapi.testclient import TestClient

from app.api.cartera import obtener_servicio_cartera
from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.api.texto_enriquecido import obtener_servicio_texto
from app.core.entities.cartera import PaginaCartera
from app.core.entities.mapeo import TipoSalida
from app.core.entities.plataformas import ColumnaFija, ReglasPlataforma, ReglasSpeech
from app.core.services.contextos_texto import RegistroContextos, contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.mapeo_campos.bloques import archivos_de, columnas_del_speech
from app.core.services.previsualizar_texto import PrevisualizacionTextoService
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.textos_guardados.contextos import (
    ContextoGuardado,
    RegistroContextosGuardados,
    TipoContenido,
    validador_de_texto_plano,
)
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria

FECHA = "2026-09-10"
CARTERA = contexto_cartera(CatalogoCartera())
CLAVES = ("preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120")

CON_SPEECH = ReglasPlataforma(
    clave="con_speech",
    etiqueta="Con speech",
    columnas_fijas=(ColumnaFija(1, "destino", None, TipoSalida.TEXTO, admite_variantes=False),),
    speech=ReglasSpeech("[$X{n}$]", "prueba.speech", maximo_columnas=1),
    admite_bloques=True,
)
SIN_SPEECH = ReglasPlataforma(clave="sin_speech", etiqueta="Sin speech", admite_bloques=True)
CONTEXTOS = RegistroContextosGuardados(
    [
        ContextoGuardado(
            "prueba.speech",
            "Speech de prueba",
            TipoContenido.TEXTO_PLANO,
            validador_de_texto_plano(40),
        )
    ]
)


class Consulta:
    """La cartera: un producto por valor de `dias`, con paginas y registro de lo pedido."""

    def __init__(self, dias, pagina_maxima: int | None = None, **productos) -> None:
        self.catalogo = CatalogoCartera()
        self.dias = list(dias)
        self.productos = productos  # pagare -> campos propios
        self.pagina_maxima = pagina_maxima
        self.pedidos: list[tuple[int, int]] = []

    def consultar(self, fecha_corte, filtros=(), orden=None, limite=100, desplazamiento=0):
        self.pedidos.append((desplazamiento, limite))
        limite = min(limite, self.pagina_maxima or limite)
        filas = tuple(
            {
                "pagare": f"{i:018d}",
                "telefono": f"900000{i:03d}",
                "dias_atraso": d,
                "titular": f"ZZ PRUEBA {i}",
                **self.productos.get(f"p{i}", {}),
            }
            for i, d in list(enumerate(self.dias))[desplazamiento : desplazamiento + limite]
        )
        return PaginaCartera(
            total=len(self.dias), filas=filas, limite=limite, desplazamiento=desplazamiento
        )


def _texto(valor):
    return {"tipo": "texto", "valor": valor}


def _variable(nombre):
    return {"tipo": "variable", "nombre": nombre, "funciones": []}


def _columna(nombre, orden, *nodos, **extra):
    return {"nombre": nombre, "orden": orden, "expresion": {"nodos": list(nodos)}, **extra}


DESTINO = _columna("destino", 0, _variable("telefono"))


def _bloque(segmento=None, speech=None, *extra):
    return {"segmento": segmento, "speech": speech, "columnas": [DESTINO, *extra]}


def _definicion(*bloques, politica="excluir", plataforma=None, criterio=None, nombre="Bloques"):
    """Con `politica=None`, sin segmentacion."""
    dato = {"nombre": nombre, "columnas": [], "bloques": list(bloques)}
    if politica is not None:
        dato["segmentacion"] = {"politica": politica}
        if criterio is not None:
            dato["segmentacion"]["criterio"] = criterio
    if plataforma is not None:
        dato["plataforma"] = plataforma
    return dato


def _por_segmento(speeches=None, *, extra=None, **kw):
    """Un bloque por cada segmento de la tabla."""
    speeches = speeches or {}
    extra = extra or {}
    return _definicion(*(_bloque(c, speeches.get(c), *extra.get(c, ())) for c in CLAVES), **kw)


def _servicio(*plataformas) -> DefinicionesColumnasService:
    return DefinicionesColumnasService(
        RepositorioEnMemoria(),
        CARTERA,
        RegistroPlataformas(plataformas or (CON_SPEECH, SIN_SPEECH)),
        CONTEXTOS,
    )


def _codigos(problemas):
    return [(p.problema.codigo_contexto, p.segmento, p.columna, p.campo) for p in problemas]


def _rechazo(servicio, dato):
    with pytest.raises(DefinicionInvalida) as error:
        servicio.crear(dato)
    return error.value.problemas


# --- Lectura y forma canonica ---------------------------------------------------------------------


def test_un_bloque_global_sin_speech_se_guarda_como_columnas() -> None:
    vista = _servicio().crear(_definicion(_bloque(speech="   "), politica=None))

    contenido = vista.version.contenido
    assert "bloques" not in contenido
    assert [c["nombre"] for c in contenido["columnas"]] == ["destino"]


def test_un_bloque_global_con_speech_se_guarda_como_bloque_y_se_lee_igual() -> None:
    servicio = _servicio()
    dato = _definicion(_bloque(speech="Hola"), politica=None, plataforma="con_speech")

    guardada = servicio.crear(dato)
    contenido = guardada.version.contenido
    duplicada = servicio.crear({**contenido, "nombre": "Copia", "plataforma": "con_speech"})

    assert contenido["columnas"] == []
    assert [(b["segmento"], b["speech"]) for b in contenido["bloques"]] == [(None, "Hola")]
    assert duplicada.version.contenido == contenido


def test_las_columnas_de_un_bloque_salen_por_orden_y_el_problema_dice_la_posicion_pedida() -> None:
    bloque = {
        "segmento": "preventiva",
        "columnas": [
            _columna("b", 1, _variable("no_existe")),
            _columna("a", 0, _texto("x")),
        ],
    }
    dato = _definicion(bloque, *(_bloque(c) for c in CLAVES[1:]))

    [problema] = _rechazo(_servicio(), dato)

    assert (problema.segmento, problema.columna, problema.campo) == ("preventiva", 0, "expresion")


@pytest.mark.parametrize(
    "dato",
    [
        _definicion(politica=None),
        {**_definicion(_bloque(), politica=None), "bloques": "x"},
        {**_definicion(_bloque(), politica=None), "columnas": [DESTINO]},
        _definicion(_bloque(), _bloque(), politica=None),
        _definicion(_bloque("preventiva"), politica=None),
        _definicion(_bloque("1_a_8"), _bloque("1_a_8")),
        _definicion(_bloque("inventado")),
        _definicion(_bloque()),
        _definicion(
            _bloque(), politica="usar_por_defecto", criterio={"tipo": "campo", "campo": "x"}
        ),
    ],
)
def test_las_combinaciones_que_no_valen_se_rechazan_en_bloques(dato) -> None:
    problemas = _rechazo(_servicio(), dato)

    assert "bloques" in {p.campo for p in problemas}
    assert {p.problema.codigo.value for p in problemas} == {"definicion_invalida"}


def test_mas_de_cincuenta_bloques_es_un_limite() -> None:
    dato = _definicion(
        *(_bloque(f"v{i}") for i in range(51)), criterio={"tipo": "campo", "campo": "titular"}
    )

    [problema] = _rechazo(_servicio(), dato)

    assert (problema.problema.codigo.value, problema.campo) == ("limite_excedido", "bloques")


def test_una_columna_de_bloque_no_lleva_variantes_ni_origen() -> None:
    con_ambos = _columna(
        "x", 1, _texto("a"), origen=0, variantes=[{"segmento": "1_a_8", "expresion": {"nodos": []}}]
    )

    problemas = _rechazo(_servicio(), _definicion(_bloque(None, None, con_ambos), politica=None))

    assert [(p.columna, p.campo) for p in problemas] == [(1, "variantes"), (1, "origen")]


def test_bloque_sin_columnas_en_sus_tres_casos() -> None:
    dato = _definicion(
        {"segmento": "preventiva", "columnas": []}, _bloque("1_a_8"), politica="usar_por_defecto"
    )

    problemas = _rechazo(_servicio(), dato)

    assert _codigos(problemas) == [
        ("bloque_sin_columnas", s, None, "columnas")
        for s in ("preventiva", "9_a_30", "31_a_60", "61_a_90", "91_a_120", None)
    ]


def test_el_tope_de_columnas_vale_por_bloque() -> None:
    cien = [_columna(f"c{i}", i, _texto("a")) for i in range(100)]
    bien = _definicion(*({"segmento": c, "columnas": cien} for c in CLAVES))
    mal = _definicion(
        *({"segmento": c, "columnas": cien} for c in CLAVES[:5]),
        {"segmento": CLAVES[5], "columnas": [*cien, _columna("d", 100, _texto("a"))]},
    )

    _servicio().crear(bien)
    [problema] = _rechazo(_servicio(), mal)

    assert (problema.segmento, problema.campo) == ("91_a_120", "columnas")


def test_un_bloque_global_sin_speech_llega_plano_al_revisor_de_la_plataforma() -> None:
    cambios = []
    registro = RegistroPlataformas()
    registro.registrar(
        ReglasPlataforma(clave="vieja", etiqueta="Vieja"), lambda c: cambios.append(c) or []
    )
    servicio = DefinicionesColumnasService(RepositorioEnMemoria(), CARTERA, registro)
    plana = {"nombre": "x", "columnas": [DESTINO], "plataforma": "vieja"}
    id_ = servicio.crear(plana).definicion.id

    servicio.agregar_version(id_, _definicion(_bloque(), politica=None, nombre="x"))

    [cambio] = cambios
    assert cambio.origenes == (None,) and "bloques" not in cambio.nuevo


# --- Plataforma y speech --------------------------------------------------------------------------


def test_una_plataforma_sin_bloques_o_sin_speech_los_rechaza() -> None:
    sin_bloques = ReglasPlataforma(clave="vieja", etiqueta="Vieja")
    servicio = _servicio(sin_bloques, SIN_SPEECH)

    vieja = _rechazo(servicio, _por_segmento(plataforma="vieja"))
    muda = _rechazo(servicio, _por_segmento({"1_a_8": "Hola"}, plataforma="sin_speech"))
    libre = _rechazo(servicio, _por_segmento({"1_a_8": "Hola"}, nombre="Libre"))

    assert _codigos(vieja) == [("plataforma_sin_bloques", None, None, "bloques")]
    assert _codigos(muda) == _codigos(libre) == [("plataforma_sin_speech", "1_a_8", None, "speech")]


def test_una_plataforma_con_speech_pide_bloques_y_un_marcador_con_n() -> None:
    with pytest.raises(ValueError):
        ReglasPlataforma(clave="x", etiqueta="X", speech=ReglasSpeech("[{n}]", "c"))
    with pytest.raises(ValueError):
        ReglasSpeech("[x]", "c")


def test_el_speech_lo_revisan_su_contexto_y_las_columnas_que_nombra() -> None:
    dos = (_columna("m1", 1, _texto("a")), _columna("m2", 2, _texto("b")))
    speeches = {
        "preventiva": "[$X3$] [$X3$] [$X0$]",
        "1_a_8": "[$X2$] [$X1$]",
        "9_a_30": "x" * 41,
        "31_a_60": "[$X1$] [$X2$] [$X1$]",  # repetido no desordena; pasa `maximo_columnas`
    }
    dato = _por_segmento(speeches, extra={c: dos for c in CLAVES}, plataforma="con_speech")

    problemas = _rechazo(_servicio(), dato)

    assert [(p.problema.codigo_contexto, p.segmento, p.campo) for p in problemas] == [
        ("speech_columna_inexistente", "preventiva", "speech"),
        ("speech_columna_inexistente", "preventiva", "speech"),
        ("speech_columnas_desordenadas", "1_a_8", "speech"),
        (None, "9_a_30", "speech"),
    ]
    assert [p.problema.parametros for p in problemas[:2]] == [{"n": 3}, {"n": 0}]
    assert problemas[3].problema.codigo.value == "texto_guardado_invalido"


def test_una_fija_que_no_admite_variantes_no_cambia_entre_bloques() -> None:
    otra = _columna("destino", 0, _variable("titular"))
    etiquetada = _columna("destino", 0, _variable("telefono"), etiqueta="Telefono")
    dato = _definicion(
        {"segmento": CLAVES[0], "columnas": [DESTINO]},
        {"segmento": CLAVES[1], "columnas": [etiquetada]},
        {"segmento": CLAVES[2], "columnas": [otra]},
        *(_bloque(c) for c in CLAVES[3:]),
        plataforma="con_speech",
    )

    [problema] = _rechazo(_servicio(), dato)

    assert _codigos([problema]) == [("plataforma_columna_fija_varia", "9_a_30", 0, "plataforma")]
    assert problema.problema.nombre == "destino"


def test_una_fija_con_variantes_en_el_formato_de_siempre_tambien_varia() -> None:
    columna = _columna(
        "destino",
        0,
        _variable("telefono"),
        variantes=[{"segmento": "1_a_8", "expresion": {"nodos": [_texto("x")]}}],
    )
    dato = {"nombre": "Plana", "columnas": [columna], "segmentacion": {}}

    problemas = _rechazo(_servicio(), {**dato, "plataforma": "con_speech"})

    assert _codigos(problemas) == [("plataforma_columna_fija_varia", None, 0, "plataforma")]


# --- Validar sin guardar --------------------------------------------------------------------------


def test_revisar_no_guarda_y_separa_problemas_de_avisos() -> None:
    servicio = _servicio()
    vacia = _columna("m1", 1, _texto("  "))
    dato = _por_segmento(
        {"preventiva": "[$X1$]", "1_a_8": "[$X1$]"},
        extra={"preventiva": (vacia,), "1_a_8": (vacia,)},
        plataforma="con_speech",
    )
    del dato["nombre"]

    revision = servicio.revisar(dato)

    assert revision.problemas == ()
    assert _codigos(revision.avisos) == [
        ("speech_columna_vacia", "preventiva", 1, "expresion"),
        ("speech_columna_vacia", "1_a_8", 1, "expresion"),
        *(("bloque_sin_speech", c, None, "speech") for c in CLAVES[2:]),
    ]
    assert revision.avisos[0].problema.parametros == {"n": 1}
    assert [a.segmentos for a in revision.archivos] == [CLAVES[:2], CLAVES[2:]]
    assert servicio.listar() == []


def test_revisar_lo_ilegible_no_da_avisos_ni_archivos() -> None:
    revision = _servicio().revisar(_definicion(_bloque("inventado")))

    assert revision.problemas and revision.avisos == () and revision.archivos == ()


# --- Agrupacion -----------------------------------------------------------------------------------


def test_las_columnas_del_speech_van_por_primera_aparicion() -> None:
    assert columnas_del_speech("[$X{n}$]", "a [$X2$] [$X1$] [$X2$] [$Y3$]") == (2, 1)


def _archivos(servicio, dato):
    return [a.segmentos for a in servicio.revisar(dato).archivos]


def _dos(a, b):
    return _definicion(
        {"segmento": "preventiva", **a},
        {"segmento": "1_a_8", **b},
        criterio={"tipo": "campo", "campo": "titular"},
    )


@pytest.mark.parametrize(
    "cambio",
    [
        {"speech": "Hola "},
        {"columnas": [_columna("b", 0, _texto("1"))]},
        {"columnas": [_columna("a", 0, _texto("1"), tipo="numero")]},
        {"columnas": [_columna("a", 0, _texto("1"), celda_texto=True)]},
    ],
)
def test_separan_el_speech_y_la_estructura(cambio) -> None:
    base = {"speech": "Hola", "columnas": [_columna("a", 0, _texto("1"))]}

    archivos = _archivos(_servicio(), _dos(base, {**base, **cambio}))

    assert archivos == [("preventiva",), ("1_a_8",)]


def test_no_separan_el_contenido_el_orden_numerico_ni_el_formato_que_no_se_aplica() -> None:
    uno = {"columnas": [_columna("a", 0, _texto("1"))]}
    otro = {
        "columnas": [
            _columna(
                "a",
                7,
                _texto("2"),
                etiqueta="e",
                valor_por_defecto="d",
                formato_fecha="dd/mm/aaaa",
                formato_financiero={"decimales": 4},
            )
        ]
    }

    assert _archivos(_servicio(), _dos(uno, otro)) == [("preventiva", "1_a_8")]


def test_el_formato_de_siempre_es_un_solo_archivo() -> None:
    servicio = _servicio()
    id_ = servicio.crear(_definicion(_bloque(), politica=None)).definicion.id

    archivos = archivos_de(servicio.cargar(id_).definicion)

    assert [(a.numero, a.segmentos) for a in archivos] == [(1, (None,))]


# --- Cargas ---------------------------------------------------------------------------------------


@pytest.fixture
def api():
    plataformas = (CON_SPEECH, ReglasPlataforma(clave="vieja", etiqueta="Vieja"))
    servicio = _servicio(*plataformas)
    estado = {"consulta": Consulta([])}
    app.dependency_overrides[obtener_servicio_definiciones] = lambda: servicio
    app.dependency_overrides[obtener_servicio_cartera] = lambda: estado["consulta"]
    app.dependency_overrides[obtener_registro_plataformas] = lambda: RegistroPlataformas(
        plataformas
    )
    app.dependency_overrides[obtener_servicio_texto] = lambda: PrevisualizacionTextoService(
        RegistroContextos([CARTERA]), estado["consulta"]
    )
    try:
        yield TestClient(app), servicio, estado
    finally:
        app.dependency_overrides.clear()


def _pedido(id_, **extra):
    return {
        "fecha_corte": FECHA,
        "fecha_envio": FECHA,
        "definicion_guardada": {"id": id_},
        "cantidad": 1000,
        "formato": "csv",
        **extra,
    }


def _dos_archivos(servicio, *, politica="excluir"):
    """`preventiva` lleva la columna `m`; los demas, solo el destino."""
    bloques = [_bloque("preventiva", "[$X1$]", _columna("m", 1, _variable("titular")))]
    bloques[0]["columnas"].append(_columna("sobra", 2, _texto("no sale")))
    bloques += [_bloque(c, "Hola") for c in CLAVES[1:]]
    if politica == "usar_por_defecto":
        bloques.append(_bloque(None, "Hola"))
    dato = _definicion(*bloques, plataforma="con_speech", politica=politica)
    return servicio.crear(dato).definicion.id


def test_la_previsualizacion_cuenta_toda_la_seleccion_y_evalua_la_muestra(api) -> None:
    client, servicio, estado = api
    id_ = _dos_archivos(servicio)
    estado["consulta"] = Consulta([5] * 25 + [0, 0, 500])

    r = client.post("/archivos-carga/previsualizacion", json=_pedido(id_, archivo=99)).json()

    assert (r["cabeceras"], r["filas"]) == ([], [])
    assert (r["generados"], r["excluidos"], r["disponibles"], r["completa"]) == (27, 1, 28, True)
    primero, segundo = r["archivos"]
    assert (primero["numero"], primero["segmentos"], primero["generados"]) == (1, ["preventiva"], 2)
    assert primero["cabeceras"] == ["destino", "m"]
    assert [f["destino"] for f in primero["filas"]] == ["900000025", "900000026"]
    assert (segundo["generados"], len(segundo["filas"])) == (25, 20)
    assert segundo["segmentos"] == list(CLAVES[1:])
    assert segundo["nombre_archivo"] == "2_1_a_8_9_a_30_31_a_60_61_a_90_91_a_120_Bloques.csv"
    assert servicio.obtener(id_).version.usada is False


def test_cada_archivo_se_descarga_por_separado_con_el_comun_en_su_grupo(api) -> None:
    client, servicio, estado = api
    id_ = _dos_archivos(servicio, politica="usar_por_defecto")
    estado["consulta"] = Consulta([5, 0, 500])

    primero = client.post("/archivos-carga", json=_pedido(id_, archivo=1))
    segundo = client.post("/archivos-carga", json=_pedido(id_, archivo=2))

    assert primero.content.decode("utf-8-sig").split() == [
        "destino,m",
        "900000001,ZZ",
        "PRUEBA",
        "1",
    ]
    assert segundo.content.decode("utf-8-sig").split() == ["destino", "900000000", "900000002"]
    assert segundo.headers["x-carga-generados"] == "2"
    assert segundo.headers["x-carga-disponibles"] == "3"
    assert (
        "2_1_a_8_9_a_30_31_a_60_61_a_90_91_a_120_sin_segmento_Bloques.csv"
        in (segundo.headers["content-disposition"])
    )
    assert servicio.obtener(id_).version.usada is True


@pytest.mark.parametrize(
    ("extra", "codigo"),
    [
        ({}, "archivo_no_elegido"),
        ({"archivo": 0}, "archivo_inexistente"),
        ({"archivo": 3}, "archivo_inexistente"),
        ({"archivo": 1}, "archivo_inexistente"),  # existe, pero sin productos
    ],
)
def test_nunca_se_elige_un_archivo_en_silencio(api, extra, codigo) -> None:
    client, servicio, estado = api
    id_ = _dos_archivos(servicio)
    estado["consulta"] = Consulta([5])

    r = client.post("/archivos-carga", json=_pedido(id_, **extra))

    assert r.status_code == 400
    assert (r.json()["codigo"], r.json()["codigo_contexto"], r.json()["archivos"]) == (
        "definicion_invalida",
        codigo,
        2,
    )
    assert servicio.obtener(id_).version.usada is False


def test_con_varios_archivos_y_ninguno_con_filas_la_lista_viaja_vacia(api) -> None:
    client, servicio, _ = api
    id_ = _dos_archivos(servicio)

    r = client.post("/archivos-carga/previsualizacion", json=_pedido(id_)).json()

    assert (r["archivos"], r["generados"], r["filas"]) == ([], 0, [])


def test_con_un_solo_archivo_todo_es_como_hoy_y_un_archivo_de_mas_se_rechaza(api) -> None:
    client, servicio, estado = api
    id_ = servicio.crear(_por_segmento()).definicion.id
    estado["consulta"] = Consulta([5] * 30)

    previa = client.post("/archivos-carga/previsualizacion", json=_pedido(id_, archivo=7)).json()
    leidos = len(estado["consulta"].pedidos)
    mal = client.post("/archivos-carga", json=_pedido(id_, archivo=2))
    bien = client.post("/archivos-carga", json=_pedido(id_))

    assert "archivos" not in previa
    assert (previa["generados"], len(previa["filas"]), previa["cabeceras"]) == (20, 20, ["destino"])
    assert (leidos, estado["consulta"].pedidos[0]) == (1, (0, 20))
    assert mal.json()["codigo_contexto"] == "archivo_inexistente" and mal.json()["archivos"] == 1
    assert bien.headers["x-carga-generados"] == "30"
    assert 'filename="Bloques.csv"' in bien.headers["content-disposition"]


# --- API de definiciones --------------------------------------------------------------------------


def test_la_api_guarda_bloques_y_los_devuelve_solo_si_los_hay(api) -> None:
    client, _, _ = api

    con = client.post("/definiciones-columnas", json=_por_segmento())
    sin = client.post(
        "/definiciones-columnas", json=_definicion(_bloque(), politica=None, nombre="Sin")
    )

    assert con.status_code == sin.status_code == 201
    contenido = con.json()["version"]["contenido"]
    assert contenido["columnas"] == [] and len(contenido["bloques"]) == 6
    assert contenido["bloques"][0]["speech"] is None
    assert "bloques" not in sin.json()["version"]["contenido"]


def test_la_api_valida_sin_guardar(api) -> None:
    client, servicio, _ = api

    r = client.post("/definiciones-columnas/validacion", json=_por_segmento(plataforma="vieja"))

    assert r.status_code == 200
    assert [p["codigo_contexto"] for p in r.json()["problemas"]] == ["plataforma_sin_bloques"]
    assert r.json()["avisos"] == []
    assert r.json()["archivos"] == [{"numero": 1, "segmentos": list(CLAVES)}]
    assert servicio.listar() == []


def test_las_plataformas_publican_lo_nuevo_solo_si_no_es_el_defecto(api) -> None:
    client, _, _ = api

    con, vieja = client.get("/definiciones-columnas/plataformas").json()

    assert con["speech"] == {
        "marcador": "[$X{n}$]",
        "contexto": "prueba.speech",
        "maximo_columnas": 1,
    }
    assert con["admite_bloques"] is True
    assert con["columnas_fijas"][0]["admite_variantes"] is False
    assert not {"speech", "admite_bloques"} & set(vieja)


# --- Vista previa del texto -----------------------------------------------------------------------


def _previa(client, definicion, muestra):
    cuerpo = {"contexto": "cartera", "definicion": definicion, "muestra": muestra}
    return client.post("/texto-enriquecido/previsualizacion", json=cuerpo)


def test_cada_fila_de_ejemplo_usa_el_bloque_de_su_segmento(api) -> None:
    client, _, _ = api
    dato = _por_segmento(extra={"1_a_8": (_columna("m", 1, _texto("solo aqui")),)})

    filas = _previa(client, dato, {}).json()["filas"]
    uno = _previa(client, dato, {"segmento": "1_a_8"}).json()["filas"]
    comun = _previa(client, dato, {"segmento": None}).json()["filas"]

    assert [len(f["columnas"]) for f in filas] == [1, 2, 1, 1, 1, 1]
    assert [f["segmento"] for f in uno] == ["1_a_8"] and comun == []


def test_por_campo_hay_un_ejemplo_por_bloque_y_los_problemas_dicen_el_segmento(api) -> None:
    client, _, _ = api
    criterio = {"tipo": "campo", "campo": "titular"}
    dato = _definicion(_bloque("A"), _bloque("B"), criterio=criterio)
    mal = _definicion(
        _bloque("A", None, _columna("m", 1, _variable("no_existe"))), criterio=criterio
    )

    filas = _previa(client, dato, {}).json()["filas"]
    [problema] = _previa(client, mal, {}).json()["problemas"]

    assert [f["segmento"] for f in filas] == ["A", "B"]
    assert (problema["segmento"], problema["columna"], problema["campo"]) == ("A", 1, "expresion")


def test_los_primeros_de_un_segmento_se_buscan_en_toda_la_seleccion(api) -> None:
    client, _, estado = api
    estado["consulta"] = Consulta([5] * 12 + [0, 0, 0] + [5] * 12, pagina_maxima=10)
    muestra = {
        "tipo": "primeros_de_seleccion",
        "fecha_corte": FECHA,
        "fecha_envio": FECHA,
        "segmento": "preventiva",
        "cantidad": 2,
    }

    r = _previa(client, _por_segmento(), muestra).json()

    assert [f["pagare"][-2:] for f in r["filas"]] == ["12", "13"]
    assert r["disponibles"] == 27
    assert [d for d, _ in estado["consulta"].pedidos] == [0, 10]


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"expresion": {"nodos": []}},
        {"definicion": {"columnas": [DESTINO]}},
    ],
)
def test_pedir_un_segmento_sin_bloques_es_un_422(api, cuerpo) -> None:
    client, _, _ = api

    r = client.post(
        "/texto-enriquecido/previsualizacion",
        json={"contexto": "cartera", "muestra": {"segmento": None}, **cuerpo},
    )

    assert r.status_code == 422
