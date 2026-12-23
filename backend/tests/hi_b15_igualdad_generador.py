"""Genera la referencia de la prueba de igualdad de T-HI-B15 (criterios 1 a 4).

La referencia sale del codigo de 143582b, no del worktree. Se rehace asi, con el cwd en el backend
del repo principal (solo lectura) y el del worktree detras en PYTHONPATH:

    cd "<repo principal>/backend"
    PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="<worktree>/backend" \\
      "<repo principal>/backend/.venv/Scripts/python.exe" -c \\
      "from tests.hi_b15_igualdad_generador import generar_desde_principal as g; g()"

`generar_desde_principal` comprueba con `app.__file__` que cargo el backend del repo principal y
escribe `tests/test_hi_b15_igualdad_referencia.json` en el worktree. La prueba lo lee; este modulo
no se ejecuta al importarlo.
"""

import io
import json
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import openpyxl

from tests.hi_b15_comun import (
    BACKEND,
    FORMATO_FINANCIERO,
    aplicacion,
    columna,
    guardada,
    peticion,
    texto,
    variable,
)

COMMIT_REFERENCIA = "143582b"
REFERENCIA = BACKEND / "tests" / "test_hi_b15_igualdad_referencia.json"
FORMATOS = ("xlsx", "csv", "json")
CABECERAS_RESUMEN = ("x-carga-", "content-disposition", "content-type")


# --- Definiciones de los escenarios (la forma de hoy) --------------------------------------------

LINEA = {
    "nombre": "SMS en linea",
    "campos": [
        {"nombre": "anexo", "plantilla": "1010", "tipo": "numero"},
        {"nombre": "numero", "plantilla": "51[@telefono]"},
        {
            "nombre": "deuda",
            "plantilla": "[@saldo_capital_pendiente]",
            "tipo": "financiero",
            "formato_financiero": FORMATO_FINANCIERO,
        },
        {
            "nombre": "vence",
            "plantilla": "[@fecha_vencimiento_cuota]",
            "tipo": "fecha",
            "formato_fecha": "%d/%m/%Y",
        },
        {"nombre": "dias", "plantilla": "[@dias_atraso_ajustados]", "tipo": "numero"},
        {"nombre": "nota", "plantilla": "=1+1"},
    ],
}


SIN_SEGMENTAR = {
    "nombre": "SMS sin segmentar",
    "proteger_formulas": True,
    "columnas": [
        columna("anexo", 0, texto("1010"), tipo="numero"),
        columna("numero", 1, texto("51"), variable("telefono"), celda_texto=True),
        columna(
            "deuda",
            2,
            variable("saldo_capital_pendiente"),
            tipo="financiero",
            formato_financiero=FORMATO_FINANCIERO,
        ),
        columna(
            "vence",
            3,
            variable("fecha_vencimiento_cuota"),
            tipo="fecha",
            formato_fecha="dd/mm/aaaa",
        ),
        columna(
            "contacto",
            4,
            variable("telefono"),
            valor_por_defecto="sin telefono",
        ),
        columna("nota", 5, texto("=1+1")),
    ],
}


def _con_variantes(nombre: str, segmentacion: dict[str, Any], variantes: list[dict]) -> dict:
    """Una definicion con una columna que varia por segmento; el resto no."""
    return {
        "nombre": nombre,
        "proteger_formulas": True,
        "columnas": [
            columna("anexo", 0, texto("1010"), tipo="numero"),
            columna("numero", 1, texto("51"), variable("telefono")),
            columna(
                "mensaje",
                2,
                texto("Hola "),
                variable("titular"),
                variantes=variantes,
                valor_por_defecto="Sin mensaje",
            ),
            columna(
                "deuda",
                3,
                variable("saldo_capital_pendiente"),
                tipo="financiero",
                formato_financiero=FORMATO_FINANCIERO,
            ),
            columna(
                "vence",
                4,
                variable("fecha_vencimiento_cuota"),
                tipo="fecha",
                formato_fecha="dd/mm/aaaa",
            ),
        ],
        "segmentacion": segmentacion,
    }


POR_SEGMENTO = [
    {"segmento": "1_a_8", "expresion": {"nodos": [texto("Pronto ")]}},
    {"segmento": "9_a_30", "expresion": {"nodos": [texto("Atencion ")]}},
]
POR_REGION = [
    {"segmento": "CUSCO", "expresion": {"nodos": [texto("Cusqueno ")]}},
    {"segmento": "PUNO", "expresion": {"nodos": [texto("Puneno ")]}},
]

# Las cuatro guardadas segmentadas; el id se asigna al crear, en orden.
GUARDADAS: dict[str, dict[str, Any]] = {
    "guardada_sin_segmentar": SIN_SEGMENTAR,
    "guardada_excluir": _con_variantes("SMS por segmento excluir", {}, POR_SEGMENTO),
    "guardada_usar_por_defecto": _con_variantes(
        "SMS por segmento por defecto", {"politica": "usar_por_defecto"}, POR_SEGMENTO
    ),
    "guardada_por_campo": _con_variantes(
        "SMS por region",
        {"criterio": {"tipo": "campo", "campo": "region"}, "politica": "excluir"},
        POR_REGION,
    ),
}


# Rechazos de hoy: cada uno con su pedido. Las plataformas son las de la aplicacion (WhatsMKT).
def _whatsmkt(nombre: str, *columnas: dict[str, Any]) -> dict[str, Any]:
    return {"nombre": nombre, "plataforma": "whatsmkt", "columnas": list(columnas)}


