"""El lote es una campana: los segmentos con el mismo texto se unen y los supervisores van una vez
(T-WM-F13; RF-WM-14, 23, 35, 54). Solo el nucleo, sin base. Telefonos sinteticos 900000xxx.
"""

import random
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.api.whatsmkt_campanas import (
    obtener_servicio_consulta_whatsmkt,
    obtener_servicio_creacion_whatsmkt,
    obtener_servicio_previa_whatsmkt,
)
from app.core.entities.whatsmkt import SEGMENTOS_POR_DEFECTO, CodigoWhatsmkt, ModoCampana
from app.core.entities.whatsmkt_informe import CifrasWhatsmkt, FilaCargadaWhatsmkt
from app.core.services.generacion_cargas.servicio import GeneracionCargasService
from app.core.services.plataformas.whatsmkt.archivo_contactos import (
    ArchivoContactosService,
    SeleccionCampana,
)
from app.core.services.plataformas.whatsmkt.conciliacion import conciliar
from app.core.services.plataformas.whatsmkt.consulta import ConsultaCampanasWhatsmktService
from app.core.services.plataformas.whatsmkt.crear import CreacionInvalida
from app.core.services.plataformas.whatsmkt.previa import MensajePedido, PeticionPrevia
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.main import app
from tests.ayudas.campanas_whatsmkt_falsas import Entorno
from tests.ayudas.previa_whatsmkt_falsos import (
    DEFINICION_ID,
    RepositorioWhatsmktFalso,
    TextosFalsos,
    servicio_de_previa,
)
from tests.test_api_whatsmkt_campanas_crear import RUTA, cuerpo
from tests.test_whatsmkt_contactos import (
    CORTE,
    PROCEDENCIAS,
    SUPERVISORES,
    RepositorioCartera,
    definicion,
    producto,
)
from tests.test_whatsmkt_crear import POR_SEGMENTO, pedido

# Un producto por segmento: dias de atraso que caen en cada rango.
DIAS = {"preventiva": -3, "1_a_8": 5, "9_a_30": 20, "31_a_60": 40, "61_a_90": 70, "91_a_120": 100}
UNO = {c: i for i, c in enumerate(DIAS, 1)}
BASE = [producto(i, d) for i, d in enumerate(DIAS.values(), 1)]


def armar(productos, textos=None, supervisores=SUPERVISORES, macros_de=None):
    """`textos`: clave de segmento a su texto; sin ella no se une nada."""
    servicio = ArchivoContactosService(
        GeneracionCargasService(ConsultaCarteraService(RepositorioCartera(productos)))
    )
    return servicio.armar(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
        definicion(),
        SEGMENTOS_POR_DEFECTO,
        supervisores,
        PROCEDENCIAS,
        True,
        macros_de,
        None if textos is None else textos.get,
    )


def claves(resultado):
    return [a.segmentos for a in resultado.archivos]


# --- Supervisores una vez (1 a 4) -------------------------------------------------------------


def test_los_supervisores_van_solo_en_el_primer_archivo_con_las_macros_de_su_primera_fila() -> None:
    resultado = armar([p for p in BASE if p["dias_atraso"] <= 40], textos={})

    primero, *otros = resultado.archivos
    assert [a.supervisores for a in resultado.archivos] == [2, 0, 0, 0, 0][
        : len(resultado.archivos)
    ]
    assert [f["número"] for f in primero.tabla.filas[:2]] == ["51900000902", "51900000901"]
    assert all(
        {k: v for k, v in f.items() if k != "número"}
        == {k: v for k, v in primero.tabla.filas[2].items() if k != "número"}
        for f in primero.tabla.filas[:2]
    )
    assert primero.cantidad == primero.productos + 2
    assert all(a.cantidad == a.productos for a in otros)


def test_en_modo_global_el_unico_archivo_lleva_los_supervisores_al_inicio() -> None:
    servicio = ArchivoContactosService(
        GeneracionCargasService(ConsultaCarteraService(RepositorioCartera(BASE)))
    )

    resultado = servicio.armar(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
        definicion(),
        SEGMENTOS_POR_DEFECTO,
        SUPERVISORES,
        PROCEDENCIAS,
    )

    [archivo] = resultado.archivos
    assert (archivo.segmentos, archivo.segmento, archivo.supervisores) == ((), None, 2)
    assert archivo.tabla.filas[0]["número"] == "51900000902"


