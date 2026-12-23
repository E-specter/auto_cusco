"""Piezas comunes de las pruebas de aceptacion de T-HI-B15.

Sinteticas y sin base de datos: una cartera en memoria, las definiciones en el repositorio de
`definiciones_memoria.py` y la aplicacion con sus dependencias sustituidas. Lo que se prueba
entra por HTTP con `TestClient`. El telefono de prueba es 900000xxx.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app.api.cartera import obtener_catalogo_cartera, obtener_servicio_cartera
from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.core.entities.cartera import PaginaCartera
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria

BACKEND = Path(__file__).resolve().parents[1]
FECHA_CORTE = "2026-09-10"
FECHA_ENVIO = "2026-09-15"  # cinco dias despues: los dias ajustados cambian de segmento
DIAS_BASE = (
    0,
    3,
    8,
    9,
    30,
    31,
    75,
    120,
    130,
)  # Preventiva, 1 a 8, 9 a 30, 31 a 60, 61 a 90; 130 sin segmento
REGIONES_BASE = ("CUSCO", "PUNO", "CUSCO", "PUNO", "CUSCO", "PUNO", "CUSCO", None, "PUNO")
FORMATO_FINANCIERO = {"separador_miles": ".", "separador_decimal": ",", "decimales": 2}


class CarteraSintetica:
    """La consulta a la cartera: lo unico simulado. Pagina con `limite` y `desplazamiento`, y no
    filtra ni ordena: el segmento lo asigna el generador por producto, como en la carga real."""

    catalogo = CatalogoCartera()

    def __init__(
        self,
        dias: tuple[int, ...] = DIAS_BASE,
        regiones: tuple[str | None, ...] = REGIONES_BASE,
        sin_telefono: frozenset[int] = frozenset({0}),
    ) -> None:
        self.dias = dias
        self.regiones = regiones
        self.sin_telefono = sin_telefono
        self.error: Exception | None = None
        self.recibido: dict[str, Any] = {}
        self.paginas: list[tuple[int, int]] = []  # (desplazamiento, limite) de cada lectura
        self.entregadas = 0  # filas que la consulta ha devuelto en total, todas las lecturas

    @property
    def total(self) -> int:
        return len(self.dias)

    def fila(self, i: int) -> dict[str, Any]:
        return {
            "pagare": f"P{i:015d}",
            "telefono": None if i in self.sin_telefono else f"900000{i:03d}",
            "titular": f"Titular de prueba {i}",
            "region": self.regiones[i % len(self.regiones)],
            "dias_atraso": self.dias[i],
            "saldo_capital_pendiente": Decimal("1500.50") + i,
            "fecha_vencimiento_cuota": date(2026, 9, 18),
        }

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        if self.error is not None:
            raise self.error
        self.recibido = {
            "fecha_corte": fecha_corte,
            "filtros": list(filtros),
            "orden": orden,
            "limite": limite,
        }
        self.paginas.append((desplazamiento, limite))
        filas = tuple(
            self.fila(i) for i in range(desplazamiento, min(desplazamiento + limite, self.total))
        )
        self.entregadas += len(filas)
        return PaginaCartera(
            total=self.total, filas=filas, limite=limite, desplazamiento=desplazamiento
        )


def nuevo_servicio(plataformas=None, contextos_guardados=None, repositorio=None):
    """El servicio de definiciones sobre el repositorio en memoria. Los argumentos que no se pasan
    no viajan: el constructor de hoy no los conoce."""
    extra: dict[str, Any] = {}
    if plataformas is not None:
        extra["plataformas"] = plataformas
    if contextos_guardados is not None:
        extra["contextos_guardados"] = contextos_guardados
    return DefinicionesColumnasService(
        RepositorioEnMemoria() if repositorio is None else repositorio,
        contexto_cartera(CatalogoCartera()),
        **extra,
    )


@contextmanager
def aplicacion(
    consulta: CarteraSintetica | None = None,
    servicio: DefinicionesColumnasService | None = None,
    plataformas=None,
    contextos=None,
) -> Iterator[tuple[TestClient, CarteraSintetica, DefinicionesColumnasService]]:
    """La API con la cartera y las definiciones sustituidas; al salir, deja lo que habia.

    Sin `plataformas`, el registro es el de la aplicacion (WhatsMKT). Con una plataforma de prueba
    se pasa el registro de la prueba, y `contextos` trae los textos guardados que validan el speech.
    """
    consulta = CarteraSintetica() if consulta is None else consulta
    if servicio is None:
        servicio = nuevo_servicio(
            plataformas=obtener_registro_plataformas() if plataformas is None else plataformas,
            contextos_guardados=contextos,
        )
    sustitutos: dict[Any, Any] = {
        obtener_servicio_cartera: lambda: consulta,
        obtener_servicio_definiciones: lambda: servicio,
        obtener_catalogo_cartera: lambda: CatalogoCartera(),
    }
    if plataformas is not None:
        sustitutos[obtener_registro_plataformas] = lambda: plataformas
    previos = {f: app.dependency_overrides[f] for f in sustitutos if f in app.dependency_overrides}
    app.dependency_overrides.update(sustitutos)
    try:
        yield TestClient(app), consulta, servicio
    finally:
        for dependencia in sustitutos:
            app.dependency_overrides.pop(dependencia, None)
        app.dependency_overrides.update(previos)


# --- Constructores de pedidos (la forma de hoy: columnas con nodos, sin bloques) ----------------


def texto(valor: str) -> dict[str, Any]:
    return {"tipo": "texto", "valor": valor}


def variable(nombre: str, *funciones: dict[str, Any]) -> dict[str, Any]:
    return {"tipo": "variable", "nombre": nombre, "funciones": list(funciones)}


def columna(nombre: str, orden: int, *nodos: dict[str, Any], **extra: Any) -> dict[str, Any]:
    return {"nombre": nombre, "orden": orden, "expresion": {"nodos": list(nodos)}, **extra}


def peticion(**extra: Any) -> dict[str, Any]:
    """Una carga con fechas fijas: sin `fecha_envio` seria hoy y cambiarian los dias ajustados."""
    return {"fecha_corte": FECHA_CORTE, "fecha_envio": FECHA_ENVIO, "cantidad": 9, **extra}


def guardada(id_: int, version: int | None = None) -> dict[str, Any]:
    return {"id": id_} if version is None else {"id": id_, "version": version}


# --- Plataformas y speech de prueba (solo en las pruebas; el nucleo no las conoce) ---------------
#
# Las entidades del speech (`ReglasSpeech`, `admite_variantes`, `admite_bloques`) las fija el corte;
# se importan dentro de las funciones para que la coleccion no falle mientras no existan.

CONTEXTO_SPEECH = "texto_prueba"
PALABRA_PROHIBIDA = "PROHIBIDO"


def contexto_de_prueba(espias: list[str] | None = None):
    """El contexto de textos guardados que valida cada speech. Rechaza la palabra prohibida con su
    propio codigo de contexto. `espias` recibe cada texto que llega a validarse."""
    from app.core.entities.texto_enriquecido import CodigoTexto, Problema
    from app.core.services.textos_guardados.contextos import (
        ContextoGuardado,
        TipoContenido,
        validador_de_texto_plano,
    )

    def regla(texto: str):
        if espias is not None:
            espias.append(texto)
        if PALABRA_PROHIBIDA in texto:
            return [
                Problema(
                    CodigoTexto.REGLA_DEL_CONTEXTO,
                    "El speech no puede llevar la palabra prohibida",
                    codigo_contexto="speech_prohibido",
                    parametros={"palabra": PALABRA_PROHIBIDA},
                )
            ]
        return []

    return ContextoGuardado(
        clave=CONTEXTO_SPEECH,
        etiqueta="Texto de prueba",
        tipo=TipoContenido.TEXTO_PLANO,
        validar=validador_de_texto_plano(None, regla),
    )


def registro_contextos_de_prueba(espias: list[str] | None = None):
    from app.core.services.textos_guardados.contextos import RegistroContextosGuardados

    return RegistroContextosGuardados([contexto_de_prueba(espias)])


def _fijas_de_prueba(*, admite_variantes_anexo: bool = False):
    from app.core.entities.mapeo import TipoSalida
    from app.core.entities.plataformas import ColumnaFija

    return (
        ColumnaFija(
            posicion=1,
            nombre="número",
            contenido_por_defecto="51[@telefono]",
            tipo=TipoSalida.TEXTO,
            celda_texto=True,
        ),
        ColumnaFija(
            posicion=2,
            nombre="anexo",
            contenido_por_defecto="1010",
            tipo=TipoSalida.TEXTO,
            admite_variantes=admite_variantes_anexo,
        ),
    )


def plataformas_de_prueba(revisor=None):
    """Un registro con las plataformas de prueba y, aparte, WhatsMKT (la de la aplicacion).

    - `prueba_speech`: dos fijas (la 2.ª no admite variantes), speech con tope de 3 columnas,
      bloques y resto libre;
    - `prueba_speech_sin_tope`: speech sin `maximo_columnas`;
    - `prueba_sin_speech`: bloques, sin speech;
    - `prueba_tipada`: una fija y el resto de tipo texto, con speech;
    - `prueba_revisada`: sin fijas, bloques y un revisor de cambios que no veta nada.
    """
    from app.core.entities.mapeo import TipoSalida
    from app.core.entities.plataformas import ReglasPlataforma, ReglasSpeech
    from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas

    speech = ReglasSpeech(marcador="[$X{n}$]", contexto=CONTEXTO_SPEECH, maximo_columnas=3)
    registro = RegistroPlataformas()
    registro.registrar(
        ReglasPlataforma(
            clave="prueba_speech",
            etiqueta="Prueba con speech",
            columnas_fijas=_fijas_de_prueba(),
            encabezado_por_posicion="[$X{n}$]",
            admite_mas_columnas=True,
            speech=speech,
            admite_bloques=True,
        )
    )
    registro.registrar(
        ReglasPlataforma(
            clave="prueba_speech_sin_tope",
            etiqueta="Speech sin tope",
            columnas_fijas=_fijas_de_prueba(),
            encabezado_por_posicion="[$X{n}$]",
            speech=ReglasSpeech(marcador="[$X{n}$]", contexto=CONTEXTO_SPEECH),
            admite_bloques=True,
        )
    )
    registro.registrar(
        ReglasPlataforma(
            clave="prueba_sin_speech",
            etiqueta="Bloques sin speech",
            admite_bloques=True,
        )
    )
    registro.registrar(
        ReglasPlataforma(
            clave="prueba_tipada",
            etiqueta="Resto de texto",
            columnas_fijas=_fijas_de_prueba()[:1],
            tipo_resto=TipoSalida.TEXTO,
            speech=speech,
            admite_bloques=True,
        )
    )
    registro.registrar(
        ReglasPlataforma(
            clave="prueba_revisada",
            etiqueta="Con revisor",
            admite_bloques=True,
        ),
        revisor,
    )
    from app.core.services.plataformas.whatsmkt.plataforma import REGLAS_WHATSMKT

    registro.registrar(REGLAS_WHATSMKT)
    return registro


def fijas_de_prueba() -> list[dict[str, Any]]:
    """Las dos columnas fijas de `prueba_speech` en un bloque: `número` y `anexo`."""
    return [
        columna("número", 0, texto("51"), variable("telefono"), celda_texto=True),
        columna("anexo", 1, texto("1010")),
    ]
