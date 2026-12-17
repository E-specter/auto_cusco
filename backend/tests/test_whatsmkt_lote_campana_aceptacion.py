"""Aceptacion de T-WM-F13, «el lote es una campana», sin base: criterios 1 a 19 y 22.

Lo que se prueba, con dobles en memoria (`tests/ayudas`): el armado de los archivos con los
segmentos unidos por texto, la previsualizacion, la creacion del lote, el nombre de la campana y la
API con `TestClient`. Los invariantes (criterios 1, 8 y 9) son casos generados con `random` y
semilla fija: el proyecto no tiene Hypothesis. La persistencia, las campanas viejas y la migracion
contra PostgreSQL estan en `test_whatsmkt_lote_campana_postgres_aceptacion.py`.

Telefonos sinteticos 900000xxx.
"""

import io
import random
import re
from collections import Counter
from dataclasses import replace
from itertools import combinations
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient

from app.adapters.input.lector_informe_whatsmkt import leer_tabla_del_informe
from app.api.whatsmkt_campanas import (
    obtener_repositorio_campanas_whatsmkt,
    obtener_servicio_consulta_whatsmkt,
    obtener_servicio_creacion_whatsmkt,
    obtener_servicio_previa_whatsmkt,
)
from app.api.whatsmkt_seguimiento import (
    obtener_servicio_gestion_whatsmkt,
    obtener_servicio_informes_whatsmkt,
)
from app.core.entities.whatsmkt import SEGMENTOS_POR_DEFECTO, CodigoWhatsmkt, ModoCampana
from app.core.services.generacion_cargas.servicio import GeneracionCargasService
from app.core.services.plataformas.whatsmkt import nombres
from app.core.services.plataformas.whatsmkt.archivo_contactos import (
    ArchivoContactosService,
    SeleccionCampana,
)
from app.core.services.plataformas.whatsmkt.consulta import ConsultaCampanasWhatsmktService
from app.core.services.plataformas.whatsmkt.crear import CreacionInvalida, PeticionCreacion
from app.core.services.plataformas.whatsmkt.gestion import GestionCampanasWhatsmktService
from app.core.services.plataformas.whatsmkt.informes import InformesWhatsmktService
from app.core.services.plataformas.whatsmkt.previa import MensajePedido, PeticionPrevia
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.main import app
from tests.ayudas.campanas_whatsmkt_falsas import Entorno
from tests.ayudas.informe_whatsmkt_sintetico import MIME_XLSX, informe_xlsx
from tests.ayudas.previa_whatsmkt_falsos import (
    DEFINICION_ID,
    TextosFalsos,
    servicio_de_previa,
)
from tests.test_api_whatsmkt_campanas import cuerpo as cuerpo_previa
from tests.test_api_whatsmkt_campanas_crear import RUTA, cuerpo
from tests.test_whatsmkt_contactos import (
    CORTE,
    PROCEDENCIAS,
    SUPERVISORES,
    RepositorioCartera,
    definicion,
    producto,
)

RUTA_PREVIA = "/whatsmkt/campanas/previsualizacion"
BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "a8c3e7f1d052"  # la cabeza antes de T-WM-F13
REVISION_NUEVA = "c4e8a1d7f362"  # la de T-WM-F13; las que vengan después cuelgan de ella

# Los seis rangos de Cartera en el orden de los rangos (RF-WM-20).
ORDEN = ("preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120")
RANGO = {clave: i for i, clave in enumerate(ORDEN)}
DESDE_HASTA = {
    "1_a_8": (1, 8),
    "9_a_30": (9, 30),
    "31_a_60": (31, 60),
    "61_a_90": (61, 90),
    "91_a_120": (91, 120),
}
NUMEROS_SUPERVISORES = {"51900000901", "51900000902"}  # `51` mas los de SUPERVISORES
UN_TEXTO = "Hola [$MACRO1$] [$MACRO2$]"
OTRO_TEXTO = "Otro [$MACRO1$]"
TEXTOS_AL_AZAR = (
    None,  # sin mensaje: nunca se une (D2)
    UN_TEXTO,
    UN_TEXTO,
    "Hola [$MACRO2$] y [$MACRO1$]",
    "Hola [$MACRO1$] [$MACRO2$] ",  # un espacio de mas: otro texto
    "hola [$MACRO1$] [$MACRO2$]",  # una mayuscula: otro texto
)
MACRO = re.compile(r"\[\$MACRO(\d+)\$\]")  # las macros que usa un texto, como `[$MACRO1$]`
SEMILLA = 1307  # fija: los casos al azar salen siempre iguales
CASOS = 60
PLANTILLA_SIMPLE = "Cobranza {segmento} {fecha_corte}"


def macros_del(texto: str | None) -> tuple[int, ...] | None:
    """Las macros que usa el texto, en orden de primera aparicion (T-WM-B15, RF-WM-53); None sin
    texto (el archivo lleva todas)."""
    if texto is None:
        return None
    return tuple(dict.fromkeys(int(n) for n in MACRO.findall(texto)))