# --- La union (5 a 10) ------------------------------------------------------------------------


def test_dos_segmentos_con_exactamente_el_mismo_texto_salen_en_un_solo_archivo() -> None:
    textos = {"preventiva": "Hola", "31_a_60": "Hola", "9_a_30": "Chau"}

    resultado = armar([BASE[0], BASE[2], BASE[3]], textos)

    assert claves(resultado) == [("preventiva", "31_a_60"), ("9_a_30",)]
    assert [a.segmento for a in resultado.archivos] == ["preventiva", "9_a_30"]
    assert [a.productos for a in resultado.archivos] == [2, 1]


def test_textos_que_difieren_en_un_caracter_no_se_unen() -> None:
    for otro in ("Hola ", "hola", "Hola."):
        resultado = armar(BASE[:2], {"preventiva": "Hola", "1_a_8": otro})

        assert claves(resultado) == [("preventiva",), ("1_a_8",)]


def test_sin_texto_no_se_une_nada_ni_con_texto_de_nulo() -> None:
    assert claves(armar(BASE[:2], {})) == [("preventiva",), ("1_a_8",)]
    assert claves(armar(BASE[:2], None)) == [("preventiva",), ("1_a_8",)]


def test_un_texto_igual_a_la_clave_de_otro_segmento_no_los_une() -> None:
    resultado = armar(BASE[:2], {"preventiva": "1_a_8"})

    assert claves(resultado) == [("preventiva",), ("1_a_8",)]


def test_un_segmento_sin_productos_no_aparece_en_la_campana_unida() -> None:
    textos = dict.fromkeys(DIAS, "Hola")

    resultado = armar([BASE[0], BASE[3]], textos)

    assert claves(resultado) == [("preventiva", "31_a_60")]


def test_la_campana_unida_va_en_el_orden_de_su_primer_rango_y_lleva_los_supervisores() -> None:
    textos = {"preventiva": "A", "1_a_8": "B", "9_a_30": "A", "31_a_60": "B"}

    resultado = armar(BASE[:4], textos)

    assert claves(resultado) == [("preventiva", "9_a_30"), ("1_a_8", "31_a_60")]
    assert [a.supervisores for a in resultado.archivos] == [2, 0]


def test_el_archivo_unido_lleva_las_macros_del_mensaje_comun() -> None:
    usadas = {"preventiva": (2,), "31_a_60": (2,), "9_a_30": (1,)}
    textos = {"preventiva": "A", "31_a_60": "A", "9_a_30": "B"}

    resultado = armar([BASE[0], BASE[2], BASE[3]], textos, macros_de=usadas.get)

    assert [(a.segmentos, a.macros) for a in resultado.archivos] == [
        (("preventiva", "31_a_60"), (2,)),
        (("9_a_30",), (1,)),
    ]


def test_cada_exclusion_sigue_con_el_segmento_de_su_producto() -> None:
    textos = {"preventiva": "A", "31_a_60": "A"}
    productos = [BASE[0], producto(7, 40, telefono=None), BASE[3]]

    resultado = armar(productos, textos)

    assert [(e.codigo, e.segmento) for e in resultado.exclusiones] == [
        (CodigoWhatsmkt.SIN_TELEFONO, "31_a_60")
    ]


