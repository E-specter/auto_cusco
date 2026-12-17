"""Adaptador de entrada HTTP de las campanas de MOWA MES (segundo corte del contrato, B6b).

    POST /mowa-mes/campanas/previsualizacion         sin guardar: cifras, muestra, exclusiones,
                                                     errores, archivos previstos y limite
    POST /mowa-mes/campanas                          crear (201); 409 limite sin confirmar o
                                                     speech cambiado
    GET  /mowa-mes/campanas                          listado, las mas recientes primero
    GET  /mowa-mes/campanas/{id}
    GET  /mowa-mes/campanas/{id}/exclusiones         paginadas, filtrables por codigo
    GET  /mowa-mes/campanas/{id}/archivos/{n}        el .xlsx, con el resumen en X-Mowa-Mes-*
    GET  /mowa-mes/limite-mensual?mes=YYYY-MM        consumo del mes (S-MM-7)
    POST /mowa-mes/campanas/{id}/reportes            importar el reporte de enviados (multipart)
    GET  /mowa-mes/campanas/{id}/conciliacion        cargados y enviados

Filtros y orden en la misma sintaxis que `/cartera`.
"""

from collections.abc import Callable
from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from app.adapters.input.lector_reporte_mowa_mes import LectorReporteMowaMes
from app.adapters.output.exportadores.comunes import disposicion_de_descarga
from app.adapters.output.plataformas.mowa_mes.archivo_carga import escribir_archivo_carga
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_campanas_mowa_mes_postgres import (
    RepositorioCampanasMowaMesPostgres,
)
from app.adapters.persistence.repositorio_contacto_postgres import RepositorioContactoPostgres
from app.adapters.persistence.repositorio_mowa_mes_postgres import RepositorioMowaMesPostgres
from app.adapters.persistence.repositorio_supervision_postgres import (
    RepositorioSupervisionPostgres,
)
from app.api.cartera import obtener_servicio_cartera
from app.api.errores import respuestas_de_error
from app.api.mowa_mes import CampoNombradoRespuesta
from app.api.respuestas import ModeloRespuesta
from app.core.entities.cartera import SinVersionVigente
from app.core.entities.gestiones_digitales import Supervisor
from app.core.entities.mowa_mes import (
    RANGOS_SEGMENTO,
    TIPO_CODIGO,
    CampoConfiguracion,
    CodigoMowaMes,
    Programacion,
    Segmento,
    SpeechNoEncontrado,
    TipoCodigo,
)
from app.core.entities.mowa_mes_campana import (
    LARGO_MAXIMO_DESCRIPCION,
    ArchivoDemasiadoGrande,
    ArchivoNoEncontrado,
    CampanaArmada,
    CampanaDescartada,
    CampanaInvalida,
    CampanaNoDescartada,
    CampanaNoEncontrada,
    CampanaRegistrada,
    CodigoErrorCampana,
    ConsumoLimite,
    Exclusion,
    Herramientas,
    LimiteMensualExcedido,
    PeticionCampana,
    PeticionCampanaInvalida,
    Salida,
    SpeechCambiado,
    TipoCarga,
    largo_utf16,
    una_linea,
)
from app.core.entities.mowa_mes_costo import EstadoCosto, EstadoCostoEstimado
from app.core.entities.mowa_mes_reporte import CifrasGrupo, ReporteInvalido, ReporteYaImportado
from app.core.services.plataformas.mowa_mes import costos, division
from app.core.services.plataformas.mowa_mes.campana import CampanasMowaMesService
from app.core.services.plataformas.mowa_mes.reportes import (
    EstadoConciliacion,
    ReportesMowaMesService,
)
from app.core.services.seleccion_cartera.servicio import CANTIDAD_MAXIMA, ConsultaCarteraService
from app.core.services.texto_enriquecido.gsm7 import largo_gsm7

router = APIRouter(prefix="/mowa-mes", tags=["mowa-mes"])

FILAS_DE_MUESTRA = 20
EXCLUSIONES_POR_PAGINA = 100
TAMANO_MAXIMO_REPORTE = 32 * 1024 * 1024
TIPO_MIME_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
_ETIQUETAS = {rango.segmento: rango.etiqueta for rango in RANGOS_SEGMENTO}

# Resumen que acompana a cada archivo descargado. Una sola lista para lo que se
# envia, lo que declara el contrato y lo que CORS deja leer al navegador.
CABECERAS_ARCHIVO: dict[str, str] = {
    "X-Mowa-Mes-Campana": "Id de la campana",
    "X-Mowa-Mes-Archivo": "Numero de este archivo, desde 1",
    "X-Mowa-Mes-Archivos-Total": "Cantidad de archivos de la campana",
    "X-Mowa-Mes-Filas": "Filas de este archivo, supervision incluida",
    "X-Mowa-Mes-Supervision": "Registros de supervision en este archivo",
    "X-Mowa-Mes-Bytes": "Tamano del archivo en bytes",
}


def obtener_servicio_campanas(
    consulta: ConsultaCarteraService = Depends(obtener_servicio_cartera),
) -> CampanasMowaMesService:
    """Dependencia de FastAPI; los tests la sustituyen por un doble de prueba."""
    engine = get_engine()
    return CampanasMowaMesService(
        consulta,
        RepositorioMowaMesPostgres(engine),
        RepositorioContactoPostgres(engine),
        RepositorioSupervisionPostgres(engine),
        RepositorioCampanasMowaMesPostgres(engine),
        escribir_archivo_carga,
    )


def obtener_servicio_reportes() -> ReportesMowaMesService:
    """Dependencia de FastAPI; los tests la sustituyen por un doble de prueba."""
    return ReportesMowaMesService(
        RepositorioCampanasMowaMesPostgres(get_engine()), LectorReporteMowaMes()
    )


