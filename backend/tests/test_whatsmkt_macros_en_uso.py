"""La regla de las macros en uso al guardar una version de una definicion de WhatsMKT (T-WM-B16).

El revisor real sobre un servicio de textos en memoria. La definicion de base: `número`, titular
(macro 1), vencimiento (2), cuota (3) y saldo (4). «Preventivo» usa las macros 1 y 3; «Cobranza»,
deshabilitado, la 3. Datos sinteticos.
"""

import pytest

from app.api.definiciones_columnas import obtener_registro_plataformas
from app.core.entities.plataformas import CambioDeVersion
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.plataformas.whatsmkt.contexto import (
    CLAVE_CONTEXTO_MENSAJE,
    contexto_mensaje,
)
from app.core.services.plataformas.whatsmkt.macros_en_uso import (
    MACRO_EN_USO_BORRAR,
    MACRO_EN_USO_MOVER,
    revisor_de_macros,
)
from app.core.services.plataformas.whatsmkt.plataforma import REGLAS_WHATSMKT
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from tests.textos_memoria import RepositorioTextosEnMemoria

BASE = ("número", "titular", "vencimiento", "cuota", "saldo")
AMBOS = "«Cobranza», «Preventivo»"


def textos_de_prueba() -> TextosGuardadosService:
    textos = TextosGuardadosService(
        RepositorioTextosEnMemoria(), RegistroContextosGuardados([contexto_mensaje(lambda: 1000)])
    )
    textos.crear(
        CLAVE_CONTEXTO_MENSAJE, "Preventivo", {"texto": "Hola [$MACRO1$], pagas [$MACRO3$]"}
    )
    cobranza = textos.crear(CLAVE_CONTEXTO_MENSAJE, "Cobranza", {"texto": "Pagas [$MACRO3$]"})
    textos.deshabilitar(cobranza.texto.id)
    return textos


def columnas(nombres: tuple[str, ...]) -> dict:
    """«nombre»: columna con ese nombre y contenido; «nombre=contenido» fija el contenido."""
    columnas = []
    for i, n in enumerate(nombres):
        nombre, _, contenido = n.partition("=")
        columnas.append({"nombre": nombre, "orden": i, "expresion": contenido or nombre})
    return {"columnas": columnas}


def cambio(nuevo, origenes, base=BASE) -> CambioDeVersion:
    return CambioDeVersion(1, 1, columnas(base), columnas(nuevo), origenes)


def revisar(nuevo, origenes, textos=None, base=BASE):
    revisor = revisor_de_macros(lambda: textos or textos_de_prueba())
    return [
        (p.codigo_contexto, dict(p.parametros), p.columna)
        for p in revisor(cambio(nuevo, origenes, base))
    ]


def borrar(n: int, lista: str):
    return (MACRO_EN_USO_BORRAR, {"n": n, "lista": lista}, None)


def mover(n: int, lista: str, columna: int):
    return (MACRO_EN_USO_MOVER, {"n": n, "lista": lista}, columna)


def test_borrar_una_macro_en_uso_dice_cuales_mensajes_la_usan() -> None:
    assert revisar(("número", "titular", "vencimiento", "saldo"), (0, 1, 2, 4)) == [
        borrar(4, AMBOS)
    ]


def test_borrar_una_macro_sin_uso_cambia_el_numero_de_la_que_sigue() -> None:
    assert revisar(("número", "titular", "cuota", "saldo"), (0, 1, 3, 4)) == [borrar(3, AMBOS)]


def test_borrar_la_ultima_sin_uso_se_guarda() -> None:
    assert revisar(("número", "titular", "vencimiento", "cuota"), (0, 1, 2, 3)) == []


def test_intercambiar_la_cuota_y_el_saldo_mueve_solo_la_que_se_usa() -> None:
    assert revisar(("número", "titular", "vencimiento", "saldo", "cuota"), (0, 1, 2, 4, 3)) == [
        mover(4, AMBOS, 4)
    ]


def test_insertar_antes_de_una_macro_en_uso_la_mueve_y_agregar_al_final_no() -> None:
    insertada = ("número", "titular", "vencimiento", "nueva", "cuota", "saldo")

    assert revisar(insertada, (0, 1, 2, None, 3, 4)) == [mover(4, AMBOS, 4)]
    assert revisar((*BASE, "nueva"), (0, 1, 2, 3, 4, None)) == []


