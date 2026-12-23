"""Adaptador de entrada HTTP de las definiciones de columnas guardadas (RF-51, RF-46, B4b).

    GET  /definiciones-columnas                        el listado (C-7)
    GET  /definiciones-columnas/plataformas            las reglas de cada plataforma (RF-72)
    POST /definiciones-columnas                        guarda una definicion nueva (version 1)
    POST /definiciones-columnas/validacion             la revisa sin guardarla (T-HI-B15)
    GET  /definiciones-columnas/{id}?version=N         una definicion con su version vigente o la N
    POST /definiciones-columnas/{id}/versiones         guarda un cambio como una version nueva
    PATCH /definiciones-columnas/{id}                  cambia solo el nombre (RF-56)

Ninguna version se modifica: un cambio es una version nueva y la vigente es la ultima. El nombre es
unico sin distinguir mayusculas y no cambia con las versiones; solo `PATCH` lo cambia. El pedido
es la misma definicion del constructor que acepta `/texto-enriquecido/previsualizacion`
(`DefinicionColumnasEntrada`): una sola forma para armar, previsualizar y guardar.

La `plataforma` (RF-72) se elige al crear y no cambia: ni una version nueva ni renombrar la tocan.
Una clave que no esta en `/definiciones-columnas/plataformas` es un `400`. Cada plataforma declara
sus columnas fijas (posicion, nombre, tipo) y lo que exige del resto; guardar contra una plataforma
comprueba solo eso, con un problema por columna. El nombre por defecto de las columnas que siguen a
las fijas (`encabezado_por_posicion`) es solo una sugerencia: no se valida.

Al guardar se valida con el mismo motor (RF-46): si algo no vale, un `400` que extiende
`DetalleError` con `codigo` y los `problemas`, cada uno con su ubicacion (columna, variante, campo,
nodo, funcion y parametro; C-2). Lo que se devuelve es siempre expresion, con tipos cerrados.

Por bloques (T-HI-B15) la definicion lleva `bloques` en lugar de `columnas`, con un speech si la
plataforma lo declara. Las claves nuevas de las respuestas viajan solo si hay algo que decir.
"""

from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.api.respuestas import ModeloRespuesta
from app.api.texto_enriquecido import (
    ColumnaEntrada,
    DefinicionColumnasEntrada,
    DetalleErrorTexto,
    ProblemaTextoRespuesta,
    RangoRespuesta,
    obtener_registro_contextos,
    problema_respuesta,
    respuesta_de_error,
)
from app.api.textos_guardados import (
    obtener_registro_contextos_guardados,
    obtener_servicio_textos_guardados,
)
from app.core.entities.definiciones_columnas import (
    DefinicionGuardada,
    DefinicionNoEncontrada,
    NombreDeDefinicionRepetido,
    ResumenDefinicion,
    VersionDefinicion,
    VersionNoEncontrada,
    VersionVigenteCambio,
)
from app.core.entities.plataformas import ReglasPlataforma
from app.core.entities.texto_enriquecido import CodigoTexto
from app.core.services.contextos_texto import RegistroContextos
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
    RevisionDefinicion,
    VistaDefinicion,
)
from app.core.services.mapeo_campos.serializacion import ProblemaDeDefinicion
from app.core.services.plataformas.whatsmkt.macros_en_uso import revisor_de_macros
from app.core.services.plataformas.whatsmkt.plataforma import REGLAS_WHATSMKT
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados

router = APIRouter(prefix="/definiciones-columnas", tags=["definiciones de columnas"])


# Las plataformas que la aplicacion conoce: cada modulo agrega aqui las suyas (RF-72). El nucleo
# no importa ninguna; los tests sustituyen `obtener_registro_plataformas`.
_REGISTRO_PLATAFORMAS = RegistroPlataformas()
_REGISTRO_PLATAFORMAS.registrar(
    REGLAS_WHATSMKT,
    # Los textos se arman al revisar un cambio que lo necesita, no al importar (T-WM-B16).
    revisor_de_macros(
        lambda: obtener_servicio_textos_guardados(obtener_registro_contextos_guardados())
    ),
)