# --- Entrada -------------------------------------------------------------


class HerramientasModelo(BaseModel):
    keyword: bool = False
    respuesta_automatica: bool = False
    blacklist_indecopi: bool = False
    speech_optimizado: bool = False


class SupervisorCampanaEntrada(BaseModel):
    numero: str = Field(max_length=20)
    procedencia: str = Field(max_length=60)


class PeticionCampanaEntrada(BaseModel):
    fecha_corte: date
    filtros: list[str] = []
    orden: str | None = None
    cantidad: int = Field(ge=1, le=CANTIDAD_MAXIMA)
    seleccion_id: int | None = Field(
        default=None, description="Referencia informativa a la seleccion guardada de origen"
    )
    tipo_carga: TipoCarga = TipoCarga.MASIVA
    descripcion: str | None = Field(
        default=None,
        description=(
            "Sin descripcion (o en blanco) se usa la sugerida. Admite hasta "
            f"{LARGO_MAXIMO_DESCRIPCION} unidades UTF-16, las que cuenta `.length` en el "
            "navegador (un emoji son 2), sin contar los espacios de los extremos. Es de una sola "
            "linea: cada salto de linea (CRLF cuenta como uno, y CR, LF, U+2028 y U+2029) se "
            "cambia por un espacio antes de medir y de registrar (RF-MM-04)"
        ),
    )
    salida: Salida = Salida.NUMERO_LARGO
    herramientas: HerramientasModelo = HerramientasModelo()
    programacion: Programacion = Programacion.HORA_DETERMINADA
    envios: list[datetime] = Field(
        default=[],
        max_length=50,
        description="Fechas y horas de envio; sin zona horaria se toman en America/Lima",
    )
    speech_id: int | None = Field(default=None, description="Sin id se usa el Speech original")
    whatsapp: str | None = Field(
        default=None, max_length=20, description="Sin numero se usa el de Datos de contacto"
    )
    supervisores: list[SupervisorCampanaEntrada] | None = Field(
        default=None, max_length=100, description="Sin lista se usa la configurada por defecto"
    )
    plantilla_nombre_archivo: str | None = Field(
        default=None,
        max_length=1000,
        description=(
            "Plantilla del nombre de los archivos (RF-MM-25); sin ella o vacia, la de la "
            "configuracion. Una variable desconocida o una llave sin cerrar responde 400"
        ),
    )

    @field_validator("descripcion")
    @classmethod
    def _descripcion_cabe_en_mes(cls, descripcion: str | None) -> str | None:
        if descripcion is None:
            return None
        # Primero los saltos pasan a un espacio (el campo de MES es de una linea) y despues se mide
        # lo que se registra (la campana la guarda sin los espacios de los extremos).
        descripcion = una_linea(descripcion)
        if largo_utf16(descripcion.strip()) > LARGO_MAXIMO_DESCRIPCION:
            raise ValueError(f"La descripcion admite hasta {LARGO_MAXIMO_DESCRIPCION} caracteres")
        return descripcion

    def peticion(self, speech_huella: str | None = None, confirmar_limite: bool = False):
        return PeticionCampana(
            fecha_corte=self.fecha_corte,
            cantidad=self.cantidad,
            programacion=self.programacion,
            filtros=tuple(self.filtros),
            orden=self.orden,
            seleccion_id=self.seleccion_id,
            tipo_carga=self.tipo_carga,
            descripcion=self.descripcion,
            salida=self.salida,
            herramientas=Herramientas(**self.herramientas.model_dump()),
            envios=tuple(self.envios),
            speech_id=self.speech_id,
            speech_huella=speech_huella,
            whatsapp=self.whatsapp,
            supervisores=(
                None
                if self.supervisores is None
                else tuple(Supervisor(s.numero, s.procedencia) for s in self.supervisores)
            ),
            confirmar_limite=confirmar_limite,
            plantilla_nombre_archivo=self.plantilla_nombre_archivo,
        )


class ErrorCreacionCampanaRespuesta(ModeloRespuesta):
    """409 de las campanas con `codigo` propio: distingue la causa sin que el cliente tenga que
    adivinarla (al crear: huella primero, limite despues; ver `docs/mowa-mes.md`; al eliminar
    una activa: `campana_no_descartada`)."""

    detail: str
    codigo: CodigoErrorCampana


class ErrorImportacionReporteRespuesta(ModeloRespuesta):
    """409 de la importacion de un reporte. `codigo` solo viaja con `campana_descartada`: el 409
    de un id de MES ya importado no lo trae."""

    detail: str
    codigo: CodigoErrorCampana | None = None


class CreacionCampanaEntrada(PeticionCampanaEntrada):
    speech_huella: str = Field(
        min_length=64,
        max_length=64,
        description="La huella del speech que devolvio la previsualizacion; si cambio, 409",
    )
    confirmar_limite: bool = Field(
        default=False, description="Crear aunque la campana supere el limite mensual (S-MM-2)"
    )


# --- Respuestas ----------------------------------------------------------


class HerramientasRespuesta(ModeloRespuesta):
    keyword: bool
    respuesta_automatica: bool
    blacklist_indecopi: bool
    speech_optimizado: bool


class CodigoConteoRespuesta(ModeloRespuesta):
    codigo: CodigoMowaMes
    tipo: TipoCodigo
    cantidad: int


class AvisoCampanaRespuesta(ModeloRespuesta):
    codigo: CodigoMowaMes
    tipo: TipoCodigo
    detalle: str


class SupervisorAsignadoRespuesta(ModeloRespuesta):
    numero: str
    procedencia: str
    documento: str


