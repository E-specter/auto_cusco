"""Criterios 1 a 9 de T-WM-F11: los seis rangos del Segmento Financiero en WhatsMKT, sin base.

Lo que se prueba es lo que promete la interfaz publica: la forma de `GET` y
`PUT /whatsmkt/segmentos` y sus 422 de validacion, la asignacion de un producto por sus dias
ajustados, la exclusion
`sin_dias_atraso`, el lote de seis campanas (previsualizacion y creacion), el nombre con la etiqueta
en espanol, la forma de las campanas de antes y los codigos que ya no existen. Servicios reales
sobre dobles en memoria, como el resto de `test_api_whatsmkt*`. Telefonos sinteticos 900000xxx.
"""

import json
from dataclasses import replace
from datetime import UTC, date, datetime, time
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.whatsmkt import obtener_servicio_whatsmkt
from app.api.whatsmkt_campanas import (
    obtener_repositorio_campanas_whatsmkt,
    obtener_servicio_consulta_whatsmkt,
    obtener_servicio_creacion_whatsmkt,
    obtener_servicio_previa_whatsmkt,
)
from app.core.entities.segmentacion import TABLA_RANGOS_POR_DEFECTO
from app.core.entities.whatsmkt import (
    CodigoWhatsmkt,
    ConfiguracionWhatsmkt,
    ExclusionContacto,
    ModoCampana,
    TipoEnvio,
)
from app.core.entities.whatsmkt_campana import (
    CampanaNueva,
    FilaNueva,
    HorarioElegido,
    LoteNuevo,
    SegmentoDeCampana,
)
from app.core.services.generacion_cargas.servicio import GeneracionCargasService
from app.core.services.plataformas.whatsmkt.administracion import ConfiguracionWhatsmktService
from app.core.services.plataformas.whatsmkt.archivo_contactos import (
    ArchivoContactosService,
    SeleccionCampana,
)
from app.core.services.plataformas.whatsmkt.consulta import ConsultaCampanasWhatsmktService
from app.core.services.plataformas.whatsmkt.previa import (
    MensajePedido,
    PeticionPrevia,
    PrevisualizacionWhatsmktService,
)
from app.core.services.plataformas.whatsmkt.programacion import ProgramacionWhatsmktService
from app.core.services.plataformas.whatsmkt.segmentos import segmento_de
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.main import app
from tests.ayudas.calendario_falso import calendario_de_prueba
from tests.ayudas.campanas_whatsmkt_falsas import Entorno
from tests.ayudas.previa_whatsmkt_falsos import (
    DEFINICION_ID,
    MENSAJES_POR_SEGMENTO,
    DefinicionesGuardadasFalsas,
    SupervisionFalsa,
    TextosFalsos,
    pedidos_por_segmento,
    servicio_de_previa,
    textos_por_segmento,
)
from tests.test_whatsmkt_contacto_servicios_aceptacion import RepositorioContactoEnMemoria
from tests.test_whatsmkt_contactos import CORTE, RepositorioCartera, definicion, producto

BACKEND = Path(__file__).resolve().parents[1]
RAIZ = BACKEND.parent
MOMENTO = datetime(2026, 11, 2, 12, 0, tzinfo=UTC)

# Las seis claves de RF-WM-20 (T-WM-F11), en el orden de los rangos.
CLAVES = ("preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120")
# Lo que la API responde por rango: la etiqueta en espanol y los limites de la tabla.
ESPERADOS = [
    {"clave": "preventiva", "etiqueta": "Preventiva", "desde": None, "hasta": 0},
    {"clave": "1_a_8", "etiqueta": "1 a 8 días", "desde": 1, "hasta": 8},
    {"clave": "9_a_30", "etiqueta": "9 a 30 días", "desde": 9, "hasta": 30},
    {"clave": "31_a_60", "etiqueta": "31 a 60 días", "desde": 31, "hasta": 60},
    {"clave": "61_a_90", "etiqueta": "61 a 90 días", "desde": 61, "hasta": 90},
    {"clave": "91_a_120", "etiqueta": "91 a 120 días", "desde": 91, "hasta": 120},
]
RUTA_SEGMENTOS = "/whatsmkt/segmentos"
RUTA_CAMPANAS = "/whatsmkt/campanas"
HOLA = "Hola [$MACRO1$], tu pagare es [$MACRO2$]. INFO por [whatsapp]"
ENLACE = "https://wa.me/+51900000123"
GLOBAL, POR_SEGMENTO = ModoCampana.GLOBAL, ModoCampana.POR_SEGMENTO
MENSAJE = MensajePedido(10)