def obtener_registro_plataformas() -> RegistroPlataformas:
    """Dependencia de FastAPI: las plataformas registradas."""
    return _REGISTRO_PLATAFORMAS


def obtener_servicio_definiciones(
    contextos: RegistroContextos = Depends(obtener_registro_contextos),
    plataformas: RegistroPlataformas = Depends(obtener_registro_plataformas),
    contextos_guardados: RegistroContextosGuardados = Depends(obtener_registro_contextos_guardados),
) -> DefinicionesColumnasService:
    """Dependencia de FastAPI; los tests la sustituyen por un doble de prueba.

    Las definiciones guardadas se validan contra el contexto `cartera`: alimentan `/archivos-carga`.
    """
    return DefinicionesColumnasService(
        RepositorioDefinicionesPostgres(get_engine()),
        contextos.obtener("cartera"),
        plataformas,
        contextos_guardados,
    )


# --- Errores ------------------------------------------------------------------------------------


class DetalleErrorDefinicion(DetalleErrorTexto):
    """Un `400` al guardar: el motivo, el `codigo` y todos los problemas con su ubicacion."""

    problemas: list[ProblemaTextoRespuesta]


RESPUESTAS_ESCRITURA: dict[int | str, dict[str, Any]] = {
    400: {
        "model": DetalleErrorDefinicion,
        "description": "La definicion no se puede guardar: los problemas dicen donde esta cada uno",
    },
    404: {"model": DetalleErrorTexto, "description": "No existe la definicion"},
    409: {"model": DetalleErrorTexto, "description": "Ya hay una definicion con ese nombre"},
}


class DetalleVersionDesactualizadaColumnas(DetalleErrorTexto):
    """Un `409` al guardar una version: la `vigente` ya no es la `version_base` que se pidio."""

    version_base: int
    vigente: int


RESPUESTAS_VERSION: dict[int | str, dict[str, Any]] = {
    **RESPUESTAS_ESCRITURA,
    409: {
        "model": DetalleVersionDesactualizadaColumnas,
        "description": "La version vigente cambio desde la `version_base` pedida (T-HI-B10)",
    },
}
RESPUESTAS_LECTURA: dict[int | str, dict[str, Any]] = {
    404: {"model": DetalleErrorTexto, "description": "No existe la definicion o su version"},
}


def _invalida(error: DefinicionInvalida) -> JSONResponse:
    problemas = [problema_respuesta(p.problema, p).model_dump() for p in error.problemas]
    return respuesta_de_error(400, CodigoTexto.DEFINICION_INVALIDA, str(error), problemas=problemas)


def _no_existe(error: DefinicionNoEncontrada | VersionNoEncontrada) -> JSONResponse:
    codigo = (
        CodigoTexto.DEFINICION_NO_ENCONTRADA
        if isinstance(error, DefinicionNoEncontrada)
        else CodigoTexto.VERSION_NO_ENCONTRADA
    )
    return respuesta_de_error(404, codigo, str(error))


# --- Respuesta: la definicion guardada, siempre con expresiones ----------------------------------


class NodoTextoGuardadoRespuesta(ModeloRespuesta):
    tipo: Literal["texto"]
    valor: str


class ArgumentoVariableGuardadoRespuesta(ModeloRespuesta):
    variable: str


class LlamadaGuardadaRespuesta(ModeloRespuesta):
    nombre: str
    args: list[str | int | float | ArgumentoVariableGuardadoRespuesta]


class NodoVariableGuardadoRespuesta(ModeloRespuesta):
    tipo: Literal["variable"]
    nombre: str
    funciones: list[LlamadaGuardadaRespuesta]
    obligatoria: bool


NodoGuardadoRespuesta = Annotated[
    NodoTextoGuardadoRespuesta | NodoVariableGuardadoRespuesta, Field(discriminator="tipo")
]


class ExpresionGuardadaRespuesta(ModeloRespuesta):
    nodos: list[NodoGuardadoRespuesta]


class FormatoFinancieroGuardadoRespuesta(ModeloRespuesta):
    separador_miles: str
    separador_decimal: str
    decimales: int