def armar(productos, *, textos=None, por_segmento=True, supervisores=SUPERVISORES):
    """El armado real sobre un repositorio de cartera en memoria. `textos` es el texto de cada
    segmento (`texto_de`); sin el, ningun segmento se une."""
    textos = textos or {}

    def texto_de(clave):
        return None if clave is None else textos.get(clave)

    servicio = ArchivoContactosService(
        GeneracionCargasService(ConsultaCarteraService(RepositorioCartera(productos)))
    )
    return servicio.armar(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
        definicion(),
        SEGMENTOS_POR_DEFECTO,
        supervisores,
        PROCEDENCIAS,
        por_segmento,
        macros_de=lambda clave: macros_del(texto_de(clave)),
        texto_de=texto_de,
    )


def numeros(archivo) -> list[str]:
    return [fila["número"] for fila in archivo.tabla.filas]


def sin_numero(fila: dict) -> dict:
    return {k: v for k, v in fila.items() if k != "número"}


def clave_esperada(dias: int | None) -> str | None:
    """El segmento de RF-WM-20 con la fecha de envio igual al corte (los dias no se ajustan)."""
    if dias is None or dias > 120:
        return None
    if dias <= 0:
        return "preventiva"
    return next(c for c, (desde, hasta) in DESDE_HASTA.items() if desde <= dias <= hasta)


def incluido(p: dict) -> bool:
    """Un producto sale en un archivo por segmento si tiene telefono valido y segmento."""
    return p["telefono"] not in (None, "12345") and clave_esperada(p["dias_atraso"]) is not None


def productos_al_azar(rnd: random.Random, n: int) -> list[dict]:
    return [
        producto(
            i,
            rnd.choice([None, rnd.randint(-5, 130)]),
            telefono=rnd.choice([None, "12345", f"900000{i:03d}", f"900000{i:03d}"]),
        )
        for i in range(1, n + 1)
    ]


def casos_al_azar():
    """Lotes con productos, telefonos malos y textos al azar, siempre los mismos (semilla fija)."""
    rnd = random.Random(SEMILLA)
    for _ in range(CASOS):
        productos = productos_al_azar(rnd, rnd.randint(1, 30))
        textos = {clave: rnd.choice(TEXTOS_AL_AZAR) for clave in ORDEN}
        yield productos, textos


EJEMPLO = [producto(1, 0), producto(2, 20), producto(3, 40), producto(4, 70)]
TEXTOS_DISTINTOS = {
    "preventiva": "A [$MACRO1$]",
    "9_a_30": "B [$MACRO1$]",
    "31_a_60": "C [$MACRO1$]",
    "61_a_90": "D [$MACRO1$]",
}


# --- Criterios 1 a 4: los supervisores y la cantidad ---------------------------------------


def test_criterio_1_los_supervisores_van_una_vez_y_en_el_primer_archivo() -> None:
    archivos = armar(EJEMPLO, textos=TEXTOS_DISTINTOS).archivos

    assert [a.segmento for a in archivos] == ["preventiva", "9_a_30", "31_a_60", "61_a_90"]
    assert [a.supervisores for a in archivos] == [2, 0, 0, 0]
    assert set(numeros(archivos[0])[:2]) == NUMEROS_SUPERVISORES
    assert sum(a.supervisores for a in archivos) == len(SUPERVISORES)


def test_criterio_2_la_supervision_copia_las_macros_de_la_primera_fila() -> None:
    [archivo, *_] = armar(EJEMPLO, textos=TEXTOS_DISTINTOS).archivos

    primera = archivo.tabla.filas[archivo.supervisores]
    for supervisor in archivo.tabla.filas[: archivo.supervisores]:
        assert sin_numero(supervisor) == sin_numero(primera)


def test_criterio_2_la_supervision_copia_la_primera_fila_de_productos_no_la_ultima() -> None:
    productos = [producto(1, 0), producto(2, 0), producto(3, 40)]  # dos filas en preventiva

    [archivo, *_] = armar(productos, textos=TEXTOS_DISTINTOS).archivos

    assert archivo.productos == 2
    supervisores = archivo.tabla.filas[: archivo.supervisores]
    assert [list(sin_numero(s).values()) for s in supervisores] == [["Titular 1"]] * 2


def test_criterio_3_la_cantidad_del_primer_archivo_suma_los_supervisores_y_la_de_los_demas_no() -> (
    None
):
    archivos = armar(EJEMPLO, textos=TEXTOS_DISTINTOS).archivos

    assert [a.productos for a in archivos] == [1, 1, 1, 1]
    assert [a.cantidad for a in archivos] == [3, 1, 1, 1]


def test_criterio_4_el_modo_global_no_cambia_un_solo_archivo_con_los_supervisores_al_inicio() -> (
    None
):
    [archivo] = armar(EJEMPLO, por_segmento=False).archivos

    assert archivo.segmento is None and archivo.segmentos == ()
    assert set(numeros(archivo)[:2]) == NUMEROS_SUPERVISORES
    assert (archivo.supervisores, archivo.productos, archivo.cantidad) == (2, 4, 6)


# --- Criterios 5 a 7 y 13: cuando se unen y cuando no -------------------------------------


def test_criterio_5_dos_segmentos_con_el_mismo_texto_salen_en_un_solo_archivo() -> None:
    resultado = armar(
        [producto(1, 0), producto(2, 20)],
        textos={"preventiva": UN_TEXTO, "9_a_30": UN_TEXTO},
    )

    [archivo] = resultado.archivos
    assert archivo.segmentos == ("preventiva", "9_a_30")
    assert archivo.segmento == "preventiva"
    assert (archivo.productos, archivo.supervisores) == (2, 2)