def test_invariantes_con_datos_generados() -> None:
    """1, 8 y 9: supervisores una vez; misma campana si y solo si el texto es igual y no nulo;
    cada producto en exactamente un archivo y los de un archivo en el orden de la seleccion."""
    azar = random.Random(20261213)
    for _ in range(60):
        productos = [
            producto(i, azar.choice(list(DIAS.values()))) for i in range(1, azar.randint(2, 40))
        ]
        textos = {c: azar.choice(["A", "B", None]) for c in DIAS}
        textos = {c: t for c, t in textos.items() if t is not None}

        resultado = armar(productos, textos)

        assert sum(a.supervisores for a in resultado.archivos) == 2
        assert all(a.supervisores == 0 for a in resultado.archivos[1:])
        con_productos = {c for a in resultado.archivos for c in a.segmentos}
        for a in resultado.archivos:
            for b in resultado.archivos:
                for c in a.segmentos:
                    for d in b.segmentos:
                        igual = c in textos and d in textos and textos[c] == textos[d]
                        assert (a is b) == (igual or c == d)
        pagares = [p for a in resultado.archivos for p in a.pagares]
        assert sorted(pagares) == sorted(p["pagare"] for p in productos)
        assert len(pagares) == len(set(pagares))
        for a in resultado.archivos:
            assert list(a.pagares) == [p["pagare"] for p in productos if p["pagare"] in a.pagares]
        primeros = [list(DIAS).index(a.segmentos[0]) for a in resultado.archivos]
        assert primeros == sorted(primeros)
        assert con_productos <= set(DIAS)


# --- La previsualizacion (11, 13 a 15) --------------------------------------------------------


def previa(productos, textos: dict[str, str], *, deshabilitados=()):
    """Cada segmento con su texto guardado; el id es el indice del texto distinto."""
    guardados = TextosFalsos()
    ids: dict[str, int] = {}
    repo = RepositorioWhatsmktFalso()
    for clave, contenido in textos.items():
        if contenido not in ids:
            ids[contenido] = guardados.agregar(
                10 + len(ids), contenido, deshabilitado=(10 + len(ids)) in deshabilitados
            )
        repo.con_texto_en(clave, ids[contenido])
    peticion = PeticionPrevia(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
        DEFINICION_ID,
        None,
        ModoCampana.POR_SEGMENTO,
    )
    return servicio_de_previa(
        productos, definicion(), textos=guardados, whatsmkt=repo
    ).previsualizar(peticion)


def test_la_campana_unida_registra_sus_segmentos_y_usa_el_mensaje_del_primero() -> None:
    resultado = previa(
        [BASE[0], BASE[2], BASE[3]],
        {"preventiva": "Hola [$MACRO1$]", "31_a_60": "Hola [$MACRO1$]", "9_a_30": "Chau"},
    )

    unida, otra = resultado.campanas
    assert [s.clave for s in unida.segmentos] == ["preventiva", "31_a_60"]
    assert unida.segmento.clave == "preventiva"
    assert unida.mensaje.texto_id == 10 and otra.mensaje.texto_id == 11
    assert [e.segmento for e in unida.exclusiones] == []
    assert unida.archivo.supervisores == 2 and otra.archivo.supervisores == 0


def test_un_problema_de_contenido_sale_una_vez_con_la_clave_del_primer_segmento() -> None:
    resultado = previa(
        [BASE[0], BASE[3]],
        {"preventiva": "Hola [$MACRO9$]", "31_a_60": "Hola [$MACRO9$]"},
    )

    [problema] = [p for p in resultado.problemas if p.codigo is CodigoWhatsmkt.MACRO_INEXISTENTE]
    assert problema.segmento == "preventiva"


def test_un_texto_deshabilitado_da_su_problema_por_cada_segmento_del_grupo() -> None:
    resultado = previa(
        [BASE[0], BASE[3]],
        {"preventiva": "Hola", "31_a_60": "Hola"},
        deshabilitados=(10,),
    )

    assert [(p.codigo, p.segmento) for p in resultado.problemas] == [
        (CodigoWhatsmkt.MENSAJE_DESHABILITADO, "preventiva"),
        (CodigoWhatsmkt.MENSAJE_DESHABILITADO, "31_a_60"),
    ]


def test_dos_segmentos_sin_mensaje_no_se_unen_y_cada_uno_tiene_su_sin_mensaje() -> None:
    resultado = previa([BASE[0], BASE[3]], {})

    assert [[s.clave for s in c.segmentos] for c in resultado.campanas] == [
        ["preventiva"],
        ["31_a_60"],
    ]
    assert [(p.codigo, p.segmento) for p in resultado.problemas] == [
        (CodigoWhatsmkt.SIN_MENSAJE, "preventiva"),
        (CodigoWhatsmkt.SIN_MENSAJE, "31_a_60"),
    ]


