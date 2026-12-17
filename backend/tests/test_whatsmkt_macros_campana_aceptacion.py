"""Aceptacion de T-WM-F12: el archivo de cada campana lleva solo las macros de su mensaje.

RF-WM-53, RF-WM-15 y RF-WM-17 (criterios 1 a 17 del corte, y el 11 como invariante). Se escribio
desde los criterios, sin leer la solucion. Pasa por la API (`TestClient`) sobre los dobles de
`tests/ayudas`, asi que no depende de la firma interna de `armar`; el invariante del criterio 11
se cubre con casos generados con `random` y semilla fija. El criterio 18 (la columna y la migracion
en PostgreSQL) va en `test_whatsmkt_macros_campana_postgres_aceptacion.py`. Telefonos 900000xxx.

T-WM-B15 (2026-12-15, D1): las macros van por orden de aparicion en el mensaje, no por el de la
definicion. Las pruebas que codificaban el orden de la definicion se actualizaron, y los generadores
de la invariante usan el orden del texto. Los casos nuevos del ejemplo del corte estan en
`test_whatsmkt_macros_aparicion_aceptacion.py`, y aqui, los que cruzan HTTP.
"""

import io
import random
import re
from dataclasses import replace
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient

from app.api.whatsmkt_campanas import (
    obtener_repositorio_campanas_whatsmkt,
    obtener_servicio_consulta_whatsmkt,
    obtener_servicio_creacion_whatsmkt,
    obtener_servicio_previa_whatsmkt,
)
from app.core.entities.cartera import TipoDato
from app.core.entities.mapeo import CampoSalida, DefinicionCarga
from app.core.entities.whatsmkt import CLAVES_SEGMENTOS, CodigoWhatsmkt
from app.core.entities.whatsmkt_campana import ArchivoGuardado
from app.core.services.plataformas.whatsmkt import mensaje as reglas
from app.core.services.plataformas.whatsmkt.consulta import ConsultaCampanasWhatsmktService
from app.core.services.seleccion_cartera.campos import CAMPOS_BASE
from app.main import app
from tests.ayudas import campanas_whatsmkt_falsas as falsas
from tests.ayudas.campanas_whatsmkt_falsas import Entorno
from tests.ayudas.previa_whatsmkt_falsos import DEFINICION_ID, servicio_de_previa
from tests.test_whatsmkt_contacto_servicios_aceptacion import RepositorioContactoEnMemoria
from tests.test_whatsmkt_contactos import armar as armar_contactos

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "f6a2c9e4b138"  # la cabeza antes de T-WM-F12 (segmentos de WhatsMKT)

RUTA_PREVIA = "/whatsmkt/campanas/previsualizacion"
RUTA_CAMPANAS = "/whatsmkt/campanas"
# Encabezado por defecto literal (errata MARCRO): cambiar la constante de la app no pasa en verde.
ENC1, ENC2, ENC3, ENC4 = "[$MARCRO1$]", "[$MARCRO2$]", "[$MARCRO3$]", "[$MARCRO4$]"

# Las cuatro macros de la API falsa (docs/whatsmkt-interfaz.md §14.5), en el orden de la definicion.
# Columnas reales del catalogo de cartera (ingesta_sabana/catalogo.py); otras no se aceptan.
VENCIMIENTO, CUOTA, SALDO = "fecha_vencimiento_cuota", "monto_cuota", "saldo_capital_pendiente"
MACROS = ("titular", VENCIMIENTO, CUOTA, SALDO)
# Los alias de las pruebas: «vencimiento», «cuota» y «saldo» dicen la columna que se lee.
REALES = {"vencimiento": VENCIMIENTO, "cuota": CUOTA, "saldo": SALDO}
ETIQUETAS = {"titular": "Titular", VENCIMIENTO: "Vencimiento", CUOTA: "Cuota", SALDO: "Saldo"}
WHATSAPP = "900000123"
ENLACE = "https://wa.me/+51900000123"
TEXTO_ID = 10
USA_1_2_4 = "Hola [$MACRO1$], vence [$MACRO2$], saldo [$MACRO4$]. INFO por [whatsapp]"
RENUMERADO_1_2_4 = f"Hola [$MACRO1$], vence [$MACRO2$], saldo [$MACRO3$]. INFO por {ENLACE}"