def test_borrar_una_columna_y_poner_otra_en_su_lugar_no_cambia_ningun_numero() -> None:
    assert revisar(("número", "titular", "otra", "cuota", "saldo"), (0, 1, None, 3, 4)) == []


def test_con_varias_causas_sale_un_problema_por_cada_una_borrar_antes_que_mover() -> None:
    # Borra el vencimiento (que no se usa) y deja la cuota despues de una columna nueva.
    problemas = revisar(("número", "titular", "saldo", "nueva", "cuota"), (0, 1, 4, None, 3))

    assert problemas == [borrar(3, AMBOS), mover(4, AMBOS, 4)]


def test_dos_borrados_dan_dos_problemas_de_menor_a_mayor_y_la_columna_sin_efecto_no_sale() -> None:
    # Borra el titular y el vencimiento: la cuota pasa a la 2; solo se dice de las dos primeras.
    problemas = revisar(("número", "cuota", "saldo"), (0, 3, 4))

    assert problemas == [borrar(2, AMBOS), borrar(3, AMBOS)]


def test_cambiar_el_contenido_la_etiqueta_o_el_nombre_con_su_origen_se_guarda() -> None:
    assert revisar(("renombrada", "otro", "otro 2", "otro 3", "otro 4"), (0, 1, 2, 3, 4)) == []


def test_un_mensaje_con_una_macro_que_la_base_no_tiene_no_provoca_veto() -> None:
    textos = textos_de_prueba()
    textos.crear(CLAVE_CONTEXTO_MENSAJE, "Largo", {"texto": "Hola [$MACRO9$]"})

    assert revisar(("número", "titular", "vencimiento", "cuota"), (0, 1, 2, 3), textos) == []


def test_una_macro_que_solo_usa_una_version_anterior_no_cuenta() -> None:
    textos = textos_de_prueba()
    preventivo = next(t for t in textos.listar(CLAVE_CONTEXTO_MENSAJE) if t.nombre == "Preventivo")
    textos.agregar_version(preventivo.id, {"texto": "Hola [$MACRO1$]"})

    # Preventivo ya no usa la cuota; Cobranza (deshabilitado) si.
    assert revisar(("número", "titular", "vencimiento", "saldo"), (0, 1, 2, 4), textos) == [
        borrar(4, "«Cobranza»")
    ]


def test_con_todo_en_null_y_las_mismas_columnas_se_guarda_y_agregar_al_final_tambien() -> None:
    assert revisar(BASE, (None,) * 5) == []
    assert revisar((*BASE, "nueva"), (None,) * 6) == []


def test_con_todo_en_null_un_nombre_distinto_en_la_posicion_de_una_macro_en_uso_es_un_veto() -> (
    None
):
    assert revisar(("número", "titular", "vencimiento", "otra", "saldo"), (None,) * 5) == [
        borrar(4, AMBOS)
    ]


def test_una_columna_con_el_nombre_de_una_base_que_otra_nombra_como_origen_es_nueva() -> None:
    # La de la posicion 3 se llama «cuota» y no tiene origen, pero otra columna nombra la 3 como
    # origen: la de la posicion 3 es nueva, venga antes o despues de la que la nombra.
    despues = ("número", "titular", "vencimiento", "cuota", "saldo", "cuota")
    antes = ("número", "titular", "cuota", "cuota", "saldo")

    assert revisar(despues, (0, 1, 2, None, 4, 3)) == [mover(4, AMBOS, 5)]
    assert revisar(antes, (0, 1, 3, None, 4)) == [borrar(3, AMBOS)]


def test_sin_macros_borradas_ni_movidas_no_se_leen_los_textos() -> None:
    def textos():
        raise AssertionError("no debia leer los textos")

    revisor = revisor_de_macros(textos)

    assert revisor(cambio((*BASE, "nueva"), (0, 1, 2, 3, 4, None))) == []
    assert revisor(cambio(("a", "b", "c", "d", "e"), (0, 1, 2, 3, 4))) == []
    assert revisor(cambio(BASE, (None,) * 5)) == []


