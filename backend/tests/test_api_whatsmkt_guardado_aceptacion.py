"""Aceptacion de T-WM-B11 (fase 1): el resumen y el guardado conjunto, por HTTP.

Criterios 1 a 17 y 22 del corte, por `POST /whatsmkt/mensajes/resumen-guardado` y por los dos
`guardar-con-columnas`. La definicion y los textos son los dobles en memoria de `tests/`, con los
servicios reales de definiciones y de textos guardados.

ASUNCION A1 (ver `montar`): la firma del constructor de `GuardadoDeMensajeService` (y los nombres
de sus colaboradores) no esta en la interfaz del corte. Esa firma es lo unico que esta prueba
supone; todo lo demas va por HTTP. Escrito desde el corte, sin leer la solucion. Datos sinteticos:
no hay telefonos.
"""

import contextlib
import json
import re
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.definiciones_columnas import obtener_registro_plataformas
from app.core.entities.texto_enriquecido import LlamadaFuncion, NodoVariable
from app.core.entities.textos_guardados import TextoDeshabilitado
from app.core.entities.whatsmkt import ConfiguracionWhatsmkt
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.mapeo_campos.serializacion import definicion_a_dict
from app.core.services.plataformas.whatsmkt.contexto import contexto_mensaje
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria
from tests.test_whatsmkt_macros_aceptacion import columna_de_macro, columna_numero, definicion
from tests.textos_memoria import RepositorioTextosEnMemoria

RAIZ = Path(__file__).resolve().parents[2]
RESUMEN = "/whatsmkt/mensajes/resumen-guardado"
GUARDAR_EXISTENTE = "/whatsmkt/mensajes/{texto_id}/guardar-con-columnas"
GUARDAR_NUEVO = "/whatsmkt/mensajes/guardar-con-columnas"
CONTEXTO = "whatsmkt.mensaje"
MOMENTO = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)
TOPE = 500  # largo de prueba: los textos de estas pruebas no lo rozan
CARTERA = contexto_cartera(CatalogoCartera())
REGISTRO = RegistroContextosGuardados([contexto_mensaje(lambda: TOPE)])
NUMERO_DEL_CLIENTE = 99  # un numero de columna que el cliente inventa: el servidor no lo usa

# Definicion de WhatsMKT de partida: numero, macro 1 = titular y macro 2 = region con primeros.
# `fecha_vencimiento_cuota` no sirve: es de tipo fecha y el validador de definiciones lo rechaza.
BASE = definicion(
    columna_numero(),
    columna_de_macro(1, NodoVariable("titular", (), False)),
    columna_de_macro(2, NodoVariable("region", (LlamadaFuncion("primeros", (8,)),), False)),
)
CONTENIDO_BASE = definicion_a_dict(BASE, con_nombre=False)


# --- Cuerpos de la API -----------------------------------------------------------------------


def t(valor: str) -> dict:
    return {"tipo": "texto", "valor": valor}


def v(nombre: str, *funciones: dict) -> dict:
    return {"tipo": "variable", "nombre": nombre, "funciones": list(funciones)}


def f(nombre: str, *args: object) -> dict:
    return {"nombre": nombre, "args": list(args)}


def expresion(*nodos: dict) -> dict:
    return {"nodos": list(nodos)}


def resumen_de(texto_id, *nodos: dict, nombre=None, etiquetas=None) -> dict:
    cuerpo = {"texto_id": texto_id, "nombre": nombre, "expresion": expresion(*nodos)}
    if etiquetas is not None:
        cuerpo["etiquetas"] = etiquetas
    return cuerpo


def guardado_de(mundo, texto_id, *nodos: dict, version_base=1, **extra) -> dict:
    return {
        **resumen_de(texto_id, *nodos, **extra),
        "definicion_id": mundo.base,
        "version_base": version_base,
    }


# --- Montaje ----------------------------------------------------------------------------------


class ConfiguracionFalsa:
    """El repositorio de la configuracion: solo da la definicion por defecto."""

    def __init__(self, definicion_defecto_id: int | None) -> None:
        self.configuracion = replace(
            ConfiguracionWhatsmkt(actualizado_en=MOMENTO),
            definicion_defecto_id=definicion_defecto_id,
        )

    def obtener_configuracion(self):
        return self.configuracion