def test_las_exclusiones_de_la_campana_unida_son_las_de_todos_sus_segmentos() -> None:
    productos = [BASE[0], BASE[3], producto(7, 40, telefono=None), producto(8, 20, telefono=None)]

    resultado = previa(productos, dict.fromkeys(DIAS, "Hola"))

    [unida] = resultado.campanas
    assert [e.segmento for e in unida.exclusiones] == ["31_a_60"]
    assert [e.segmento for e in resultado.exclusiones_sin_campana] == ["9_a_30"]


# --- Crear (16, 17, 19) -----------------------------------------------------------------------

HOLA = "Hola [$MACRO1$]"


def lote_de_dos_textos(productos=None, plantilla=None):
    """Preventiva y 9 a 30 con el texto 10; 1 a 8 con el 11."""
    e = entorno_de_creacion(productos or [BASE[0], BASE[1], BASE[2]])
    if plantilla:
        e.whatsmkt.configuracion = replace(e.whatsmkt.configuracion, plantilla_nombre=plantilla)
    mensajes = {
        "preventiva": MensajePedido(10),
        "1_a_8": MensajePedido(11),
        "9_a_30": MensajePedido(10),
    }
    return e, mensajes


def entorno_de_creacion(productos):
    e = Entorno(productos)
    e.textos.agregar(10, HOLA)
    e.textos.agregar(11, "Chau [$MACRO1$]")
    return e


def test_un_lote_de_tres_rangos_con_dos_textos_crea_dos_campanas_en_un_lote() -> None:
    e, mensajes = lote_de_dos_textos()

    lote = e.servicio().crear(pedido(POR_SEGMENTO, mensaje=None, mensajes=mensajes))

    unida, otra = lote.campanas
    assert len({c.lote_id for c in lote.campanas}) == 1
    assert [s.clave for s in unida.segmentos] == ["preventiva", "9_a_30"]
    assert [s.etiqueta for s in unida.segmentos] == ["Preventiva", "9 a 30 días"]
    assert unida.nombre == "CUZCO_Vencida (Preventiva y 9 a 30 días) whatsapp 2026.11.02"
    assert otra.nombre == "CUZCO_Vencida (1 a 8 días) whatsapp 2026.11.02"
    assert (unida.productos, unida.supervisores) == (2, ("51900000902", "51900000901"))
    assert (otra.productos, otra.supervisores, otra.cantidad) == (1, (), 1)


def test_el_nombre_pedido_va_por_la_clave_del_primer_segmento_y_otra_clave_se_ignora() -> None:
    e, mensajes = lote_de_dos_textos()

    lote = e.servicio().crear(
        pedido(POR_SEGMENTO, mensaje=None, mensajes=mensajes, nombres={"preventiva": "Mia"})
    )
    ignorado = e.servicio().crear(
        pedido(POR_SEGMENTO, mensaje=None, mensajes=mensajes, nombres={"9_a_30": "Ignorado"})
    )

    assert [c.nombre for c in lote.campanas][0] == "Mia"
    assert ignorado.campanas[0].nombre.startswith("CUZCO_Vencida (Preventiva y 9 a 30")


def test_una_union_de_cinco_rangos_con_una_plantilla_larga_da_nombre_largo_y_no_se_crea() -> None:
    productos = [producto(i, d) for i, d in enumerate(list(DIAS.values())[:5], 1)]
    e = entorno_de_creacion(productos)
    e.whatsmkt.configuracion = replace(
        e.whatsmkt.configuracion, plantilla_nombre="Campana de cobranza {fecha_corte} {segmento}"
    )
    mensajes = {c: MensajePedido(10) for c in list(DIAS)[:5]}

    with pytest.raises(CreacionInvalida) as error:
        e.servicio().crear(pedido(POR_SEGMENTO, mensaje=None, mensajes=mensajes))

    [problema] = error.value.problemas
    assert (problema.codigo, problema.segmento) == (CodigoWhatsmkt.NOMBRE_LARGO, "preventiva")
    assert e.campanas.lotes == []