SEMILLA = 20261213
CASOS = 400
CASOS_ARCHIVO = 120  # cada caso arma un archivo real: son mas caros que renumerar
FILAS_POR_CASO = 5
MAX_MACROS = 8
MAX_REPETICIONES = 3
# Lo que muestra la ficha de una campana de antes: el mensaje sin renumerar, con su enlace.
ANTES_RENDERIZADO = f"Hola [$MACRO1$], vence [$MACRO2$], saldo [$MACRO4$]. INFO por {ENLACE}"
ARCHIVO_DE_ANTES = (
    b"numero;[$MARCRO1$];[$MARCRO2$];[$MARCRO3$];[$MARCRO4$]\n51900000001;Titular 1\n"
)


def definicion_de_cuatro(*, encabezados=None, defectos=None) -> DefinicionCarga:
    """`número` y las cuatro macros, con encabezado por defecto salvo los que se den."""
    encabezados = {REALES.get(k, k): v for k, v in (encabezados or {}).items()}
    defectos = {REALES.get(k, k): v for k, v in (defectos or {}).items()}
    campos = [CampoSalida(nombre="número", plantilla="51[@telefono]")]
    for n, campo in enumerate(MACROS, 1):
        campos.append(
            CampoSalida(
                nombre=encabezados.get(campo, f"[$MARCRO{n}$]"),
                plantilla=f"[@{campo}]",
                etiqueta=ETIQUETAS[campo],
                valor_por_defecto=defectos.get(campo),
            )
        )
    return DefinicionCarga(nombre="WhatsMKT macros", campos=tuple(campos))


def producto(i: int, dias: int | None = 0, **cambios) -> dict:
    cambios = {REALES.get(k, k): v for k, v in cambios.items()}
    base = {
        "pagare": f"{i:018d}",
        "telefono": f"900000{i:03d}",
        "titular": f"Titular {i}",
        VENCIMIENTO: f"{i:02d}/11/2026",
        CUOTA: f"{i}0.50",
        SALDO: f"{i}00.00",
        "dias_atraso": dias,
    }
    return {**base, **cambios}


@pytest.fixture
def cliente(monkeypatch):
    e = Entorno([])
    e.contacto = RepositorioContactoEnMemoria(WHATSAPP)  # el compartido (T-WM-B17)
    e.textos.agregar(TEXTO_ID, USA_1_2_4)
    estado = {"definicion": definicion_de_cuatro()}
    # El Entorno lee la definicion por su nombre de modulo: se cambia por la del pedido.
    monkeypatch.setattr(falsas, "definicion", lambda: estado["definicion"])
    app.dependency_overrides[obtener_servicio_creacion_whatsmkt] = e.servicio
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = lambda: servicio_de_previa(
        e.productos,
        estado["definicion"],
        textos=e.textos,
        whatsmkt=e.whatsmkt,
        contacto=e.contacto,
    )
    app.dependency_overrides[obtener_repositorio_campanas_whatsmkt] = lambda: e.campanas
    app.dependency_overrides[obtener_servicio_consulta_whatsmkt] = lambda: (
        ConsultaCampanasWhatsmktService(e.campanas)
    )
    try:
        yield TestClient(app), e, estado
    finally:
        app.dependency_overrides.clear()


def cuerpo_previa(**cambios) -> dict:
    base = {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-02",
        "cantidad": 1000,
        "definicion": {"id": DEFINICION_ID},
        "modo": "global",
        "mensaje": {"texto_guardado_id": TEXTO_ID},
        "mensajes": dict.fromkeys(CLAVES_SEGMENTOS, {"texto_guardado_id": TEXTO_ID}),
    }
    return {**base, **cambios}


def cuerpo_crear(**cambios) -> dict:
    base = {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-03",
        "cantidad": 1000,
        "filtros": ["dias_atraso:mayor_igual:0"],
        "orden": "-dias_atraso",
        "definicion": {"id": DEFINICION_ID},
        "modo": "global",
        "mensaje": {"texto_guardado_id": TEXTO_ID},
        "horarios": ["horario_1"],
    }
    return {**base, **cambios}


