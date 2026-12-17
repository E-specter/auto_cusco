"""Campanas de MOWA MES y sus reportes de enviados, sobre PostgreSQL.

La creacion va entera en una transaccion: si algo falla no queda una campana
sin archivos ni una version de speech marcada sin campana. La version se
bloquea con FOR UPDATE antes de comparar su huella, asi una edicion concurrente
no puede colarse entre la comprobacion y la marca de uso.
"""

from collections.abc import Iterable, Iterator, Mapping, Sequence
from datetime import date, datetime
from decimal import Decimal
from itertools import islice
from typing import Any

from sqlalchemy import ARRAY, Engine, Integer, any_, bindparam, delete, func, insert, select, update
from sqlalchemy.engine import Connection, Row

from app.adapters.persistence.modelos import (
    MowaMesArchivo,
    MowaMesCampana,
    MowaMesExclusion,
    MowaMesFilaCargada,
    MowaMesReporte,
    MowaMesReporteFila,
    MowaMesSpeechVersion,
)
from app.adapters.persistence.repositorio_mowa_mes_postgres import datos_de_fila
from app.core.entities.mowa_mes import (
    CodigoMowaMes,
    Programacion,
    Segmento,
    SpeechNoEncontrado,
)
from app.core.entities.mowa_mes_campana import (
    ArchivoCarga,
    ArchivoResumen,
    CampanaArmada,
    CampanaRegistrada,
    CampanasDescartadas,
    Exclusion,
    FilaCarga,
    Herramientas,
    PaginaCampanas,
    Salida,
    SpeechCambiado,
    SupervisorAsignado,
    TipoCarga,
)
from app.core.entities.mowa_mes_costo import CostoMes
from app.core.entities.mowa_mes_reporte import FilaReporte, ReporteImportado
from app.core.ports.repositorio_campanas_mowa_mes_port import (
    MarcadorDeEnviados,
    NombradorDeArchivos,
    RepositorioCampanasMowaMesPort,
)
from app.core.services.plataformas.mowa_mes.campana import huella_de

_CAMPANA = MowaMesCampana.__table__
_ARCHIVO = MowaMesArchivo.__table__
_FILA = MowaMesFilaCargada.__table__
_EXCLUSION = MowaMesExclusion.__table__
_REPORTE = MowaMesReporte.__table__
_REPORTE_FILA = MowaMesReporteFila.__table__
_SPEECH = MowaMesSpeechVersion.__table__
# Una campana cuenta si no esta descartada (RF-MM-31). Es el unico lugar donde se decide: lo usan
# todos los agregados y el listado de activas.
_ACTIVA = _CAMPANA.c.descartada_en.is_(None)
# Pendiente de reporte (RF-MM-33): sin reporte importado. Es la misma expresion para el
# `pendiente_reporte` de cada fila y para el total de pendientes del listado.
_PENDIENTE = _CAMPANA.c.enviados_conciliados.is_(None)
_LOTE = 5_000
# Clave de pg_advisory_xact_lock que serializa las importaciones de reportes. Es GLOBAL y
# no por campana a proposito: un id de MES es unico entre campanas, asi que dos importaciones
# de campanas distintas pueden reclamar el mismo id a la vez. Ver docs/mowa-mes.md §16.1 (4).
CLAVE_BLOQUEO_IMPORTACION_REPORTES = 8_402_310_001


def _lotes(valores: Iterable[dict[str, Any]]) -> Iterable[list[dict[str, Any]]]:
    iterador = iter(valores)
    while lote := list(islice(iterador, _LOTE)):
        yield lote


def _insertar(cx: Connection, tabla, valores: Iterable[dict[str, Any]]) -> None:
    for lote in _lotes(valores):
        cx.execute(insert(tabla), lote)


def _filas_de_exclusiones(campana_id: int, exclusiones: Sequence[Exclusion]) -> Iterator[dict]:
    """Una fila por exclusion, en el orden de la seleccion. `campos` (los adicionales vacios de
    `falta_campo_adicional`) va como lista, o NULL si no hay: igual que una fila de antes."""
    for orden, e in enumerate(exclusiones, start=1):
        yield {
            "campana_id": campana_id,
            "pagare": e.pagare,
            "orden": orden,
            "codigo": e.codigo,
            "campos": list(e.campos) or None,
        }