@pytest.mark.parametrize(
    "otro",
    [
        "Hola [$MACRO1$] [$MACRO2$] ",  # un espacio al final
        "hola [$MACRO1$] [$MACRO2$]",  # una mayuscula
        "Hola  [$MACRO1$] [$MACRO2$]",  # dos espacios
        "Hola [$MACRO1$] [$MACRO2$] ",  # un espacio que no corta
    ],
)
def test_criterio_6_textos_que_difieren_en_un_caracter_dan_dos_campanas(otro: str) -> None:
    resultado = armar(
        [producto(1, 0), producto(2, 20)],
        textos={"preventiva": UN_TEXTO, "9_a_30": otro},
    )

    assert [a.segmentos for a in resultado.archivos] == [("preventiva",), ("9_a_30",)]


def test_criterio_7_rangos_no_seguidos_con_el_mismo_texto_se_unen_y_el_otro_va_aparte() -> None:
    resultado = armar(
        [producto(1, 0), producto(2, 40), producto(3, 20)],
        textos={"preventiva": UN_TEXTO, "31_a_60": UN_TEXTO, "9_a_30": OTRO_TEXTO},
    )

    assert [a.segmentos for a in resultado.archivos] == [
        ("preventiva", "31_a_60"),
        ("9_a_30",),
    ]
    assert [numeros(a)[-1] for a in resultado.archivos] == ["51900000002", "51900000003"]


def test_criterio_13_dos_segmentos_sin_mensaje_no_se_unen() -> None:
    resultado = armar(
        [producto(1, 0), producto(2, 20)],
        textos={"preventiva": None, "9_a_30": None},
    )

    assert [a.segmentos for a in resultado.archivos] == [("preventiva",), ("9_a_30",)]


def test_sin_texto_de_ningun_segmento_se_une() -> None:
    resultado = armar([producto(1, 0), producto(2, 20)])

    assert [a.segmentos for a in resultado.archivos] == [("preventiva",), ("9_a_30",)]


# --- Criterios 9 a 12: orden, productos, segmentos y macros ------------------------------


def test_criterio_9_dentro_de_un_archivo_unido_los_productos_van_en_el_orden_de_la_seleccion() -> (
    None
):
    productos = [producto(1, 40), producto(2, 0), producto(3, 40)]

    [archivo] = armar(productos, textos={"preventiva": UN_TEXTO, "31_a_60": UN_TEXTO}).archivos

    assert archivo.pagares == tuple(p["pagare"] for p in productos)


def test_criterio_10_las_campanas_van_en_el_orden_de_su_primer_rango_con_la_union_primera() -> None:
    productos = [producto(1, 0), producto(2, 20), producto(3, 40)]

    archivos = armar(
        productos,
        textos={"preventiva": "A", "9_a_30": "B", "31_a_60": "A"},
    ).archivos

    assert [a.segmentos for a in archivos] == [("preventiva", "31_a_60"), ("9_a_30",)]
    assert [a.supervisores for a in archivos] == [2, 0]


def test_criterio_10_el_orden_es_por_rango_aunque_la_seleccion_empiece_por_otro_rango() -> None:
    productos = [producto(1, 20), producto(2, 0), producto(3, 40)]  # la seleccion empieza en 9_a_30

    archivos = armar(
        productos,
        textos={"preventiva": "A", "9_a_30": "B", "31_a_60": "A"},
    ).archivos

    assert [a.segmentos for a in archivos] == [("preventiva", "31_a_60"), ("9_a_30",)]
    assert [a.supervisores for a in archivos] == [2, 0]


def test_criterio_10_la_primera_campana_lleva_los_supervisores_aunque_sea_la_de_la_union() -> None:
    productos = [producto(1, 3), producto(2, 20), producto(3, 40)]

    archivos = armar(
        productos,
        textos={"1_a_8": "B", "9_a_30": "A", "31_a_60": "A"},
    ).archivos

    assert [a.segmentos for a in archivos] == [("1_a_8",), ("9_a_30", "31_a_60")]
    assert [a.supervisores for a in archivos] == [2, 0]


def test_criterio_11_una_campana_unida_solo_registra_los_segmentos_con_productos() -> None:
    productos = [producto(1, 0), producto(2, 40)]  # no hay productos de 9_a_30

    [archivo] = armar(
        productos,
        textos={"preventiva": UN_TEXTO, "31_a_60": UN_TEXTO, "9_a_30": UN_TEXTO},
    ).archivos

    assert archivo.segmentos == ("preventiva", "31_a_60")


def test_criterio_11_un_segmento_cuyos_productos_se_excluyen_no_entra_a_la_campana() -> None:
    productos = [producto(1, 0), producto(2, 40), producto(3, 20, telefono=None)]

    resultado = armar(
        productos,
        textos={"preventiva": UN_TEXTO, "31_a_60": UN_TEXTO, "9_a_30": UN_TEXTO},
    )

    [archivo] = resultado.archivos
    assert archivo.segmentos == ("preventiva", "31_a_60")
    assert [(e.pagare, e.segmento) for e in resultado.exclusiones] == [(f"{3:018d}", "9_a_30")]