def modo_por_segmento(textos: dict[str, int] | None = None) -> dict:
    """Un mensaje por segmento; el que no se nombra usa el texto por defecto."""
    textos = textos or {}
    mensajes = {c: {"texto_guardado_id": textos.get(c, TEXTO_ID)} for c in CLAVES_SEGMENTOS}
    return {"modo": "por_segmento", "mensaje": None, "mensajes": mensajes}


def previa_cruda(cliente, productos, **cambios):
    client, e, _ = cliente
    e.productos = productos
    return client.post(RUTA_PREVIA, json=cuerpo_previa(**cambios))


def previa(cliente, productos, **cambios) -> dict:
    respuesta = previa_cruda(cliente, productos, **cambios)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def crear(cliente, productos, **cambios) -> list[dict]:
    client, e, _ = cliente
    e.productos = productos
    respuesta = client.post(RUTA_CAMPANAS, json=cuerpo_crear(**cambios))
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def nombres(cabeceras) -> list[str]:
    return [c["nombre"] for c in cabeceras]


def filas_de_producto(campana) -> list[list]:
    return [f["celdas"] for f in campana["muestra"] if not f["supervision"]]


def filas_de_supervision(campana) -> list[list]:
    return [f["celdas"] for f in campana["muestra"] if f["supervision"]]


# --- Renumeracion del texto (RF-WM-17, RF-WM-53) ----------------------------------------------


def test_renumerar_cambia_cada_aparicion_y_deja_el_resto_igual() -> None:
    texto = "Hola [$MACRO4$], [whatsapp], [$MACRO1$] y otra vez [$MACRO4$]. Gracias."

    assert reglas.renumerar(texto, (1, 2, 4)) == (
        "Hola [$MACRO3$], [whatsapp], [$MACRO1$] y otra vez [$MACRO3$]. Gracias."
    )


def test_renumerar_deja_tal_cual_la_macro_que_el_archivo_no_lleva() -> None:
    assert reglas.renumerar("Hola [$MACRO3$] y [$MACRO4$]", (1, 4)) == (
        "Hola [$MACRO3$] y [$MACRO2$]"
    )


def test_renumerar_un_mensaje_sin_macros_devuelve_el_mismo_texto() -> None:
    assert reglas.renumerar("Hola, INFO por [whatsapp]", ()) == "Hola, INFO por [whatsapp]"


# --- Invariante del criterio 11, con casos generados ------------------------------------------


def caso_aleatorio(rng: random.Random):
    """Una definicion de hasta MAX_MACROS macros, un mensaje que usa algunas (en cualquier orden,
    repetidas, con [whatsapp] o sin el) y filas con valores vacios o que parecen marcadores."""
    cantidad = rng.randint(1, MAX_MACROS)
    usadas = sorted(rng.sample(range(1, cantidad + 1), rng.randint(0, cantidad)))
    marcas = [f"[$MACRO{n}$]" for n in usadas for _ in range(rng.randint(1, MAX_REPETICIONES))]
    rng.shuffle(marcas)
    partes = ["Hola", *marcas, "fin."]
    for _ in range(rng.randint(0, 2)):
        partes.insert(rng.randint(0, len(partes)), "[whatsapp]")
    texto = " ".join(partes)
    valores = ("", None, "Valor", "[$MACRO2$]", "[whatsapp]")
    filas = [tuple(rng.choice(valores) for _ in range(cantidad)) for _ in range(FILAS_POR_CASO)]
    numero = rng.choice((None, f"900000{rng.randint(0, 999):03d}"))
    # El orden en que el texto nombra cada macro, que es el que da el archivo (T-WM-B15, RF-WM-53).
    orden = list(dict.fromkeys(int(n) for n in re.findall(r"\[\$MACRO(\d+)\$\]", texto)))
    return texto, orden, filas, numero


def test_invariante_la_vista_con_las_macros_del_archivo_es_la_de_todas_las_columnas() -> None:
    rng = random.Random(SEMILLA)
    fallos = []
    con_salto = 0
    for indice in range(CASOS):
        texto, orden, filas, numero = caso_aleatorio(rng)
        renumerado = reglas.renumerar(texto, orden)
        con_salto += orden != list(range(1, len(orden) + 1))
        for fila in filas:
            del_archivo = [fila[n - 1] for n in orden]
            esperado = reglas.vista(texto, fila, numero)
            obtenido = reglas.vista(renumerado, del_archivo, numero)
            if obtenido != esperado:
                fallos.append((indice, texto, orden, fila, obtenido, esperado))

    assert fallos == [], f"{len(fallos)} filas distintas; la primera: {fallos[:1]}"
    # El generador tiene que cubrir el caso que importa: macros fuera de orden o saltadas.
    assert con_salto > 0, "ningun caso salto ni desordeno una macro: no ejercita la renumeracion"