class FilaMuestraRespuesta(ModeloRespuesta):
    numero: str
    mensaje: str
    dni: str
    supervision: bool
    pagare: str | None
    segmento: Segmento | None
    largo: int
    advertencias: list[CodigoMowaMes]


class ExclusionRespuesta(ModeloRespuesta):
    pagare: str
    codigo: CodigoMowaMes
    campos: list[CampoNombradoRespuesta] = Field(
        description=(
            "Los campos adicionales vacios que hicieron faltar el producto "
            "(`falta_campo_adicional`), "
            "en el orden de los nodos del speech; "
            "vacia en los demas codigos. "
            "El nombre legible se resuelve al leer con el catalogo"
        )
    )


class PaginaExclusionesRespuesta(ModeloRespuesta):
    total: int
    limite: int
    desplazamiento: int
    exclusiones: list[ExclusionRespuesta]


class SegmentoConteoRespuesta(ModeloRespuesta):
    segmento: Segmento
    etiqueta: str
    desde: int | None
    hasta: int
    cantidad: int


class ArchivoPrevistoRespuesta(ModeloRespuesta):
    numero: int
    filas: int
    supervision: int


class ArchivoRespuesta(ModeloRespuesta):
    numero: int
    filas: int
    supervision: int
    bytes: int
    nombre: str = Field(description="El nombre resuelto al crear la campana, con extension")


class ConsumoLimiteRespuesta(ModeloRespuesta):
    mes: str = Field(description="YYYY-MM")
    limite: int
    cargados_mes: int
    esta_campana: int
    total: int
    disponible: int
    excedido: bool
    costo_mes: str = Field(
        description=(
            "Soles: suma del costo estimado de las campanas ya creadas del mes (RF-MM-24), "
            "sin las que no tienen tarifa. Texto decimal"
        )
    )
    campanas_sin_tarifa: int = Field(
        description="Campanas del mes que quedaron fuera de `costo_mes` por no tener tarifa"
    )
    costo_esta_campana: str | None = Field(
        description="Soles: costo estimado de la campana que se previsualiza; null sin campana"
    )
    costo_total: str = Field(description="Soles: `costo_mes` mas `costo_esta_campana`")


class SpeechCampanaRespuesta(ModeloRespuesta):
    id: int
    nombre: str
    huella: str


class PrevisualizacionCampanaRespuesta(ModeloRespuesta):
    descripcion: str
    descripcion_sugerida: str
    fecha_generacion: date
    fecha_envio: date
    speech: SpeechCampanaRespuesta
    whatsapp: str | None
    supervisores: list[SupervisorAsignadoRespuesta]
    disponibles: int
    solicitados: int
    evaluados: int
    productos_cargados: int
    supervision_cargados: int
    total_cargados: int
    excluidos: int
    exclusiones_por_codigo: list[CodigoConteoRespuesta]
    advertencias_por_codigo: list[CodigoConteoRespuesta]
    productos_por_segmento: list[SegmentoConteoRespuesta]
    muestra: list[FilaMuestraRespuesta]
    exclusiones: PaginaExclusionesRespuesta
    archivos_previstos_por_filas: list[ArchivoPrevistoRespuesta] = Field(
        description=(
            "Estimacion solo por filas: al crear pueden salir mas archivos por el tope de bytes"
        )
    )
    limite: ConsumoLimiteRespuesta
    advertencias: list[AvisoCampanaRespuesta]
    errores: list[AvisoCampanaRespuesta]
    campos_archivados: list[CampoNombradoRespuesta] = Field(
        description=(
            "Los campos adicionales ARCHIVADOS que lee el speech de la campana, de todos sus "
            "segmentos: un aviso, nunca bloquea ni cambia `puede_crear`, las exclusiones ni los "
            "errores. Las sabanas cargadas despues de archivar un campo ya no lo traen, y los "
            "productos que lo necesitan quedan fuera. Vacia si no hay (o si el speech es una v1)"
        )
    )
    puede_crear: bool
    tarifa_sms: str = Field(description="Soles por SMS vigente ahora; la creacion la congela")
    costo_estimado: str = Field(
        description="Soles: SMS cargados (supervision incluida) por la tarifa (RF-MM-24)"
    )
    plantilla_nombre_archivo: str = Field(
        description="La plantilla que se usaria: la de la peticion o la de la configuracion"
    )
    nombre_primer_archivo: str | None = Field(
        description=(
            "Nombre del primer archivo con `[campana]` en el lugar del numero de campana, que "
            "todavia no existe (D-1); null si no hay archivos previstos"
        )
    )
    nombre_estimado: bool = Field(
        description=(
            "El nombre depende de como se divida la carga (`{archivo}`, `{total}`, `{cantidad}` "
            "o el sufijo automatico); al crear pueden salir mas archivos por el tope de bytes"
        )
    )


class SpeechRegistradoRespuesta(ModeloRespuesta):
    id: int
    nombre: str