# --- Dobles de la configuracion (los mismos puertos que usa `test_api_whatsmkt.py`) -------------


class RepositorioSegmentosFalso:
    """Los seis rangos con su mensaje (`texto_guardado_id`), y la configuracion."""

    def __init__(self) -> None:
        self.configuracion = ConfiguracionWhatsmkt(actualizado_en=MOMENTO)
        self.textos = dict.fromkeys(CLAVES)
        self.escrituras = 0

    def obtener_configuracion(self):
        return self.configuracion

    def guardar_configuracion(self, configuracion):
        self.escrituras += 1
        self.configuracion = replace(configuracion, actualizado_en=MOMENTO)
        return self.configuracion

    def listar_segmentos(self):
        return [SimpleNamespace(clave=c, texto_guardado_id=t) for c, t in self.textos.items()]

    def reemplazar_segmentos(self, segmentos):
        self.escrituras += 1
        self.textos = {s.clave: s.texto_guardado_id for s in segmentos}
        return self.listar_segmentos()


class DefinicionesFalsas:
    def __init__(self) -> None:
        self.plataformas = {7: "whatsmkt", 8: None, 9: "mowa_mes"}

    def obtener(self, definicion_id):
        if definicion_id not in self.plataformas:
            return None
        return SimpleNamespace(
            nombre=f"Definicion {definicion_id}", plataforma=self.plataformas[definicion_id]
        )


class TextosDeConfiguracion:
    """El 10 es un mensaje de WhatsMKT; el 11, de otro contexto; el 12, de WhatsMKT tambien."""

    def __init__(self) -> None:
        self.contextos = {10: "whatsmkt.mensaje", 11: "otro.contexto", 12: "whatsmkt.mensaje"}

    def obtener(self, texto_id):
        if texto_id not in self.contextos:
            return None
        return SimpleNamespace(id=texto_id, contexto=self.contextos[texto_id])


@pytest.fixture
def segmentos():
    repositorio = RepositorioSegmentosFalso()
    app.dependency_overrides[obtener_servicio_whatsmkt] = lambda: ConfiguracionWhatsmktService(
        repositorio, DefinicionesFalsas(), TextosDeConfiguracion()
    )
    try:
        yield TestClient(app), repositorio
    finally:
        app.dependency_overrides.clear()


def _sin_codigo(respuesta) -> None:
    """Un 422 de validacion de FastAPI: `detail` es una lista y no lleva `codigo` de negocio."""
    assert respuesta.status_code == 422
    assert isinstance(respuesta.json()["detail"], list)
    assert "codigo" not in respuesta.json()


# --- Criterio 1: GET /whatsmkt/segmentos ----------------------------------------------------------


def test_el_get_devuelve_los_seis_rangos_en_orden_con_sus_datos(segmentos) -> None:
    client, _ = segmentos

    respuesta = client.get(RUTA_SEGMENTOS)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert [s["clave"] for s in cuerpo] == list(CLAVES)
    assert all(
        set(s) == {"clave", "etiqueta", "desde", "hasta", "texto_guardado_id"} for s in cuerpo
    )
    assert [{k: v for k, v in s.items() if k != "texto_guardado_id"} for s in cuerpo] == ESPERADOS


def test_los_limites_del_get_son_los_de_la_tabla_de_rangos(segmentos) -> None:
    client, _ = segmentos

    limites = [(s["clave"], s["desde"], s["hasta"]) for s in client.get(RUTA_SEGMENTOS).json()]

    assert limites == [(r.clave, r.desde, r.hasta) for r in TABLA_RANGOS_POR_DEFECTO]


def test_el_get_no_trae_orden(segmentos) -> None:
    client, _ = segmentos

    assert all("orden" not in s for s in client.get(RUTA_SEGMENTOS).json())


# --- Criterio 2: PUT cambia solo el rango que viene -----------------------------------------------