# Las plantillas solo aceptan columnas del catalogo de cartera (CAMPOS_BASE): de texto, sin telefono
# ni pagare, que son las columnas auxiliares del archivo.
CAMPOS_MACRO = tuple(
    nombre
    for nombre, tipo in CAMPOS_BASE.items()
    if tipo is TipoDato.TEXTO and nombre not in ("telefono", "pagare")
)


def definicion_generica(campos_macro: tuple[str, ...]) -> DefinicionCarga:
    """`número` y una macro por cada campo de cartera, con su encabezado por defecto."""
    campos = [CampoSalida(nombre="número", plantilla="51[@telefono]")]
    campos += [
        CampoSalida(nombre=f"[$MARCRO{k}$]", plantilla=f"[@{campo}]")
        for k, campo in enumerate(campos_macro, 1)
    ]
    return DefinicionCarga(nombre="WhatsMKT invariante", campos=tuple(campos))


def test_invariante_sobre_el_archivo_que_arma_el_servicio_real() -> None:
    # Criterio 11 sobre el ArchivoContactos real (y no solo sobre renumerar): para cada fila del
    # archivo, el mensaje renumerado con sus macros es el mensaje original con todas las columnas.
    rng = random.Random(SEMILLA)
    fallos = []
    comparadas = 0
    con_salto = 0
    for indice in range(CASOS_ARCHIVO):
        texto, orden, filas, _ = caso_aleatorio(rng)
        campos_macro = CAMPOS_MACRO[: len(filas[0])]
        productos = [
            {
                "pagare": f"{i:018d}",
                "telefono": f"900000{i:03d}",
                "dias_atraso": 0,
                **dict(zip(campos_macro, fila, strict=True)),
            }
            for i, fila in enumerate(filas, 1)
        ]
        resultado = armar_contactos(
            productos,
            definicion_=definicion_generica(campos_macro),
            macros_de=lambda _c, u=orden: u,
        )
        if not resultado.archivos:
            # Todas las filas caen en macro_vacia (una macro usada vacia): no hay archivo que mirar.
            assert {e.codigo for e in resultado.exclusiones} == {CodigoWhatsmkt.MACRO_VACIA}
            assert len(resultado.exclusiones) == len(productos)
            continue
        [archivo] = resultado.archivos
        con_salto += orden != list(range(1, len(orden) + 1))
        assert archivo.macros == tuple(orden)
        renumerado = reglas.renumerar(texto, archivo.macros)
        por_telefono = {p["telefono"]: p for p in productos}
        filas_de_producto = archivo.tabla.filas[archivo.supervisores :]
        # Cada producto esta en el archivo o en las exclusiones, y no en los dos sitios.
        assert len(filas_de_producto) + len(resultado.exclusiones) == len(productos)
        for fila in filas_de_producto:
            original = por_telefono[fila["número"][len("51") :]]
            esperado = reglas.vista(texto, [original[c] for c in campos_macro], WHATSAPP)
            obtenido = reglas.vista(
                renumerado, [fila[c] for c in archivo.tabla.cabeceras[1:]], WHATSAPP
            )
            comparadas += 1
            if obtenido != esperado:
                fallos.append((indice, texto, orden, fila, obtenido, esperado))

    assert fallos == [], f"{len(fallos)} filas distintas; la primera: {fallos[:1]}"
    # Sin filas comparadas o sin macros fuera de orden o saltadas, la prueba no dice nada.
    assert comparadas > 0
    assert con_salto > 0, "ningun archivo salto una macro: no se renumero nada"


# --- El archivo de la previsualizacion (criterios 1, 2, 5, 6, 7, 12) --------------------------


def test_el_archivo_global_lleva_numero_y_solo_las_macros_del_mensaje(cliente) -> None:
    p = producto(1)
    [campana] = previa(cliente, [p])["campanas"]

    assert nombres(campana["cabeceras"]) == ["número", ENC1, ENC2, ENC3]
    assert [c["etiqueta"] for c in campana["cabeceras"][1:]] == ["Titular", "Vencimiento", "Saldo"]
    [celdas] = filas_de_producto(campana)
    assert celdas[1:] == [p["titular"], p[VENCIMIENTO], p[SALDO]]


