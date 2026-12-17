"""Criterios 3 a 9 de T-MM-B19: MOWA MES lee el WhatsApp de contacto compartido (servicios).

Dobles propios, en memoria: la configuracion y el speech, las campanas, la cartera, los supervisores
y el WhatsApp compartido (`RepositorioContactoPort`). El compartido se cambia con `ContactoService`,
como lo hace Herramientas; MOWA MES solo lo lee. `test_mowa_mes_contacto_api_aceptacion.py` reusa
estos dobles.

Datos sinteticos: telefonos 900000xxx y titulares inventados.
"""

from dataclasses import replace
from datetime import UTC, date, datetime
from decimal import Decimal

import pytest

from app.core.entities.gestiones_digitales import ConfiguracionSupervision, Supervisor
from app.core.entities.mowa_mes import (
    RANGOS_SEGMENTO,
    CodigoMowaMes,
    ConfiguracionMowaMes,
    DatosSpeech,
    ExpresionSegmento,
    Programacion,
    VersionSpeech,
)
from app.core.entities.mowa_mes_campana import (
    ArchivoResumen,
    CampanaInvalida,
    CampanaRegistrada,
    PeticionCampana,
)
from app.core.entities.mowa_mes_costo import CostoMes
from app.core.entities.texto_enriquecido import Expresion, LlamadaFuncion, NodoTexto, NodoVariable
from app.core.services.contacto.servicio import ContactoService
from app.core.services.plataformas.mowa_mes.campana import CampanasMowaMesService
from app.core.services.plataformas.mowa_mes.configuracion import ConfiguracionMowaMesService
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.core.services.texto_enriquecido.uso import variables_usadas

MOMENTO = datetime(2026, 9, 13, 15, 0, tzinfo=UTC)  # domingo 13, 10:00 en Lima
FECHA_CORTE = date(2026, 9, 10)
ENVIO = datetime(2026, 9, 14, 9, 0)  # sin zona: hora de Lima
VENCIMIENTO = date(2026, 9, 6)
ENLACE = "https://wa.me/+51"
COMPARTIDO = "900000111"  # el WhatsApp de Datos de contacto
OTRO = "900000222"
PEDIDO = "900000333"  # el que llega en la peticion o en el cuerpo de la previsualizacion
NUEVO = "900000444"
SUPERVISORES = ConfiguracionSupervision(
    ("Caja Cusco", "nuestra empresa"),
    (Supervisor("900000001", "Caja Cusco"), Supervisor("900000002", "nuestra empresa")),
)


def producto(i: int, **cambios) -> dict:
    datos = {
        "pagare": f"{i:018d}",
        "telefono": f"9000001{i:02d}",
        "documento_numero": f"{i:08d}",
        "titular": f"ZZPRU{i:03d} SINTETICO",
        "dias_atraso": 4,  # + 4 dias hasta el envio = 8: segmento 1 a 8
        "fecha_vencimiento_cuota": VENCIMIENTO,
    }
    return {**datos, **cambios}


PRODUCTOS = [producto(1), producto(2)]


def expresiones_con_enlace() -> tuple[ExpresionSegmento, ...]:
    """Un speech v2 con `whatsapp_contacto | enlace_whatsapp` en los seis segmentos."""
    contacto = NodoVariable("whatsapp_contacto", (LlamadaFuncion("enlace_whatsapp"),))
    cuerpo = Expresion((NodoTexto("Caja Cusco: "), contacto))
    return tuple(ExpresionSegmento(rango.segmento, cuerpo) for rango in RANGOS_SEGMENTO)


class RepositorioMowaMesEnMemoria:
    def __init__(self) -> None:
        self.configuracion = ConfiguracionMowaMes(limite_mensual=2_500_000, actualizado_en=MOMENTO)
        self.original = VersionSpeech(
            1, DatosSpeech("Speech original", expresiones_con_enlace()), True, None, None, MOMENTO
        )

    def obtener_configuracion(self):
        return self.configuracion

    def guardar_configuracion(self, configuracion):
        self.configuracion = replace(configuracion, actualizado_en=MOMENTO)
        return self.configuracion

    def listar_speech(self):
        return [self.original]

    def obtener_speech(self, speech_id):
        return self.original if speech_id == self.original.id else None

    def marcar_speech_usado(self, speech_id):
        pass