def test_borrar_la_ultima_si_lee_los_textos() -> None:
    lecturas = []
    textos = textos_de_prueba()
    revisor = revisor_de_macros(lambda: lecturas.append(1) or textos)

    revisor(cambio(("número", "titular", "vencimiento", "cuota"), (0, 1, 2, 3)))

    assert lecturas == [1]


def test_el_detalle_es_la_frase_en_espanol_con_sus_valores() -> None:
    revisor = revisor_de_macros(textos_de_prueba)

    borrado, movido = (
        revisor(cambio(("número", "titular", "vencimiento", "saldo"), (0, 1, 2, 4)))[0],
        revisor(cambio(("número", "titular", "vencimiento", "saldo", "cuota"), (0, 1, 2, 4, 3)))[0],
    )

    assert borrado.detalle == (
        f"No se puede borrar la columna 4 de la versión guardada: cambiaría las macros de {AMBOS}. "
        "Edita primero esos mensajes."
    )
    assert movido.detalle == (
        "Este cambio movería la columna 4 de la versión guardada: "
        f"cambiaría las macros de {AMBOS}. Edita primero esos mensajes."
    )


# --- Sin `origen` (D1): que columna es cual lo dice el contenido, no el nombre -------------------

# Con los encabezados por defecto, el nombre de cada columna es su posicion.
DEFECTO = (
    "número",
    "[$MACRO1$]=titular",
    "[$MACRO2$]=vencimiento",
    "[$MACRO3$]=cuota",
    "[$MACRO4$]=saldo",
)
NULOS = (None,) * 6


def test_con_encabezados_por_defecto_renumerados_borrar_una_intermedia_es_un_veto_de_borrar() -> (
    None
):
    sin_vencimiento = ("número", "[$MACRO1$]=titular", "[$MACRO2$]=cuota", "[$MACRO3$]=saldo")

    assert revisar(sin_vencimiento, NULOS[:4], base=DEFECTO) == [borrar(3, AMBOS)]


def test_sin_origen_mover_una_columna_en_uso_es_un_veto_de_mover() -> None:
    intercambiadas = ("número", "[$MACRO1$]=titular", "[$MACRO2$]=vencimiento", "[$MACRO3$]=saldo")

    assert revisar((*intercambiadas, "[$MACRO4$]=cuota"), NULOS[:5], base=DEFECTO) == [
        mover(4, AMBOS, 4)
    ]


def test_sin_origen_editar_el_contenido_o_solo_el_nombre_de_una_columna_en_uso_se_guarda() -> None:
    otro_contenido = (*DEFECTO[:3], "[$MACRO3$]=cuota nueva", DEFECTO[4])
    otro_nombre = (*DEFECTO[:3], "renombrada=cuota", DEFECTO[4])

    assert revisar(otro_contenido, NULOS[:5], base=DEFECTO) == []
    assert revisar(otro_nombre, NULOS[:5], base=DEFECTO) == []


def test_sin_origen_otro_nombre_y_contenido_en_la_posicion_de_una_macro_en_uso_es_un_veto() -> None:
    otra = (*DEFECTO[:3], "otra=otra cosa", DEFECTO[4])

    assert revisar(otra, NULOS[:5], base=DEFECTO) == [borrar(4, AMBOS)]


def test_sin_origen_dos_columnas_con_el_mismo_contenido_sin_mover_nada_se_guarda() -> None:
    iguales = ("número", "titular=x", "vencimiento=x", "cuota", "saldo")

    assert revisar(iguales, NULOS[:5], base=iguales) == []


def test_sin_origen_dos_columnas_iguales_y_renombradas_siguen_cada_una_en_su_lugar() -> None:
    base = ("número", "titular=x", "vencimiento=x", "cuota", "saldo")
    renombradas = ("número", "t2=x", "v2=x", "cuota", "saldo")

    assert revisar(renombradas, NULOS[:5], base=base) == []


def test_sin_origen_con_dos_candidatas_en_la_base_no_se_adivina_y_se_veta() -> None:
    # La columna nueva con el contenido «x» podria ser la 1 o la 2 de la base: no se elige ninguna.
    base = ("número", "a=x", "b=x", "cuota", "saldo")
    nuevo = ("número", "cuota", "saldo", "c=x")

    assert revisar(nuevo, NULOS[:4], base=base) == [borrar(2, AMBOS), borrar(3, AMBOS)]


