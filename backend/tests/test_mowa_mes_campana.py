"""Pruebas del caso de uso de campanas de MOWA MES (RF-MM-01 a RF-MM-13) y del reporte.

Repositorios en memoria: lo que importa aqui son las reglas (exclusiones,
supervision, WhatsApp, limite, huella del speech, division), no PostgreSQL.
Titulares, documentos y telefonos sinteticos; supervisores del rango 900000xxx.
"""

import re
from dataclasses import replace
from datetime import UTC, date, datetime
from decimal import Decimal

import pytest

from app.core.entities.gestiones_digitales import ConfiguracionSupervision, Supervisor
from app.core.entities.mowa_mes import (
    CodigoMowaMes,
    DatosSpeech,
    Programacion,
    Segmento,
    SpeechNoEncontrado,
)
from app.core.entities.mowa_mes_campana import (
    ArchivoResumen,
    CampanaInvalida,
    CampanaRegistrada,
    CampanasDescartadas,
    Exclusion,
    FilaCarga,
    Herramientas,
    LimiteMensualExcedido,
    PaginaCampanas,
    PeticionCampana,
    PeticionCampanaInvalida,
    Salida,
    SpeechCambiado,
    TipoCarga,
)
from app.core.entities.mowa_mes_costo import CostoMes, EstadoCosto
from app.core.entities.mowa_mes_reporte import FilaReporte, ReporteImportado, ReporteYaImportado
from app.core.services.plataformas.mowa_mes import speech
from app.core.services.plataformas.mowa_mes.campana import (
    CampanasMowaMesService,
    descripcion_sugerida,
    documento_estandar,
    evaluar_producto,
    huella_expresiones,
)
from app.core.services.plataformas.mowa_mes.reportes import ReportesMowaMesService
from app.core.services.seleccion_cartera import expresiones
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.core.services.texto_enriquecido.gsm7 import a_gsm7
from tests.speech_congelado import a_expresiones, a_v2
from tests.test_gestiones_digitales import PROCEDENCIAS, SUPERVISORES, RepositorioSupervisionFalso
from tests.test_mowa_mes_speech import (
    DATOS_DEL_ORIGINAL,
    ORIGINAL,
    TEXTO_V1_DEL_ORIGINAL,
    WHATSAPP,
    ContactoFalso,
    RepositorioMowaMesFalso,
)

MOMENTO = datetime(2026, 9, 13, 15, 0, tzinfo=UTC)  # domingo 13, 10:00 en Lima
FECHA_CORTE = date(2026, 9, 10)
ENVIO = datetime(2026, 9, 14, 9, 0)  # sin zona: hora de Lima
VENCIMIENTO = date(2026, 9, 6)
HUELLA_ORIGINAL = huella_expresiones(ORIGINAL)


def producto(i: int, **cambios) -> dict:
    datos = {
        "pagare": f"{i:018d}",
        "telefono": f"9000001{i:02d}",
        "documento_numero": f"{i:08d}",
        "titular": f"ZZPRU{i:03d} SINTETICO",
        "dias_atraso": 4,  # + 4 dias hasta el envio = 8: segmento 1 a 8
        "fecha_vencimiento_cuota": VENCIMIENTO,
    }
    datos.update(cambios)
    return datos


class RepositorioCarteraFalso:
    def __init__(self, productos: list[dict], vigente: bool = True) -> None:
        self.productos = productos
        self.vigente = vigente

    def hay_version_vigente(self, fecha_corte):
        return self.vigente

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        return len(self.productos), self.productos[desplazamiento : desplazamiento + limite]