def _valores_campana(armada: CampanaArmada) -> dict[str, Any]:
    p = armada.peticion
    return {
        "fecha_corte": p.fecha_corte,
        "filtros": list(p.filtros),
        "orden": p.orden,
        "cantidad": p.cantidad,
        "seleccion_id": p.seleccion_id,
        "tipo_carga": p.tipo_carga.value,
        "descripcion": armada.descripcion,
        "salida": p.salida.value,
        "herramientas": {
            "keyword": p.herramientas.keyword,
            "respuesta_automatica": p.herramientas.respuesta_automatica,
            "blacklist_indecopi": p.herramientas.blacklist_indecopi,
            "speech_optimizado": p.herramientas.speech_optimizado,
        },
        "programacion": p.programacion.value,
        "envios": [momento.isoformat() for momento in p.envios],
        "fecha_generacion": armada.fecha_generacion,
        "fecha_envio": armada.fecha_envio,
        "mes_imputacion": armada.consumo.mes,
        "speech_version_id": armada.speech.id,
        "speech_huella": armada.speech_huella,
        "whatsapp": armada.whatsapp,
        "supervisores": [
            {"numero": s.numero, "procedencia": s.procedencia, "documento": s.documento}
            for s in armada.supervisores
        ],
        "disponibles": armada.disponibles,
        "evaluados": armada.evaluados,
        "productos_cargados": armada.productos_cargados,
        "supervision_cargados": armada.supervision_cargados,
        "total_cargados": armada.total_cargados,
        "excluidos": len(armada.exclusiones),
        "advertencias": sum(armada.advertencias_por_codigo().values()),
        "confirmo_limite": armada.peticion.confirmar_limite,
        "tarifa_sms": armada.tarifa_sms,
        "costo_estimado": armada.costo_estimado,
    }


def _filas_cargadas(
    campana_id: int, filas: Sequence[FilaCarga], archivos: Sequence[ArchivoCarga]
) -> Iterable[dict[str, Any]]:
    posicion = 0
    for archivo in archivos:
        for fila in filas[posicion : posicion + archivo.filas]:
            posicion += 1
            yield {
                "campana_id": campana_id,
                "posicion": posicion,
                "archivo": archivo.numero,
                "numero": fila.numero,
                "dni": fila.dni,
                "mensaje": fila.mensaje,
                "supervision": fila.supervision,
                "pagare": fila.pagare,
                "segmento": fila.segmento.value if fila.segmento else None,
                "advertencias": [codigo.value for codigo in fila.advertencias],
            }


def _campana(fila: Row, archivos: Sequence[ArchivoResumen]) -> CampanaRegistrada:
    return CampanaRegistrada(
        id=fila.id,
        creado_en=fila.creado_en,
        fecha_corte=fila.fecha_corte,
        filtros=tuple(fila.filtros),
        orden=fila.orden,
        cantidad=fila.cantidad,
        seleccion_id=fila.seleccion_id,
        tipo_carga=TipoCarga(fila.tipo_carga),
        descripcion=fila.descripcion,
        salida=Salida(fila.salida),
        herramientas=Herramientas(**fila.herramientas),
        programacion=Programacion(fila.programacion),
        envios=tuple(datetime.fromisoformat(momento) for momento in fila.envios),
        fecha_envio=fila.fecha_envio,
        speech_id=fila.speech_version_id,
        speech_nombre=fila.speech_nombre,
        whatsapp=fila.whatsapp,
        supervisores=tuple(SupervisorAsignado(**s) for s in fila.supervisores),
        disponibles=fila.disponibles,
        evaluados=fila.evaluados,
        productos_cargados=fila.productos_cargados,
        supervision_cargados=fila.supervision_cargados,
        excluidos=fila.excluidos,
        advertencias=fila.advertencias,
        confirmo_limite=fila.confirmo_limite,
        archivos=tuple(archivos),
        tarifa_sms=fila.tarifa_sms,
        costo_estimado=fila.costo_estimado,
        enviados_conciliados=fila.enviados_conciliados,
        descartada_en=fila.descartada_en,
        pendiente_reporte=fila.pendiente_reporte,
    )