def test_el_archivo_guardado_de_la_campana_unida_lleva_los_productos_de_todos_sus_segmentos() -> (
    None
):
    e, mensajes = lote_de_dos_textos()

    lote = e.servicio().crear(pedido(POR_SEGMENTO, mensaje=None, mensajes=mensajes))

    unida = lote.campanas[0]
    filas = e.campanas.filas[unida.id]
    assert [(f.supervision, f.pagare) for f in filas] == [
        (True, None),
        (True, None),
        (False, f"{1:018d}"),
        (False, f"{3:018d}"),
    ]
    assert unida.cantidad == 4


# --- La API (18, 19, 23) ----------------------------------------------------------------------


@pytest.fixture
def cliente():
    e, mensajes = lote_de_dos_textos()
    e.whatsmkt.configuracion = replace(e.whatsmkt.configuracion, whatsapp_contacto="900000123")
    app.dependency_overrides[obtener_servicio_creacion_whatsmkt] = e.servicio
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = lambda: e.servicio()._previa
    app.dependency_overrides[obtener_servicio_consulta_whatsmkt] = lambda: (
        ConsultaCampanasWhatsmktService(e.campanas)
    )
    try:
        yield TestClient(app), mensajes
    finally:
        app.dependency_overrides.clear()


def test_crear_lista_y_detalle_traen_los_segmentos_de_la_campana_unida(cliente) -> None:
    client, mensajes = cliente
    cuerpo_ = cuerpo(
        modo="por_segmento",
        mensaje=None,
        mensajes={c: {"texto_guardado_id": m.texto_id} for c, m in mensajes.items()},
    )

    creadas = client.post(RUTA, json=cuerpo_).json()
    lista = client.get(RUTA).json()["campanas"]
    detalle = client.get(f"{RUTA}/{creadas[0]['id']}").json()

    esperados = [
        {"clave": "preventiva", "etiqueta": "Preventiva", "desde": None, "hasta": 0},
        {"clave": "9_a_30", "etiqueta": "9 a 30 días", "desde": 9, "hasta": 30},
    ]
    assert creadas[0]["segmentos"] == esperados
    assert (creadas[0]["segmento"], creadas[0]["segmento_etiqueta"]) == ("preventiva", "Preventiva")
    assert creadas[1]["segmentos"] == [
        {"clave": "1_a_8", "etiqueta": "1 a 8 días", "desde": 1, "hasta": 8}
    ]
    assert {f["id"]: f["segmentos"] for f in lista}[creadas[0]["id"]] == esperados
    assert detalle["segmentos"] == esperados


def test_la_previsualizacion_trae_los_segmentos_de_cada_campana(cliente) -> None:
    client, mensajes = cliente
    previa_ = {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-03",
        "cantidad": 1000,
        "definicion": {"id": DEFINICION_ID},
        "modo": "por_segmento",
        "mensajes": {c: {"texto_guardado_id": m.texto_id} for c, m in mensajes.items()},
    }

    campanas = client.post(f"{RUTA}/previsualizacion", json=previa_).json()["campanas"]

    assert [[s["clave"] for s in c["segmentos"]] for c in campanas] == [
        ["preventiva", "9_a_30"],
        ["1_a_8"],
    ]
    assert campanas[0]["segmentos"][1] == {
        "clave": "9_a_30",
        "etiqueta": "9 a 30 días",
        "desde": 9,
        "hasta": 30,
    }
    assert (campanas[0]["segmento"], campanas[0]["etiqueta_segmento"]) == (
        "preventiva",
        "Preventiva",
    )
    assert [c["supervisores"] for c in campanas] == [2, 0]


# --- Informe sin supervision (22) --------------------------------------------------------------


def test_el_informe_de_una_campana_sin_filas_de_supervision_concilia_sus_productos() -> None:
    cargadas = [
        FilaCargadaWhatsmkt("51900000001", f"{1:018d}"),
        FilaCargadaWhatsmkt("51900000002", f"{2:018d}"),
    ]

    resultado = conciliar(cargadas, ["51900000001", "51900000009"])

    assert (resultado.productos.cargados, resultado.productos.enviados) == (2, 1)
    assert resultado.supervision == CifrasWhatsmkt(0, 0, 0)
    assert resultado.sin_correspondencia == ("51900000009",)
