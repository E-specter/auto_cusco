"""Criterio 5 de W-1 contra PostgreSQL real: el WhatsApp de la campana (`whatsapp`).

Crear con excepcion congela ese numero (la ficha y el detalle lo muestran, y siguen igual si despues
cambia el compartido); sin excepcion, congela el compartido; y crear no cambia el compartido.

Con los repositorios reales de campanas, de `contacto` y de definiciones. La definicion la guarda
`DefinicionesColumnasService`, el servicio real. La cartera, la configuracion de WhatsMKT, la
supervision y los textos son dobles en memoria: no son lo que el criterio prueba. El texto del
mensaje va a la base, con su id, para que la clave foranea de la campana se cumpla; el doble lo lee
con ese mismo id.

Solo corre con AUTO_CUSCO_DB_TESTS=1 y la base migrada. La base es compartida: cada prueba borra lo
que crea (campanas, lote, texto y definicion) y restituye el numero de `contacto` que tenia.
La secuencia tambien corre en memoria en `test_whatsmkt_w1_servicio_aceptacion.py`.

Datos sinteticos: telefonos 900000xxx.
"""

import json
import os
from datetime import date

import pytest
from sqlalchemy import delete, text

from app.adapters.output.plataformas.whatsmkt.exportador_contactos import exportar_contactos
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import DefinicionCargaGuardada, TextoGuardado
from app.adapters.persistence.repositorio_campanas_whatsmkt_postgres import (
    RepositorioCampanasWhatsmktPostgres,
)
from app.adapters.persistence.repositorio_contacto_postgres import RepositorioContactoPostgres
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.core.entities.nombres import normalizar_nombre
from app.core.entities.whatsmkt import ModoCampana
from app.core.services.contacto.servicio import ContactoService
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.generacion_cargas.servicio import GeneracionCargasService
from app.core.services.plataformas.whatsmkt.archivo_contactos import (
    ArchivoContactosService,
    SeleccionCampana,
)
from app.core.services.plataformas.whatsmkt.biblioteca import BibliotecaWhatsmktService
from app.core.services.plataformas.whatsmkt.consulta import (
    ConsultaCampanasWhatsmktService,
    Paginacion,
)
from app.core.services.plataformas.whatsmkt.crear import (
    CreacionCampanasWhatsmktService,
    PeticionCreacion,
)
from app.core.services.plataformas.whatsmkt.plataforma import REGLAS_WHATSMKT
from app.core.services.plataformas.whatsmkt.previa import (
    MensajePedido,
    PeticionPrevia,
    PrevisualizacionWhatsmktService,
)
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from tests.ayudas.calendario_falso import programacion_de_prueba
from tests.ayudas.previa_whatsmkt_falsos import (
    RepositorioWhatsmktFalso,
    SupervisionFalsa,
    TextosFalsos,
)
from tests.ayudas.repositorio_whatsmkt_falso import RepositorioAdjuntosFalso
from tests.test_whatsmkt_contacto_servicios_aceptacion import ENLACE, productos_de_prueba
from tests.test_whatsmkt_contactos import CORTE, RepositorioCartera

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "zz prueba w1 whatsapp "
NUMERO_COMPARTIDO = "900000111"
NUMERO_CAMPANA = "900000444"
OTRO = "900000222"
NUEVO = "900000333"
ENVIO = date(2026, 11, 3)
PAGINA = Paginacion(50, 0)
HOLA = "Hola [$MACRO1$], tu pagare es [$MACRO2$]. INFO por [whatsapp]"


def _definicion_de_prueba() -> dict:
    """La definicion del caso: el numero y dos macros (titular y pagare), como la de WhatsMKT."""
    return {
        "nombre": PREFIJO + "definicion",
        "plataforma": "whatsmkt",
        "columnas": [
            {
                "nombre": "número",
                "orden": 0,
                "expresion": {
                    "nodos": [
                        {"tipo": "texto", "valor": "51"},
                        {"tipo": "variable", "nombre": "telefono", "funciones": []},
                    ]
                },
            },
            {
                "nombre": "[$MARCRO1$]",
                "orden": 1,
                "expresion": {
                    "nodos": [{"tipo": "variable", "nombre": "titular", "funciones": []}]
                },
            },
            {
                "nombre": "[$MARCRO2$]",
                "orden": 2,
                "expresion": {"nodos": [{"tipo": "variable", "nombre": "pagare", "funciones": []}]},
            },
        ],
    }


def _peticion(
    definicion_id: int, texto_id: int, whatsapp=None, *, con_excepcion: bool
) -> PeticionCreacion:
    extra = {"whatsapp": whatsapp} if con_excepcion else {}
    previa = PeticionPrevia(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=ENVIO, cantidad=1000),
        definicion_id,
        None,
        ModoCampana.GLOBAL,
        mensaje=MensajePedido(texto_id),
        mensajes_por_segmento={},
        **extra,
    )
    return PeticionCreacion(
        previa=previa,
        filtros=("dias_atraso:mayor_igual:0",),
        orden="-dias_atraso",
        horarios=("horario_1",),
    )


@pytest.fixture
def engine():
    return get_engine()


@pytest.fixture
def contacto(engine):
    """El repositorio de `contacto`, con el numero de al empezar: se restituye al terminar."""
    repo = RepositorioContactoPostgres(engine)
    antes = repo.obtener_whatsapp()
    try:
        yield repo
    finally:
        repo.guardar_whatsapp(antes)