def test_criterio_12_macros_del_mensaje_comun_y_renumeradas_por_campana() -> None:
    productos = [producto(1, 0), producto(2, 40), producto(3, 20)]

    archivos = armar(
        productos,
        textos={"preventiva": "Solo [$MACRO2$]", "31_a_60": "Solo [$MACRO2$]", "9_a_30": UN_TEXTO},
    ).archivos

    union, sola = archivos
    assert (union.macros, union.renumeradas) == ((2,), True)
    assert union.tabla.cabeceras == ("número", "[$MARCRO1$]")
    assert (sola.macros, sola.renumeradas) == ((1, 2), False)


# --- Criterio 8 y los invariantes con casos al azar ---------------------------------------


def test_criterio_1_invariante_supervisores_una_vez_en_el_primero() -> None:
    con_archivos = 0
    for caso, (productos, textos) in enumerate(casos_al_azar()):
        archivos = armar(productos, textos=textos).archivos
        if not archivos:
            continue
        con_archivos += 1
        cuenta = Counter(numero for a in archivos for numero in numeros(a))
        assert all(cuenta[n] == 1 for n in NUMEROS_SUPERVISORES), f"caso {caso}"
        primero, *resto = archivos
        assert set(numeros(primero)[: primero.supervisores]) == NUMEROS_SUPERVISORES, f"caso {caso}"
        assert all(a.supervisores == 0 for a in resto), f"caso {caso}"
    assert con_archivos >= CASOS // 2  # que el invariante no pase en vacio


def test_criterio_9_invariante_la_union_de_los_archivos_son_los_productos_no_excluidos() -> None:
    con_archivos = 0
    for caso, (productos, textos) in enumerate(casos_al_azar()):
        resultado = armar(productos, textos=textos)
        con_archivos += bool(resultado.archivos)
        esperados = sorted(p["pagare"] for p in productos if incluido(p))
        obtenidos = sorted(pagare for a in resultado.archivos for pagare in a.pagares)
        assert obtenidos == esperados, f"caso {caso}"
        for a in resultado.archivos:
            assert list(a.pagares) == sorted(a.pagares), f"caso {caso}: orden de la seleccion"
        assert len(resultado.exclusiones) + len(resultado.sin_segmento) + len(obtenidos) == len(
            productos
        ), f"caso {caso}"
    assert con_archivos >= CASOS // 2


def test_criterio_8_invariante_dos_segmentos_van_juntos_si_y_solo_si_sus_textos_son_iguales() -> (
    None
):
    con_union = 0
    for caso, (productos, textos) in enumerate(casos_al_azar()):
        resultado = armar(productos, textos=textos)
        con_productos = {clave_esperada(p["dias_atraso"]) for p in productos if incluido(p)}
        con_productos.discard(None)
        campana_de = {c: i for i, a in enumerate(resultado.archivos) for c in a.segmentos}
        assert set(campana_de) == con_productos, f"caso {caso}"
        assert sum(len(a.segmentos) for a in resultado.archivos) == len(con_productos)
        for a_, b_ in combinations(sorted(con_productos), 2):
            juntos = campana_de[a_] == campana_de[b_]
            iguales = textos[a_] is not None and textos[a_] == textos[b_]
            assert juntos == iguales, f"caso {caso}: {a_} y {b_}"
            con_union += juntos
        for a in resultado.archivos:
            ordenes = [RANGO[c] for c in a.segmentos]
            assert ordenes == sorted(ordenes), f"caso {caso}"
        firsts = [RANGO[a.segmentos[0]] for a in resultado.archivos]
        assert firsts == sorted(firsts), f"caso {caso}"
    assert con_union > 0  # el caso al azar tambien prueba que se unen


# --- Criterios 14 a 18: la previsualizacion, los problemas, el nombre y la clave ----------


def previa_de(productos, textos: TextosFalsos, mensajes: dict[str, MensajePedido]):
    """La previsualizacion por segmento sobre los dobles de previa (RF-WM-35)."""
    peticion = PeticionPrevia(
        seleccion=SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
        definicion_id=DEFINICION_ID,
        version=None,
        modo=ModoCampana.POR_SEGMENTO,
        mensajes_por_segmento=mensajes,
    )
    servicio = servicio_de_previa(productos, definicion(), textos=textos)
    return servicio.previsualizar(peticion)


def textos_de(por_id: dict[int, str]) -> TextosFalsos:
    """Los textos guardados por id, con una sola version cada uno."""
    textos = TextosFalsos()
    for id_, contenido in por_id.items():
        textos.agregar(id_, contenido)
    return textos


def test_criterio_14_la_campana_unida_usa_el_texto_y_la_version_de_su_primer_segmento() -> None:
    textos = TextosFalsos()
    textos.agregar(10, UN_TEXTO, "Otra [$MACRO1$]")  # v1 y v2: la vigente es la 2
    textos.agregar(11, UN_TEXTO)  # una copia del mismo texto, con otro id
    resultado = previa_de(
        [producto(1, 0), producto(2, 40)],
        textos,
        {"preventiva": MensajePedido(10, 1), "31_a_60": MensajePedido(11)},
    )

    [campana] = resultado.campanas
    assert (campana.mensaje.texto_id, campana.mensaje.version) == (10, 1)
    assert resultado.problemas == ()