def test_un_put_de_un_rango_cambia_solo_ese_mensaje_y_responde_los_seis(segmentos) -> None:
    client, repositorio = segmentos

    respuesta = client.put(RUTA_SEGMENTOS, json=[{"clave": "31_a_60", "texto_guardado_id": 10}])

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert [s["clave"] for s in cuerpo] == list(CLAVES)
    assert [(s["clave"], s["texto_guardado_id"]) for s in cuerpo if s["texto_guardado_id"]] == [
        ("31_a_60", 10)
    ]
    assert [{k: v for k, v in s.items() if k != "texto_guardado_id"} for s in cuerpo] == ESPERADOS


def test_null_quita_el_mensaje_de_un_rango_y_los_demas_se_conservan(segmentos) -> None:
    client, _ = segmentos
    client.put(
        RUTA_SEGMENTOS,
        json=[
            {"clave": "31_a_60", "texto_guardado_id": 10},
            {"clave": "9_a_30", "texto_guardado_id": 10},
        ],
    )

    respuesta = client.put(RUTA_SEGMENTOS, json=[{"clave": "31_a_60", "texto_guardado_id": None}])

    assert respuesta.status_code == 200
    por_clave = {s["clave"]: s["texto_guardado_id"] for s in respuesta.json()}
    assert por_clave["31_a_60"] is None
    assert por_clave["9_a_30"] == 10


# --- Criterio 3: 422 de validacion, sin cambiar nada ----------------------------------------------


@pytest.mark.parametrize(
    "cuerpo",
    [
        [{"clave": "tramo_2", "texto_guardado_id": 10}],  # clave vieja
        [{"clave": "inventada", "texto_guardado_id": 10}],  # desconocida
        [
            {"clave": "9_a_30", "texto_guardado_id": 10},
            {"clave": "9_a_30", "texto_guardado_id": None},
        ],  # repetida
        [],  # lista vacia
        [{"clave": "31_a_60", "texto_guardado_id": 11}],  # texto de otro contexto
        [{"clave": "31_a_60", "texto_guardado_id": 99}],  # texto inexistente
    ],
)
def test_un_put_invalido_responde_422_de_validacion_y_no_cambia_nada(segmentos, cuerpo) -> None:
    client, repositorio = segmentos
    antes = dict(repositorio.textos)

    respuesta = client.put(RUTA_SEGMENTOS, json=cuerpo)

    _sin_codigo(respuesta)
    assert repositorio.textos == antes
    assert repositorio.escrituras == 0


def test_una_entrada_con_etiqueta_desde_o_hasta_no_cambia_ningun_limite(segmentos) -> None:
    client, _ = segmentos

    respuesta = client.put(
        RUTA_SEGMENTOS,
        json=[
            {"clave": "9_a_30", "texto_guardado_id": 10, "etiqueta": "Otra", "desde": 5, "hasta": 6}
        ],
    )

    assert respuesta.status_code == 200
    limites = [
        {k: s[k] for k in ("clave", "etiqueta", "desde", "hasta")}
        for s in client.get(RUTA_SEGMENTOS).json()
    ]
    assert limites == ESPERADOS


# --- Criterio 4: asignacion por dias ajustados --------------------------------------------------


@pytest.mark.parametrize(
    ("dias", "clave"),
    [
        (0, "preventiva"),
        (1, "1_a_8"),
        (8, "1_a_8"),
        (9, "9_a_30"),
        (30, "9_a_30"),
        (31, "31_a_60"),
        (60, "31_a_60"),
        (61, "61_a_90"),
        (90, "61_a_90"),
        (91, "91_a_120"),
        (120, "91_a_120"),
    ],
)
def test_un_producto_cae_en_su_rango_por_sus_dias_ajustados(dias, clave) -> None:
    rango = segmento_de(dias, TABLA_RANGOS_POR_DEFECTO)

    assert rango is not None
    assert rango.clave == clave


# --- Criterio 5: sin dias o mas de 120, se excluye solo en modo por segmento -------------------

ENVIO_UN_DIA_DESPUES = date(2026, 11, 3)  # 120 dias de atraso son 121 ajustados a esta fecha


def _previa(productos, modo=GLOBAL, *, fecha_envio=CORTE):
    peticion = PeticionPrevia(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=fecha_envio, cantidad=1000),
        DEFINICION_ID,
        None,
        modo,
        mensaje=MENSAJE,
        mensajes_por_segmento=pedidos_por_segmento(),
    )
    textos = TextosFalsos()
    textos.agregar(10, "Hola")  # sin macros ni [whatsapp]: ningun problema del mensaje
    textos_por_segmento(textos, "Hola")  # un texto por rango: no se unen (T-WM-F13)
    servicio = servicio_de_previa(productos, definicion(), textos=textos)
    return servicio.previsualizar(peticion)


