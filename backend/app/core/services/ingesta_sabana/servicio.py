"""Caso de uso: registrar, procesar y elegir versiones de sabana (RF-01 a RF-03).

Implementa el flujo de docs/versionado-sabanas.md, seccion 4.4:

1. `registrar_carga`: crea la version en cola junto con su archivo original.
2. `procesar_carga`: lee, normaliza y guarda filas e incidencias en una sola
   transaccion. Si la fecha no tenia vigente, la nueva queda vigente (V-3);
   si ya tenia, la vigente se mantiene y el resultado pide confirmacion (V-4, C-1).
3. `asignar_vigente`: cambia la version vigente de su parte (V-7).

Cada version es de una parte de su fecha (V-11): la vigencia (V-3, V-4, V-7, V-8) va por parte, y
una version no puede ser vigente si comparte pagares con la vigente de otra parte (V-13).

No depende de infraestructura: solo de los puertos de lectura y persistencia.
"""

import hashlib
import logging
import math
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import replace
from datetime import date
from typing import Any

from app.core.entities.borrador import BorradorNoEncontrado, MapeoConProblemas
from app.core.entities.carga import (
    PARTE_POR_DEFECTO,
    ArchivoIdentico,
    CabecerasVersion,
    CargaDetalle,
    CargaNoEncontrada,
    CargaNoProcesable,
    CargaRegistrada,
    ComparacionCabeceras,
    DatosCarga,
    EliminacionNoPermitida,
    EstadoCarga,
    EventoAuditoria,
    FilaParaGuardar,
    FormatoCarga,
    NuevaCarga,
    PagareEnOtraParte,
    ParteCarga,
    ResultadoProcesamiento,
    ResumenProcesamiento,
    VigenciaNoPermitida,
)
from app.core.entities.lectura_tabla import CodigoAdvertenciaLectura, TablaLeida
from app.core.entities.mapeador import Asignacion
from app.core.entities.sabana import (
    HOJA_DATOS_POR_DEFECTO,
    ArchivoSabanaError,
    ColumnaSabana,
    Incidencia,
    MapeoCabeceras,
    Severidad,
)
from app.core.ports.lector_tabla_port import LectorTablaPort
from app.core.ports.repositorio_campos_adicionales_port import RepositorioCamposAdicionalesPort
from app.core.ports.repositorio_cargas_port import RepositorioCargasPort, SesionCargasPort
from app.core.services.borradores_carga.servicio import Reloj, ahora_utc, opciones_de_lectura
from app.core.services.ingesta_sabana.cabeceras import (
    describir_mapeo,
    huella_formato,
    mapear_cabeceras,
)
from app.core.services.ingesta_sabana.catalogo import (
    CATALOGO_SABANA,
    CATALOGO_VENCIDA,
    columna_adicional,
)
from app.core.services.ingesta_sabana.comparacion_cabeceras import comparar_formatos
from app.core.services.ingesta_sabana.mapeo_explicito import (
    MapeoGuardadoInvalido,
    mapeo_desde_asignaciones,
)
from app.core.services.ingesta_sabana.normalizador import normalizar_fila
from app.core.services.ingesta_sabana.partes import normalizar_parte
from app.core.services.ingesta_sabana.reglas import es_vacio
from app.core.services.mapeador.serializacion import (
    analisis_desde_dict,
    asignaciones_a_dict,
    recordados_de,
)
from app.core.services.mapeador.validacion import resolver_asignaciones, validar

logger = logging.getLogger(__name__)


def _huella(contenido: bytes) -> str:
    return hashlib.sha256(contenido).hexdigest()


def _valor_json(valor: Any) -> Any:
    if valor is None or isinstance(valor, (str, bool, int)):
        return valor
    if isinstance(valor, float):
        return valor if math.isfinite(valor) else str(valor)
    if isinstance(valor, date):  # incluye datetime
        return valor.isoformat()
    return str(valor)


def _extras(celdas: Sequence[Any], desconocidas: dict[int, str]) -> dict[str, Any] | None:
    """Valores de columnas no catalogadas, para no perder informacion."""
    extras: dict[str, Any] = {}
    for indice, cabecera in desconocidas.items():
        valor = celdas[indice] if indice < len(celdas) else None
        if valor is None or (isinstance(valor, str) and valor.strip() == ""):
            continue
        clave = cabecera if cabecera not in extras else f"{cabecera} (columna {indice + 1})"
        extras[clave] = _valor_json(valor)
    return extras or None