def test_las_columnas_siguen_el_orden_de_aparicion_y_no_el_de_la_definicion(cliente) -> None:
    # T-WM-B15 (D1): el orden de aparicion en el mensaje, no el de la definicion (titular, saldo).
    client, e, _ = cliente
    e.textos.agregar(11, "Saldo [$MACRO4$] y titular [$MACRO1$]. INFO por [whatsapp]")
    p = producto(1)
    [campana] = previa(cliente, [p], mensaje={"texto_guardado_id": 11})["campanas"]

    assert nombres(campana["cabeceras"]) == ["número", ENC1, ENC2]
    assert [c["etiqueta"] for c in campana["cabeceras"][1:]] == ["Saldo", "Titular"]
    [celdas] = filas_de_producto(campana)
    assert celdas[1:] == [p[SALDO], p["titular"]]


def test_un_mensaje_sin_macros_deja_solo_numero_tambien_en_la_supervision(cliente) -> None:
    client, e, _ = cliente
    e.textos.agregar(11, "Hola, INFO por [whatsapp]")
    [campana] = previa(cliente, [producto(1)], mensaje={"texto_guardado_id": 11})["campanas"]

    assert nombres(campana["cabeceras"]) == ["número"]
    assert all(len(f["celdas"]) == 1 for f in campana["muestra"])
    assert campana["macros_renumeradas"] is True


def test_cada_campana_de_un_lote_por_segmento_tiene_las_columnas_de_su_mensaje(cliente) -> None:
    client, e, _ = cliente
    e.textos.agregar(11, "Vence [$MACRO2$]")
    e.textos.agregar(12, "Saldo [$MACRO4$]")
    p1, p2 = producto(1, dias=-3), producto(2, dias=5)

    campanas = previa(cliente, [p1, p2], **modo_por_segmento({"preventiva": 11, "1_a_8": 12}))[
        "campanas"
    ]

    assert [c["segmento"] for c in campanas] == ["preventiva", "1_a_8"]
    assert [nombres(c["cabeceras"]) for c in campanas] == [["número", ENC1], ["número", ENC1]]
    assert [[h["etiqueta"] for h in c["cabeceras"][1:]] for c in campanas] == [
        ["Vencimiento"],
        ["Saldo"],
    ]
    assert [f[1] for f in filas_de_producto(campanas[0])] == [p1[VENCIMIENTO]]
    assert [f[1] for f in filas_de_producto(campanas[1])] == [p2[SALDO]]


def test_las_filas_de_supervision_copian_las_macros_de_la_primera_fila_ya_reducida(cliente) -> None:
    p1, p2 = producto(1), producto(2)
    [campana] = previa(cliente, [p1, p2])["campanas"]

    supervision = filas_de_supervision(campana)
    productos = filas_de_producto(campana)
    assert len(supervision) == campana["supervisores"] > 0
    assert len(campana["cabeceras"]) == 4
    assert [s[1:] for s in supervision] == [productos[0][1:]] * len(supervision)


def test_macros_renumeradas_es_verdadero_cuando_el_archivo_deja_fuera_una_macro(cliente) -> None:
    [campana] = previa(cliente, [producto(1)])["campanas"]

    assert campana["macros_renumeradas"] is True


def test_macros_renumeradas_es_falso_cuando_el_mensaje_usa_todas(cliente) -> None:
    client, e, _ = cliente
    e.textos.agregar(11, "[$MACRO1$] [$MACRO2$] [$MACRO3$] [$MACRO4$]")
    [campana] = previa(cliente, [producto(1)], mensaje={"texto_guardado_id": 11})["campanas"]

    assert campana["macros_renumeradas"] is False