class VarianteGuardadaRespuesta(ModeloRespuesta):
    segmento: str
    expresion: ExpresionGuardadaRespuesta


class ColumnaGuardadaRespuesta(ModeloRespuesta):
    nombre: str
    orden: int
    expresion: ExpresionGuardadaRespuesta
    tipo: Literal["texto", "numero", "fecha", "financiero"]
    formato_fecha: str | None  # con marcas legibles (`dd/mm/aaaa`)
    formato_financiero: FormatoFinancieroGuardadoRespuesta
    valor_por_defecto: str | None
    variantes: list[VarianteGuardadaRespuesta]
    celda_texto: bool = False  # RF-73: lo guardado antes no trae la clave
    etiqueta: str | None = None  # RF-49: lo guardado antes no trae la clave


class CriterioCalculadoGuardadoRespuesta(ModeloRespuesta):
    tipo: Literal["calculado"]
    variable_dias: str
    tabla: list[RangoRespuesta]


class CriterioCampoGuardadoRespuesta(ModeloRespuesta):
    tipo: Literal["campo"]
    campo: str


class SegmentacionGuardadaRespuesta(ModeloRespuesta):
    criterio: Annotated[
        CriterioCalculadoGuardadoRespuesta | CriterioCampoGuardadoRespuesta,
        Field(discriminator="tipo"),
    ]
    politica: Literal["excluir", "usar_por_defecto"]


class BloqueGuardadoRespuesta(ModeloRespuesta):
    """Las columnas de un segmento (nulo: el bloque global o el comun) y su speech (T-HI-B15)."""

    segmento: str | None
    speech: str | None
    columnas: list[ColumnaGuardadaRespuesta]


class ContenidoGuardadoRespuesta(ModeloRespuesta):
    """La definicion de una version, con la tabla de rangos resuelta y las columnas por `orden`.

    Por bloques, `columnas` va vacia y estan en `bloques`, que sin bloques no viaja."""

    proteger_formulas: bool
    columnas: list[ColumnaGuardadaRespuesta]
    segmentacion: SegmentacionGuardadaRespuesta | None
    bloques: list[BloqueGuardadoRespuesta] | None = Field(
        default=None, exclude_if=lambda valor: valor is None
    )

    model_config = ConfigDict(json_schema_serialization_defaults_required=False)


class VersionDefinicionResumenRespuesta(ModeloRespuesta):
    numero: int
    creado_en: datetime
    usada_en: datetime | None
    usada: bool


class VersionDefinicionRespuesta(VersionDefinicionResumenRespuesta):
    contenido: ContenidoGuardadoRespuesta


class DefinicionRespuesta(ModeloRespuesta):
    """La definicion, todas sus versiones (sin contenido) y la pedida (la vigente por defecto)."""

    id: int
    nombre: str
    creado_en: datetime
    actualizado_en: datetime
    version_vigente: int
    versiones: list[VersionDefinicionResumenRespuesta]
    version: VersionDefinicionRespuesta
    plataforma: str | None  # RF-72: fija desde que se crea; None = archivo libre
    # Lo que la version incumple de las reglas de su plataforma (vacio si cumple, si no tiene
    # plataforma o si acaba de guardarse); `plataforma_desconocida` si ya no esta registrada.
    problemas: list[ProblemaTextoRespuesta]


class ResumenDefinicionRespuesta(ModeloRespuesta):
    id: int
    nombre: str
    version_vigente: int
    cantidad_versiones: int
    actualizado_en: datetime
    vigente_usada: bool
    plataforma: str | None


class ColumnaFijaRespuesta(ModeloRespuesta):
    posicion: int  # desde 1: la 1.ª columna
    nombre: str
    contenido_por_defecto: str | None
    tipo: Literal["texto", "numero", "fecha", "financiero"]
    celda_texto: bool
    contenido_editable: bool
    # Viaja solo si es falso: el mismo contenido en todos los segmentos (T-HI-B15). Con defecto
    # `true` el generador de tipos la volveria obligatoria; con nulo queda opcional
    admite_variantes: bool | None = Field(default=None, exclude_if=lambda valor: valor is None)

    model_config = ConfigDict(json_schema_serialization_defaults_required=False)