class RepositorioCampanasMemoria:
    def __init__(
        self,
        cargados_mes: int = 0,
        costo_previo_mes: Decimal = Decimal(0),
        sin_tarifa_previas: int = 0,
    ) -> None:
        self.cargados_mes = cargados_mes
        self.costo_previo_mes = costo_previo_mes  # campanas del mes que no se crean aqui
        self.sin_tarifa_previas = sin_tarifa_previas
        self.meses_consultados: list[date] = []
        self.campanas: dict[int, CampanaRegistrada] = {}
        self.guardadas: dict[int, tuple] = {}
        self.informes: dict[int, tuple[int, str, list[FilaReporte]]] = {}
        self._ultimo_id = 0

    def _activas(self):
        """Una campana cuenta si no esta descartada (RF-MM-31): la misma regla que `_ACTIVA`."""
        return [c for c in self.campanas.values() if c.descartada_en is None]

    def cargados_en_mes(self, mes):
        self.meses_consultados.append(mes)
        propias = sum(c.total_cargados for c in self._activas() if c.mes_imputacion == mes)
        return self.cargados_mes + propias

    def costo_del_mes(self, mes):
        del_mes = [c for c in self._activas() if c.mes_imputacion == mes]
        con_tarifa = [c.costo_estimado for c in del_mes if c.tarifa_sms is not None]
        return CostoMes(
            self.costo_previo_mes + sum(con_tarifa, Decimal(0)),
            self.sin_tarifa_previas + len(del_mes) - len(con_tarifa),
        )

    def crear(self, armada, archivos, nombrar):
        self._ultimo_id += 1
        campana_id = self._ultimo_id
        nombres = list(nombrar(campana_id))
        p = armada.peticion
        campana = CampanaRegistrada(
            id=campana_id,
            creado_en=MOMENTO,
            fecha_corte=p.fecha_corte,
            filtros=p.filtros,
            orden=p.orden,
            cantidad=p.cantidad,
            seleccion_id=p.seleccion_id,
            tipo_carga=p.tipo_carga,
            descripcion=armada.descripcion,
            salida=p.salida,
            herramientas=p.herramientas,
            programacion=p.programacion,
            envios=p.envios,
            fecha_envio=armada.fecha_envio,
            speech_id=armada.speech.id,
            speech_nombre=armada.speech.datos.nombre,
            whatsapp=armada.whatsapp,
            supervisores=armada.supervisores,
            disponibles=armada.disponibles,
            evaluados=armada.evaluados,
            productos_cargados=armada.productos_cargados,
            supervision_cargados=armada.supervision_cargados,
            excluidos=len(armada.exclusiones),
            advertencias=sum(armada.advertencias_por_codigo().values()),
            confirmo_limite=p.confirmar_limite,
            archivos=tuple(
                ArchivoResumen(a.numero, a.filas, a.supervision, a.bytes, nombre)
                for a, nombre in zip(archivos, nombres, strict=True)
            ),
            tarifa_sms=armada.tarifa_sms,
            costo_estimado=armada.costo_estimado,
        )
        self.campanas[campana_id] = campana
        self.guardadas[campana_id] = (armada, list(archivos))
        return campana

    def listar(self, limite, desplazamiento):
        todas = sorted(self._activas(), key=lambda c: -c.id)
        return PaginaCampanas(
            total=len(todas),
            total_pendientes=sum(1 for c in todas if c.pendiente_reporte),
            campanas=todas[desplazamiento : desplazamiento + limite],
        )

    def descartar(self, campana_id):
        campana = self.campanas[campana_id]
        if campana.descartada_en is None:
            self.campanas[campana_id] = replace(campana, descartada_en=MOMENTO)

    def restaurar(self, campana_id):
        self.campanas[campana_id] = replace(self.campanas[campana_id], descartada_en=None)

    def eliminar(self, campana_id):
        campana = self.campanas.get(campana_id)
        if campana is None or campana.descartada_en is None:
            return False
        del self.campanas[campana_id]
        del self.guardadas[campana_id]
        for mes_id in [m for m, (cid, _, _) in self.informes.items() if cid == campana_id]:
            del self.informes[mes_id]
        return True

    def listar_descartadas(self, mes):
        descartadas = [c for c in self.campanas.values() if c.descartada_en is not None]
        del_mes = [c for c in descartadas if mes is None or c.mes_imputacion == mes]
        return CampanasDescartadas(
            campanas=sorted(del_mes, key=lambda c: -c.id),
            meses=tuple(sorted({c.mes_imputacion for c in descartadas}, reverse=True)),
            total_descartadas=len(descartadas),
        )

    def obtener(self, campana_id):
        return self.campanas.get(campana_id)

    def exclusiones(self, campana_id, codigo, limite, desplazamiento):
        todas = [
            e
            for e in self.guardadas[campana_id][0].exclusiones
            if codigo is None or e.codigo is codigo
        ]
        return len(todas), todas[desplazamiento : desplazamiento + limite]

    def archivo(self, campana_id, numero):
        return next((a for a in self.guardadas[campana_id][1] if a.numero == numero), None)

    def filas_cargadas(self, campana_id):
        return list(self.guardadas[campana_id][0].filas)

    def reportes_ya_importados(self, mes_ids):
        return tuple(sorted(i for i in mes_ids if i in self.informes))

    def guardar_reportes(self, campana_id, nombre_archivo, filas_por_id, marcar_enviados):
        afectadas = {campana_id} | {self.informes[m][0] for m in filas_por_id if m in self.informes}
        for mes_id, filas in filas_por_id.items():
            self.informes[mes_id] = (campana_id, nombre_archivo, list(filas))
        for id_afectada in afectadas:
            filas_reporte = self.filas_reporte(id_afectada)
            enviados = (
                sum(marcar_enviados(self.filas_cargadas(id_afectada), filas_reporte))
                if filas_reporte
                else None
            )
            self.campanas[id_afectada] = replace(
                self.campanas[id_afectada],
                enviados_conciliados=enviados,
                pendiente_reporte=enviados is None,
            )

    def reportes(self, campana_id):
        return [
            ReporteImportado(mes_id, nombre, len(filas), MOMENTO)
            for mes_id, (cid, nombre, filas) in sorted(self.informes.items())
            if cid == campana_id
        ]

    def filas_reporte(self, campana_id):
        return [
            fila
            for _, (cid, _, filas) in sorted(self.informes.items())
            if cid == campana_id
            for fila in filas
        ]


def _escritor(filas) -> bytes:
    return b"x" * len(filas)


def armar_servicio(
    productos: list[dict],
    supervisores=SUPERVISORES,
    whatsapp: str | None = WHATSAPP,
    cargados_mes: int = 0,
    vigente: bool = True,
    contacto: ContactoFalso | None = None,
):
    mowa_mes = RepositorioMowaMesFalso()
    supervision = RepositorioSupervisionFalso()
    supervision.configuracion = ConfiguracionSupervision(PROCEDENCIAS, tuple(supervisores))
    campanas = RepositorioCampanasMemoria(cargados_mes)
    servicio = CampanasMowaMesService(
        ConsultaCarteraService(RepositorioCarteraFalso(productos, vigente)),
        mowa_mes,
        contacto or ContactoFalso(whatsapp),
        supervision,
        campanas,
        _escritor,
        reloj=lambda: MOMENTO,
    )
    return servicio, campanas, mowa_mes


def peticion(**cambios) -> PeticionCampana:
    datos = {
        "fecha_corte": FECHA_CORTE,
        "cantidad": 100,
        "programacion": Programacion.HORA_DETERMINADA,
        "envios": (ENVIO,),
        "speech_huella": HUELLA_ORIGINAL,
    }
    datos.update(cambios)
    return PeticionCampana(**datos)


# --- Exclusiones (RF-MM-13) ---------------------------------------------