def test_criterio_14_un_problema_de_contenido_sale_una_vez_con_la_clave_del_primer_segmento() -> (
    None
):
    textos = textos_de({10: "Hola [$MACRO9$]", 11: "Hola [$MACRO9$]"})
    resultado = previa_de(
        [producto(1, 0), producto(2, 40)],
        textos,
        {"preventiva": MensajePedido(10), "31_a_60": MensajePedido(11)},
    )

    inexistentes = [p for p in resultado.problemas if p.codigo is CodigoWhatsmkt.MACRO_INEXISTENTE]
    assert [p.segmento for p in inexistentes] == ["preventiva"]


def test_criterio_14_un_texto_deshabilitado_en_cualquier_segmento_da_su_problema() -> None:
    textos = TextosFalsos()
    textos.agregar(10, UN_TEXTO)
    textos.agregar(11, UN_TEXTO, deshabilitado=True)
    resultado = previa_de(
        [producto(1, 0), producto(2, 40)],
        textos,
        {"preventiva": MensajePedido(10), "31_a_60": MensajePedido(11)},
    )

    deshabilitados = [
        p.segmento for p in resultado.problemas if p.codigo is CodigoWhatsmkt.MENSAJE_DESHABILITADO
    ]
    assert deshabilitados == ["31_a_60"]


def test_criterio_13_dos_segmentos_sin_mensaje_tienen_cada_uno_su_campana_y_su_problema() -> None:
    resultado = previa_de([producto(1, 0), producto(2, 20)], TextosFalsos(), {})

    assert [c.segmento.clave for c in resultado.campanas] == ["preventiva", "9_a_30"]
    sin_mensaje = [
        (p.codigo, p.segmento)
        for p in resultado.problemas
        if p.codigo is CodigoWhatsmkt.SIN_MENSAJE
    ]
    assert sin_mensaje == [
        (CodigoWhatsmkt.SIN_MENSAJE, "preventiva"),
        (CodigoWhatsmkt.SIN_MENSAJE, "9_a_30"),
    ]


def test_criterio_15_exclusiones_con_su_segmento_y_las_de_la_union() -> None:
    textos = textos_de({10: UN_TEXTO, 11: UN_TEXTO, 12: OTRO_TEXTO})
    productos = [
        producto(1, 0, telefono=None),  # preventiva: sin telefono
        producto(2, 40, telefono="12345"),  # 31_a_60: telefono invalido
        producto(3, 10, telefono=None),  # 9_a_30: sin telefono y sin mas productos alla
        producto(4, 0),
        producto(5, 40),
    ]

    resultado = previa_de(
        productos,
        textos,
        {
            "preventiva": MensajePedido(10),
            "31_a_60": MensajePedido(11),
            "9_a_30": MensajePedido(12),
        },
    )

    [campana] = resultado.campanas
    assert [s.clave for s in campana.segmentos] == ["preventiva", "31_a_60"]
    assert [(e.pagare, e.segmento) for e in campana.exclusiones] == [
        (f"{1:018d}", "preventiva"),
        (f"{2:018d}", "31_a_60"),
    ]
    assert [(e.pagare, e.segmento) for e in resultado.exclusiones_sin_campana] == [
        (f"{3:018d}", "9_a_30")
    ]
    assert resultado.total_exclusiones == 3


def test_criterio_18_cada_campana_trae_sus_segmentos_y_los_campos_del_primero() -> None:
    textos = textos_de({10: UN_TEXTO, 11: UN_TEXTO, 12: OTRO_TEXTO})
    resultado = previa_de(
        [producto(1, 0), producto(2, 40), producto(3, 20)],
        textos,
        {
            "preventiva": MensajePedido(10),
            "31_a_60": MensajePedido(11),
            "9_a_30": MensajePedido(12),
        },
    )

    union, sola = resultado.campanas
    assert [(s.clave, s.etiqueta, s.desde, s.hasta) for s in union.segmentos] == [
        ("preventiva", "Preventiva", None, 0),
        ("31_a_60", "31 a 60 días", 31, 60),
    ]
    assert union.segmento.clave == "preventiva"
    assert [(s.clave, s.etiqueta, s.desde, s.hasta) for s in sola.segmentos] == [
        ("9_a_30", "9 a 30 días", 9, 30)
    ]


def test_criterio_16_el_nombre_de_una_union_de_cinco_rangos_con_la_forma_de_15_1() -> None:
    e = Entorno([producto(i, dias) for i, dias in enumerate([1, 9, 31, 61, 91], 1)])
    e.textos.agregar(10, UN_TEXTO)
    e.whatsmkt.configuracion = replace(e.whatsmkt.configuracion, plantilla_nombre="{segmento}")
    cinco = {c: 10 for c in ("1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120")}

    [campana] = e.servicio().crear(pedido_por_segmento(cinco)).campanas

    assert campana.nombre == "1 a 8, 9 a 30, 31 a 60, 61 a 90 y 91 a 120 días"


def test_criterio_16_una_union_de_cinco_rangos_con_plantilla_larga_da_nombre_largo_y_no_crea() -> (
    None
):
    e = Entorno([producto(i, dias) for i, dias in enumerate([1, 9, 31, 61, 91], 1)])
    e.textos.agregar(10, UN_TEXTO)
    e.whatsmkt.configuracion = replace(
        e.whatsmkt.configuracion,
        plantilla_nombre="Cobranza de la cartera de consumo {segmento} {fecha_corte}",
    )
    cinco = {c: 10 for c in ("1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120")}

    with pytest.raises(CreacionInvalida) as error:
        e.servicio().crear(pedido_por_segmento(cinco))

    nombre_largo = [
        (p.codigo, p.segmento)
        for p in error.value.problemas
        if p.codigo is CodigoWhatsmkt.NOMBRE_LARGO
    ]
    assert nombre_largo == [(CodigoWhatsmkt.NOMBRE_LARGO, "1_a_8")]
    assert e.campanas.lotes == []