class RepositorioCampanasMowaMesPostgres(RepositorioCampanasMowaMesPort):
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def cargados_en_mes(self, mes: date) -> int:
        consulta = select(func.coalesce(func.sum(_CAMPANA.c.total_cargados), 0)).where(
            _CAMPANA.c.mes_imputacion == mes, _ACTIVA
        )
        with self._engine.connect() as cx:
            return int(cx.execute(consulta).scalar_one())

    def costo_del_mes(self, mes: date) -> CostoMes:
        consulta = select(
            func.coalesce(func.sum(_CAMPANA.c.costo_estimado), Decimal(0)),
            func.count().filter(_CAMPANA.c.tarifa_sms.is_(None)),
        ).where(_CAMPANA.c.mes_imputacion == mes, _ACTIVA)
        with self._engine.connect() as cx:
            costo, sin_tarifa = cx.execute(consulta).one()
        return CostoMes(Decimal(costo), int(sin_tarifa))

    def crear(
        self,
        armada: CampanaArmada,
        archivos: Sequence[ArchivoCarga],
        nombrar: NombradorDeArchivos,
    ) -> CampanaRegistrada:
        with self._engine.begin() as cx:
            version = cx.execute(
                select(_SPEECH.c.expresiones)
                .where(_SPEECH.c.id == armada.speech.id)
                .with_for_update()
            ).one_or_none()
            if version is None:
                raise SpeechNoEncontrado(armada.speech.id)
            guardada = datos_de_fila("", version.expresiones)
            if huella_de(guardada) != armada.speech_huella:
                raise SpeechCambiado(armada.speech.id)
            cx.execute(
                update(_SPEECH)
                .where(_SPEECH.c.id == armada.speech.id, _SPEECH.c.usada_en.is_(None))
                .values(usada_en=func.clock_timestamp())
            )
            campana_id = cx.execute(
                insert(_CAMPANA).values(**_valores_campana(armada)).returning(_CAMPANA.c.id)
            ).scalar_one()
            nombres = list(nombrar(campana_id))
            _insertar(
                cx,
                _ARCHIVO,
                (
                    {
                        "campana_id": campana_id,
                        "numero": a.numero,
                        "filas": a.filas,
                        "supervision": a.supervision,
                        "bytes": a.bytes,
                        "contenido": a.contenido,
                        "nombre": nombre,
                    }
                    for a, nombre in zip(archivos, nombres, strict=True)
                ),
            )
            _insertar(cx, _FILA, _filas_cargadas(campana_id, armada.filas, archivos))
            _insertar(cx, _EXCLUSION, _filas_de_exclusiones(campana_id, armada.exclusiones))
        registrada = self.obtener(campana_id)
        assert registrada is not None
        return registrada

    def _consulta_campanas(self):
        return select(
            *_CAMPANA.c,
            _SPEECH.c.nombre.label("speech_nombre"),
            _PENDIENTE.label("pendiente_reporte"),
        ).join(_SPEECH, _SPEECH.c.id == _CAMPANA.c.speech_version_id)

    def _archivos(self, cx: Connection, ids: Sequence[int]) -> dict[int, list[ArchivoResumen]]:
        por_campana: dict[int, list[ArchivoResumen]] = {i: [] for i in ids}
        if not ids:
            return por_campana
        filas = cx.execute(
            select(
                _ARCHIVO.c.campana_id,
                _ARCHIVO.c.numero,
                _ARCHIVO.c.filas,
                _ARCHIVO.c.supervision,
                _ARCHIVO.c.bytes,
                _ARCHIVO.c.nombre,
            )
            .where(_ARCHIVO.c.campana_id.in_(ids))
            .order_by(_ARCHIVO.c.campana_id, _ARCHIVO.c.numero)
        )
        for fila in filas:
            por_campana[fila.campana_id].append(
                ArchivoResumen(fila.numero, fila.filas, fila.supervision, fila.bytes, fila.nombre)
            )
        return por_campana

    def listar(self, limite: int, desplazamiento: int) -> PaginaCampanas:
        with self._engine.connect() as cx:
            pendientes = cx.execute(
                select(func.count()).select_from(_CAMPANA).where(_ACTIVA, _PENDIENTE)
            ).scalar_one()
            total = cx.execute(
                select(func.count()).select_from(_CAMPANA).where(_ACTIVA)
            ).scalar_one()
            filas = cx.execute(
                self._consulta_campanas()
                .where(_ACTIVA)
                .order_by(_CAMPANA.c.creado_en.desc(), _CAMPANA.c.id.desc())
                .limit(limite)
                .offset(desplazamiento)
            ).all()
            archivos = self._archivos(cx, [fila.id for fila in filas])
        return PaginaCampanas(
            total=total,
            total_pendientes=pendientes,
            campanas=[_campana(fila, archivos[fila.id]) for fila in filas],
        )

    def descartar(self, campana_id: int) -> None:
        with self._engine.begin() as cx:
            cx.execute(
                update(_CAMPANA)
                .where(_CAMPANA.c.id == campana_id, _ACTIVA)
                .values(descartada_en=func.clock_timestamp())
            )

    def restaurar(self, campana_id: int) -> None:
        with self._engine.begin() as cx:
            cx.execute(
                update(_CAMPANA).where(_CAMPANA.c.id == campana_id).values(descartada_en=None)
            )

    def eliminar(self, campana_id: int) -> bool:
        # El predicado va en el DELETE y no solo en una lectura previa: si la restauran entre las
        # dos, no se borra. Las tablas hijas caen en cascada; la version de speech no se toca.
        with self._engine.begin() as cx:
            resultado = cx.execute(delete(_CAMPANA).where(_CAMPANA.c.id == campana_id, ~_ACTIVA))
        return resultado.rowcount > 0

    def listar_descartadas(self, mes: date | None) -> CampanasDescartadas:
        descartadas = ~_ACTIVA
        consulta = self._consulta_campanas().where(descartadas)
        if mes is not None:
            consulta = consulta.where(_CAMPANA.c.mes_imputacion == mes)
        with self._engine.connect() as cx:
            filas = cx.execute(
                consulta.order_by(_CAMPANA.c.creado_en.desc(), _CAMPANA.c.id.desc())
            ).all()
            archivos = self._archivos(cx, [fila.id for fila in filas])
            meses = cx.execute(
                select(_CAMPANA.c.mes_imputacion)
                .where(descartadas)
                .distinct()
                .order_by(_CAMPANA.c.mes_imputacion.desc())
            ).scalars()
            meses = tuple(meses)
            total = cx.execute(
                select(func.count()).select_from(_CAMPANA).where(descartadas)
            ).scalar_one()
        return CampanasDescartadas(
            campanas=[_campana(fila, archivos[fila.id]) for fila in filas],
            meses=meses,
            total_descartadas=total,
        )

    def obtener(self, campana_id: int) -> CampanaRegistrada | None:
        with self._engine.connect() as cx:
            fila = cx.execute(
                self._consulta_campanas().where(_CAMPANA.c.id == campana_id)
            ).one_or_none()
            if fila is None:
                return None
            archivos = self._archivos(cx, [campana_id])
        return _campana(fila, archivos[campana_id])

    def exclusiones(
        self, campana_id: int, codigo: CodigoMowaMes | None, limite: int, desplazamiento: int
    ) -> tuple[int, list[Exclusion]]:
        condiciones = [_EXCLUSION.c.campana_id == campana_id]
        if codigo is not None:
            condiciones.append(_EXCLUSION.c.codigo == codigo.value)
        with self._engine.connect() as cx:
            total = cx.execute(
                select(func.count()).select_from(_EXCLUSION).where(*condiciones)
            ).scalar_one()
            filas = cx.execute(
                select(_EXCLUSION.c.pagare, _EXCLUSION.c.codigo, _EXCLUSION.c.campos)
                .where(*condiciones)
                .order_by(_EXCLUSION.c.orden)
                .limit(limite)
                .offset(desplazamiento)
            ).all()
        # Una fila anterior a la columna (NULL) se lee como sin campos.
        return total, [
            Exclusion(fila.pagare, CodigoMowaMes(fila.codigo), tuple(fila.campos or ()))
            for fila in filas
        ]

    def archivo(self, campana_id: int, numero: int) -> ArchivoCarga | None:
        with self._engine.connect() as cx:
            fila = cx.execute(
                select(_ARCHIVO).where(
                    _ARCHIVO.c.campana_id == campana_id, _ARCHIVO.c.numero == numero
                )
            ).one_or_none()
        if fila is None:
            return None
        return ArchivoCarga(fila.numero, fila.filas, fila.supervision, bytes(fila.contenido))

    def filas_cargadas(self, campana_id: int) -> list[FilaCarga]:
        with self._engine.connect() as cx:
            return self._leer_filas_cargadas(cx, campana_id)

    @staticmethod
    def _leer_filas_cargadas(cx: Connection, campana_id: int) -> list[FilaCarga]:
        filas = cx.execute(
            select(_FILA).where(_FILA.c.campana_id == campana_id).order_by(_FILA.c.posicion)
        )
        return [
            FilaCarga(
                numero=fila.numero,
                mensaje=fila.mensaje,
                dni=fila.dni,
                supervision=fila.supervision,
                pagare=fila.pagare,
                segmento=Segmento(fila.segmento) if fila.segmento else None,
                advertencias=tuple(CodigoMowaMes(codigo) for codigo in fila.advertencias),
            )
            for fila in filas
        ]

    # --- Reporte de enviados ------------------------------------------

    def reportes_ya_importados(self, mes_ids: Sequence[int]) -> tuple[int, ...]:
        if not mes_ids:
            return ()
        with self._engine.connect() as cx:
            existentes = cx.execute(
                select(_REPORTE.c.mes_id)
                .where(_REPORTE.c.mes_id.in_(list(mes_ids)))
                .order_by(_REPORTE.c.mes_id)
            ).scalars()
            return tuple(existentes)

    def guardar_reportes(
        self,
        campana_id: int,
        nombre_archivo: str,
        filas_por_id: Mapping[int, Sequence[FilaReporte]],
        marcar_enviados: MarcadorDeEnviados,
    ) -> None:
        with self._engine.begin() as cx:
            # Una importacion a la vez: el conteo de enviados se recalcula sobre lo que esta
            # transaccion deja guardado, y dos a la vez podrian pisarse el resultado.
            cx.execute(select(func.pg_advisory_xact_lock(CLAVE_BLOQUEO_IMPORTACION_REPORTES)))
            # Las campanas a las que este reemplazo les quita un id de MES tambien cambian.
            duenas = cx.execute(
                select(_REPORTE.c.campana_id).where(_REPORTE.c.mes_id.in_(list(filas_por_id)))
            ).scalars()
            afectadas = sorted({campana_id, *duenas})
            cx.execute(delete(_REPORTE).where(_REPORTE.c.mes_id.in_(list(filas_por_id))))
            for mes_id, filas in sorted(filas_por_id.items()):
                reporte_id = cx.execute(
                    insert(_REPORTE)
                    .values(
                        campana_id=campana_id,
                        mes_id=mes_id,
                        nombre_archivo=nombre_archivo,
                        filas=len(filas),
                    )
                    .returning(_REPORTE.c.id)
                ).scalar_one()
                _insertar(
                    cx,
                    _REPORTE_FILA,
                    (
                        {
                            "reporte_id": reporte_id,
                            "fila": f.fila,
                            "celular": f.celular,
                            "mensaje": f.mensaje,
                            "fecha_envio": f.fecha_envio,
                            "dni": f.dni,
                            "estado": f.estado,
                            "salida": f.salida,
                            "usuario": f.usuario,
                        }
                        for f in filas
                    ),
                )
            for id_afectada in afectadas:
                # NULL sin reporte (pendiente); nunca 0, que es "se importo y no se envio nada".
                enviado = total = None
                filas_reporte = self._leer_filas_reporte(cx, id_afectada)
                if filas_reporte:
                    cargadas = self._leer_filas_cargadas(cx, id_afectada)
                    marcas = list(marcar_enviados(cargadas, filas_reporte))
                    posiciones = cx.execute(
                        select(_FILA.c.posicion)
                        .where(_FILA.c.campana_id == id_afectada)
                        .order_by(_FILA.c.posicion)
                    ).scalars()
                    # strict: si el marcador devuelve otra cantidad de marcas que de filas, falla.
                    enviadas = [p for p, m in zip(posiciones, marcas, strict=True) if m]
                    # La lista va como un solo arreglo, no como un parametro por posicion.
                    enviado = _FILA.c.posicion == any_(bindparam("e", enviadas, ARRAY(Integer)))
                    total = len(enviadas)
                # Un UPDATE por campana (hay campanas de decenas de miles de filas).
                cx.execute(
                    update(_FILA).where(_FILA.c.campana_id == id_afectada).values(enviado=enviado)
                )
                cx.execute(
                    update(_CAMPANA)
                    .where(_CAMPANA.c.id == id_afectada)
                    .values(enviados_conciliados=total)
                )

    def reportes(self, campana_id: int) -> list[ReporteImportado]:
        with self._engine.connect() as cx:
            filas = cx.execute(
                select(_REPORTE)
                .where(_REPORTE.c.campana_id == campana_id)
                .order_by(_REPORTE.c.mes_id)
            ).all()
        return [
            ReporteImportado(fila.mes_id, fila.nombre_archivo, fila.filas, fila.importado_en)
            for fila in filas
        ]

    def filas_reporte(self, campana_id: int) -> list[FilaReporte]:
        with self._engine.connect() as cx:
            return self._leer_filas_reporte(cx, campana_id)

    @staticmethod
    def _leer_filas_reporte(cx: Connection, campana_id: int) -> list[FilaReporte]:
        consulta = (
            select(_REPORTE.c.mes_id, *_REPORTE_FILA.c)
            .join(_REPORTE, _REPORTE.c.id == _REPORTE_FILA.c.reporte_id)
            .where(_REPORTE.c.campana_id == campana_id)
            .order_by(_REPORTE.c.mes_id, _REPORTE_FILA.c.fila)
        )
        return [
            FilaReporte(
                fila=f.fila,
                mes_id=f.mes_id,
                celular=f.celular,
                mensaje=f.mensaje,
                fecha_envio=f.fecha_envio,
                dni=f.dni,
                estado=f.estado,
                salida=f.salida,
                usuario=f.usuario,
            )
            for f in cx.execute(consulta)
        ]