def test_cada_producto_excluido_lleva_un_solo_motivo_el_primero_que_falla() -> None:
    productos = [
        producto(1),
        producto(2, telefono=None, documento_numero=None),
        producto(3, telefono="800000003"),
        producto(4, documento_numero="  ", dias_atraso=None),
        producto(5, dias_atraso=200, titular=None),
        producto(6, dias_atraso=None),
        producto(7, titular=" ", fecha_vencimiento_cuota=None),
        producto(8, fecha_vencimiento_cuota=None),
        producto(9),
    ]
    servicio, _, _ = armar_servicio(productos)

    armada = servicio.previsualizar(peticion())

    assert [(e.pagare[-1], e.codigo) for e in armada.exclusiones] == [
        ("2", CodigoMowaMes.TELEFONO_INVALIDO),
        ("3", CodigoMowaMes.TELEFONO_INVALIDO),
        ("4", CodigoMowaMes.FALTA_DOCUMENTO),
        ("5", CodigoMowaMes.SIN_SPEECH),
        ("6", CodigoMowaMes.SIN_SPEECH),
        ("7", CodigoMowaMes.FALTA_TITULAR),
        ("8", CodigoMowaMes.FALTA_VENCIMIENTO),
    ]
    assert [f.pagare[-1] for f in armada.filas if not f.supervision] == ["1", "9"]
    assert armada.errores == ()


def test_un_telefono_repetido_no_es_motivo_de_exclusion() -> None:
    servicio, _, _ = armar_servicio([producto(1), producto(2, telefono="900000101")])

    armada = servicio.previsualizar(peticion())

    assert armada.productos_cargados == 2 and armada.exclusiones == ()


def _con_parte_2(largo_total: int) -> DatosSpeech:
    # mensaje = titular 8 + parte 1 (46) + fecha 10 + parte 2 (el texto v1 del original, ya en v2)
    relleno = "x" * (largo_total - 8 - len(TEXTO_V1_DEL_ORIGINAL[1]["parte_1"]) - 10)
    return a_v2(
        [
            {**p, "parte_2": relleno} if p["segmento"] == Segmento.DE_1_A_8.value else p
            for p in TEXTO_V1_DEL_ORIGINAL
        ]
    )


@pytest.mark.parametrize(
    ("largo", "resultado"),
    [
        (150, None),
        (151, CodigoMowaMes.MENSAJE_EXCEDE_150),
        (160, CodigoMowaMes.MENSAJE_EXCEDE_150),
        (161, CodigoMowaMes.MENSAJE_EXCEDE_160),
    ],
)
def test_largo_del_mensaje(largo, resultado) -> None:
    constructor = speech.ConstructorMensajes(_con_parte_2(largo), WHATSAPP)

    evaluado = evaluar_producto(producto(1), FECHA_CORTE, date(2026, 9, 14), constructor)

    if resultado is CodigoMowaMes.MENSAJE_EXCEDE_160:
        assert evaluado == Exclusion(producto(1)["pagare"], resultado)
    else:
        assert isinstance(evaluado, FilaCarga)
        assert len(evaluado.mensaje) == largo
        assert evaluado.advertencias == (() if resultado is None else (resultado,))


def test_el_segmento_sale_de_los_dias_ajustados_al_envio() -> None:
    constructor = speech.ConstructorMensajes(DATOS_DEL_ORIGINAL, WHATSAPP)

    # 4 de atraso al corte y el envio 21 dias despues: 25, segmento 9 a 30.
    fila = evaluar_producto(producto(1), FECHA_CORTE, date(2026, 10, 1), constructor)

    assert fila.segmento is Segmento.DE_9_A_30
    assert fila.mensaje.startswith(  # normalizado a GSM-7 (RF-MM-27): venció -> vencio
        a_gsm7("ZZPRU001 Caja Cusco te informa que tu cuota venció el 06/09/2026")
    )


# --- Supervision (RF-MM-12, RF-40) --------------------------------------


def test_la_supervision_va_primero_con_el_mensaje_de_la_primera_fila_cargada() -> None:
    servicio, _, _ = armar_servicio([producto(1, telefono=None), producto(2), producto(3)])

    armada = servicio.previsualizar(peticion())

    supervision, productos = armada.filas[:5], armada.filas[5:]
    assert all(f.supervision for f in supervision)
    assert [(f.numero, f.dni) for f in supervision] == [
        ("900000001", "00000001"),
        ("900000002", "00000002"),
        ("900000003", "00000003"),
        ("900000004", "00000004"),
        ("900000005", "00000005"),
    ]
    assert {f.mensaje for f in supervision} == {productos[0].mensaje}
    assert productos[0].pagare.endswith("2")
    assert (armada.supervision_cargados, armada.productos_cargados, armada.total_cargados) == (
        5,
        2,
        7,
    )


def test_la_campana_puede_traer_sus_propios_supervisores() -> None:
    propios = (Supervisor("900000009", "nuestra empresa"),)
    servicio, _, _ = armar_servicio([producto(1)])

    armada = servicio.previsualizar(peticion(supervisores=propios))

    assert [(s.numero, s.documento) for s in armada.supervisores] == [("900000009", "00000001")]


def test_supervisores_de_la_campana_invalidos() -> None:
    servicio, _, _ = armar_servicio([producto(1)])

    with pytest.raises(PeticionCampanaInvalida, match="9 digitos"):
        servicio.previsualizar(peticion(supervisores=(Supervisor("12345", "Caja Cusco"),)))


def test_sin_supervisores_la_campana_no_se_crea() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)], supervisores=())

    armada = servicio.previsualizar(peticion())

    assert [e.codigo for e in armada.errores] == [CodigoMowaMes.SIN_SUPERVISORES]
    with pytest.raises(CampanaInvalida):
        servicio.crear(peticion())
    assert campanas.campanas == {}


def test_sin_productos_cargables_no_hay_supervision_ni_campana() -> None:
    servicio, _, _ = armar_servicio([producto(1, telefono=None)])

    armada = servicio.previsualizar(peticion())

    assert [e.codigo for e in armada.errores] == [CodigoMowaMes.SIN_PRODUCTOS_CARGABLES]
    assert armada.filas == ()
    with pytest.raises(CampanaInvalida):
        servicio.crear(peticion())