@pytest.mark.parametrize(
    ("claves", "esperado"),
    [
        (["preventiva"], "Preventiva"),
        (["9_a_30"], "9 a 30 días"),
        (["preventiva", "31_a_60"], "Preventiva y 31 a 60 días"),
        (["31_a_60", "61_a_90", "91_a_120"], "31 a 60, 61 a 90 y 91 a 120 días"),
        (["1_a_8", "9_a_30"], "1 a 8 y 9 a 30 días"),
        (["preventiva", "1_a_8", "9_a_30"], "Preventiva, 1 a 8 y 9 a 30 días"),
        (
            ["1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120"],
            "1 a 8, 9 a 30, 31 a 60, 61 a 90 y 91 a 120 días",
        ),
    ],
)
def test_criterio_16_etiqueta_de_segmentos_une_en_orden_y_pone_dias_una_vez(
    claves: list[str], esperado: str
) -> None:
    por_clave = {s.clave: s for s in SEGMENTOS_POR_DEFECTO}

    assert nombres.etiqueta_de_segmentos([por_clave[c] for c in claves]) == esperado


def pedido_por_segmento(
    textos: dict[str, int], nombres_: dict[str, str] | None = None
) -> PeticionCreacion:
    """Un pedido por segmento con el texto guardado de cada uno (RF-WM-22)."""
    return PeticionCreacion(
        previa=PeticionPrevia(
            seleccion=SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
            definicion_id=DEFINICION_ID,
            version=None,
            modo=ModoCampana.POR_SEGMENTO,
            mensajes_por_segmento={c: MensajePedido(t) for c, t in textos.items()},
        ),
        filtros=("dias_atraso:mayor_igual:0",),
        orden="-dias_atraso",
        horarios=("horario_1",),
        nombres=nombres_ or {},
    )


def entorno_de_tres_rangos(plantilla: str = PLANTILLA_SIMPLE) -> Entorno:
    """Preventiva y 31 a 60 con el texto 10, y 9 a 30 con el texto 11."""
    e = Entorno([producto(1, 0), producto(2, 40), producto(3, 20)])
    e.textos.agregar(10, UN_TEXTO)
    e.textos.agregar(11, OTRO_TEXTO)
    e.whatsmkt.configuracion = replace(e.whatsmkt.configuracion, plantilla_nombre=plantilla)
    return e


DE_TRES = {"preventiva": 10, "31_a_60": 10, "9_a_30": 11}


def test_criterio_17_el_nombre_de_la_clave_del_primer_segmento_nombra_la_union() -> None:
    e = entorno_de_tres_rangos()

    lote = e.servicio().crear(pedido_por_segmento(DE_TRES, {"preventiva": "Pedido"}))

    assert [c.nombre for c in lote.campanas] == ["Pedido", "Cobranza 9 a 30 días 2026.11.02"]


def test_criterio_17_el_nombre_con_la_clave_de_otro_segmento_del_grupo_se_ignora() -> None:
    e = entorno_de_tres_rangos()

    lote = e.servicio().crear(pedido_por_segmento(DE_TRES, {"31_a_60": "Otro"}))

    assert [c.nombre for c in lote.campanas] == [
        "Cobranza Preventiva y 31 a 60 días 2026.11.02",
        "Cobranza 9 a 30 días 2026.11.02",
    ]


def test_criterio_19_crear_un_lote_de_tres_rangos_con_dos_textos_da_dos_campanas_con_un_lote() -> (
    None
):
    e = entorno_de_tres_rangos()

    lote = e.servicio().crear(pedido_por_segmento(DE_TRES))

    assert len(lote.campanas) == 2
    assert {c.lote_id for c in lote.campanas} == {lote.lote_id}
    assert [[(s.clave, s.etiqueta) for s in c.segmentos] for c in lote.campanas] == [
        [("preventiva", "Preventiva"), ("31_a_60", "31 a 60 días")],
        [("9_a_30", "9 a 30 días")],
    ]
    # Lo que se guarda es lo que devuelve: la campana unida guarda sus dos segmentos.
    assert [s.clave for s in e.campanas.lotes[0].campanas[0].segmentos] == ["preventiva", "31_a_60"]


def test_criterio_19_una_campana_creada_en_modo_global_tiene_la_lista_vacia() -> None:
    e = Entorno([producto(1, 0), producto(2, 40)])
    e.textos.agregar(10, UN_TEXTO)

    lote = e.servicio().crear(
        PeticionCreacion(
            previa=PeticionPrevia(
                seleccion=SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
                definicion_id=DEFINICION_ID,
                version=None,
                mensaje=MensajePedido(10),
            ),
            filtros=("dias_atraso:mayor_igual:0",),
            orden="-dias_atraso",
            horarios=("horario_1",),
        )
    )

    [campana] = lote.campanas
    assert campana.segmentos == ()


# --- La API -------------------------------------------------------------------------------