def montar(*, definiciones, textos, whatsmkt, candado=None):
    """ASUNCION A1: la firma de `GuardadoDeMensajeService` no esta en la interfaz del corte.

    Se supone `whatsmkt=` (la configuracion), `definiciones=` y `textos=` (los servicios reales
    de definiciones y de textos guardados) y `candado=` (la fabrica de candado del corte). Si la
    firma real difiere, se cambia SOLO esta funcion y se anota en el informe.
    """
    from app.core.services.plataformas.whatsmkt.guardado import GuardadoDeMensajeService

    return GuardadoDeMensajeService(
        whatsmkt=whatsmkt,
        definiciones=DefinicionesColumnasService(
            definiciones, CARTERA, obtener_registro_plataformas()
        ),
        textos=TextosGuardadosService(textos, REGISTRO),
        candado=candado or (lambda: contextlib.nullcontext()),
    )


def crear_mundo(*, defs=None, textos=None, con_definicion=True, candado=None):
    """Una definicion de WhatsMKT, un mensaje «Preventivo» en version 1 y el servicio montado."""
    from app.api.whatsmkt_mensajes import obtener_servicio_guardado_de_mensaje

    defs = defs if defs is not None else RepositorioEnMemoria()
    textos = textos if textos is not None else RepositorioTextosEnMemoria()
    base = defs.crear("Contactos WhatsMKT", CONTENIDO_BASE, "whatsmkt")
    preventivo = textos.crear(CONTEXTO, "Preventivo", {"texto": "Hola [$MACRO1$]"})
    whatsmkt = ConfiguracionFalsa(base.id if con_definicion else None)
    servicio = montar(definiciones=defs, textos=textos, whatsmkt=whatsmkt, candado=candado)
    app.dependency_overrides[obtener_servicio_guardado_de_mensaje] = lambda: servicio
    return SimpleNamespace(
        defs=defs,
        textos=textos,
        whatsmkt=whatsmkt,
        base=base.id,
        preventivo=preventivo.id,
        servicio=servicio,
    )


@pytest.fixture
def mundo():
    return crear_mundo()


@pytest.fixture
def http():
    return TestClient(app)


def problemas_de(respuesta) -> list[dict]:
    assert respuesta.status_code == 400, "un texto invalido no se guarda"
    assert respuesta.json()["codigo"] == "texto_guardado_invalido"
    return respuesta.json()["problemas"]


def versiones_de(mundo) -> tuple[int, int]:
    """(versiones de la definicion, versiones del mensaje) guardadas."""
    return (
        len(mundo.defs.obtener(mundo.base).versiones),
        len(mundo.textos.obtener(mundo.preventivo).versiones),
    )


# --- Resumen (criterios 1 a 8) -----------------------------------------------------------------


def test_criterio_01_columna_nueva_pide_versiones_y_la_columna_con_su_macro(http, mundo) -> None:
    cuerpo = resumen_de(
        mundo.preventivo,
        t("Hola "),
        v("titular", f("primeros", 4)),
        t(", tu cuota vence el "),
        v("region", f("primeros", 8)),
        etiquetas={"1": "Titular, con mayusculas"},
    )

    respuesta = http.post(RESUMEN, json=cuerpo)

    assert respuesta.status_code == 200
    datos = respuesta.json()
    assert datos["texto"] == "Hola [$MACRO3$], tu cuota vence el [$MACRO2$]"
    assert datos["mensaje"]["version_actual"] == 1
    assert datos["mensaje"]["version_nueva"] == 2
    assert datos["definicion"]["version_actual"] == 1
    assert datos["definicion"]["version_nueva"] == 2
    assert datos["nuevas"] == [{"macro": 3, "columna": 4, "etiqueta": "Titular, con mayusculas"}], (
        "la columna nueva lleva su macro, su columna (macro + 1) y la etiqueta enviada"
    )
    assert [r["macro"] for r in datos["reusadas"]] == [2]


def test_criterio_02_columna_identica_sale_en_reusadas_sin_version_nueva(http, mundo) -> None:
    respuesta = http.post(RESUMEN, json=resumen_de(mundo.preventivo, v("titular")))

    datos = respuesta.json()
    assert datos["nuevas"] == []
    assert [(r["macro"], r["columna"]) for r in datos["reusadas"]] == [(1, 2)]
    assert datos["definicion"]["version_nueva"] is None