# --- WhatsApp (RF-MM-16) ------------------------------------------------


def test_sin_whatsapp_y_con_productos_en_un_segmento_que_lo_usa_es_error() -> None:
    productos = [producto(1), producto(2, dias_atraso=40)]  # 44 dias: 31 a 60 usa [whatsapp]
    servicio, _, _ = armar_servicio(productos, whatsapp=None)

    armada = servicio.previsualizar(peticion())

    assert [e.codigo for e in armada.errores] == [CodigoMowaMes.FALTA_WHATSAPP]
    assert "31_a_60 (1)" in armada.errores[0].detalle
    assert armada.productos_cargados == 1 and armada.exclusiones == ()
    with pytest.raises(CampanaInvalida):
        servicio.crear(peticion())


def test_sin_whatsapp_pero_sin_productos_en_esos_segmentos_se_crea() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)], whatsapp=None)

    servicio.crear(peticion())

    assert len(campanas.campanas) == 1


def test_el_whatsapp_de_la_campana_reemplaza_al_compartido() -> None:
    servicio, _, _ = armar_servicio([producto(1, dias_atraso=40)])

    armada = servicio.previsualizar(peticion(whatsapp="900000456"))

    assert armada.filas[-1].mensaje.endswith("https://wa.me/+51900000456")
    with pytest.raises(PeticionCampanaInvalida):
        servicio.previsualizar(peticion(whatsapp="51900000456"))


# --- Limite mensual (RF-MM-01, S-MM-2, S-MM-7) --------------------------


def test_el_limite_se_imputa_al_mes_de_la_fecha_de_envio() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)])

    armada = servicio.previsualizar(peticion(envios=(datetime(2026, 10, 1, 9, 0),)))

    assert campanas.meses_consultados == [date(2026, 10, 1)]
    assert (armada.consumo.mes, armada.consumo.esta_campana) == (date(2026, 10, 1), 6)


def test_un_envio_con_zona_se_pasa_a_lima_antes_de_imputar_el_mes() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)])

    # 03:00 UTC del 1 de octubre son las 22:00 del 30 de septiembre en Lima.
    armada = servicio.previsualizar(peticion(envios=(datetime(2026, 10, 1, 3, 0, tzinfo=UTC),)))

    assert campanas.meses_consultados == [date(2026, 9, 1)]
    assert armada.fecha_envio == date(2026, 9, 30)


def test_superar_el_limite_se_advierte_y_crear_exige_confirmacion() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)], cargados_mes=2_499_995)

    armada = servicio.previsualizar(peticion())

    assert armada.consumo.excedido and armada.errores == ()
    with pytest.raises(LimiteMensualExcedido):
        servicio.crear(peticion())
    creada = servicio.crear(peticion(confirmar_limite=True))
    assert creada.confirmo_limite is True
    assert servicio.limite_mensual(date(2026, 9, 20)).cargados_mes == 2_499_995 + 6


def test_justo_en_el_limite_no_se_excede() -> None:
    servicio, _, _ = armar_servicio([producto(1)], cargados_mes=2_499_994)

    assert not servicio.previsualizar(peticion()).consumo.excedido


# --- Speech y huella ----------------------------------------------------


def test_crear_exige_la_huella_del_speech_que_se_previsualizo() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)])

    with pytest.raises(PeticionCampanaInvalida, match="speech_huella"):
        servicio.crear(peticion(speech_huella=None))
    with pytest.raises(SpeechCambiado):
        servicio.crear(peticion(speech_huella="0" * 64))
    assert campanas.campanas == {}


def test_la_huella_cambia_si_cambia_cualquier_parte() -> None:
    primero, *resto = TEXTO_V1_DEL_ORIGINAL
    cambiado = a_expresiones([{**primero, "parte_2": primero["parte_2"] + " "}, *resto])

    assert huella_expresiones(cambiado) != HUELLA_ORIGINAL
    assert huella_expresiones(tuple(ORIGINAL)) == HUELLA_ORIGINAL


def test_una_version_de_speech_elegida_que_no_existe() -> None:
    servicio, _, _ = armar_servicio([producto(1)])

    with pytest.raises(SpeechNoEncontrado):
        servicio.previsualizar(peticion(speech_id=99))


def _heredada(mowa_mes, nombre: str = "Heredada 92"):
    """Una version como las que ya existian (la 92 del usuario): distinta de la original, sin usar.
    Antes de M-B3 era una v1; hoy es la v2 que salio de convertirla."""
    expresiones = a_expresiones(
        [{**p, "parte_2": p["parte_2"] + " Heredada."} for p in TEXTO_V1_DEL_ORIGINAL]
    )
    return mowa_mes.crear_speech(DatosSpeech(nombre, expresiones), None), expresiones


def test_una_campana_con_una_heredada_que_no_es_la_original_la_usa_y_registra_su_huella() -> None:
    servicio, campanas, mowa_mes = armar_servicio([producto(1), producto(2, dias_atraso=40)])
    heredada, expresiones = _heredada(mowa_mes)
    huella = huella_expresiones(expresiones)
    assert huella != HUELLA_ORIGINAL

    previa = servicio.previsualizar(peticion(speech_id=heredada.id, speech_huella=huella))
    creada = servicio.crear(peticion(speech_id=heredada.id, speech_huella=huella))

    armada = campanas.guardadas[creada.id][0]
    assert not previa.errores
    assert (creada.speech_id, creada.speech_nombre) == (heredada.id, "Heredada 92")
    assert armada.speech_huella == huella  # la de la heredada, no la de la original
    # los mensajes salen de la heredada
    mensajes = [f.mensaje for f in campanas.filas_cargadas(creada.id) if not f.supervision]
    assert len(mensajes) == 2 and all(m.endswith(" Heredada.") for m in mensajes)