@pytest.fixture
def texto_id(engine):
    """Un mensaje guardado de WhatsMKT en la base, con su version 1; se borra al terminar."""
    with engine.begin() as cx:
        id_ = cx.execute(
            text(
                "INSERT INTO texto_guardado (contexto, nombre, nombre_normalizado) "
                "VALUES ('whatsmkt.mensaje', :n, :nn) RETURNING id"
            ),
            {"n": PREFIJO + "mensaje", "nn": normalizar_nombre(PREFIJO + "mensaje")},
        ).scalar_one()
        cx.execute(
            text(
                "INSERT INTO texto_guardado_version (texto_id, numero, contenido) "
                "VALUES (:t, 1, CAST(:c AS jsonb))"
            ),
            {"t": id_, "c": json.dumps({"texto": HOLA})},
        )
    try:
        yield id_
    finally:
        with engine.begin() as cx:
            cx.execute(delete(TextoGuardado.__table__).where(TextoGuardado.id == id_))


@pytest.fixture
def lotes(engine):
    """Los lotes que crea la prueba. Al terminar se borran sus campanas, su lote y la definicion."""
    creados: list = []
    definiciones: list[int] = []
    try:
        yield creados, definiciones
    finally:
        with engine.begin() as cx:
            for lote in creados:
                ids = [c.id for c in lote.campanas]
                if ids:
                    cx.execute(
                        text("DELETE FROM whatsmkt_campana WHERE id = ANY(:ids)"), {"ids": ids}
                    )
                cx.execute(text("DELETE FROM whatsmkt_lote WHERE id = :id"), {"id": lote.lote_id})
            for definicion_id in definiciones:
                cx.execute(
                    delete(DefinicionCargaGuardada.__table__).where(
                        DefinicionCargaGuardada.id == definicion_id
                    )
                )


def _servicios(engine, contacto, textos, productos):
    """La creacion real sobre los repositorios de PostgreSQL de campanas y de `contacto`."""
    repo_campanas = RepositorioCampanasWhatsmktPostgres(engine)
    definiciones = DefinicionesColumnasService(
        RepositorioDefinicionesPostgres(engine),
        contexto_cartera(CatalogoCartera()),
        RegistroPlataformas([REGLAS_WHATSMKT]),
    )
    whatsmkt = RepositorioWhatsmktFalso()
    previa = PrevisualizacionWhatsmktService(
        ArchivoContactosService(
            GeneracionCargasService(ConsultaCarteraService(RepositorioCartera(productos)))
        ),
        whatsmkt,
        contacto,
        definiciones,
        SupervisionFalsa(),
        textos,
        programacion_de_prueba(),
    )
    creacion = CreacionCampanasWhatsmktService(
        previa,
        whatsmkt,
        repo_campanas,
        BibliotecaWhatsmktService(RepositorioAdjuntosFalso(whatsmkt.configuracion)),
        exportar_contactos,
    )
    return creacion, ConsultaCampanasWhatsmktService(repo_campanas)


def _crear_definicion(engine, lotes_fixture) -> int:
    definiciones = DefinicionesColumnasService(
        RepositorioDefinicionesPostgres(engine),
        contexto_cartera(CatalogoCartera()),
        RegistroPlataformas([REGLAS_WHATSMKT]),
    )
    definicion_id = definiciones.crear(_definicion_de_prueba()).definicion.id
    lotes_fixture[1].append(definicion_id)
    return definicion_id


def _textos(texto_id: int) -> TextosFalsos:
    textos = TextosFalsos()
    textos.agregar(texto_id, HOLA, nombre=PREFIJO + "mensaje")
    return textos


# --- Criterio 5: crear con excepcion congela ese numero; cambiar el compartido no lo mueve ---


def test_crear_con_excepcion_congela_el_numero_y_cambiar_el_compartido_no_lo_mueve(
    engine, contacto, texto_id, lotes
) -> None:
    contacto.guardar_whatsapp(NUMERO_COMPARTIDO)
    definicion_id = _crear_definicion(engine, lotes)
    creacion, consulta = _servicios(engine, contacto, _textos(texto_id), productos_de_prueba())

    lote = creacion.crear(_peticion(definicion_id, texto_id, NUMERO_CAMPANA, con_excepcion=True))
    lotes[0].append(lote)
    [campana] = lote.campanas

    assert campana.whatsapp_contacto == NUMERO_CAMPANA
    antes = consulta.detalle(campana.id, PAGINA, PAGINA)
    assert antes.ficha.mensaje.endswith(f"{ENLACE}{NUMERO_CAMPANA}")
    assert contacto.obtener_whatsapp() == NUMERO_COMPARTIDO, "crear no cambia el compartido"

    ContactoService(contacto).guardar_whatsapp(OTRO)
    ContactoService(contacto).guardar_whatsapp(NUEVO)
    ContactoService(contacto).guardar_whatsapp(None)

    despues = consulta.detalle(campana.id, PAGINA, PAGINA)
    assert despues == antes, "la campana, la ficha y el detalle son los de antes"
    assert despues.campana.whatsapp_contacto == NUMERO_CAMPANA


def test_crear_sin_excepcion_congela_el_compartido_y_cambiarlo_no_lo_mueve(
    engine, contacto, texto_id, lotes
) -> None:
    contacto.guardar_whatsapp(NUMERO_COMPARTIDO)
    definicion_id = _crear_definicion(engine, lotes)
    creacion, consulta = _servicios(engine, contacto, _textos(texto_id), productos_de_prueba())

    lote = creacion.crear(_peticion(definicion_id, texto_id, con_excepcion=False))
    lotes[0].append(lote)
    [campana] = lote.campanas

    assert campana.whatsapp_contacto == NUMERO_COMPARTIDO
    assert contacto.obtener_whatsapp() == NUMERO_COMPARTIDO, "crear no cambia el compartido"

    ContactoService(contacto).guardar_whatsapp(NUEVO)

    assert (
        consulta.detalle(campana.id, PAGINA, PAGINA).campana.whatsapp_contacto == NUMERO_COMPARTIDO
    )