class CampanaRespuesta(ModeloRespuesta):
    id: int
    creado_en: datetime
    fecha_corte: date
    filtros: list[str]
    orden: str | None
    cantidad: int
    seleccion_id: int | None
    tipo_carga: TipoCarga
    descripcion: str
    salida: Salida
    herramientas: HerramientasRespuesta
    programacion: Programacion
    envios: list[datetime]
    fecha_envio: date
    mes_imputacion: str = Field(description="YYYY-MM")
    speech: SpeechRegistradoRespuesta
    whatsapp: str | None
    supervisores: list[SupervisorAsignadoRespuesta]
    disponibles: int
    evaluados: int
    productos_cargados: int
    supervision_cargados: int
    total_cargados: int
    excluidos: int
    advertencias: int
    confirmo_limite: bool
    archivos: list[ArchivoRespuesta]
    tarifa_sms: str | None = Field(
        description="Soles por SMS congelados al crearla; null en las anteriores a RF-MM-23"
    )
    costo_estimado: str | None = Field(
        description="Soles, guardado con la campana; null si el estado no es `calculado`"
    )
    costo_estimado_estado: EstadoCostoEstimado = Field(
        description=(
            "`calculado`, o `no_disponible` si la campana no tiene tarifa (creada antes de "
            "RF-MM-23). El frontend decide por este estado, no por el null del monto"
        )
    )
    costo_real: str | None = Field(
        description=(
            "Soles: enviados de la conciliacion vigente (E-1, supervision incluida) por la "
            "tarifa congelada; se calcula al leer, no se guarda. null si `costo_real_estado` "
            "no es calculado"
        )
    )
    costo_real_estado: EstadoCosto = Field(
        description=(
            "`calculado`; `pendiente` si no hay reporte importado; `no_disponible` si la "
            "campana no tiene tarifa (con o sin reporte). Ni pendiente ni no disponible son cero"
        )
    )
    pendiente_reporte: bool = Field(
        description=(
            "true si todavia no hay reporte de enviados importado (RF-MM-33). Es lo unico que se "
            "publica del derivado `enviados_conciliados`: los enviados que se muestran salen de "
            "la conciliacion en vivo"
        )
    )
    descartada_en: datetime | None = Field(
        description=(
            "Cuando se descarto (RF-MM-31). null: la campana esta activa. Una descartada no suma "
            "al limite mensual ni al costo del mes y se ve en la seccion de descartadas"
        )
    )


class ListaCampanasRespuesta(ModeloRespuesta):
    total: int
    limite: int
    desplazamiento: int
    total_pendientes: int = Field(
        description=(
            "De TODAS las campanas activas, no solo de esta pagina: las que todavia no tienen "
            "reporte de enviados importado (RF-MM-33)"
        )
    )
    campanas: list[CampanaRespuesta]


class ListaDescartadasRespuesta(ModeloRespuesta):
    campanas: list[CampanaRespuesta] = Field(
        description="Las descartadas del mes pedido (todas sin `mes`), las mas recientes primero"
    )
    meses: list[str] = Field(
        description="YYYY-MM de los meses que tienen descartadas, el mas reciente primero"
    )
    total_descartadas: int = Field(description="Descartadas de todos los meses")


class EstadoConteoRespuesta(ModeloRespuesta):
    estado: str
    cantidad: int


class CifrasGrupoRespuesta(ModeloRespuesta):
    cargados: int
    enviados: int
    no_enviados: int
    por_estado: list[EstadoConteoRespuesta]


class CifrasIdRespuesta(ModeloRespuesta):
    mes_id: int
    filas: int
    con_correspondencia: int


class AdvertenciaReporteRespuesta(ModeloRespuesta):
    codigo: CodigoMowaMes
    tipo: TipoCodigo
    mes_id: int
    detalle: str


class ReporteImportadoRespuesta(ModeloRespuesta):
    mes_id: int
    nombre_archivo: str
    filas: int
    importado_en: datetime


class ConciliacionRespuesta(ModeloRespuesta):
    campana_id: int
    reportes: list[ReporteImportadoRespuesta]
    productos: CifrasGrupoRespuesta
    supervision: CifrasGrupoRespuesta
    total: CifrasGrupoRespuesta
    sin_correspondencia: int
    sin_correspondencia_por_estado: list[EstadoConteoRespuesta]
    por_id: list[CifrasIdRespuesta]
    advertencias: list[AdvertenciaReporteRespuesta]
    tarifa_sms: str | None = Field(
        description="La tarifa congelada de la campana; null si no tiene"
    )
    costo_real: str | None = Field(
        description=(
            "Soles: enviados (E-1, supervision incluida) por la tarifa congelada. null si "
            "`costo_real_estado` no es `calculado`. No se guarda: sale de esta conciliacion"
        )
    )
    costo_real_estado: EstadoCosto = Field(
        description=(
            "`calculado`; `pendiente` si no hay reporte importado; `no_disponible` si la "
            "campana no tiene tarifa. Ni pendiente ni no disponible son cero"
        )
    )


# --- Traduccion ----------------------------------------------------------


def _mes(valor: date) -> str:
    return f"{valor:%Y-%m}"


def _conteos(conteo: dict[CodigoMowaMes, int]) -> list[CodigoConteoRespuesta]:
    orden = list(CodigoMowaMes)
    return [
        CodigoConteoRespuesta(codigo=codigo, tipo=TIPO_CODIGO[codigo], cantidad=cantidad)
        for codigo, cantidad in sorted(conteo.items(), key=lambda par: orden.index(par[0]))
    ]


def _monto(valor: Decimal | None) -> str | None:
    """Un monto como viaja en el contrato: texto decimal, nunca un numero de JSON."""
    return None if valor is None else costos.texto_decimal(valor)


def _consumo(consumo: ConsumoLimite) -> ConsumoLimiteRespuesta:
    return ConsumoLimiteRespuesta(
        mes=_mes(consumo.mes),
        limite=consumo.limite,
        cargados_mes=consumo.cargados_mes,
        esta_campana=consumo.esta_campana,
        total=consumo.total,
        disponible=consumo.disponible,
        excedido=consumo.excedido,
        costo_mes=costos.texto_decimal(consumo.costo_mes),
        campanas_sin_tarifa=consumo.campanas_sin_tarifa,
        costo_esta_campana=_monto(consumo.costo_esta_campana),
        costo_total=costos.texto_decimal(consumo.costo_total),
    )