def test_una_heredada_con_la_huella_de_la_original_es_speech_cambiado() -> None:
    servicio, campanas, mowa_mes = armar_servicio([producto(1)])
    heredada, _ = _heredada(mowa_mes)

    with pytest.raises(SpeechCambiado):
        servicio.crear(peticion(speech_id=heredada.id, speech_huella=HUELLA_ORIGINAL))
    assert campanas.campanas == {}


# --- Creacion y division ------------------------------------------------


def test_crear_divide_con_los_limites_de_la_configuracion() -> None:
    servicio, campanas, mowa_mes = armar_servicio([producto(i) for i in range(1, 4)])
    mowa_mes.configuracion = replace(mowa_mes.configuracion, registros_por_archivo=6)

    creada = servicio.crear(peticion())

    assert [(a.numero, a.filas, a.supervision) for a in creada.archivos] == [(1, 6, 5), (2, 2, 0)]
    assert creada.total_cargados == 8


def test_opciones_deshabilitadas_se_rechazan() -> None:
    servicio, _, _ = armar_servicio([producto(1)])

    for cambio in (
        {"tipo_carga": TipoCarga.PERSONALIZADA},
        {"salida": Salida.NUMERO_CORTO},
        {"herramientas": Herramientas(respuesta_automatica=True)},
    ):
        with pytest.raises(PeticionCampanaInvalida):
            servicio.previsualizar(peticion(**cambio))


def test_enviar_ahora_usa_la_fecha_de_generacion_en_lima_y_no_lleva_fechas() -> None:
    servicio, _, _ = armar_servicio([producto(1)])

    armada = servicio.previsualizar(peticion(programacion=Programacion.ENVIAR_AHORA, envios=()))

    assert armada.fecha_envio == date(2026, 9, 13)
    with pytest.raises(PeticionCampanaInvalida):
        servicio.previsualizar(peticion(programacion=Programacion.ENVIAR_AHORA))


def test_la_cantidad_recorta_la_seleccion() -> None:
    servicio, _, _ = armar_servicio([producto(i) for i in range(1, 6)])

    armada = servicio.previsualizar(peticion(cantidad=3))

    assert (armada.disponibles, armada.evaluados, armada.productos_cargados) == (5, 3, 3)


def test_descripcion_sugerida_y_propia() -> None:
    filtros = [
        expresiones.parsear_filtro("dias_atraso:entre:9|90", CatalogoCartera()),
        expresiones.parsear_filtro("saldo_capital_pendiente:mayor:5000", CatalogoCartera()),
    ]
    servicio, _, _ = armar_servicio([producto(1)])

    sugerida = descripcion_sugerida(filtros, CatalogoCartera())
    propia = servicio.previsualizar(peticion(descripcion="  Campana sintetica "))

    assert sugerida == "CajaCusco 9 <= dias atraso <= 90, saldo capital pendiente > 5000"
    assert descripcion_sugerida([], CatalogoCartera()) == "CajaCusco"
    assert propia.descripcion == "Campana sintetica"


def test_un_filtro_mal_escrito_se_rechaza() -> None:
    servicio, _, _ = armar_servicio([producto(1)])

    with pytest.raises(PeticionCampanaInvalida):
        servicio.previsualizar(peticion(filtros=("campo_inventado:igual:x",)))


# --- Reporte de enviados (RF-MM-20 a RF-MM-22) --------------------------


class LectorFalso:
    def __init__(self, filas):
        self.filas = filas

    def leer(self, contenido, nombre_archivo):
        return tuple(self.filas)


def _reporte_de(filas: list[FilaCarga], mes_id: int) -> list[FilaReporte]:
    return [
        FilaReporte(i, mes_id, f.numero, f.mensaje, "14/09/26", f.dni, "enviado", "Nro. LARGO", "u")
        for i, f in enumerate(filas, start=2)
    ]


def test_importar_asocia_cada_id_y_un_id_repetido_exige_confirmar() -> None:
    servicio, campanas, _ = armar_servicio([producto(1), producto(2)])
    creada = servicio.crear(peticion())
    filas = campanas.filas_cargadas(creada.id)
    reporte = _reporte_de(filas[:4], 70001) + _reporte_de(filas[4:], 70002)
    reportes = ReportesMowaMesService(campanas, LectorFalso(reporte))

    estado = reportes.importar(creada.id, "reporte.xlsx", b"")

    assert [(r.mes_id, r.filas) for r in estado.reportes] == [(70001, 4), (70002, 3)]
    assert (estado.conciliacion.total.cargados, estado.conciliacion.total.enviados) == (7, 7)
    ya_importado = (
        "Ya se importó el reporte de los ID campaña 70001, 70002; confirma para reemplazarlo."
    )
    with pytest.raises(ReporteYaImportado, match=f"^{re.escape(ya_importado)}$"):
        reportes.importar(creada.id, "reporte.xlsx", b"")
    reemplazado = reportes.importar(creada.id, "otro.xlsx", b"", reemplazar=True)
    assert {r.nombre_archivo for r in reemplazado.reportes} == {"otro.xlsx"}


# --- Documentos que no son DNI ni RUC (E-2) -----------------------------


@pytest.mark.parametrize(
    ("tipo", "numero", "estandar"),
    [
        ("dni", "01234567", True),
        ("ruc", "20123456789", True),
        ("extranjero", "ZZCE123456", False),
        ("extranjero", "123456789", False),  # la ingesta lo tipo como extranjero
        # Con tipo, manda el tipo aunque la forma parezca DNI o RUC.
        ("extranjero", "12345678", False),
        ("extranjero", "20123456789", False),
        (None, "01234567", True),
        (None, "20123456789", True),
        (None, "123456789", False),
        (None, "ZZ123456", False),
    ],
)
def test_documento_estandar(tipo, numero, estandar) -> None:
    assert documento_estandar(tipo, numero) is estandar