def test_sin_dias_o_con_mas_de_120_se_excluye_con_sin_dias_atraso_en_modo_por_segmento() -> None:
    resultado = _previa(
        [producto(1, None), producto(2, 120)], POR_SEGMENTO, fecha_envio=ENVIO_UN_DIA_DESPUES
    )

    assert resultado.campanas == ()
    assert [e.codigo for e in resultado.exclusiones_sin_campana] == [
        CodigoWhatsmkt.SIN_DIAS_ATRASO,
        CodigoWhatsmkt.SIN_DIAS_ATRASO,
    ]


def test_en_modo_global_sin_dias_o_mas_de_120_entran_en_la_unica_campana() -> None:
    resultado = _previa(
        [producto(1, None), producto(2, 120)], GLOBAL, fecha_envio=ENVIO_UN_DIA_DESPUES
    )

    [campana] = resultado.campanas
    assert campana.archivo.productos == 2
    assert resultado.exclusiones_sin_campana == ()


# --- Criterio 6: un lote por segmento de seis campanas, en orden --------------------------------

# Con la fecha de envio un dia despues del corte, cada producto cae en su rango: los dias de atraso
# son los ajustados menos uno (0, 1, 9, 31, 61 y 91 ajustados).
PRODUCTOS_EN_LOS_SEIS = [producto(i, d) for i, d in enumerate([-1, 0, 8, 30, 60, 90], 1)]


def test_un_lote_con_productos_en_los_seis_rangos_arma_seis_campanas_en_orden() -> None:
    resultado = _previa(PRODUCTOS_EN_LOS_SEIS, POR_SEGMENTO, fecha_envio=ENVIO_UN_DIA_DESPUES)

    assert [c.segmento.clave for c in resultado.campanas] == list(CLAVES)
    assert all(c.archivo.productos == 1 for c in resultado.campanas)


def test_un_rango_sin_productos_no_genera_campana() -> None:
    sin_61_a_90 = [p for p in PRODUCTOS_EN_LOS_SEIS if p["dias_atraso"] != 60]

    resultado = _previa(sin_61_a_90, POR_SEGMENTO, fecha_envio=ENVIO_UN_DIA_DESPUES)

    assert [c.segmento.clave for c in resultado.campanas] == [c for c in CLAVES if c != "61_a_90"]


@pytest.fixture
def lote():
    e = Entorno([])
    e.textos.agregar(10, HOLA, nombre="Cobranza")
    textos_por_segmento(e.textos, HOLA, nombre="Cobranza")  # un texto por rango
    e.contacto = RepositorioContactoEnMemoria("900000123")  # el compartido (T-WM-B17)
    app.dependency_overrides[obtener_servicio_creacion_whatsmkt] = e.servicio
    app.dependency_overrides[obtener_repositorio_campanas_whatsmkt] = lambda: e.campanas
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = lambda: _previa_de(e)
    app.dependency_overrides[obtener_servicio_consulta_whatsmkt] = lambda: (
        ConsultaCampanasWhatsmktService(e.campanas)
    )
    try:
        yield TestClient(app), e
    finally:
        app.dependency_overrides.clear()


def _previa_de(e: Entorno) -> PrevisualizacionWhatsmktService:
    """La previsualizacion que arma `Entorno.servicio`, con los mismos dobles."""
    generacion = GeneracionCargasService(ConsultaCarteraService(RepositorioCartera(e.productos)))
    return PrevisualizacionWhatsmktService(
        ArchivoContactosService(generacion),
        e.whatsmkt,
        e.contacto,
        DefinicionesGuardadasFalsas(definicion(), "whatsmkt"),
        SupervisionFalsa(e.supervisores),
        e.textos,
        ProgramacionWhatsmktService(calendario_de_prueba()),
    )


def cuerpo_lote(**cambios) -> dict:
    base = {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-03",
        "cantidad": 1000,
        "filtros": ["dias_atraso:mayor_igual:0"],
        "orden": "-dias_atraso",
        "definicion": {"id": DEFINICION_ID},
        "modo": "por_segmento",
        "mensaje": None,
        "mensajes": MENSAJES_POR_SEGMENTO,
        "horarios": ["horario_1"],
    }
    return {**base, **cambios}