def test_criterio_03_mensaje_nuevo_no_tiene_id_ni_version_actual(http, mundo) -> None:
    respuesta = http.post(
        RESUMEN, json=resumen_de(None, t("Hola "), v("titular", f("primeros", 4)), nombre="Nuevo")
    )

    datos = respuesta.json()
    assert datos["mensaje"]["id"] is None
    assert datos["mensaje"]["version_actual"] is None
    assert datos["mensaje"]["version_nueva"] == 1


def test_criterio_04_el_resumen_no_escribe_nada(http, mundo) -> None:
    antes = versiones_de(mundo)

    http.post(
        RESUMEN, json=resumen_de(mundo.preventivo, t("Hola "), v("titular", f("primeros", 4)))
    )

    assert versiones_de(mundo) == antes
    assert mundo.defs.obtener(mundo.base).vigente.numero == 1
    assert mundo.textos.obtener(mundo.preventivo).vigente.numero == 1
    assert len(mundo.textos.textos) == 1, "no se creo ningun texto"


def test_criterio_05_sin_definicion_solo_texto_y_whatsapp_da_definicion_nula() -> None:
    mundo = crear_mundo(con_definicion=False)
    http = TestClient(app)

    ok = http.post(RESUMEN, json=resumen_de(mundo.preventivo, t("Hola, gracias. "), v("whatsapp")))
    assert ok.status_code == 200
    assert ok.json()["definicion"] is None

    con_variable = http.post(RESUMEN, json=resumen_de(mundo.preventivo, v("titular")))
    [problema] = problemas_de(con_variable)
    assert problema["codigo"] == "variable_desconocida"


@pytest.mark.parametrize(
    "nodo",
    [
        v("macro1", f("primeros", 2)),  # una funcion sobre una macro escrita
        v("whatsapp", f("primeros", 2)),  # una funcion sobre el enlace de WhatsApp
        v("titular", f("funcion_que_no_existe")),  # una funcion que no existe
        v("titular", f("primeros", "dos")),  # un parametro que no vale
    ],
)
def test_criterio_06_expresion_que_no_vale_da_400_y_no_escribe(http, mundo, nodo) -> None:
    antes = versiones_de(mundo)

    respuesta = http.post(RESUMEN, json=resumen_de(mundo.preventivo, t("Hola "), nodo))

    assert problemas_de(respuesta), "el problema va en la respuesta"
    assert versiones_de(mundo) == antes


def test_criterio_07_mas_de_cinco_macros_da_400_en_el_resumen_y_en_el_guardado(http, mundo) -> None:
    # Seis macros distintas: la titular ya existe (macro 1) y las otras cinco son columnas nuevas.
    nodos = [
        t("Hola "),
        v("titular"),
        v("telefono"),
        v("documento_numero"),
        v("moneda"),
        v("agencia"),
        v("region"),
    ]
    antes = versiones_de(mundo)

    resumen = http.post(RESUMEN, json=resumen_de(mundo.preventivo, *nodos))
    guardado = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, *nodos),
    )

    for respuesta in (resumen, guardado):
        [problema] = problemas_de(respuesta)
        assert problema["codigo"] == "regla_del_contexto"
        assert problema["codigo_contexto"] == "demasiadas_macros"
        assert problema["parametros"] == {"n": 6, "maximo": 5}
    assert versiones_de(mundo) == antes, "el guardado rechazado no escribe nada"


@pytest.mark.parametrize(
    ("etiqueta", "codigo"),
    [("", 422), ("   ", 422), ("x" * 121, 422), ("x" * 120, 200)],
)
def test_criterio_08_la_etiqueta_se_valida_por_largo_y_vacio(http, mundo, etiqueta, codigo) -> None:
    respuesta = http.post(
        RESUMEN,
        json=resumen_de(
            mundo.preventivo, t("Hola "), v("titular", f("primeros", 4)), etiquetas={"1": etiqueta}
        ),
    )

    assert respuesta.status_code == codigo
    if codigo == 200:
        assert respuesta.json()["nuevas"][0]["etiqueta"] == "x" * 120


def test_criterio_08_sin_etiqueta_la_columna_nueva_va_sin_ella(http, mundo) -> None:
    respuesta = http.post(
        RESUMEN, json=resumen_de(mundo.preventivo, t("Hola "), v("titular", f("primeros", 4)))
    )

    assert respuesta.json()["nuevas"][0]["etiqueta"] is None