class RepositorioContactoEnMemoria:
    """El WhatsApp compartido: lo cambia `ContactoService`, MOWA MES solo lo lee."""

    def __init__(self, numero: str | None) -> None:
        self.numero = numero

    def obtener_whatsapp(self):
        return self.numero

    def guardar_whatsapp(self, numero):
        self.numero = numero


class RepositorioCarteraEnMemoria:
    def __init__(self, productos: list[dict]) -> None:
        self.productos = productos

    def hay_version_vigente(self, fecha_corte):
        return True

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        return len(self.productos), self.productos[desplazamiento : desplazamiento + limite]


class RepositorioSupervisionEnMemoria:
    def __init__(self) -> None:
        self.configuracion = SUPERVISORES

    def obtener(self):
        return self.configuracion

    def reemplazar(self, configuracion):
        self.configuracion = configuracion
        return configuracion


class RepositorioCampanasEnMemoria:
    def __init__(self) -> None:
        self.campanas: dict[int, CampanaRegistrada] = {}
        self.guardadas: dict[int, tuple] = {}
        self._ultimo_id = 0

    def cargados_en_mes(self, mes):
        return 0

    def costo_del_mes(self, mes):
        return CostoMes(Decimal(0), 0)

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

    def obtener(self, campana_id):
        return self.campanas.get(campana_id)

    def archivo(self, campana_id, numero):
        return next((a for a in self.guardadas[campana_id][1] if a.numero == numero), None)

    def filas_cargadas(self, campana_id):
        return list(self.guardadas[campana_id][0].filas)


def _escritor(filas) -> bytes:
    return b"x" * len(filas)


def peticion(**cambios) -> PeticionCampana:
    datos = {
        "fecha_corte": FECHA_CORTE,
        "cantidad": 100,
        "programacion": Programacion.HORA_DETERMINADA,
        "envios": (ENVIO,),
    }
    datos.update(cambios)
    return PeticionCampana(**datos)


def _campanas(compartido: str | None = COMPARTIDO):
    """El servicio de campanas con el WhatsApp compartido dado. Devuelve el servicio, el
    compartido (para cambiarlo) y el repositorio de campanas."""
    contacto = RepositorioContactoEnMemoria(compartido)
    campanas = RepositorioCampanasEnMemoria()
    servicio = CampanasMowaMesService(
        ConsultaCarteraService(RepositorioCarteraEnMemoria(PRODUCTOS)),
        RepositorioMowaMesEnMemoria(),
        contacto,
        RepositorioSupervisionEnMemoria(),
        campanas,
        _escritor,
        reloj=lambda: MOMENTO,
    )
    return servicio, contacto, campanas


def _configuracion(compartido: str | None = COMPARTIDO):
    contacto = RepositorioContactoEnMemoria(compartido)
    servicio = ConfiguracionMowaMesService(RepositorioMowaMesEnMemoria(), contacto)
    return servicio, contacto


def _crear(servicio, **cambios):
    previa = servicio.previsualizar(peticion(**cambios))
    return servicio.crear(peticion(speech_huella=previa.speech_huella, **cambios))


# --- Criterio 3: la previsualizacion del speech ---


def test_la_previsualizacion_del_speech_sin_whatsapp_usa_el_compartido() -> None:
    servicio, _ = _configuracion(COMPARTIDO)

    numero, problemas, largos, _ = servicio.previsualizar_speech_v2(expresiones_con_enlace(), None)

    assert numero == COMPARTIDO
    assert not problemas
    assert [largo.ejemplo for largo in largos] == [f"Caja Cusco: {ENLACE}{COMPARTIDO}"] * 6


def test_la_previsualizacion_del_speech_con_whatsapp_usa_ese() -> None:
    servicio, _ = _configuracion(COMPARTIDO)

    numero, _, largos, _ = servicio.previsualizar_speech_v2(expresiones_con_enlace(), PEDIDO)

    assert numero == PEDIDO
    assert [largo.ejemplo for largo in largos] == [f"Caja Cusco: {ENLACE}{PEDIDO}"] * 6


def test_sin_compartido_ni_whatsapp_los_segmentos_con_enlace_no_tienen_ejemplo() -> None:
    servicio, _ = _configuracion(None)

    numero, _, largos, _ = servicio.previsualizar_speech_v2(expresiones_con_enlace(), None)

    assert numero is None
    assert all(largo.usa_whatsapp for largo in largos)
    assert all(largo.ejemplo is None for largo in largos)