def test_sin_origen_dos_columnas_nuevas_que_reclaman_la_misma_no_se_adivina_y_se_veta() -> None:
    # Dos copias de la cuota: ninguna es la cuota. La cuota queda sin descendiente y el titular
    # se mueve; el resultado es el mismo en cualquiera de las dos posiciones de las copias.
    copias = ("número", "p=cuota", "q=cuota", "titular", "vencimiento", "saldo")

    assert revisar(copias, NULOS, base=BASE) == [borrar(4, AMBOS), mover(2, "«Preventivo»", 3)]


def test_con_origen_duplicar_una_columna_no_confunde_a_la_original() -> None:
    al_final = (*BASE, "copia=cuota")
    antes = ("número", "titular", "vencimiento", "copia=cuota", "cuota", "saldo")

    assert revisar(al_final, (0, 1, 2, 3, 4, None)) == []
    assert revisar(antes, (0, 1, 2, None, 3, 4)) == [mover(4, AMBOS, 4)]


# --- Por el servicio de definiciones: el veto no escribe y el cambio en su lugar si -------------


def servicio_de_definiciones(repo):
    from app.core.services.contextos_texto import contexto_cartera
    from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
    from app.core.services.seleccion_cartera.campos import CatalogoCartera

    registro = RegistroPlataformas()
    registro.registrar(REGLAS_WHATSMKT, revisor_de_macros(textos_de_prueba))
    return DefinicionesColumnasService(repo, contexto_cartera(CatalogoCartera()), registro)


def definicion_de_cinco() -> dict:
    def columna(nombre, orden, expresion, **extra):
        return {
            "nombre": nombre,
            "orden": orden,
            "tipo": "texto",
            "expresion": {"nodos": expresion},
            "celda_texto": True,
            **extra,
        }

    def variable(nombre):
        return {"tipo": "variable", "nombre": nombre, "funciones": []}

    return {
        "nombre": "Contactos",
        "plataforma": "whatsmkt",
        "columnas": [
            columna("número", 0, [{"tipo": "texto", "valor": "51"}, variable("telefono")]),
            columna("[$MARCRO1$]", 1, [variable("titular")]),
            columna("[$MARCRO2$]", 2, [variable("fecha_vencimiento_cuota")]),
            columna("[$MARCRO3$]", 3, [variable("titular")]),
            columna("[$MARCRO4$]", 4, [variable("fecha_vencimiento_cuota")]),
        ],
    }


def test_el_servicio_veta_con_regla_de_la_plataforma_y_no_escribe_nada() -> None:
    from tests.definiciones_memoria import RepositorioEnMemoria

    repo = RepositorioEnMemoria()
    servicio = servicio_de_definiciones(repo)
    base = definicion_de_cinco()
    servicio.crear(base)
    sin_cuota = {**base, "columnas": [c for c in base["columnas"] if c["orden"] != 3]}
    for i, c in enumerate(sin_cuota["columnas"]):
        sin_cuota["columnas"][i] = {**c, "orden": i, "origen": [0, 1, 2, 4][i]}

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(1, sin_cuota)

    problema = error.value.problemas[0].problema
    assert (problema.codigo_contexto, dict(problema.parametros)) == (
        MACRO_EN_USO_BORRAR,
        {"n": 4, "lista": AMBOS},
    )
    assert repo.obtener(1).vigente.numero == 1


def test_el_servicio_guarda_el_cambio_en_su_lugar() -> None:
    from tests.definiciones_memoria import RepositorioEnMemoria

    repo = RepositorioEnMemoria()
    servicio = servicio_de_definiciones(repo)
    base = definicion_de_cinco()
    servicio.crear(base)
    renombrada = {
        **base,
        "columnas": [
            {**c, "origen": i, **({"etiqueta": f"E{i}"} if i else {})}
            for i, c in enumerate(base["columnas"])
        ],
    }

    assert servicio.agregar_version(1, renombrada).version.numero == 2


def test_el_registro_real_tiene_revisor_para_whatsmkt_y_para_ninguna_otra() -> None:
    registro = obtener_registro_plataformas()

    assert registro.revisor("whatsmkt") is not None
    assert registro.revisor("mowa_mes") is None