def test_el_ejemplo_del_corte_da_cuota_vencimiento_y_titular_por_http(cliente) -> None:
    # T-WM-B15, criterios 1 y 2 por HTTP: la previsualizacion, y la ficha al crear.
    client, e, _ = cliente
    e.textos.agregar(11, "Tu cuota de [$MACRO3$] vence el [$MACRO2$], [$MACRO1$]")
    p = producto(1)

    [campana] = previa(cliente, [p], mensaje={"texto_guardado_id": 11})["campanas"]

    assert nombres(campana["cabeceras"]) == ["número", ENC1, ENC2, ENC3]
    assert [c["etiqueta"] for c in campana["cabeceras"][1:]] == ["Cuota", "Vencimiento", "Titular"]
    [celdas] = filas_de_producto(campana)
    assert celdas[1:] == [p[CUOTA], p[VENCIMIENTO], p["titular"]]

    [creada] = crear(cliente, [p], mensaje={"texto_guardado_id": 11})
    assert creada["ficha"]["mensaje"] == "Tu cuota de [$MACRO1$] vence el [$MACRO2$], [$MACRO3$]"


def test_macros_renumeradas_es_verdadero_si_solo_cambia_el_orden_en_la_ficha_y_el_detalle(
    cliente,
) -> None:
    # T-WM-B15, criterio 7: usa las cuatro macros, pero no en el orden 1, 2, 3, 4.
    client, e, _ = cliente
    e.textos.agregar(11, "[$MACRO2$] [$MACRO1$] [$MACRO3$] [$MACRO4$]")

    [campana] = previa(cliente, [producto(1)], mensaje={"texto_guardado_id": 11})["campanas"]
    assert campana["macros_renumeradas"] is True

    [creada] = crear(cliente, [producto(1)], mensaje={"texto_guardado_id": 11})
    detalle = client.get(f"{RUTA_CAMPANAS}/{creada['id']}").json()
    assert creada["ficha"]["macros_renumeradas"] is True
    assert detalle["ficha"]["macros_renumeradas"] is True


def test_el_mensaje_ejemplo_de_la_previsualizacion_no_cambia_con_la_renumeracion(cliente) -> None:
    # Criterio 11: el ejemplo se arma con los valores de la primera fila, sin marcadores.
    [campana] = previa(cliente, [producto(1)])["campanas"]

    assert campana["mensaje_ejemplo"] == (
        "Hola Titular 1, vence 01/11/2026, saldo 100.00. INFO por https://wa.me/+51900000123"
    )


# --- Encabezados (criterio 8, D6) -----------------------------------------------------------


def test_el_encabezado_por_defecto_se_renumera_y_el_editado_se_conserva(cliente) -> None:
    cliente[2]["definicion"] = definicion_de_cuatro(encabezados={"vencimiento": "Vence"})

    [campana] = previa(cliente, [producto(1)])["campanas"]

    assert nombres(campana["cabeceras"]) == ["número", ENC1, "Vence", ENC3]


def test_renombrar_un_encabezado_nunca_repite_el_nombre_de_otra_columna(cliente) -> None:
    # El vencimiento lleva editado el nombre que tendria el saldo al renumerarse (ENC3). La
    # definicion no repite nombres, pero el archivo si: el saldo se queda con su ENC4.
    cliente[2]["definicion"] = definicion_de_cuatro(
        encabezados={"vencimiento": ENC3, "cuota": "Cuota X"}
    )

    [campana] = previa(cliente, [producto(1)])["campanas"]

    names = nombres(campana["cabeceras"])
    assert names == ["número", ENC1, ENC3, ENC4]
    assert len(set(names)) == len(names)


# --- macro_vacia (criterio 9, D5) -----------------------------------------------------------


def test_una_macro_vacia_que_el_mensaje_no_usa_no_excluye(cliente) -> None:
    client, e, _ = cliente
    e.textos.agregar(11, "Hola [$MACRO1$], vence [$MACRO2$]")

    [campana] = previa(
        cliente, [producto(1, saldo=""), producto(2)], mensaje={"texto_guardado_id": 11}
    )["campanas"]

    assert campana["total_exclusiones"] == 0
    assert campana["productos"] == 2


def test_una_macro_vacia_que_el_mensaje_usa_excluye_con_su_numero_en_el_archivo(cliente) -> None:
    [campana] = previa(cliente, [producto(1, saldo=None), producto(2)])["campanas"]

    [exclusion] = campana["exclusiones"]
    # El saldo es la macro 4 de la definicion, pero la 3 del archivo: ese es el numero que sale.
    assert (exclusion["codigo"], exclusion["fila"], exclusion["macro"], exclusion["etiqueta"]) == (
        "macro_vacia",
        1,
        3,
        "Saldo",
    )