def _contar_incidencias(incidencias: Iterable[Incidencia], resumen: ResumenProcesamiento) -> None:
    conteo = dict.fromkeys(Severidad, 0)
    for incidencia in incidencias:
        conteo[incidencia.severidad] += 1
    resumen.incidencias_error = conteo[Severidad.ERROR]
    resumen.incidencias_advertencia = conteo[Severidad.ADVERTENCIA]
    resumen.incidencias_info = conteo[Severidad.INFO]


def _filas_para_guardar(
    hoja: TablaLeida,
    mapeo: MapeoCabeceras,
    incidencias: list[Incidencia],
    resumen: ResumenProcesamiento,
    fecha_corte: date,
) -> Iterator[FilaParaGuardar]:
    """Normaliza fila por fila mientras el repositorio las va guardando.

    Acumula las incidencias en `incidencias` y los contadores en `resumen`,
    por eso ambos quedan completos solo cuando el iterador se consumio entero.
    """
    vistos: set[str] = set()
    for cruda in hoja.filas:
        fila = normalizar_fila(cruda.celdas, mapeo, cruda.numero_fila, fecha_corte)
        incidencias.extend(fila.incidencias)
        if not fila.ingestable:
            continue
        if fila.clave in vistos:
            # Regla V-10 (confirmada): se conserva la primera aparicion del pagare.
            incidencias.append(
                Incidencia(
                    cruda.numero_fila,
                    "pagare",
                    "pagare_repetido",
                    Severidad.ERROR,
                    "Pagare ya presente en una fila anterior; se conserva la primera aparicion",
                    fila.clave,
                )
            )
            continue
        vistos.add(fila.clave)
        resumen.filas_ingestadas += 1
        yield FilaParaGuardar(
            numero_fila=cruda.numero_fila,
            valores=fila.valores,
            extras=_extras(cruda.celdas, mapeo.desconocidas),
            adicionales=fila.adicionales,
        )


def _incidencias_de_lectura(tabla: TablaLeida) -> list[Incidencia]:
    """Lo que el lector aviso de una fila (un JSON con un valor objeto o lista) como incidencias."""
    incidencias = []
    for aviso in tabla.advertencias:
        if aviso.codigo is CodigoAdvertenciaLectura.VALOR_NO_ESCALAR:
            incidencias.append(
                Incidencia(
                    aviso.numero_fila,
                    aviso.columna,
                    "valor_no_escalar",
                    Severidad.ADVERTENCIA,
                    "El valor es un objeto o una lista; se guardo como texto JSON",
                )
            )
    return incidencias


def _cabeceras_guardadas(cabeceras: Sequence[Any]) -> list[str]:
    """Lo que se guarda de la fila de cabeceras: `""` donde `es_vacio` (no el texto \"None\")."""
    return ["" if es_vacio(c) else str(c) for c in cabeceras]


def _parte_de_alta(sesion: SesionCargasPort, parte: str | None) -> tuple[str, str]:
    """(nombre, clave) de la parte de una version nueva (V-12): si la clave ya existe, hereda el
    nombre guardado de su primera version, aunque se haya escrito distinto."""
    nombre = (PARTE_POR_DEFECTO if parte is None else parte).strip()
    clave = normalizar_parte(nombre)
    return sesion.parte_guardada(clave) or nombre, clave