def test_un_carne_sintetico_se_carga_y_se_advierte_sin_excluirse() -> None:
    carne = producto(2, documento_numero="ZZCE123456", documento_tipo="extranjero")
    servicio, _, _ = armar_servicio([producto(1, documento_tipo="dni"), carne])

    armada = servicio.previsualizar(peticion())

    productos = [f for f in armada.filas if not f.supervision]
    assert armada.exclusiones == ()
    assert [(f.dni, f.advertencias) for f in productos] == [
        ("00000001", ()),
        ("ZZCE123456", (CodigoMowaMes.DOCUMENTO_NO_ESTANDAR,)),
    ]
    assert armada.advertencias_por_codigo() == {CodigoMowaMes.DOCUMENTO_NO_ESTANDAR: 1}


def test_un_producto_puede_llevar_las_dos_advertencias() -> None:
    constructor = speech.ConstructorMensajes(_con_parte_2(155), WHATSAPP)
    carne = producto(1, documento_numero="ZZCE123456", documento_tipo="extranjero")

    fila = evaluar_producto(carne, FECHA_CORTE, date(2026, 9, 14), constructor)

    assert fila.advertencias == (
        CodigoMowaMes.MENSAJE_EXCEDE_150,
        CodigoMowaMes.DOCUMENTO_NO_ESTANDAR,
    )


# --- Tarifa y costo (RF-MM-23, RF-MM-24) --------------------------------


def _con_tarifa(mowa_mes, tarifa: str) -> None:
    mowa_mes.configuracion = replace(mowa_mes.configuracion, tarifa_sms=Decimal(tarifa))


def test_la_previsualizacion_calcula_el_costo_estimado_con_la_supervision() -> None:
    servicio, _, _ = armar_servicio([producto(1), producto(2)])

    armada = servicio.previsualizar(peticion())

    assert armada.total_cargados == 7  # 2 productos y 5 registros de supervision
    assert armada.tarifa_sms == Decimal("0.02")
    assert armada.costo_estimado == Decimal("0.14")
    assert isinstance(armada.costo_estimado, Decimal)
    assert armada.consumo.costo_esta_campana == Decimal("0.14")


def test_el_costo_estimado_usa_la_tarifa_de_la_configuracion() -> None:
    servicio, _, mowa_mes = armar_servicio([producto(1), producto(2)])
    _con_tarifa(mowa_mes, "0.0125")

    armada = servicio.previsualizar(peticion())

    assert armada.tarifa_sms == Decimal("0.0125")
    assert armada.costo_estimado == Decimal("0.0875")  # 7 x 0.0125, sin redondeo


def test_crear_congela_la_tarifa_y_el_costo_y_un_cambio_posterior_no_los_toca() -> None:
    servicio, _, mowa_mes = armar_servicio([producto(1), producto(2)])
    _con_tarifa(mowa_mes, "0.05")
    creada = servicio.crear(peticion())

    _con_tarifa(mowa_mes, "0.10")

    guardada = servicio.obtener(creada.id)
    assert (guardada.tarifa_sms, guardada.costo_estimado) == (Decimal("0.05"), Decimal("0.35"))
    nueva = servicio.previsualizar(peticion())
    assert (nueva.tarifa_sms, nueva.costo_estimado) == (Decimal("0.10"), Decimal("0.70"))


def test_el_costo_del_mes_suma_los_estimados_guardados_y_no_recalcula_con_la_tarifa_actual() -> (
    None
):
    servicio, _, mowa_mes = armar_servicio([producto(1), producto(2)])
    servicio.crear(peticion())  # 7 SMS a 0.02 = 0.14
    _con_tarifa(mowa_mes, "0.05")
    servicio.crear(peticion())  # 7 SMS a 0.05 = 0.35
    _con_tarifa(mowa_mes, "0.10")

    limite = servicio.limite_mensual(date(2026, 9, 1))
    previa = servicio.previsualizar(peticion()).consumo

    assert limite.costo_mes == Decimal("0.49")  # con la tarifa actual serian 14 x 0.10 = 1.40
    assert limite.campanas_sin_tarifa == 0
    assert limite.costo_esta_campana is None
    assert limite.costo_total == Decimal("0.49")
    assert previa.costo_mes == Decimal("0.49")
    assert previa.costo_esta_campana == Decimal("0.70")
    assert previa.costo_total == Decimal("1.19")


def test_las_campanas_sin_tarifa_se_omiten_del_costo_del_mes_y_se_cuentan() -> None:
    campanas = RepositorioCampanasMemoria(costo_previo_mes=Decimal("10"), sin_tarifa_previas=2)
    servicio, _, _ = armar_servicio([producto(1)])
    servicio._campanas = campanas

    limite = servicio.limite_mensual(date(2026, 9, 1))
    previa = servicio.previsualizar(peticion()).consumo

    assert (limite.costo_mes, limite.campanas_sin_tarifa) == (Decimal("10"), 2)
    assert (previa.costo_mes, previa.campanas_sin_tarifa) == (Decimal("10"), 2)
    assert previa.costo_total == Decimal("10.12")  # 10 + 6 SMS x 0.02


def test_una_campana_anterior_sin_tarifa_no_suma_costo_y_cuenta_como_fuera() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)])
    creada = servicio.crear(peticion())
    campanas.campanas[creada.id] = replace(creada, tarifa_sms=None, costo_estimado=None)

    limite = servicio.limite_mensual(date(2026, 9, 1))

    assert (limite.costo_mes, limite.campanas_sin_tarifa) == (Decimal("0"), 1)


def test_el_costo_estimado_de_una_seleccion_vacia_es_cero() -> None:
    servicio, _, _ = armar_servicio([producto(1, telefono=None)])

    armada = servicio.previsualizar(peticion())

    assert armada.total_cargados == 0
    assert armada.costo_estimado == Decimal("0")
    assert armada.errores  # sin productos cargables: no se puede crear


# --- Nombre de los archivos (RF-MM-25) ----------------------------------