def _supervisores(supervisores) -> list[SupervisorAsignadoRespuesta]:
    return [
        SupervisorAsignadoRespuesta(
            numero=s.numero, procedencia=s.procedencia, documento=s.documento
        )
        for s in supervisores
    ]


def _exclusion(e: Exclusion, etiqueta_de: Callable[[str], str]) -> ExclusionRespuesta:
    return ExclusionRespuesta(
        pagare=e.pagare,
        codigo=e.codigo,
        campos=[CampoNombradoRespuesta(nombre=n, etiqueta=etiqueta_de(n)) for n in e.campos],
    )


def _previsualizacion(
    armada: CampanaArmada, etiqueta_de: Callable[[str], str]
) -> PrevisualizacionCampanaRespuesta:
    advertencias = []
    if armada.consumo.excedido:
        codigo = CodigoMowaMes.LIMITE_MENSUAL_EXCEDIDO
        advertencias.append(
            AvisoCampanaRespuesta(
                codigo=codigo,
                tipo=TIPO_CODIGO[codigo],
                detalle=str(LimiteMensualExcedido(armada.consumo)),
            )
        )
    por_segmento = armada.productos_por_segmento()
    return PrevisualizacionCampanaRespuesta(
        descripcion=armada.descripcion,
        descripcion_sugerida=armada.descripcion_sugerida,
        fecha_generacion=armada.fecha_generacion,
        fecha_envio=armada.fecha_envio,
        speech=SpeechCampanaRespuesta(
            id=armada.speech.id,
            nombre=armada.speech.datos.nombre,
            huella=armada.speech_huella,
        ),
        whatsapp=armada.whatsapp,
        supervisores=_supervisores(armada.supervisores),
        disponibles=armada.disponibles,
        solicitados=armada.peticion.cantidad,
        evaluados=armada.evaluados,
        productos_cargados=armada.productos_cargados,
        supervision_cargados=armada.supervision_cargados,
        total_cargados=armada.total_cargados,
        excluidos=len(armada.exclusiones),
        exclusiones_por_codigo=_conteos(armada.exclusiones_por_codigo()),
        advertencias_por_codigo=_conteos(armada.advertencias_por_codigo()),
        productos_por_segmento=[
            SegmentoConteoRespuesta(
                segmento=r.segmento,
                etiqueta=r.etiqueta,
                desde=r.desde,
                hasta=r.hasta,
                cantidad=por_segmento.get(r.segmento, 0),
            )
            for r in RANGOS_SEGMENTO
        ],
        muestra=[
            FilaMuestraRespuesta(
                numero=f.numero,
                mensaje=f.mensaje,
                dni=f.dni,
                supervision=f.supervision,
                pagare=f.pagare,
                segmento=f.segmento,
                # unidades GSM-7 (RF-MM-27); ya normalizado, sin extendidos
                largo=largo_gsm7(f.mensaje),
                advertencias=list(f.advertencias),
            )
            for f in armada.filas[:FILAS_DE_MUESTRA]
        ],
        exclusiones=PaginaExclusionesRespuesta(
            total=len(armada.exclusiones),
            limite=EXCLUSIONES_POR_PAGINA,
            desplazamiento=0,
            exclusiones=[
                _exclusion(e, etiqueta_de) for e in armada.exclusiones[:EXCLUSIONES_POR_PAGINA]
            ],
        ),
        archivos_previstos_por_filas=[
            ArchivoPrevistoRespuesta(numero=a.numero, filas=a.filas, supervision=a.supervision)
            for a in division.previstos_por_filas(armada.filas, armada.registros_por_archivo)
        ],
        limite=_consumo(armada.consumo),
        advertencias=advertencias,
        errores=[
            AvisoCampanaRespuesta(codigo=e.codigo, tipo=TIPO_CODIGO[e.codigo], detalle=e.detalle)
            for e in armada.errores
        ],
        campos_archivados=[
            CampoNombradoRespuesta(nombre=n, etiqueta=etiqueta_de(n))
            for n in armada.campos_archivados
        ],
        puede_crear=not armada.errores,
        tarifa_sms=costos.texto_decimal(armada.tarifa_sms),
        costo_estimado=costos.texto_decimal(armada.costo_estimado),
        plantilla_nombre_archivo=armada.plantilla_nombre_archivo,
        nombre_primer_archivo=armada.nombre_primer_archivo,
        nombre_estimado=armada.nombre_estimado,
    )