class SpeechRespuesta(ModeloRespuesta):
    """El speech de una plataforma: como nombra una columna (`{n}` desde 1 tras las fijas), el
    contexto de textos que lo valida y, si lo declara, cuantas columnas admite."""

    marcador: str
    contexto: str
    maximo_columnas: int | None = Field(default=None, exclude_if=lambda valor: valor is None)

    model_config = ConfigDict(json_schema_serialization_defaults_required=False)


class ReglasPlataformaRespuesta(ModeloRespuesta):
    """Lo que una plataforma fija de una definicion de columnas (RF-72)."""

    clave: str
    etiqueta: str
    columnas_fijas: list[ColumnaFijaRespuesta]
    # Solo el nombre por defecto de las columnas tras las fijas (`{n}` desde 1); no se valida
    encabezado_por_posicion: str | None
    tipo_resto: Literal["texto", "numero", "fecha", "financiero"] | None
    admite_mas_columnas: bool
    # Los dos viajan solo si la plataforma los declara (T-HI-B15); `admite_bloques`, solo `true`
    speech: SpeechRespuesta | None = Field(default=None, exclude_if=lambda valor: valor is None)
    admite_bloques: bool | None = Field(default=None, exclude_if=lambda valor: valor is None)

    model_config = ConfigDict(json_schema_serialization_defaults_required=False)


class ArchivoDefinicionRespuesta(ModeloRespuesta):
    """Un archivo de la carga y los segmentos que salen en el (nulo: el global o el comun)."""

    numero: int
    segmentos: list[str | None]


class RevisionDefinicionRespuesta(ModeloRespuesta):
    """Lo que daria guardar (`problemas`, sin los del nombre), lo que conviene mirar y no impide
    guardar (`avisos`) y que segmentos salen juntos."""

    problemas: list[ProblemaTextoRespuesta]
    avisos: list[ProblemaTextoRespuesta]
    archivos: list[ArchivoDefinicionRespuesta]


def _reglas(reglas: ReglasPlataforma) -> ReglasPlataformaRespuesta:
    return ReglasPlataformaRespuesta(
        clave=reglas.clave,
        etiqueta=reglas.etiqueta,
        columnas_fijas=[
            ColumnaFijaRespuesta(
                posicion=f.posicion,
                nombre=f.nombre,
                contenido_por_defecto=f.contenido_por_defecto,
                tipo=f.tipo.value,
                celda_texto=f.celda_texto,
                contenido_editable=f.contenido_editable,
                admite_variantes=None if f.admite_variantes else False,
            )
            for f in reglas.columnas_fijas
        ],
        encabezado_por_posicion=reglas.encabezado_por_posicion,
        tipo_resto=reglas.tipo_resto.value if reglas.tipo_resto is not None else None,
        admite_mas_columnas=reglas.admite_mas_columnas,
        speech=None
        if reglas.speech is None
        else SpeechRespuesta(
            marcador=reglas.speech.marcador,
            contexto=reglas.speech.contexto,
            maximo_columnas=reglas.speech.maximo_columnas,
        ),
        admite_bloques=reglas.admite_bloques or None,
    )


def _problemas(problemas: tuple[ProblemaDeDefinicion, ...]) -> list[ProblemaTextoRespuesta]:
    return [problema_respuesta(p.problema, p) for p in problemas]


def _revision(revision: RevisionDefinicion) -> RevisionDefinicionRespuesta:
    return RevisionDefinicionRespuesta(
        problemas=_problemas(revision.problemas),
        avisos=_problemas(revision.avisos),
        archivos=[
            ArchivoDefinicionRespuesta(numero=a.numero, segmentos=list(a.segmentos))
            for a in revision.archivos
        ],
    )


def _resumen_de_version(version: VersionDefinicion) -> VersionDefinicionResumenRespuesta:
    return VersionDefinicionResumenRespuesta(
        numero=version.numero,
        creado_en=version.creado_en,
        usada_en=version.usada_en,
        usada=version.usada,
    )