def test_con_valor_por_defecto_la_macro_que_usa_el_mensaje_no_excluye(cliente) -> None:
    cliente[2]["definicion"] = definicion_de_cuatro(defectos={"saldo": "0.00"})

    [campana] = previa(cliente, [producto(1, saldo=None)])["campanas"]

    assert campana["total_exclusiones"] == 0
    [celdas] = filas_de_producto(campana)
    assert celdas[3] == "0.00"


# --- Orden de las exclusiones (criterio 10) -------------------------------------------------


def test_sin_dias_atraso_sale_antes_que_macro_vacia_y_cada_producto_tiene_un_solo_motivo(
    cliente,
) -> None:
    productos = [
        producto(1, dias=None, saldo=None),  # sin rango y con la macro usada vacia
        producto(2, dias=None, telefono=None, saldo=None),  # sin telefono gana
        producto(3, dias=None, telefono="12345", saldo=None),  # telefono invalido gana
        producto(4, dias=5, saldo=None),  # con rango: solo la macro vacia
        producto(5, dias=-3),  # valido
    ]

    cuerpo = previa(cliente, productos, **modo_por_segmento())

    motivos: dict[int, list[str]] = {}
    for exclusion in [
        *(x for c in cuerpo["campanas"] for x in c["exclusiones"]),
        *cuerpo["exclusiones_sin_campana"],
    ]:
        motivos.setdefault(exclusion["fila"], []).append(exclusion["codigo"])
    assert motivos == {
        1: ["sin_dias_atraso"],
        2: ["sin_telefono"],
        3: ["telefono_invalido"],
        4: ["macro_vacia"],
    }


# --- Previsualizacion: mensaje y validaciones (criterios 15, 16) ----------------------------


def test_macro_inexistente_se_valida_contra_la_definicion_y_no_contra_el_archivo(cliente) -> None:
    client, e, _ = cliente
    e.textos.agregar(11, "Hola [$MACRO1$], saldo [$MACRO4$]")

    cuerpo = previa(cliente, [producto(1)], mensaje={"texto_guardado_id": 11})

    assert cuerpo["problemas"] == []


def test_macro_inexistente_se_reporta_con_el_numero_de_la_definicion(cliente) -> None:
    client, e, _ = cliente
    e.textos.agregar(11, "Hola [$MACRO7$]")

    [problema] = previa(cliente, [producto(1)], mensaje={"texto_guardado_id": 11})["problemas"]

    assert (problema["codigo"], problema["parametros"]) == (
        "macro_inexistente",
        {"macro": "[$MACRO7$]", "n": 4},
    )


def test_sin_mensaje_la_campana_lleva_todas_las_macros_y_no_renumera(cliente) -> None:
    cuerpo = previa(cliente, [producto(1)], mensaje=None)

    [campana] = cuerpo["campanas"]
    assert nombres(campana["cabeceras"]) == ["número", ENC1, ENC2, ENC3, ENC4]
    assert campana["macros_renumeradas"] is False
    assert [p["codigo"] for p in cuerpo["problemas"]] == ["sin_mensaje"]


def test_un_segmento_sin_productos_no_resuelve_su_mensaje(cliente) -> None:
    # El texto 999 no existe: si el segmento vacio lo resolviera, saldria un 404.
    respuesta = previa_cruda(cliente, [producto(1, dias=-3)], **modo_por_segmento({"9_a_30": 999}))

    assert respuesta.status_code == 200, respuesta.text
    assert [c["segmento"] for c in respuesta.json()["campanas"]] == ["preventiva"]


# --- Lo guardado: texto, ficha y filas (criterios 3, 4, 13, 17) -----------------------------


def test_la_ficha_guarda_el_mensaje_renumerado_y_deja_el_whatsapp_como_enlace(cliente) -> None:
    client, e, _ = cliente
    e.textos.agregar(
        11, "Hola [$MACRO1$], tu saldo [$MACRO4$] y otra vez [$MACRO4$]. INFO por [whatsapp]"
    )

    [campana] = crear(cliente, [producto(1)], mensaje={"texto_guardado_id": 11})

    assert campana["ficha"]["mensaje"] == (
        f"Hola [$MACRO1$], tu saldo [$MACRO2$] y otra vez [$MACRO2$]. INFO por {ENLACE}"
    )