def test_la_misma_variable_dos_veces_vale_la_etiqueta_de_su_primer_nodo(http, mundo) -> None:
    # Sin numero de criterio: la interfaz del corte fija «vale la etiqueta del primer nodo».
    respuesta = http.post(
        RESUMEN,
        json=resumen_de(
            mundo.preventivo,
            t("Hola "),
            v("titular", f("primeros", 4)),
            t(" y "),
            v("titular", f("primeros", 4)),
            etiquetas={"1": "Primera", "3": "Segunda"},
        ),
    )

    datos = respuesta.json()
    assert [c["etiqueta"] for c in datos["nuevas"]] == ["Primera"], "una columna, con la primera"


# --- Guardado (criterios 9 a 13, 15 a 17) ------------------------------------------------------


def test_criterio_09_guarda_definicion_y_mensaje_igual_que_el_resumen_previo(http, mundo) -> None:
    nodos = (t("Hola "), v("titular", f("primeros", 4)), t(", tu cuota vence el "))
    nodos = (*nodos, v("region", f("primeros", 8)))
    resumen = http.post(RESUMEN, json=resumen_de(mundo.preventivo, *nodos)).json()

    guardado = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, *nodos),
    )

    assert guardado.status_code == 200
    assert guardado.json() == resumen, "lo guardado es lo que el resumen dijo que se guardaria"
    definicion_v2 = mundo.defs.obtener(mundo.base).vigente
    assert definicion_v2.numero == 2
    assert len(definicion_v2.contenido["columnas"]) == 4, "la columna nueva va al final"
    assert mundo.textos.obtener(mundo.preventivo).vigente.contenido["texto"] == (
        "Hola [$MACRO3$], tu cuota vence el [$MACRO2$]"
    )


class DefinicionesRegistradas(RepositorioEnMemoria):
    def __init__(self, diario: list) -> None:
        super().__init__()
        self.diario = diario

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        self.diario.append(("definicion",))
        return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)


class TextosRegistrados(RepositorioTextosEnMemoria):
    def __init__(self, diario: list, defs: RepositorioEnMemoria) -> None:
        super().__init__()
        self.diario = diario
        self.defs = defs

    def agregar_version(self, texto_id, contenido):
        # Al escribir el mensaje, la definicion nueva ya tiene que estar vigente.
        vigente = max(d.vigente.numero for d in self.defs.definiciones.values())
        self.diario.append(("mensaje", vigente))
        return super().agregar_version(texto_id, contenido)


def test_criterio_10_la_definicion_se_escribe_antes_que_el_mensaje(http) -> None:
    diario: list = []
    defs = DefinicionesRegistradas(diario)
    mundo = crear_mundo(defs=defs, textos=TextosRegistrados(diario, defs))

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular", f("primeros", 4))),
    )

    assert respuesta.status_code == 200
    assert diario == [("definicion",), ("mensaje", 2)]


def test_criterio_11_sin_columnas_nuevas_solo_se_escribe_el_mensaje(http, mundo) -> None:
    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular")),
    )

    assert respuesta.status_code == 200
    assert respuesta.json()["definicion"]["version_nueva"] is None
    assert len(mundo.defs.obtener(mundo.base).versiones) == 1, "no se agrego version de definicion"
    assert mundo.textos.obtener(mundo.preventivo).vigente.numero == 2


def test_criterio_12_409_si_la_version_base_ya_no_es_la_vigente(http, mundo) -> None:
    mundo.defs.agregar_version(mundo.base, CONTENIDO_BASE)  # otro guardado: ahora es la 2

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular", f("primeros", 4))),
    )

    assert respuesta.status_code == 409
    assert respuesta.json() == {
        "detail": respuesta.json()["detail"],
        "codigo": "definicion_desactualizada",
        "definicion_id": mundo.base,
        "nombre": "Contactos WhatsMKT",
        "version": 2,
    }
    assert len(mundo.defs.obtener(mundo.base).versiones) == 2, "no escribio la definicion"
    assert mundo.textos.obtener(mundo.preventivo).vigente.numero == 1, "no escribio el mensaje"