@pytest.fixture
def cliente_api():
    e = Entorno([])
    e.textos.agregar(10, UN_TEXTO, nombre="Cobranza")
    e.textos.agregar(11, OTRO_TEXTO, nombre="Otro")
    app.dependency_overrides[obtener_servicio_creacion_whatsmkt] = e.servicio
    app.dependency_overrides[obtener_repositorio_campanas_whatsmkt] = lambda: e.campanas
    app.dependency_overrides[obtener_servicio_consulta_whatsmkt] = lambda: (
        ConsultaCampanasWhatsmktService(e.campanas)
    )
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = lambda: servicio_de_previa(
        e.productos, definicion(), textos=e.textos, whatsmkt=e.whatsmkt
    )
    app.dependency_overrides[obtener_servicio_informes_whatsmkt] = lambda: InformesWhatsmktService(
        e.campanas, leer_tabla_del_informe
    )
    app.dependency_overrides[obtener_servicio_gestion_whatsmkt] = lambda: (
        GestionCampanasWhatsmktService(e.campanas)
    )
    try:
        yield TestClient(app), e
    finally:
        app.dependency_overrides.clear()


POR_SEGMENTO_DE_TRES = {
    "fecha_envio": "2026-11-02",  # el corte: sin dias ajustados (RF-55)
    "modo": "por_segmento",
    "mensaje": None,
    "mensajes": {
        "preventiva": {"texto_guardado_id": 10},
        "31_a_60": {"texto_guardado_id": 10},
        "9_a_30": {"texto_guardado_id": 11},
    },
}
SEGMENTOS_UNION = [
    {"clave": "preventiva", "etiqueta": "Preventiva", "desde": None, "hasta": 0},
    {"clave": "31_a_60", "etiqueta": "31 a 60 días", "desde": 31, "hasta": 60},
]
SEGMENTOS_SOLO = [{"clave": "9_a_30", "etiqueta": "9 a 30 días", "desde": 9, "hasta": 30}]


def fijar_productos_de_tres(e: Entorno) -> None:
    e.productos = [producto(1, 0), producto(2, 40), producto(3, 20)]


def test_criterio_18_la_previsualizacion_trae_los_segmentos_de_cada_campana(cliente_api) -> None:
    client, e = cliente_api
    fijar_productos_de_tres(e)

    respuesta = client.post(RUTA_PREVIA, json=cuerpo_previa(**POR_SEGMENTO_DE_TRES))

    assert respuesta.status_code == 200, respuesta.text
    union, sola = respuesta.json()["campanas"]
    assert (union["segmento"], union["etiqueta_segmento"]) == ("preventiva", "Preventiva")
    assert union["segmentos"] == SEGMENTOS_UNION
    assert sola["segmentos"] == SEGMENTOS_SOLO
    assert (union["supervisores"], sola["supervisores"]) == (2, 0)


def test_criterio_15_la_api_da_el_segmento_de_cada_exclusion(cliente_api) -> None:
    """Criterio 15 en la API: la columna «Segmento» de §15.2 sale de la respuesta, no del núcleo."""
    client, e = cliente_api
    e.productos = [producto(1, 0, telefono=None), producto(2, 40)]  # sin telefono en preventiva

    respuesta = client.post(RUTA_PREVIA, json=cuerpo_previa(**POR_SEGMENTO_DE_TRES))

    assert respuesta.status_code == 200, respuesta.text
    [exclusion] = respuesta.json()["exclusiones_sin_campana"]
    assert exclusion.get("segmento") == "preventiva", exclusion


def test_criterio_15_el_detalle_da_el_segmento_de_las_exclusiones_de_la_campana_y_de_fuera(
    cliente_api,
) -> None:
    """D10 en el detalle: las de la campana unida y las de fuera del lote traen su segmento."""
    client, e = cliente_api
    # Preventiva tiene un producto que sale y otro que cuenta, asi que hay campana que lo recoja.
    e.productos = [
        producto(1, 0),
        producto(2, 40),
        producto(3, 10, telefono=None),  # 9_a_30 sin campana: fuera del lote
        producto(4, 0, telefono=None),  # preventiva: sale dentro de la campana unida
    ]
    creada = client.post(RUTA, json=cuerpo(**POR_SEGMENTO_DE_TRES))
    assert creada.status_code == 201, creada.text
    [union] = creada.json()  # preventiva y 31 a 60 comparten texto: una sola campana

    detalle = client.get(f"{RUTA}/{union['id']}").json()

    de_campana = detalle["exclusiones"]["exclusiones"]
    de_fuera = detalle["exclusiones_fuera_del_lote"]["exclusiones"]
    assert [(x["pagare"], x["segmento"]) for x in de_campana] == [(f"{4:018d}", "preventiva")]
    assert [(x["pagare"], x["segmento"]) for x in de_fuera] == [(f"{3:018d}", "9_a_30")]


def test_criterio_19_crear_responde_una_campana_unida_con_sus_segmentos_y_un_lote(
    cliente_api,
) -> None:
    client, e = cliente_api
    fijar_productos_de_tres(e)

    respuesta = client.post(RUTA, json=cuerpo(**POR_SEGMENTO_DE_TRES))

    assert respuesta.status_code == 201, respuesta.text
    union, sola = respuesta.json()
    assert union["lote_id"] == sola["lote_id"]
    assert union["segmento"] == "preventiva"
    assert union["segmentos"] == SEGMENTOS_UNION
    assert sola["segmentos"] == SEGMENTOS_SOLO