def _campana(campana: CampanaRegistrada) -> CampanaRespuesta:
    # El costo real sale de `enviados_conciliados`, que mantiene la transaccion del reporte.
    # Una campana sin tarifa no tiene costo real aunque tenga reportes (no hay backfill).
    real = costos.costo_real(
        campana.tarifa_sms,
        hay_reporte=campana.enviados_conciliados is not None,
        enviados=campana.enviados_conciliados or 0,
    )
    return CampanaRespuesta(
        id=campana.id,
        creado_en=campana.creado_en,
        fecha_corte=campana.fecha_corte,
        filtros=list(campana.filtros),
        orden=campana.orden,
        cantidad=campana.cantidad,
        seleccion_id=campana.seleccion_id,
        tipo_carga=campana.tipo_carga,
        descripcion=campana.descripcion,
        salida=campana.salida,
        herramientas=HerramientasRespuesta(**vars(campana.herramientas)),
        programacion=campana.programacion,
        envios=list(campana.envios),
        fecha_envio=campana.fecha_envio,
        mes_imputacion=_mes(campana.mes_imputacion),
        speech=SpeechRegistradoRespuesta(id=campana.speech_id, nombre=campana.speech_nombre),
        whatsapp=campana.whatsapp,
        supervisores=_supervisores(campana.supervisores),
        disponibles=campana.disponibles,
        evaluados=campana.evaluados,
        productos_cargados=campana.productos_cargados,
        supervision_cargados=campana.supervision_cargados,
        total_cargados=campana.total_cargados,
        excluidos=campana.excluidos,
        advertencias=campana.advertencias,
        confirmo_limite=campana.confirmo_limite,
        archivos=[
            ArchivoRespuesta(
                numero=a.numero,
                filas=a.filas,
                supervision=a.supervision,
                bytes=a.bytes,
                nombre=a.nombre,
            )
            for a in campana.archivos
        ],
        tarifa_sms=_monto(campana.tarifa_sms),
        costo_estimado=_monto(campana.costo_estimado),
        costo_estimado_estado=(
            EstadoCostoEstimado.NO_DISPONIBLE
            if campana.tarifa_sms is None
            else EstadoCostoEstimado.CALCULADO
        ),
        costo_real=_monto(real.valor),
        costo_real_estado=real.estado,
        pendiente_reporte=campana.pendiente_reporte,
        descartada_en=campana.descartada_en,
    )


def _estados(conteo: dict[str, int]) -> list[EstadoConteoRespuesta]:
    return [EstadoConteoRespuesta(estado=e, cantidad=n) for e, n in conteo.items()]


def _grupo(cifras: CifrasGrupo) -> CifrasGrupoRespuesta:
    return CifrasGrupoRespuesta(
        cargados=cifras.cargados,
        enviados=cifras.enviados,
        no_enviados=cifras.no_enviados,
        por_estado=_estados(cifras.por_estado),
    )


def _conciliacion(campana_id: int, estado: EstadoConciliacion) -> ConciliacionRespuesta:
    c = estado.conciliacion
    return ConciliacionRespuesta(
        campana_id=campana_id,
        reportes=[
            ReporteImportadoRespuesta(
                mes_id=r.mes_id,
                nombre_archivo=r.nombre_archivo,
                filas=r.filas,
                importado_en=r.importado_en,
            )
            for r in estado.reportes
        ],
        productos=_grupo(c.productos),
        supervision=_grupo(c.supervision),
        total=_grupo(c.total),
        sin_correspondencia=c.sin_correspondencia,
        sin_correspondencia_por_estado=_estados(c.sin_correspondencia_por_estado),
        por_id=[
            CifrasIdRespuesta(
                mes_id=i.mes_id, filas=i.filas, con_correspondencia=i.con_correspondencia
            )
            for i in c.por_id
        ],
        advertencias=[
            AdvertenciaReporteRespuesta(
                codigo=a.codigo, tipo=TIPO_CODIGO[a.codigo], mes_id=a.mes_id, detalle=a.detalle
            )
            for a in c.advertencias
        ],
        tarifa_sms=_monto(estado.tarifa_sms),
        costo_real=_monto(estado.costo_real.valor),
        costo_real_estado=estado.costo_real.estado,
    )


def _traducir(exc: Exception) -> HTTPException:
    if isinstance(
        exc, (SinVersionVigente, SpeechNoEncontrado, CampanaNoEncontrada, ArchivoNoEncontrado)
    ):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, (LimiteMensualExcedido, SpeechCambiado, ReporteYaImportado)):
        return HTTPException(status_code=409, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


class ErrorPeticionCampanaRespuesta(ModeloRespuesta):
    """400 de la previsualizacion y de la creacion de campanas.

    `campo` dice a que campo de la pantalla pertenece el error cuando el frontend lo puede
    ubicar (hoy solo `plantilla_nombre_archivo`); es null si el error no es de un campo.
    Extiende `detail` como pide la regla de docs/contrato-api.md, seccion 3.
    """

    detail: str
    campo: CampoConfiguracion | None


def _peticion_invalida(exc: Exception) -> JSONResponse:
    cuerpo = ErrorPeticionCampanaRespuesta(detail=str(exc), campo=getattr(exc, "campo", None))
    return JSONResponse(status_code=400, content=cuerpo.model_dump(mode="json"))


_ERROR_400_PETICION = {
    400: {
        "model": ErrorPeticionCampanaRespuesta,
        "description": (
            "La peticion no se puede atender; `detail` es el motivo y `campo`, si es de un "
            "campo que la pantalla pueda ubicar, cual"
        ),
    }
}
_ERRORES_ARMADO = (SinVersionVigente, SpeechNoEncontrado)


# --- Endpoints -----------------------------------------------------------


@router.post(
    "/campanas/previsualizacion",
    response_model=PrevisualizacionCampanaRespuesta,
    responses={**_ERROR_400_PETICION, **respuestas_de_error(404)},
)
def previsualizar_campana(
    entrada: PeticionCampanaEntrada,
    servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas),
) -> PrevisualizacionCampanaRespuesta | JSONResponse:
    """La campana calculada sin guardar nada. Los errores de campana no son 4xx: se listan.

    `speech.huella` es lo que la creacion tiene que enviar como `speech_huella`. Un 400 trae
    `detail` y `campo` (`plantilla_nombre_archivo` si el error es de la plantilla).
    """
    try:
        return _previsualizacion(servicio.previsualizar(entrada.peticion()), servicio.etiqueta_de)
    except PeticionCampanaInvalida as exc:
        return _peticion_invalida(exc)
    except _ERRORES_ARMADO as exc:
        raise _traducir(exc) from exc