def test_criterio_12_409_si_la_definicion_por_defecto_cambio_de_id(http, mundo) -> None:
    otra = mundo.defs.crear("Contactos WhatsMKT bis", CONTENIDO_BASE, "whatsmkt")
    mundo.whatsmkt.configuracion = replace(
        mundo.whatsmkt.configuracion, definicion_defecto_id=otra.id
    )

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular", f("primeros", 4))),
    )

    assert respuesta.status_code == 409
    assert respuesta.json()["codigo"] == "definicion_desactualizada"
    assert respuesta.json()["definicion_id"] == otra.id, "da la definicion de ahora"
    assert respuesta.json()["version"] == 1


def test_criterio_12_409_sin_definicion_por_defecto_da_los_tres_nulos(http, mundo) -> None:
    mundo.whatsmkt.configuracion = replace(mundo.whatsmkt.configuracion, definicion_defecto_id=None)

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular", f("primeros", 4))),
    )

    assert respuesta.status_code == 409
    datos = respuesta.json()
    assert (datos["codigo"], datos["definicion_id"], datos["nombre"], datos["version"]) == (
        "definicion_desactualizada",
        None,
        None,
        None,
    )


class TextosQueFallan(RepositorioTextosEnMemoria):
    """Simula la carrera: el mensaje se rechaza justo despues de escribir la definicion."""

    def agregar_version(self, texto_id, contenido):
        raise TextoDeshabilitado(texto_id)


def test_criterio_13_si_solo_se_guardo_la_definicion_lo_dice_y_el_resumen_lo_reusa(
    http,
) -> None:
    mundo = crear_mundo(textos=TextosQueFallan())
    nodos = (t("Hola "), v("titular", f("primeros", 4)))

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, *nodos),
    )

    assert respuesta.status_code == 409, "el error del mensaje, con su estado de siempre"
    assert respuesta.json()["codigo"] == "texto_guardado_deshabilitado"
    assert respuesta.json()["definicion_guardada"] == {
        "id": mundo.base,
        "nombre": "Contactos WhatsMKT",
        "version": 2,
    }
    assert len(mundo.defs.obtener(mundo.base).versiones) == 2, "la definicion quedo escrita"

    resumen = http.post(RESUMEN, json=resumen_de(mundo.preventivo, *nodos)).json()
    assert resumen["nuevas"] == [], "la columna ya existe: un resumen nuevo la reusa"
    assert [r["columna"] for r in resumen["reusadas"]] == [4]


def test_criterio_15_crear_guarda_un_mensaje_nuevo_en_version_uno(http, mundo) -> None:
    respuesta = http.post(
        GUARDAR_NUEVO,
        json={
            "nombre": "Mensaje nuevo",
            "expresion": expresion(t("Hola "), v("titular", f("primeros", 4))),
            "definicion_id": mundo.base,
            "version_base": 1,
        },
    )

    assert respuesta.status_code == 200
    nuevo = respuesta.json()["mensaje"]
    assert nuevo["version_nueva"] == 1
    creado = mundo.textos.obtener(nuevo["id"])
    assert (creado.contexto, creado.nombre, creado.vigente.numero) == (CONTEXTO, "Mensaje nuevo", 1)


@pytest.mark.parametrize("nombre", [None, "Preventivo"], ids=["sin_nombre", "repetido"])
def test_criterio_15_crear_sin_nombre_valido_no_escribe_nada(http, mundo, nombre) -> None:
    antes = versiones_de(mundo)
    cuerpo = {
        "expresion": expresion(t("Hola "), v("titular", f("primeros", 4))),
        "definicion_id": mundo.base,
        "version_base": 1,
    }
    if nombre is not None:
        cuerpo["nombre"] = nombre

    respuesta = http.post(GUARDAR_NUEVO, json=cuerpo)

    assert respuesta.status_code >= 400, "sin nombre valido el guardado se rechaza"
    assert versiones_de(mundo) == antes
    assert len(mundo.textos.textos) == 1, "no se creo ningun mensaje"


def test_criterio_15_crear_con_nombre_repetido_responde_409(http, mundo) -> None:
    respuesta = http.post(
        GUARDAR_NUEVO,
        json={
            "nombre": "Preventivo",
            "expresion": expresion(t("Hola ")),
            "definicion_id": mundo.base,
            "version_base": 1,
        },
    )

    assert respuesta.status_code == 409
    assert respuesta.json()["codigo"] == "nombre_repetido"