def test_criterio_3_en_la_api_el_primero_lleva_los_supervisores_y_el_otro_no(cliente_api) -> None:
    client, e = cliente_api
    fijar_productos_de_tres(e)

    union, sola = client.post(RUTA, json=cuerpo(**POR_SEGMENTO_DE_TRES)).json()

    assert (union["archivo"]["filas"], sola["archivo"]["filas"]) == (4, 1)


def test_criterio_19_la_lista_y_el_detalle_traen_los_segmentos(cliente_api) -> None:
    client, e = cliente_api
    fijar_productos_de_tres(e)
    creadas = client.post(RUTA, json=cuerpo(**POR_SEGMENTO_DE_TRES)).json()

    lista = client.get(RUTA).json()["campanas"]
    detalle = client.get(f"{RUTA}/{creadas[0]['id']}").json()

    por_id = {c["id"]: c for c in lista}
    assert por_id[creadas[0]["id"]]["segmentos"] == SEGMENTOS_UNION
    assert por_id[creadas[1]["id"]]["segmentos"] == SEGMENTOS_SOLO
    assert detalle["segmentos"] == SEGMENTOS_UNION


def test_criterio_20_una_campana_global_tiene_la_lista_vacia_en_la_api(cliente_api) -> None:
    client, e = cliente_api
    e.productos = [producto(1, 0)]

    [campana] = client.post(RUTA, json=cuerpo()).json()

    assert campana["segmentos"] == []
    assert campana["segmento"] is None


def test_criterio_20_una_campana_vieja_de_clave_antigua_tiene_los_limites_nulos(
    cliente_api,
) -> None:
    client, e = cliente_api
    fijar_productos_de_tres(e)
    [creada, _] = client.post(RUTA, json=cuerpo(**POR_SEGMENTO_DE_TRES)).json()
    # Una campana de antes de F11: su clave no es un rango de Cartera. Se simula en el doble.
    guardada = e.campanas.campanas[creada["id"]]
    vieja = type(guardada.segmentos[0])(clave="tramo_2", etiqueta="Tramo 2")
    e.campanas.campanas[creada["id"]] = replace(guardada, segmentos=(vieja,))

    lista = client.get(RUTA).json()["campanas"]

    [fila] = [c for c in lista if c["id"] == creada["id"]]
    assert (fila["segmento"], fila["segmento_desde"], fila["segmento_hasta"]) == (
        "tramo_2",
        None,
        None,
    )
    assert fila["segmentos"][0]["clave"] == "tramo_2"


def test_criterio_22_el_informe_de_una_campana_sin_supervisores_concilia_sus_productos(
    cliente_api,
) -> None:
    client, e = cliente_api
    e.productos = [producto(1, -3), producto(2, 5)]
    [_, sin_supervisores] = client.post(
        RUTA,
        json=cuerpo(
            fecha_envio="2026-11-02",  # el corte: sin dias ajustados (RF-55)
            modo="por_segmento",
            mensaje=None,
            mensajes={
                "preventiva": {"texto_guardado_id": 10},
                "1_a_8": {"texto_guardado_id": 11},
            },
        ),
    ).json()
    contenido = informe_xlsx(["51900000002"])

    respuesta = client.post(
        f"{RUTA}/{sin_supervisores['id']}/reportes",
        files={"archivo": ("informe.xlsx", contenido, MIME_XLSX)},
        data={},
    )

    assert respuesta.status_code == 201, respuesta.text
    conciliacion = respuesta.json()["conciliacion"]
    assert conciliacion["productos"] == {"cargados": 1, "enviados": 1, "no_enviados": 0}
    assert conciliacion["supervision"] == {"cargados": 0, "enviados": 0, "no_enviados": 0}
    assert conciliacion["sin_correspondencia"] == []


# --- La migracion, sin base: el SQL de subir y bajar --------------------------------------


def _configuracion() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def test_criterio_21_la_migracion_nueva_cuelga_de_a8c3_y_hay_una_sola_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())

    [_cabeza] = directorio.get_heads()
    assert directorio.get_revision(REVISION_NUEVA).down_revision == REVISION_ANTERIOR


def _sql(subir: bool) -> str:
    configuracion = _configuracion()
    configuracion.output_buffer = io.StringIO()
    if subir:
        command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{REVISION_NUEVA}", sql=True)
    else:
        command.downgrade(configuracion, f"{REVISION_NUEVA}:{REVISION_ANTERIOR}", sql=True)
    return configuracion.output_buffer.getvalue().lower()


# `\b`: «segmento» sin «_etiqueta», que es la otra columna.
def test_criterio_21_el_sql_de_subir_crea_segmentos_y_quita_las_dos_columnas() -> None:
    sql = _sql(subir=True)

    assert "segmentos" in sql
    assert "drop column segmento_etiqueta" in sql
    assert re.search(r"drop column segmento\b", sql)
    assert "%(" not in sql


def test_criterio_21_el_sql_de_bajar_repone_las_dos_columnas() -> None:
    sql = _sql(subir=False)

    assert re.search(r"add column segmento\b", sql)
    assert "add column segmento_etiqueta" in sql
    assert "%(" not in sql