@router.post(
    "/campanas",
    status_code=201,
    response_model=CampanaRespuesta,
    responses={
        **_ERROR_400_PETICION,
        **respuestas_de_error(404),
        409: {
            "model": ErrorCreacionCampanaRespuesta,
            "description": (
                "La huella del speech cambio desde la previsualizacion, o la campana "
                "supera el limite mensual y no trae confirmar_limite"
            ),
        },
    },
)
def crear_campana(
    entrada: CreacionCampanaEntrada,
    servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas),
) -> CampanaRespuesta | JSONResponse:
    """Genera los archivos y guarda la campana. 400 si tiene errores (los de la
    previsualizacion); 409 con `codigo` propio (`huella_cambiada` o `limite_excedido`)
    si el speech cambio desde la previsualizacion o si supera el limite sin
    `confirmar_limite` — en ese orden: la huella se revisa antes que el limite."""
    try:
        return _campana(
            servicio.crear(entrada.peticion(entrada.speech_huella, entrada.confirmar_limite))
        )
    except SpeechCambiado as exc:
        return JSONResponse(
            status_code=409,
            content={"detail": str(exc), "codigo": CodigoErrorCampana.HUELLA_CAMBIADA.value},
        )
    except LimiteMensualExcedido as exc:
        return JSONResponse(
            status_code=409,
            content={"detail": str(exc), "codigo": CodigoErrorCampana.LIMITE_EXCEDIDO.value},
        )
    except (PeticionCampanaInvalida, CampanaInvalida, ArchivoDemasiadoGrande) as exc:
        return _peticion_invalida(exc)
    except _ERRORES_ARMADO as exc:
        raise _traducir(exc) from exc


@router.get(
    "/campanas/descartadas",
    response_model=ListaDescartadasRespuesta,
    summary="Campanas descartadas (RF-MM-32)",
)
def listar_descartadas(
    mes: str | None = Query(
        default=None,
        pattern=r"^\d{4}-(0[1-9]|1[0-2])$",
        description="YYYY-MM, el mes de gestion (el de la fecha de envio); sin mes, todas",
    ),
    servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas),
) -> ListaDescartadasRespuesta:
    """Las descartadas del mes de gestion, los meses que tienen descartadas y el total."""
    primero = None if mes is None else date(int(mes[:4]), int(mes[5:]), 1)
    descartadas = servicio.listar_descartadas(primero)
    return ListaDescartadasRespuesta(
        campanas=[_campana(c) for c in descartadas.campanas],
        meses=[_mes(m) for m in descartadas.meses],
        total_descartadas=descartadas.total_descartadas,
    )


@router.get("/campanas", response_model=ListaCampanasRespuesta)
def listar_campanas(
    limite: int = Query(default=50, ge=1, le=500),
    desplazamiento: int = Query(default=0, ge=0),
    servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas),
) -> ListaCampanasRespuesta:
    pagina = servicio.listar(limite, desplazamiento)
    return ListaCampanasRespuesta(
        total=pagina.total,
        total_pendientes=pagina.total_pendientes,
        limite=limite,
        desplazamiento=desplazamiento,
        campanas=[_campana(c) for c in pagina.campanas],
    )


@router.get(
    "/campanas/{campana_id}", response_model=CampanaRespuesta, responses=respuestas_de_error(404)
)
def obtener_campana(
    campana_id: int, servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas)
) -> CampanaRespuesta:
    try:
        return _campana(servicio.obtener(campana_id))
    except CampanaNoEncontrada as exc:
        raise _traducir(exc) from exc


@router.post(
    "/campanas/{campana_id}/descartar",
    response_model=CampanaRespuesta,
    responses=respuestas_de_error(404),
)
def descartar_campana(
    campana_id: int, servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas)
) -> CampanaRespuesta:
    """La saca de las activas y de todos los calculos sin borrar nada (RF-MM-31). Descartar una
    ya descartada no cambia nada."""
    try:
        return _campana(servicio.descartar(campana_id))
    except CampanaNoEncontrada as exc:
        raise _traducir(exc) from exc


@router.post(
    "/campanas/{campana_id}/restaurar",
    response_model=CampanaRespuesta,
    responses=respuestas_de_error(404),
)
def restaurar_campana(
    campana_id: int, servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas)
) -> CampanaRespuesta:
    """La devuelve a las activas y a todos los calculos (RF-MM-32)."""
    try:
        return _campana(servicio.restaurar(campana_id))
    except CampanaNoEncontrada as exc:
        raise _traducir(exc) from exc


@router.delete(
    "/campanas/{campana_id}",
    status_code=204,
    responses={
        **respuestas_de_error(404),
        409: {
            "model": ErrorCreacionCampanaRespuesta,
            "description": "La campana esta activa: solo se elimina una descartada",
        },
    },
)
def eliminar_campana(
    campana_id: int, servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas)
) -> Response:
    """Borra del todo una campana DESCARTADA, con sus archivos, filas cargadas, exclusiones y
    reportes (RF-MM-32). La version de speech que uso no cambia."""
    try:
        servicio.eliminar(campana_id)
    except CampanaNoEncontrada as exc:
        raise _traducir(exc) from exc
    except CampanaNoDescartada as exc:
        return JSONResponse(
            status_code=409,
            content={"detail": str(exc), "codigo": CodigoErrorCampana.CAMPANA_NO_DESCARTADA.value},
        )
    return Response(status_code=204)