NUMERO_FIJO = columna("número", 0, texto("51"), variable("telefono"), celda_texto=True)
RECHAZOS: dict[str, tuple[str, Any]] = {
    "sin_columnas": ("/definiciones-columnas", {"nombre": "vacia", "columnas": []}),
    "nombre_repetido": ("/definiciones-columnas", {**SIN_SEGMENTAR, "nombre": "sms SIN segmentar"}),
    "variable_desconocida": (
        "/definiciones-columnas",
        {"nombre": "variable", "columnas": [columna("a", 0, variable("no_existe"))]},
    ),
    "whatsmkt_columna_fija_ausente": (
        "/definiciones-columnas",
        _whatsmkt("wa sin numero", columna("mensaje", 0, texto("hola"))),
    ),
    "whatsmkt_columna_fija_movida": (
        "/definiciones-columnas",
        _whatsmkt(
            "wa numero movido",
            columna("mensaje", 0, texto("hola")),
            {**NUMERO_FIJO, "orden": 1},
        ),
    ),
    "whatsmkt_columna_fija_de_otro_tipo": (
        "/definiciones-columnas",
        _whatsmkt("wa numero numerico", {**NUMERO_FIJO, "tipo": "numero"}),
    ),
    "previsualizacion_variable_desconocida": (
        "/archivos-carga/previsualizacion",
        peticion(
            definicion={
                "nombre": "variable",
                "campos": [{"nombre": "a", "plantilla": "[@no_existe]"}],
            }
        ),
    ),
    "descarga_guardada_inexistente": (
        "/archivos-carga",
        peticion(definicion_guardada=guardada(99)),
    ),
}


# --- Captura -------------------------------------------------------------------------------------


def _valor(valor: Any) -> Any:
    if isinstance(valor, datetime):
        return {"datetime": valor.isoformat()}
    if isinstance(valor, date):
        return {"date": valor.isoformat()}
    if isinstance(valor, Decimal):
        return {"decimal": str(valor)}
    return valor


def celdas(contenido: bytes) -> list[list[Any]]:
    """Cada celda con su hoja, posicion, tipo, formato de numero y valor."""
    libro = openpyxl.load_workbook(io.BytesIO(contenido))
    salida = []
    for hoja in libro.worksheets:
        for fila in hoja.iter_rows():
            for celda in fila:
                salida.append(
                    [
                        hoja.title,
                        celda.row,
                        celda.column,
                        celda.data_type,
                        celda.number_format,
                        _valor(celda.value),
                    ]
                )
    return salida


def _cabeceras(respuesta) -> dict[str, str]:
    return {
        clave: valor
        for clave, valor in sorted(respuesta.headers.items())
        if clave.startswith(CABECERAS_RESUMEN[0]) or clave in CABECERAS_RESUMEN[1:]
    }


def _descargas(client, clave: str, cuerpo: dict[str, Any], salida: dict[str, Any]) -> None:
    for formato in FORMATOS:
        respuesta = client.post("/archivos-carga", json={**cuerpo, "formato": formato})
        assert respuesta.status_code == 200, respuesta.text
        salida[f"{clave}/descarga/{formato}/cabeceras"] = _cabeceras(respuesta)
        if formato == "xlsx":
            salida[f"{clave}/descarga/xlsx/celdas"] = celdas(respuesta.content)
        else:
            salida[f"{clave}/descarga/{formato}/bytes"] = respuesta.content.decode("utf-8")


def _rechazos(client, salida: dict[str, Any]) -> None:
    # El nombre repetido necesita una definicion ya guardada con ese nombre.
    assert client.post("/definiciones-columnas", json=SIN_SEGMENTAR).status_code == 201
    for clave, (url, cuerpo) in RECHAZOS.items():
        respuesta = client.post(url, json=cuerpo)
        salida[f"rechazo/{clave}"] = {"status": respuesta.status_code, "cuerpo": respuesta.json()}


def capturar() -> dict[str, Any]:
    """Corre los escenarios contra la aplicacion cargada y devuelve lo que ve el cliente."""
    salida: dict[str, Any] = {}
    with aplicacion() as (client, _, _):
        cuerpo = peticion(definicion=LINEA)
        previa = client.post("/archivos-carga/previsualizacion", json=cuerpo)
        assert previa.status_code == 200, previa.text
        salida["linea_plantillas/previsualizacion"] = previa.json()
        _descargas(client, "linea_plantillas", cuerpo, salida)
    for clave, definicion in GUARDADAS.items():
        with aplicacion() as (client, _, _):
            creada = client.post("/definiciones-columnas", json=definicion)
            assert creada.status_code == 201, creada.text
            id_ = creada.json()["id"]
            salida[f"{clave}/definicion/post"] = creada.json()
            salida[f"{clave}/definicion/get"] = client.get(f"/definiciones-columnas/{id_}").json()
            cuerpo = peticion(definicion_guardada=guardada(id_))
            previa = client.post("/archivos-carga/previsualizacion", json=cuerpo)
            assert previa.status_code == 200, previa.text
            salida[f"{clave}/previsualizacion"] = previa.json()
            _descargas(client, clave, cuerpo, salida)
    with aplicacion() as (client, _, _):
        salida["definicion/plataformas"] = client.get("/definiciones-columnas/plataformas").json()
        _rechazos(client, salida)
    return salida


def generar(destino: Path, base_esperada: Path) -> dict[str, Any]:
    """Escribe la referencia. Falla si `app` no sale de `base_esperada`."""
    import app as paquete

    cargado = Path(paquete.__file__).resolve()
    assert cargado.is_relative_to(base_esperada.resolve()), f"app carga {cargado}"
    datos = {"commit": COMMIT_REFERENCIA, "casos": capturar()}
    destino.write_text(
        json.dumps(datos, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8"
    )
    return datos


def generar_desde_principal() -> dict[str, Any]:
    """El atajo de la linea de comandos del docstring: el backend del repo principal es el cwd."""
    principal = Path.cwd().resolve()
    return generar(REFERENCIA, principal)