class IngestaSabanaService:
    def __init__(
        self,
        repositorio: RepositorioCargasPort,
        lector: LectorTablaPort,
        reloj: Reloj = ahora_utc,
        adicionales: RepositorioCamposAdicionalesPort | None = None,
    ) -> None:
        self._repositorio = repositorio
        self._lector = lector
        self._reloj = reloj
        self._adicionales = adicionales

    def _catalogo_de_columnas(self) -> tuple[ColumnaSabana, ...]:
        """Las columnas base y los adicionales, archivados incluidos: un mapeo confirmado antes de
        archivar uno se sigue procesando."""
        if self._adicionales is None:
            return CATALOGO_VENCIDA
        return (*CATALOGO_VENCIDA, *(columna_adicional(c) for c in self._adicionales.listar()))

    # ---------- 1. registrar ----------

    def registrar_carga(
        self,
        fecha_corte: date,
        nombre_archivo: str,
        contenido: bytes,
        hoja: str = HOJA_DATOS_POR_DEFECTO,
        confirmar_identico: bool = False,
        parte: str | None = None,
    ) -> CargaRegistrada:
        """`ArchivoIdentico` (V-6) si la fecha ya tiene este archivo y no se confirmo: no crea nada.
        La comprobacion va tras bloquear la fecha, para que dos subidas iguales se vean entre si
        (V-6 es por fecha, sin importar la parte). Sin `parte`, la de la version es «Completa»."""
        huella = _huella(contenido)
        with self._repositorio.transaccion() as sesion:
            sesion.bloquear_fecha(fecha_corte)
            identicas = sesion.versiones_con_huella(fecha_corte, huella)
            if identicas and not confirmar_identico:
                raise ArchivoIdentico(fecha_corte, identicas)
            numeros = [v.version for v in identicas]
            nombre_parte, clave_parte = _parte_de_alta(sesion, parte)
            carga = sesion.crear_carga(
                NuevaCarga(
                    fecha_corte=fecha_corte,
                    version=sesion.siguiente_version(fecha_corte),
                    nombre_archivo=nombre_archivo,
                    huella_archivo=huella,
                    tamano_bytes=len(contenido),
                    hoja=hoja,
                    opciones_lectura={"hoja": hoja},
                    parte=nombre_parte,
                    parte_clave=clave_parte,
                )
            )
            sesion.guardar_archivo(carga.id, contenido)
            sesion.auditar(
                carga,
                EventoAuditoria.CARGA_CREADA,
                detalle={"tamano_bytes": len(contenido), "versiones_identicas": numeros},
            )
        return CargaRegistrada(carga=carga, versiones_identicas=numeros)

    def registrar_desde_borrador(
        self,
        borrador_id: int,
        fecha_corte: date,
        asignaciones: Sequence[Asignacion],
        confirmar_identico: bool = False,
        parte: str | None = None,
    ) -> CargaRegistrada:
        """Confirma un borrador del mapeador (RF-60, RF-61): UNA transaccion que lo bloquea, valida
        las asignaciones contra el analisis que se mostro, crea la carga (con las asignaciones ya
        resueltas y las opciones de lectura), guarda lo recordado y borra el borrador.

        `BorradorNoEncontrado` si no existe, venció o ya se confirmo (la segunda confirmacion no lo
        encuentra), `MapeoConProblemas`, con la lista, si las asignaciones no se pueden confirmar, y
        `ArchivoIdentico` (V-6) si la fecha ya tiene el archivo y no se confirmo: en los tres la
        transaccion se revierte y el borrador sigue vivo.
        """
        with self._repositorio.transaccion() as sesion:
            sesion.bloquear_fecha(fecha_corte)
            borrador = sesion.obtener_borrador(borrador_id, bloquear=True)
            vence = None if borrador is None else borrador.vence_en()
            if borrador is None or vence is None or self._reloj() >= vence:
                raise BorradorNoEncontrado(borrador_id)
            if borrador.catalogo_id != CATALOGO_SABANA.id:
                raise BorradorNoEncontrado(borrador_id)
            analisis = analisis_desde_dict(borrador.analisis)
            problemas = validar(asignaciones, analisis)
            if problemas:
                raise MapeoConProblemas(problemas)
            resueltas = resolver_asignaciones(asignaciones, analisis)
            contenido = sesion.contenido_de_borrador(borrador_id)
            identicas = sesion.versiones_con_huella(fecha_corte, borrador.huella)
            if identicas and not confirmar_identico:
                raise ArchivoIdentico(fecha_corte, identicas)
            numeros = [v.version for v in identicas]
            hoja = borrador.opciones.get("hoja") or ""
            nombre_parte, clave_parte = _parte_de_alta(sesion, parte)
            carga = sesion.crear_carga(
                NuevaCarga(
                    fecha_corte=fecha_corte,
                    version=sesion.siguiente_version(fecha_corte),
                    nombre_archivo=borrador.nombre_archivo,
                    huella_archivo=borrador.huella,
                    tamano_bytes=borrador.tamano_bytes,
                    hoja=hoja,
                    opciones_lectura=dict(borrador.opciones),
                    asignaciones=asignaciones_a_dict(resueltas, analisis),
                    parte=nombre_parte,
                    parte_clave=clave_parte,
                )
            )
            sesion.guardar_archivo(carga.id, contenido)
            sesion.guardar_recordados(
                borrador.catalogo_id, recordados_de(resueltas, analisis), self._reloj()
            )
            sesion.borrar_borrador(borrador_id)
            sesion.auditar(
                carga,
                EventoAuditoria.CARGA_CREADA,
                detalle={
                    "tamano_bytes": borrador.tamano_bytes,
                    "versiones_identicas": numeros,
                    "desde_borrador": True,
                },
            )
        return CargaRegistrada(carga=carga, versiones_identicas=numeros)

    # ---------- 2. procesar ----------

    def procesar_carga(self, carga_id: int) -> ResultadoProcesamiento:
        with self._repositorio.transaccion() as sesion:
            carga = sesion.tomar_para_procesar(carga_id)
            if carga is None:
                if sesion.obtener_carga(carga_id) is None:
                    raise CargaNoEncontrada(carga_id)
                raise CargaNoProcesable(f"La carga {carga_id} no esta en cola")
            contenido = sesion.obtener_archivo(carga_id)

        try:
            opciones = opciones_de_lectura(carga.opciones_lectura, carga.hoja)
            hoja = self._lector.leer(contenido, carga.nombre_archivo, opciones)
        except ArchivoSabanaError as exc:
            return self._fallar(carga, str(exc))
        del contenido

        if carga.asignaciones is None:
            mapeo, origenes = mapear_cabeceras(hoja.cabeceras), None
        else:
            try:
                mapeo, origenes, _ = mapeo_desde_asignaciones(
                    hoja.cabeceras, carga.asignaciones, self._catalogo_de_columnas()
                )
            except MapeoGuardadoInvalido as exc:
                return self._fallar(
                    carga,
                    str(exc),
                    formato=FormatoCarga(
                        fila_cabecera=hoja.fila_cabecera,
                        cabeceras_originales=_cabeceras_guardadas(hoja.cabeceras),
                        huella_formato=huella_formato(hoja.cabeceras),
                        mapeo={},
                    ),
                    resumen=ResumenProcesamiento(filas_total=len(hoja.filas)),
                )
        formato = FormatoCarga(
            fila_cabecera=hoja.fila_cabecera,
            cabeceras_originales=_cabeceras_guardadas(hoja.cabeceras),
            huella_formato=huella_formato(hoja.cabeceras),
            mapeo=describir_mapeo(mapeo, origenes),
        )
        if mapeo.bloqueante:
            return self._fallar(
                carga,
                "Falta una columna requerida del catalogo (ver incidencias)",
                incidencias=mapeo.incidencias,
                formato=formato,
                resumen=ResumenProcesamiento(filas_total=len(hoja.filas)),
            )

        incidencias = [*mapeo.incidencias, *_incidencias_de_lectura(hoja)]
        resumen = ResumenProcesamiento(filas_total=len(hoja.filas))
        try:
            with self._repositorio.transaccion() as sesion:
                sesion.bloquear_fecha(carga.fecha_corte)
                sesion.guardar_filas(
                    carga.id,
                    _filas_para_guardar(hoja, mapeo, incidencias, resumen, carga.fecha_corte),
                )
                sesion.guardar_incidencias(carga.id, incidencias)
                _contar_incidencias(incidencias, resumen)
                sesion.finalizar_carga(carga.id, EstadoCarga.TERMINADA, resumen, formato)
                sesion.auditar(
                    carga,
                    EventoAuditoria.PROCESAMIENTO_TERMINADO,
                    filas_total=resumen.filas_total,
                    detalle={
                        "filas_ingestadas": resumen.filas_ingestadas,
                        "huella_formato": formato.huella_formato,
                    },
                )
                vigente_actual = sesion.id_vigente(carga.fecha_corte, carga.parte_clave)
                queda_vigente = False
                if vigente_actual is None:
                    # V-3 por parte, si V-13 lo permite; si no, queda sin vigencia con la foto.
                    choques = sesion.pagares_compartidos(
                        carga.id, carga.fecha_corte, carga.parte_clave
                    )
                    if choques:
                        sesion.guardar_bloqueo(carga.id, choques)
                    else:
                        queda_vigente = True
                        sesion.marcar_vigente(carga.id, True)
                        sesion.auditar(
                            carga,
                            EventoAuditoria.VIGENTE_ASIGNADA,
                            detalle={"motivo": "primera_version_terminada_de_la_parte"},
                        )
        except Exception as exc:
            # Solo el tipo: los mensajes del driver pueden incluir valores de la fila.
            logger.error("Fallo al guardar la carga %s (%s)", carga.id, type(exc).__name__)
            return self._fallar(
                carga,
                f"Error inesperado al guardar ({type(exc).__name__})",
                formato=formato,
                resumen=ResumenProcesamiento(filas_total=len(hoja.filas)),
            )

        return ResultadoProcesamiento(
            carga_id=carga.id,
            estado=EstadoCarga.TERMINADA,
            vigente=queda_vigente,
            resumen=resumen,
            id_vigente_actual=carga.id if queda_vigente else vigente_actual,
        )

    def _fallar(
        self,
        carga: DatosCarga,
        motivo: str,
        incidencias: Iterable[Incidencia] = (),
        formato: FormatoCarga | None = None,
        resumen: ResumenProcesamiento | None = None,
    ) -> ResultadoProcesamiento:
        resumen = resumen or ResumenProcesamiento()
        incidencias = list(incidencias)
        _contar_incidencias(incidencias, resumen)
        with self._repositorio.transaccion() as sesion:
            sesion.guardar_incidencias(carga.id, incidencias)
            sesion.finalizar_carga(carga.id, EstadoCarga.FALLIDA, resumen, formato, motivo)
            sesion.auditar(
                carga,
                EventoAuditoria.PROCESAMIENTO_FALLIDO,
                filas_total=resumen.filas_total or None,
                detalle={"motivo": motivo},
            )
        return ResultadoProcesamiento(
            carga_id=carga.id,
            estado=EstadoCarga.FALLIDA,
            vigente=False,
            resumen=resumen,
            motivo_fallo=motivo,
        )

    # ---------- 3. elegir la vigente ----------

    def asignar_vigente(self, carga_id: int) -> DatosCarga:
        with self._repositorio.transaccion() as sesion:
            carga = sesion.obtener_carga(carga_id)
            if carga is None:
                raise CargaNoEncontrada(carga_id)
            sesion.bloquear_fecha(carga.fecha_corte)
            carga = sesion.obtener_carga(carga_id)  # releer tras obtener el bloqueo
            if carga is None:
                raise CargaNoEncontrada(carga_id)
            if carga.estado is not EstadoCarga.TERMINADA:
                raise VigenciaNoPermitida(
                    f"La carga {carga_id} esta en estado {carga.estado.value}; "
                    "solo una version terminada puede ser vigente"
                )
            actual = sesion.id_vigente(carga.fecha_corte, carga.parte_clave)
            if actual == carga.id:
                return carga
            # V-13, siempre en vivo (nunca desde la foto de `bloqueo_vigencia`): la vigente de la
            # propia parte, que esta version reemplazaria, no cuenta.
            choques = sesion.pagares_compartidos(carga.id, carga.fecha_corte, carga.parte_clave)
            if choques:
                raise PagareEnOtraParte(carga.fecha_corte, choques)
            if actual is not None:
                anterior = sesion.obtener_carga(actual)
                sesion.marcar_vigente(actual, False)
                if anterior is not None:
                    sesion.auditar(
                        anterior,
                        EventoAuditoria.VIGENTE_RETIRADA,
                        detalle={"reemplazada_por": carga.id},
                    )
            sesion.marcar_vigente(carga.id, True)
            sesion.guardar_bloqueo(carga.id, None)  # V-7: ya no hay razon que mostrar
            sesion.auditar(carga, EventoAuditoria.VIGENTE_ASIGNADA, detalle={"reemplaza_a": actual})
        return replace(carga, vigente=True)

    # ---------- 4. consultar ----------

    def listar_versiones(
        self,
        fecha_corte: date | None = None,
        limite: int = 50,
        desplazamiento: int = 0,
        parte: str | None = None,
    ) -> list[CargaDetalle]:
        """Con `parte`, solo las versiones de esa parte, sin distinguir mayusculas, tildes ni
        espacios."""
        clave = None if parte is None else normalizar_parte(parte)
        with self._repositorio.transaccion() as sesion:
            return sesion.listar(fecha_corte, limite, desplazamiento, clave)

    def listar_partes(self) -> list[ParteCarga]:
        """V-12: las partes con versiones, de la usada mas recientemente a la mas antigua."""
        with self._repositorio.transaccion() as sesion:
            return sesion.listar_partes()

    def obtener(self, carga_id: int) -> CargaDetalle:
        with self._repositorio.transaccion() as sesion:
            detalle = sesion.obtener_detalle(carga_id)
            if detalle is None:
                raise CargaNoEncontrada(carga_id)
            return detalle

    def comparar_cabeceras(self, carga_id: int) -> CabecerasVersion:
        """V-9, V-14: que cabeceras cambiaron frente a la vigente de su parte en el dia y a la de
        esa parte en la ultima fecha anterior en que la tenga. Una version sin cabeceras leidas no
        tiene con que comparar."""
        with self._repositorio.transaccion() as sesion:
            carga = sesion.obtener_carga(carga_id)
            if carga is None:
                raise CargaNoEncontrada(carga_id)
            formato = sesion.obtener_formato(carga_id)
            if formato is None:
                return CabecerasVersion(None, None)

            def frente(otra_id: int | None) -> ComparacionCabeceras | None:
                otra = None if otra_id in (None, carga_id) else sesion.obtener_carga(otra_id)
                formato_otra = None if otra is None else sesion.obtener_formato(otra.id)
                if otra is None or formato_otra is None:
                    return None
                return ComparacionCabeceras(
                    otra.id,
                    otra.fecha_corte,
                    otra.version,
                    comparar_formatos(formato, formato_otra),
                )

            return CabecerasVersion(
                frente(sesion.id_vigente(carga.fecha_corte, carga.parte_clave)),
                frente(sesion.id_vigente_anterior(carga.fecha_corte, carga.parte_clave)),
            )

    def incidencias(
        self,
        carga_id: int,
        severidad: Severidad | None = None,
        limite: int = 100,
        desplazamiento: int = 0,
    ) -> tuple[int, list[Incidencia]]:
        """Total de incidencias y la pagina pedida, en el orden en que se detectaron."""
        with self._repositorio.transaccion() as sesion:
            if sesion.obtener_carga(carga_id) is None:
                raise CargaNoEncontrada(carga_id)
            total = sesion.contar_incidencias(carga_id, severidad)
            return total, sesion.listar_incidencias(carga_id, severidad, limite, desplazamiento)

    # ---------- 5. eliminar y recuperar ----------

    def eliminar_version(self, carga_id: int, dejar_fecha_sin_vigente: bool = False) -> None:
        """Regla V-8: la version vigente de su parte solo se elimina confirmandolo explicitamente;
        las vigentes de las otras partes no cambian."""
        with self._repositorio.transaccion() as sesion:
            carga = sesion.obtener_carga(carga_id)
            if carga is None:
                raise CargaNoEncontrada(carga_id)
            sesion.bloquear_fecha(carga.fecha_corte)
            carga = sesion.obtener_carga(carga_id)  # releer tras obtener el bloqueo
            if carga is None:
                raise CargaNoEncontrada(carga_id)
            if carga.vigente and not dejar_fecha_sin_vigente:
                raise EliminacionNoPermitida(
                    f"La carga {carga_id} es la version vigente de la parte {carga.parte!r} del "
                    f"{carga.fecha_corte}; elige otra version vigente antes de eliminarla o "
                    "confirma que la parte quede sin version vigente"
                )
            sesion.auditar(
                carga,
                EventoAuditoria.CARGA_ELIMINADA,
                detalle={"era_vigente": carga.vigente, "estado": carga.estado.value},
            )
            sesion.eliminar_carga(carga_id)

    def recuperar_interrumpidas(self) -> list[int]:
        """Devuelve a la cola las versiones que quedaron en procesando.

        El guardado es una sola transaccion, asi que una version interrumpida no
        dejo filas a medias y puede procesarse otra vez desde cero. Pensado para
        el arranque de la aplicacion, cuando no hay otro proceso trabajando.
        """
        with self._repositorio.transaccion() as sesion:
            reencoladas = sesion.reencolar_interrumpidas()
        if reencoladas:
            logger.warning("Versiones devueltas a la cola tras una interrupcion: %s", reencoladas)
        return reencoladas

    def procesar_en_cola(self) -> list[int]:
        """Procesa, de a una y de la mas vieja a la mas nueva, las versiones en cola al llamarla.

        Pensado para el arranque, despues de `recuperar_interrumpidas`. Devuelve los ids que
        proceso. Una excepcion no corta el recorrido; en el log va solo su tipo, porque el
        mensaje puede arrastrar valores de la sabana. Las que ya no estan en cola (las tomo una
        subida) o ya no existen se saltan.
        """
        with self._repositorio.transaccion() as sesion:
            pendientes = sesion.ids_en_cola()
        procesadas = []
        for carga_id in pendientes:
            try:
                self.procesar_carga(carga_id)
                procesadas.append(carga_id)
            except (CargaNoEncontrada, CargaNoProcesable):
                logger.info("Carga %s ya no estaba en cola al arrancar; se salta", carga_id)
            except Exception as exc:
                logger.error("Error al procesar la carga %s (%s)", carga_id, type(exc).__name__)
        return procesadas