def _servicio_con_archivos_de(filas: int, productos: int = 3):
    servicio, campanas, mowa_mes = armar_servicio([producto(i) for i in range(1, productos + 1)])
    mowa_mes.configuracion = replace(mowa_mes.configuracion, registros_por_archivo=filas)
    return servicio, campanas, mowa_mes


def test_crear_guarda_el_nombre_resuelto_de_cada_archivo_con_la_plantilla_por_defecto() -> None:
    servicio, _, _ = _servicio_con_archivos_de(3)  # 8 filas en 3 archivos: 3, 3 y 2

    creada = servicio.crear(peticion())

    assert [(a.numero, a.filas, a.nombre) for a in creada.archivos] == [
        (1, 3, f"mowa_mes_campana_{creada.id}_1_de_3.xlsx"),
        (2, 3, f"mowa_mes_campana_{creada.id}_2_de_3.xlsx"),
        (3, 2, f"mowa_mes_campana_{creada.id}_3_de_3.xlsx"),
    ]


def test_la_plantilla_de_la_campana_reemplaza_a_la_de_la_configuracion() -> None:
    servicio, _, _ = _servicio_con_archivos_de(3)

    creada = servicio.crear(
        peticion(plantilla_nombre_archivo="CajaCusco_{fecha_envio}_{archivo}de{total}")
    )

    assert [a.nombre for a in creada.archivos] == [
        "CajaCusco_2026-09-14_1de3.xlsx",
        "CajaCusco_2026-09-14_2de3.xlsx",
        "CajaCusco_2026-09-14_3de3.xlsx",
    ]


def test_sin_plantilla_o_con_plantilla_vacia_en_la_campana_se_usa_la_de_la_configuracion() -> None:
    servicio, _, mowa_mes = _servicio_con_archivos_de(50_000, productos=1)
    mowa_mes.configuracion = replace(
        mowa_mes.configuracion, plantilla_nombre_archivo="cfg_{campana}"
    )

    sin = servicio.crear(peticion())
    vacia = servicio.crear(peticion(plantilla_nombre_archivo="  "))

    assert sin.archivos[0].nombre == f"cfg_{sin.id}.xlsx"
    assert vacia.archivos[0].nombre == f"cfg_{vacia.id}.xlsx"


def test_una_plantilla_de_campana_con_variable_desconocida_se_rechaza_y_la_nombra() -> None:
    servicio, campanas, _ = armar_servicio([producto(1)])

    for operacion in (servicio.previsualizar, servicio.crear):
        with pytest.raises(PeticionCampanaInvalida, match="{foo}"):
            operacion(peticion(plantilla_nombre_archivo="caja_{foo}"))
    with pytest.raises(PeticionCampanaInvalida, match="sin cerrar"):
        servicio.previsualizar(peticion(plantilla_nombre_archivo="caja_{campana"))
    assert campanas.campanas == {}


def test_el_nombre_guardado_no_cambia_si_despues_cambia_la_plantilla_de_la_configuracion() -> None:
    servicio, _, mowa_mes = _servicio_con_archivos_de(50_000, productos=1)
    creada = servicio.crear(peticion())
    mowa_mes.configuracion = replace(
        mowa_mes.configuracion, plantilla_nombre_archivo="otra_{campana}"
    )

    assert (
        servicio.obtener(creada.id).archivos[0].nombre
        == f"mowa_mes_campana_{creada.id}_1_de_1.xlsx"
    )


def test_la_previsualizacion_trae_el_nombre_del_primer_archivo_con_marcador_de_campana() -> None:
    servicio, _, _ = _servicio_con_archivos_de(3)  # 3 archivos previstos

    armada = servicio.previsualizar(peticion())

    assert armada.plantilla_nombre_archivo == "mowa_mes_campana_{campana}_{archivo}_de_{total}"
    assert armada.nombre_primer_archivo == "mowa_mes_campana_[campana]_1_de_3.xlsx"
    assert armada.nombre_estimado is True  # usa {archivo} y {total}


def test_el_nombre_previsto_no_es_estimado_si_no_depende_de_la_division() -> None:
    servicio, _, _ = _servicio_con_archivos_de(50_000, productos=1)

    armada = servicio.previsualizar(peticion(plantilla_nombre_archivo="CajaCusco_{campana}"))

    assert armada.nombre_primer_archivo == "CajaCusco_[campana].xlsx"
    assert armada.nombre_estimado is False


def test_el_nombre_previsto_usa_la_descripcion_de_la_campana() -> None:
    servicio, _, _ = _servicio_con_archivos_de(50_000, productos=1)

    armada = servicio.previsualizar(
        peticion(plantilla_nombre_archivo="{descripcion}", descripcion="Mi campaña: mañana")
    )

    assert armada.nombre_primer_archivo == "Mi campaña_ mañana.xlsx"


def test_sin_archivos_previstos_no_hay_nombre_de_archivo() -> None:
    servicio, _, _ = armar_servicio([producto(1, telefono=None)])

    armada = servicio.previsualizar(peticion())

    assert armada.nombre_primer_archivo is None
    assert armada.nombre_estimado is False


# --- Costo real: enviados_conciliados (RF-MM-24, D-3) --------------------


def _reporte_con_estados(
    filas: list[FilaCarga], mes_id: int, estados: list[str]
) -> list[FilaReporte]:
    return [
        FilaReporte(i, mes_id, f.numero, f.mensaje, "14/09/26", f.dni, estado, "Nro. LARGO", "u")
        for i, (f, estado) in enumerate(zip(filas, estados, strict=True), start=2)
    ]


def _campana_con_reportes(tarifa: str | None = None, productos: int = 2):
    servicio, campanas, mowa_mes = armar_servicio([producto(i) for i in range(1, productos + 1)])
    if tarifa is not None:
        _con_tarifa(mowa_mes, tarifa)
    creada = servicio.crear(peticion())
    return servicio, campanas, creada