# --- Criterio 4: el cambio del compartido se ve en la siguiente previsualizacion ---


def test_al_cambiar_el_compartido_la_siguiente_previsualizacion_usa_el_nuevo() -> None:
    servicio, contacto = _configuracion(COMPARTIDO)

    ContactoService(contacto).guardar_whatsapp(NUEVO)
    numero, _, largos, _ = servicio.previsualizar_speech_v2(expresiones_con_enlace(), None)

    assert numero == NUEVO
    assert [largo.ejemplo for largo in largos] == [f"Caja Cusco: {ENLACE}{NUEVO}"] * 6


# --- Criterio 5: la campana sin whatsapp usa el compartido, en la previa y en la creacion ---


def test_la_campana_sin_whatsapp_usa_el_compartido_en_la_previa_y_en_la_creacion() -> None:
    servicio, _, campanas = _campanas(COMPARTIDO)

    armada = servicio.previsualizar(peticion())
    creada = _crear(servicio)

    assert armada.whatsapp == COMPARTIDO
    productos = [fila for fila in armada.filas if not fila.supervision]
    assert productos
    assert all(fila.mensaje.endswith(f"{ENLACE}{COMPARTIDO}") for fila in productos)
    assert creada.whatsapp == COMPARTIDO
    assert campanas.obtener(creada.id).whatsapp == COMPARTIDO


# --- Criterio 6: con whatsapp en la peticion, la campana usa ese y el compartido no cambia ---


def test_con_whatsapp_en_la_peticion_la_campana_usa_ese_y_el_compartido_no_cambia() -> None:
    servicio, contacto, campanas = _campanas(COMPARTIDO)

    armada = servicio.previsualizar(peticion(whatsapp=PEDIDO))
    creada = _crear(servicio, whatsapp=PEDIDO)

    assert armada.whatsapp == PEDIDO
    productos = [fila for fila in armada.filas if not fila.supervision]
    assert productos
    assert all(fila.mensaje.endswith(f"{ENLACE}{PEDIDO}") for fila in productos)
    assert creada.whatsapp == PEDIDO
    assert campanas.obtener(creada.id).whatsapp == PEDIDO
    assert contacto.obtener_whatsapp() == COMPARTIDO


# --- Criterio 7: sin numero en ninguno y con productos en un segmento con enlace ---


def test_sin_numero_en_ninguno_y_segmento_con_enlace_la_campana_tiene_falta_whatsapp() -> None:
    servicio, _, campanas = _campanas(None)

    armada = servicio.previsualizar(peticion())

    assert armada.whatsapp is None
    assert CodigoMowaMes.FALTA_WHATSAPP in [error.codigo for error in armada.errores]
    with pytest.raises(CampanaInvalida):
        _crear(servicio)
    assert campanas.campanas == {}


# --- Criterio 8: una campana creada conserva su numero (con dobles) ---


def test_una_campana_creada_conserva_su_numero_y_sus_archivos() -> None:
    servicio, contacto, campanas = _campanas(COMPARTIDO)
    creada = _crear(servicio)
    # Se lee por el servicio, no por el doble: si el servicio cambia el numero al leer, falla aqui.
    antes = servicio.obtener(creada.id)
    filas_antes = campanas.filas_cargadas(creada.id)
    archivos_antes = [a.contenido for a in campanas.guardadas[creada.id][1]]

    ContactoService(contacto).guardar_whatsapp(OTRO)
    ContactoService(contacto).guardar_whatsapp(None)

    despues = servicio.obtener(creada.id)
    assert despues.whatsapp == COMPARTIDO
    assert despues == antes
    assert campanas.filas_cargadas(creada.id) == filas_antes
    assert [a.contenido for a in campanas.guardadas[creada.id][1]] == archivos_antes


# --- Criterio 9: la variable del speech sigue siendo whatsapp_contacto | enlace_whatsapp ---


def test_la_variable_del_speech_sigue_siendo_whatsapp_contacto_con_enlace() -> None:
    servicio, _ = _configuracion(COMPARTIDO)

    _, problemas, largos, _ = servicio.previsualizar_speech_v2(expresiones_con_enlace(), None)

    assert "whatsapp_contacto" in variables_usadas(expresiones_con_enlace()[0].expresion)
    assert not problemas
    assert all(largo.usa_whatsapp for largo in largos)