ETIQUETAS = [
    "Preventiva",
    "1 a 8 días",
    "9 a 30 días",
    "31 a 60 días",
    "61 a 90 días",
    "91 a 120 días",
]


def test_la_previsualizacion_del_lote_trae_los_seis_rangos_con_sus_limites(lote) -> None:
    client, e = lote
    e.productos = PRODUCTOS_EN_LOS_SEIS

    respuesta = client.post(f"{RUTA_CAMPANAS}/previsualizacion", json=cuerpo_lote())

    assert respuesta.status_code == 200
    campanas = respuesta.json()["campanas"]
    assert [c["segmento"] for c in campanas] == list(CLAVES)
    assert [(c["segmento_desde"], c["segmento_hasta"]) for c in campanas] == [
        (None, 0),
        (1, 8),
        (9, 30),
        (31, 60),
        (61, 90),
        (91, 120),
    ]
    assert [c["etiqueta_segmento"] for c in campanas] == ETIQUETAS


def test_crear_el_lote_de_seis_responde_seis_campanas_con_su_mensaje_y_su_nombre(lote) -> None:
    client, e = lote
    e.productos = PRODUCTOS_EN_LOS_SEIS

    respuesta = client.post(RUTA_CAMPANAS, json=cuerpo_lote())

    assert respuesta.status_code == 201
    campanas = respuesta.json()
    assert [c["segmento"] for c in campanas] == list(CLAVES)
    assert [c["nombre"] for c in campanas] == [
        f"CUZCO_Vencida ({etiqueta}) whatsapp 2026.11.02" for etiqueta in ETIQUETAS
    ]
    assert [(c["segmento_desde"], c["segmento_hasta"]) for c in campanas][1:] == [
        (1, 8),
        (9, 30),
        (31, 60),
        (61, 90),
        (91, 120),
    ]
    mensajes = [c["ficha"]["mensaje"] for c in campanas]
    # Cada rango con su texto (el de `textos_por_segmento`): seis campanas, seis mensajes.
    assert mensajes == [HOLA.replace("[whatsapp]", ENLACE) + " " * i for i in range(6)]


def test_un_rango_sin_productos_no_crea_campana_en_la_creacion(lote) -> None:
    client, e = lote
    e.productos = [p for p in PRODUCTOS_EN_LOS_SEIS if p["dias_atraso"] != 60]

    respuesta = client.post(RUTA_CAMPANAS, json=cuerpo_lote())

    assert respuesta.status_code == 201
    assert [c["segmento"] for c in respuesta.json()] == [c for c in CLAVES if c != "61_a_90"]


# --- Criterio 7: claves viejas en mensajes y nombres responden 422 -----------------------------


@pytest.mark.parametrize("ruta", [f"{RUTA_CAMPANAS}/previsualizacion", RUTA_CAMPANAS])
def test_una_clave_vieja_en_mensajes_responde_422_de_validacion(lote, ruta) -> None:
    client, e = lote
    e.productos = PRODUCTOS_EN_LOS_SEIS
    viejos = {"preventivo": {"texto_guardado_id": 10}, "tramo_2": {"texto_guardado_id": 10}}

    respuesta = client.post(ruta, json=cuerpo_lote(mensajes=viejos))

    _sin_codigo(respuesta)


def test_una_clave_vieja_en_nombres_responde_422_de_validacion_al_crear(lote) -> None:
    """`nombres` solo se valida al crear: la previsualizacion no lo recibe (criterio 7)."""
    client, e = lote
    e.productos = PRODUCTOS_EN_LOS_SEIS

    respuesta = client.post(RUTA_CAMPANAS, json=cuerpo_lote(nombres={"mayores_2": "Vieja"}))

    _sin_codigo(respuesta)


# --- Criterio 8: las campanas de antes conservan su clave y su etiqueta ------------------------