def _version(version: VersionDefinicion) -> VersionDefinicionRespuesta:
    return VersionDefinicionRespuesta(
        **_resumen_de_version(version).model_dump(),
        contenido=ContenidoGuardadoRespuesta.model_validate(version.contenido),
    )


def _definicion(
    definicion: DefinicionGuardada,
    version: VersionDefinicion,
    problemas: tuple[ProblemaDeDefinicion, ...] = (),
) -> DefinicionRespuesta:
    return DefinicionRespuesta(
        id=definicion.id,
        nombre=definicion.nombre,
        creado_en=definicion.creado_en,
        actualizado_en=definicion.actualizado_en,
        version_vigente=definicion.vigente.numero,
        versiones=[_resumen_de_version(v) for v in definicion.versiones],
        version=_version(version),
        plataforma=definicion.plataforma,
        problemas=_problemas(problemas),
    )


def _vista(vista: VistaDefinicion) -> DefinicionRespuesta:
    return _definicion(vista.definicion, vista.version, vista.problemas)


def _resumen(resumen: ResumenDefinicion) -> ResumenDefinicionRespuesta:
    return ResumenDefinicionRespuesta(
        id=resumen.id,
        nombre=resumen.nombre,
        version_vigente=resumen.version_vigente,
        cantidad_versiones=resumen.cantidad_versiones,
        actualizado_en=resumen.actualizado_en,
        vigente_usada=resumen.vigente_usada,
        plataforma=resumen.plataforma,
    )


class RenombrarDefinicionEntrada(BaseModel):
    """RF-56: el nombre nuevo. Se recortan los espacios de los extremos."""

    nombre: str


def _repetido(error: NombreDeDefinicionRepetido) -> JSONResponse:
    return respuesta_de_error(409, CodigoTexto.NOMBRE_REPETIDO, str(error))


class ColumnaVersionEntrada(ColumnaEntrada):
    """Una columna al guardar una version: con su `origen` en la version base (T-HI-B10)."""

    origen: int | None = None  # indice desde 0 en las columnas de la base; None = columna nueva


class DefinicionVersionEntrada(DefinicionColumnasEntrada):
    """La definicion de siempre y, solo al guardar una version, la base sobre la que se edito.

    `version_base` y `origen` no se guardan: el servicio los comprueba bajo el bloqueo de la
    definicion y los pasa al revisor de su plataforma.
    """

    version_base: int | None = None
    columnas: list[ColumnaVersionEntrada]


def _a_json(entrada: DefinicionColumnasEntrada) -> Any:
    """Lo que el cliente envio, sin lo que no mando: el lector estricto decide que es valido."""
    return entrada.model_dump(exclude_unset=True, exclude_none=True)


# --- Endpoints ----------------------------------------------------------------------------------


@router.get("", response_model=list[ResumenDefinicionRespuesta])
def listar_definiciones(
    servicio: DefinicionesColumnasService = Depends(obtener_servicio_definiciones),
) -> list[ResumenDefinicionRespuesta]:
    """Las definiciones, ordenadas por nombre, con su version vigente (C-7). Sin paginar."""
    return [_resumen(r) for r in servicio.listar()]


@router.get("/plataformas", response_model=list[ReglasPlataformaRespuesta])
def listar_plataformas(
    plataformas: RegistroPlataformas = Depends(obtener_registro_plataformas),
) -> list[ReglasPlataformaRespuesta]:
    """Las plataformas de destino y lo que cada una fija: columnas fijas, tipo del resto y si admite
    mas columnas (RF-72). La pantalla y la validacion al guardar leen estas mismas reglas."""
    return [_reglas(r) for r in plataformas.disponibles()]