def _importar(campanas, campana_id, reporte, reemplazar=False):
    return ReportesMowaMesService(campanas, LectorFalso(reporte)).importar(
        campana_id, "reporte.xlsx", b"", reemplazar
    )


def test_sin_reporte_el_costo_real_esta_pendiente_y_los_enviados_son_null_no_cero() -> None:
    _, campanas, creada = _campana_con_reportes()

    estado = ReportesMowaMesService(campanas, LectorFalso([])).conciliacion(creada.id)

    assert estado.costo_real.estado is EstadoCosto.PENDIENTE
    assert estado.costo_real.valor is None
    assert campanas.obtener(creada.id).enviados_conciliados is None


def test_el_costo_real_cuenta_solo_los_enviados_segun_e1_y_lo_guarda_como_derivado() -> None:
    _, campanas, creada = _campana_con_reportes(tarifa="0.05")
    filas = campanas.filas_cargadas(creada.id)  # 7: 5 de supervision y 2 productos
    estados = ["enviado", "enviado", "enviado", "Enviado ", "fallido", "rechazado", "pendiente"]

    estado = _importar(campanas, creada.id, _reporte_con_estados(filas, 70001, estados))

    assert estado.conciliacion.total.enviados == 4  # E-1: sin distinguir mayusculas ni espacios
    assert estado.costo_real.estado is EstadoCosto.CALCULADO
    assert estado.costo_real.valor == Decimal("0.20")  # 4 x 0.05, no 7 x 0.05
    assert estado.tarifa_sms == Decimal("0.05")
    assert campanas.obtener(creada.id).enviados_conciliados == 4


def test_un_reporte_sin_ningun_enviado_da_cero_calculado_y_no_pendiente() -> None:
    _, campanas, creada = _campana_con_reportes()
    filas = campanas.filas_cargadas(creada.id)

    estado = _importar(campanas, creada.id, _reporte_con_estados(filas, 70001, ["fallido"] * 7))

    assert estado.costo_real.estado is EstadoCosto.CALCULADO
    assert estado.costo_real.valor == Decimal("0")
    guardada = campanas.obtener(creada.id)
    assert guardada.enviados_conciliados == 0
    assert guardada.enviados_conciliados is not None


def test_el_costo_real_usa_la_tarifa_congelada_de_la_campana_no_la_actual() -> None:
    servicio, campanas, creada = _campana_con_reportes(tarifa="0.05")
    _con_tarifa(servicio._mowa_mes, "0.10")
    filas = campanas.filas_cargadas(creada.id)

    estado = _importar(campanas, creada.id, _reporte_con_estados(filas, 70001, ["enviado"] * 7))

    assert estado.tarifa_sms == Decimal("0.05")
    assert estado.costo_real.valor == Decimal("0.35")  # con la actual serian 0.70


def test_reemplazar_el_reporte_recalcula_los_enviados_guardados() -> None:
    _, campanas, creada = _campana_con_reportes()
    filas = campanas.filas_cargadas(creada.id)
    _importar(campanas, creada.id, _reporte_con_estados(filas, 70001, ["enviado"] * 7))
    assert campanas.obtener(creada.id).enviados_conciliados == 7

    estado = _importar(
        campanas,
        creada.id,
        _reporte_con_estados(filas, 70001, ["enviado"] * 3 + ["fallido"] * 4),
        reemplazar=True,
    )

    assert estado.conciliacion.total.enviados == 3
    assert campanas.obtener(creada.id).enviados_conciliados == 3


def test_importar_un_segundo_id_de_mes_actualiza_el_conteo_con_todos_los_reportes() -> None:
    _, campanas, creada = _campana_con_reportes()
    filas = campanas.filas_cargadas(creada.id)
    _importar(campanas, creada.id, _reporte_con_estados(filas[:4], 70001, ["enviado"] * 4))
    assert campanas.obtener(creada.id).enviados_conciliados == 4

    estado = _importar(campanas, creada.id, _reporte_con_estados(filas[4:], 70002, ["enviado"] * 3))

    assert estado.conciliacion.total.enviados == 7
    assert campanas.obtener(creada.id).enviados_conciliados == 7


def test_mover_un_id_a_otra_campana_recalcula_las_dos() -> None:
    servicio, campanas, _ = armar_servicio([producto(1), producto(2)])
    primera = servicio.crear(peticion())
    segunda = servicio.crear(peticion())
    filas_primera = campanas.filas_cargadas(primera.id)
    _importar(campanas, primera.id, _reporte_con_estados(filas_primera, 70001, ["enviado"] * 7))
    assert campanas.obtener(primera.id).enviados_conciliados == 7

    filas_segunda = campanas.filas_cargadas(segunda.id)
    _importar(
        campanas,
        segunda.id,
        _reporte_con_estados(filas_segunda, 70001, ["enviado"] * 2 + ["fallido"] * 5),
        reemplazar=True,
    )

    assert campanas.obtener(segunda.id).enviados_conciliados == 2
    # La primera se quedo sin reportes: vuelve a pendiente (null), no a 0.
    assert campanas.obtener(primera.id).enviados_conciliados is None


def test_sin_tarifa_el_costo_real_no_esta_disponible_aunque_haya_reporte() -> None:
    _, campanas, creada = _campana_con_reportes()
    campanas.campanas[creada.id] = replace(
        campanas.campanas[creada.id], tarifa_sms=None, costo_estimado=None
    )
    filas = campanas.filas_cargadas(creada.id)

    con_reporte = _importar(
        campanas, creada.id, _reporte_con_estados(filas, 70001, ["enviado"] * 7)
    )

    assert con_reporte.costo_real.estado is EstadoCosto.NO_DISPONIBLE
    assert con_reporte.costo_real.valor is None
    assert con_reporte.tarifa_sms is None
    # Los enviados de la conciliacion siguen saliendo, con o sin tarifa.
    assert con_reporte.conciliacion.total.enviados == 7