def test_el_texto_guardado_de_la_configuracion_no_cambia_al_crear(cliente) -> None:
    client, e, _ = cliente
    crear(cliente, [producto(1)])

    versiones = e.textos.obtener(TEXTO_ID).versiones
    assert [v.contenido["texto"] for v in versiones] == [USA_1_2_4]


def test_la_ficha_al_crear_y_el_detalle_llevan_el_mensaje_renumerado_y_el_aviso(cliente) -> None:
    client, _, _ = cliente
    [creada] = crear(cliente, [producto(1)])
    detalle = client.get(f"{RUTA_CAMPANAS}/{creada['id']}").json()

    for ficha in (creada["ficha"], detalle["ficha"]):
        assert ficha["mensaje"] == RENUMERADO_1_2_4
        assert ficha["macros_renumeradas"] is True


def test_las_filas_guardadas_son_las_macros_del_archivo_en_su_orden(cliente) -> None:
    client, e, _ = cliente
    p1, p2 = producto(1), producto(2)
    crear(cliente, [p1, p2])

    [lote] = e.campanas.lotes
    [campana] = lote.campanas
    por_numero = {f.numero: f.macros for f in campana.filas if not f.supervision}
    assert por_numero == {
        "51900000001": (p1["titular"], p1[VENCIMIENTO], p1[SALDO]),
        "51900000002": (p2["titular"], p2[VENCIMIENTO], p2[SALDO]),
    }


def test_una_campana_de_antes_conserva_su_archivo_y_su_mensaje_y_no_renumera(cliente) -> None:
    # Criterio 14: una fila guardada antes de T-WM-F12 (mensaje sin renumerar, bandera en su valor
    # por defecto, archivo ya escrito) se lee y se descarga como se guardo, sin recalcularse.
    client, e, _ = cliente
    [creada] = crear(cliente, [producto(1)])
    id_ = creada["id"]
    antes = e.campanas.campanas[id_]
    e.campanas.campanas[id_] = replace(antes, mensaje_texto=USA_1_2_4, macros_renumeradas=False)
    e.campanas.archivos[id_] = ArchivoGuardado("antes.csv", ARCHIVO_DE_ANTES)

    detalle = client.get(f"{RUTA_CAMPANAS}/{id_}")
    descarga = client.get(f"{RUTA_CAMPANAS}/{id_}/archivo")

    assert detalle.status_code == 200, detalle.text
    assert detalle.json()["ficha"]["mensaje"] == ANTES_RENDERIZADO
    assert detalle.json()["ficha"]["macros_renumeradas"] is False
    assert descarga.status_code == 200, descarga.text
    assert descarga.content == ARCHIVO_DE_ANTES


# --- La migracion, sin base (criterio 18, la parte que no pide PostgreSQL) ------------------


def _configuracion() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _nueva_revision() -> str:
    nuevas = [
        r.revision
        for r in ScriptDirectory.from_config(_configuracion()).walk_revisions()
        if r.down_revision == REVISION_ANTERIOR
    ]
    assert len(nuevas) == 1, f"debe colgar una sola revision de {REVISION_ANTERIOR}: {nuevas}"
    return nuevas[0]


def _sql(subir: bool) -> str:
    configuracion = _configuracion()
    configuracion.output_buffer = io.StringIO()
    nueva = _nueva_revision()
    if subir:
        command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{nueva}", sql=True)
    else:
        command.downgrade(configuracion, f"{nueva}:{REVISION_ANTERIOR}", sql=True)
    return configuracion.output_buffer.getvalue()


def test_el_upgrade_agrega_la_columna_en_falso_y_el_downgrade_la_quita() -> None:
    sube = _sql(subir=True)
    baja = _sql(subir=False)

    [alter] = re.findall(
        r"ALTER TABLE whatsmkt_campana ADD COLUMN macros_renumeradas[^;]*;", sube, re.IGNORECASE
    )
    assert "BOOLEAN" in alter.upper()
    assert "NOT NULL" in alter.upper()
    # El valor por defecto puede escribirse como false o como 'false': PostgreSQL acepta los dos.
    assert re.search(r"DEFAULT\s+'?false'?", alter, re.IGNORECASE)
    assert "DROP COLUMN macros_renumeradas" in baja