@router.post(
    "", status_code=201, response_model=DefinicionRespuesta, responses=RESPUESTAS_ESCRITURA
)
def crear_definicion(
    entrada: DefinicionColumnasEntrada,
    servicio: DefinicionesColumnasService = Depends(obtener_servicio_definiciones),
) -> Any:
    """Guarda una definicion nueva con su version 1. El nombre es obligatorio y unico."""
    try:
        return _vista(servicio.crear(_a_json(entrada)))
    except DefinicionInvalida as error:
        return _invalida(error)
    except NombreDeDefinicionRepetido as error:
        return _repetido(error)


@router.post("/validacion", response_model=RevisionDefinicionRespuesta)
def revisar_definicion(
    entrada: DefinicionColumnasEntrada,
    servicio: DefinicionesColumnasService = Depends(obtener_servicio_definiciones),
) -> Any:
    """Revisa una definicion como la que se crearia, sin guardarla (T-HI-B15). Con problemas tambien
    responde `200`; `archivos` va vacia solo si la definicion no se puede leer."""
    return _revision(servicio.revisar(_a_json(entrada)))


@router.get("/{definicion_id}", response_model=DefinicionRespuesta, responses=RESPUESTAS_LECTURA)
def obtener_definicion(
    definicion_id: int,
    version: int | None = Query(default=None, ge=1, description="Por defecto, la vigente"),
    servicio: DefinicionesColumnasService = Depends(obtener_servicio_definiciones),
) -> Any:
    """Una definicion con la version vigente o con la `version` pedida."""
    try:
        return _vista(servicio.obtener(definicion_id, version))
    except (DefinicionNoEncontrada, VersionNoEncontrada) as error:
        return _no_existe(error)


@router.patch(
    "/{definicion_id}",
    response_model=DefinicionRespuesta,
    responses=RESPUESTAS_ESCRITURA,
)
def renombrar_definicion(
    definicion_id: int,
    entrada: RenombrarDefinicionEntrada,
    servicio: DefinicionesColumnasService = Depends(obtener_servicio_definiciones),
) -> Any:
    """Cambia solo el nombre (RF-56): no crea una version ni modifica ninguna, y mueve
    `actualizado_en`. Mismo nombre que el actual: sin error y sin cambios. Otro nombre ya en uso
    (sin distinguir mayusculas ni espacios) es 409 `nombre_repetido`; vacio o de mas de 120
    caracteres, 400 con el problema en `campo = nombre`. Devuelve la definicion con su version
    vigente."""
    try:
        renombrada = servicio.renombrar(definicion_id, entrada.nombre)
    except DefinicionNoEncontrada as error:
        return _no_existe(error)
    except DefinicionInvalida as error:
        return _invalida(error)
    except NombreDeDefinicionRepetido as error:
        return _repetido(error)
    return _definicion(renombrada, renombrada.vigente)


@router.post(
    "/{definicion_id}/versiones",
    status_code=201,
    response_model=DefinicionRespuesta,
    responses=RESPUESTAS_VERSION,
)
def agregar_version(
    definicion_id: int,
    entrada: DefinicionVersionEntrada,
    servicio: DefinicionesColumnasService = Depends(obtener_servicio_definiciones),
) -> Any:
    """Guarda el cambio como una version nueva, que pasa a ser la vigente.

    El nombre no cambia: si viene, debe ser el de la definicion (sin distinguir mayusculas).

    Con `version_base` guarda solo si sigue siendo la vigente; si no, `409 version_desactualizada`
    con la `version_base` pedida y la `vigente` de ahora. `origen` de cada columna es su indice
    en la version base (`null` si es nueva); uno fuera de rango o repetido es un `400`, y la
    plataforma de la definicion puede vetar el cambio con problemas `regla_de_la_plataforma`.
    Ninguno de los dos se guarda.
    """
    dato = _a_json(entrada)
    version_base = dato.pop("version_base", None)
    try:
        return _vista(servicio.agregar_version(definicion_id, dato, version_base=version_base))
    except DefinicionNoEncontrada as error:
        return _no_existe(error)
    except DefinicionInvalida as error:
        return _invalida(error)
    except VersionVigenteCambio as error:
        return respuesta_de_error(
            409,
            CodigoTexto.VERSION_DESACTUALIZADA,
            str(error),
            version_base=error.version_base,
            vigente=error.vigente,
        )