def test_criterio_16_texto_inexistente_o_de_otro_contexto_da_404_sin_escribir(http, mundo) -> None:
    ajeno = mundo.textos.crear("otro.contexto", "Ajeno", {"texto": "x"})
    antes = versiones_de(mundo)

    for texto_id in (999, ajeno.id):
        respuesta = http.post(
            GUARDAR_EXISTENTE.format(texto_id=texto_id),
            json=guardado_de(mundo, texto_id, t("Hola "), v("titular", f("primeros", 4))),
        )
        assert respuesta.status_code == 404
    assert versiones_de(mundo) == antes


def test_criterio_16_texto_deshabilitado_da_409_sin_escribir_la_definicion(http, mundo) -> None:
    mundo.textos.deshabilitar(mundo.preventivo)

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular", f("primeros", 4))),
    )

    assert respuesta.status_code == 409
    assert respuesta.json()["codigo"] == "texto_guardado_deshabilitado"
    assert len(mundo.defs.obtener(mundo.base).versiones) == 1


def test_criterio_17_el_servidor_numera_las_columnas_aunque_el_cliente_mande_otras(
    http, mundo
) -> None:
    cuerpo = guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular", f("primeros", 4)))
    cuerpo.update({"nuevas": [{"macro": NUMERO_DEL_CLIENTE, "columna": NUMERO_DEL_CLIENTE}]})

    respuesta = http.post(GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo), json=cuerpo)

    assert respuesta.status_code == 200
    assert respuesta.json()["nuevas"][0]["macro"] == 3
    assert mundo.textos.obtener(mundo.preventivo).vigente.contenido["texto"] == ("Hola [$MACRO3$]")


# --- Contrato (criterio 22) ---------------------------------------------------------------------


def test_criterio_22_el_contrato_tiene_las_rutas_nuevas_y_nombres_con_whatsmkt() -> None:
    contrato = json.loads((RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8"))
    rutas = contrato["paths"]
    for ruta in (RESUMEN, "/whatsmkt/mensajes/{texto_id}/guardar-con-columnas", GUARDAR_NUEVO):
        assert ruta in rutas, f"falta {ruta} en contratos/openapi.json"

    esquemas = contrato["components"]["schemas"]
    referencia = rutas[RESUMEN]["post"]["responses"]["200"]["content"]["application/json"][
        "schema"
    ]["$ref"]
    assert referencia.endswith("/ResumenGuardadoWhatsmktRespuesta")
    assert "ResumenGuardadoWhatsmktRespuesta" in esquemas

    # Los esquemas nuevos son los que alcanzan las rutas nuevas y no alcanza ninguna otra ruta (lo
    # compartido, como `ExpresionEntrada` o `HTTPValidationError`, no cuenta). Se sigue cada $ref
    # hasta el final, porque un modelo anidado no aparece en la ruta.
    nuevas = {r: d for r, d in rutas.items() if r.startswith(RUTA_BASE)}
    resto = {r: d for r, d in rutas.items() if not r.startswith(RUTA_BASE)}
    assert nuevas, "hay rutas nuevas"
    nuevos = _alcanzables(nuevas, esquemas) - _alcanzables(resto, esquemas)
    assert "ResumenGuardadoWhatsmktRespuesta" in nuevos
    assert all("Whatsmkt" in n for n in nuevos), f"un esquema nuevo sin el sufijo: {nuevos}"
    assert not [n for n in esquemas if re.search(r"_\d+$", n)], "no repite un nombre de otro modulo"


RUTA_BASE = "/whatsmkt/mensajes"


def _referencias(objeto) -> set[str]:
    return set(re.findall(r"#/components/schemas/([^\"]+)", json.dumps(objeto)))


def _alcanzables(rutas: dict, esquemas: dict) -> set[str]:
    """Los nombres de esquema que alcanzan esas rutas, siguiendo cada `$ref` anidado."""
    pendientes = list(_referencias(rutas))
    vistos: set[str] = set()
    while pendientes:
        nombre = pendientes.pop()
        if nombre in vistos or nombre not in esquemas:
            continue
        vistos.add(nombre)
        pendientes.extend(_referencias(esquemas[nombre]))
    return vistos