@router.get(
    "/campanas/{campana_id}/exclusiones",
    response_model=PaginaExclusionesRespuesta,
    responses=respuestas_de_error(404),
)
def listar_exclusiones(
    campana_id: int,
    codigo: CodigoMowaMes | None = None,
    limite: int = Query(default=EXCLUSIONES_POR_PAGINA, ge=1, le=1000),
    desplazamiento: int = Query(default=0, ge=0),
    servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas),
) -> PaginaExclusionesRespuesta:
    try:
        total, exclusiones = servicio.exclusiones(campana_id, codigo, limite, desplazamiento)
    except CampanaNoEncontrada as exc:
        raise _traducir(exc) from exc
    return PaginaExclusionesRespuesta(
        total=total,
        limite=limite,
        desplazamiento=desplazamiento,
        exclusiones=[_exclusion(e, servicio.etiqueta_de) for e in exclusiones],
    )


def _respuesta_de_descarga() -> dict:
    numero = {"type": "string", "pattern": "^[0-9]+$"}
    return {
        200: {
            "description": "Archivo de carga de MOWA MES",
            "content": {TIPO_MIME_XLSX: {"schema": {"type": "string", "format": "binary"}}},
            "headers": {
                "Content-Disposition": {
                    "description": (
                        'attachment; filename="<nombre en ASCII>.xlsx"; '
                        "filename*=UTF-8''<nombre exacto>.xlsx (RFC 5987)"
                    ),
                    "schema": {"type": "string"},
                },
                **{
                    nombre: {"description": descripcion, "schema": numero}
                    for nombre, descripcion in CABECERAS_ARCHIVO.items()
                },
            },
        },
        **respuestas_de_error(404),
    }


@router.get(
    "/campanas/{campana_id}/archivos/{numero}",
    response_class=Response,
    responses=_respuesta_de_descarga(),
)
def descargar_archivo(
    campana_id: int,
    numero: int,
    servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas),
) -> Response:
    """Los bytes y el nombre guardados al crear la campana: la misma descarga siempre (C-6).

    `Content-Disposition` lleva `filename` en ASCII y `filename*` en UTF-8 (RFC 5987).
    """
    try:
        campana, archivo = servicio.archivo(campana_id, numero)
    except (CampanaNoEncontrada, ArchivoNoEncontrado) as exc:
        raise _traducir(exc) from exc
    total = len(campana.archivos)
    nombre = next(a.nombre for a in campana.archivos if a.numero == archivo.numero)
    return Response(
        content=archivo.contenido,
        media_type=TIPO_MIME_XLSX,
        headers={
            "Content-Disposition": disposicion_de_descarga(nombre),
            "X-Mowa-Mes-Campana": str(campana_id),
            "X-Mowa-Mes-Archivo": str(archivo.numero),
            "X-Mowa-Mes-Archivos-Total": str(total),
            "X-Mowa-Mes-Filas": str(archivo.filas),
            "X-Mowa-Mes-Supervision": str(archivo.supervision),
            "X-Mowa-Mes-Bytes": str(archivo.bytes),
        },
    )


@router.get("/limite-mensual", response_model=ConsumoLimiteRespuesta)
def limite_mensual(
    mes: str | None = Query(
        default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="YYYY-MM; sin mes, el actual"
    ),
    servicio: CampanasMowaMesService = Depends(obtener_servicio_campanas),
) -> ConsumoLimiteRespuesta:
    """Cargados del mes (productos y supervision) respecto del limite (RF-MM-01, S-MM-7)."""
    primero = None if mes is None else date(int(mes[:4]), int(mes[5:]), 1)
    return _consumo(servicio.limite_mensual(primero))


@router.post(
    "/campanas/{campana_id}/reportes",
    status_code=201,
    response_model=ConciliacionRespuesta,
    responses={
        **respuestas_de_error(400, 404, 413),
        409: {
            "model": ErrorImportacionReporteRespuesta,
            "description": (
                "Algun id de MES ya estaba importado (sin `codigo`), o la campana esta "
                "descartada y hay que restaurarla primero (`campana_descartada`)"
            ),
        },
    },
)
async def importar_reporte(
    campana_id: int,
    archivo: UploadFile = File(
        description=(
            "Reporte 'Campanas de enviados' de MES, en cualquiera de los formatos de la sabana "
            "(RF-57): .xlsx, .xlsb, .xls, .ods, .csv, .tsv, .txt o .json"
        )
    ),
    reemplazar: bool = Form(
        default=False, description="Reemplazar los id de MES que ya estaban importados"
    ),
    servicio: ReportesMowaMesService = Depends(obtener_servicio_reportes),
) -> ConciliacionRespuesta:
    """Asocia cada `id` de MES del archivo a la campana y devuelve la conciliacion."""
    contenido = await archivo.read()
    if len(contenido) > TAMANO_MAXIMO_REPORTE:
        raise HTTPException(
            status_code=413,
            detail=f"El archivo supera el maximo de {TAMANO_MAXIMO_REPORTE // 1024 // 1024} MB",
        )
    try:
        estado = servicio.importar(
            campana_id, archivo.filename or "reporte.xlsx", contenido, reemplazar
        )
    except CampanaDescartada as exc:
        return JSONResponse(
            status_code=409,
            content={"detail": str(exc), "codigo": CodigoErrorCampana.CAMPANA_DESCARTADA.value},
        )
    except (CampanaNoEncontrada, ReporteInvalido, ReporteYaImportado) as exc:
        raise _traducir(exc) from exc
    return _conciliacion(campana_id, estado)


@router.get(
    "/campanas/{campana_id}/conciliacion",
    response_model=ConciliacionRespuesta,
    responses=respuestas_de_error(404),
)
def conciliacion(
    campana_id: int, servicio: ReportesMowaMesService = Depends(obtener_servicio_reportes)
) -> ConciliacionRespuesta:
    try:
        return _conciliacion(campana_id, servicio.conciliacion(campana_id))
    except CampanaNoEncontrada as exc:
        raise _traducir(exc) from exc