def _campana_de_antes(e: Entorno, clave: str, etiqueta: str) -> CampanaNueva:
    """Una campana como la dejaba WhatsMKT antes de T-WM-F11, escrita directo en el repositorio."""
    return CampanaNueva(
        nombre="CUZCO_Vencida (Tramo 2) whatsapp 2026.10.29",
        segmentos=(SegmentoDeCampana(clave, etiqueta),),
        definicion_id=DEFINICION_ID,
        definicion_nombre="Definicion",
        definicion_version=1,
        texto_guardado_id=10,
        texto_version=1,
        mensaje_texto="Hola [$MACRO1$]",
        whatsapp_contacto="900000123",
        fecha_corte=date(2026, 10, 29),
        filtros=("dias_atraso:mayor_igual:0",),
        orden="-dias_atraso",
        cantidad_pedida=1000,
        fecha_envio=date(2026, 10, 30),
        horarios=(HorarioElegido("horario_1", time(8), time(14)),),
        lo_antes_posible=False,
        tipo_envio=TipoEnvio.SOLO_TEXTO,
        foto_id=None,
        adjunto_id=None,
        etiqueta_vcard=None,
        cantidad=3,
        productos=1,
        supervisores=("51900000901", "51900000902"),
        archivo_nombre="CUZCO_Vencida (Tramo 2) whatsapp 2026.10.29.xlsx",
        archivo_contenido=b"PK\x03\x04",
        filas=(
            FilaNueva(1, "51900000901", None, True, ("Ana", None)),
            FilaNueva(2, "51900000902", None, True, ("Ana", None)),
            FilaNueva(3, "51900000001", f"{1:018d}", False, ("Ana", None)),
        ),
        exclusiones=(
            ExclusionContacto(4, f"{4:018d}", CodigoWhatsmkt.SIN_TELEFONO, "Sin telefono"),
        ),
    )


def test_una_campana_de_antes_conserva_clave_y_etiqueta_y_sus_limites_son_nulos(lote) -> None:
    client, e = lote
    e.campanas.crear_lote(
        LoteNuevo(POR_SEGMENTO, (_campana_de_antes(e, "tramo_2", "Tramo 2"),), ())
    )
    e.productos = [producto(1, 0), producto(2, 0)]
    client.post(
        RUTA_CAMPANAS,
        json=cuerpo_lote(modo="global", mensaje={"texto_guardado_id": 10}, mensajes=None),
    )

    filas = client.get(RUTA_CAMPANAS).json()["campanas"]

    vieja = next(f for f in filas if f["segmento"] == "tramo_2")
    assert (vieja["segmento_etiqueta"], vieja["segmento_desde"], vieja["segmento_hasta"]) == (
        "Tramo 2",
        None,
        None,
    )
    detalle = client.get(f"{RUTA_CAMPANAS}/{vieja['id']}").json()
    assert (detalle["segmento"], detalle["segmento_etiqueta"]) == ("tramo_2", "Tramo 2")
    assert (detalle["segmento_desde"], detalle["segmento_hasta"]) == (None, None)


def test_una_campana_global_lleva_los_cuatro_campos_nulos(lote) -> None:
    client, e = lote
    e.productos = [producto(1, 0), producto(2, 0)]
    client.post(
        RUTA_CAMPANAS,
        json=cuerpo_lote(modo="global", mensaje={"texto_guardado_id": 10}, mensajes=None),
    )

    [global_] = client.get(RUTA_CAMPANAS).json()["campanas"]

    assert (
        global_["segmento"],
        global_["segmento_etiqueta"],
        global_["segmento_desde"],
        global_["segmento_hasta"],
    ) == (None, None, None, None)


# --- Criterio 9: los codigos que salen del contrato y de los textos ----------------------------

CODIGOS_RETIRADOS = ("segmentos_superpuestos", "segmentos_con_hueco")


def test_los_codigos_de_la_tabla_salen_del_enum_de_codigos() -> None:
    valores = {c.value for c in CodigoWhatsmkt}

    assert not valores & set(CODIGOS_RETIRADOS)
    assert "sin_dias_atraso" in valores


@pytest.mark.parametrize("idioma", ["es", "en"])
def test_los_codigos_de_la_tabla_salen_de_los_textos(idioma: str) -> None:
    textos = json.loads((RAIZ / "frontend" / "src" / "i18n" / f"{idioma}.json").read_text("utf-8"))

    for codigo in CODIGOS_RETIRADOS:
        assert f"whatsmkt.codigo.{codigo}" not in textos


def test_los_codigos_de_la_tabla_salen_del_contrato() -> None:
    contrato = (RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8")
    tipos = (RAIZ / "frontend" / "src" / "lib" / "contrato-api.d.ts").read_text(encoding="utf-8")

    for codigo in CODIGOS_RETIRADOS:
        assert codigo not in contrato
        assert codigo not in tipos
