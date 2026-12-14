"""Los segmentos de la campana contra PostgreSQL real (T-WM-F13; criterios 19 a 21).

La corre leader_architec con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada, que
`conftest.py` exige). Cubre lo que los dobles no ven: la columna `segmentos` (JSONB no nulo) que
reemplaza a `segmento` y `segmento_etiqueta`, que una campana unida guarda y devuelve sus segmentos
en orden, que una campana de antes de la migracion queda con su unico segmento tal cual, y la ida y
vuelta de la migracion. Datos sinteticos (telefonos 900000xxx).
"""

import os
from datetime import date, time
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import delete, inspect, text

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import (
    DefinicionCargaGuardada,
    TextoGuardado,
    WhatsmktCampana,
)
from app.adapters.persistence.repositorio_campanas_whatsmkt_postgres import (
    RepositorioCampanasWhatsmktPostgres,
)
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.core.entities.nombres import normalizar_nombre
from app.core.entities.whatsmkt import CodigoWhatsmkt, ExclusionContacto, ModoCampana, TipoEnvio
from app.core.entities.whatsmkt_campana import (
    CampanaNueva,
    FilaNueva,
    HorarioElegido,
    LoteNuevo,
)

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

BACKEND = Path(__file__).resolve().parents[1]
PREFIJO = "zz prueba lote campana "
REVISION_ANTERIOR = "a8c3e7f1d052"  # la cabeza antes de T-WM-F13
XLSX = b"PK\x03\x04\x00\x00" + bytes(range(256)) * 40  # con ceros y todos los bytes
CONTENIDO_DEFINICION = {
    "proteger_formulas": True,
    "columnas": [
        {
            "nombre": "número",
            "orden": 0,
            "tipo": "texto",
            "expresion": {"nodos": [{"tipo": "texto", "valor": "x"}]},
        }
    ],
}
PREVENTIVA = ("preventiva", "Preventiva")
TREINTA_Y_UNO = ("31_a_60", "31 a 60 días")


def segmento_de_campana(clave: str, etiqueta: str):
    """Un `SegmentoDeCampana`. Se importa aqui, y no arriba, para que el modulo se colecte aunque
    la entidad todavia no exista (la fase 1 corre antes de que el dev la deje en main)."""
    from app.core.entities.whatsmkt_campana import SegmentoDeCampana

    return SegmentoDeCampana(clave=clave, etiqueta=etiqueta)


def _configuracion() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _pares(campana) -> list[tuple[str, str]]:
    return [(s.clave, s.etiqueta) for s in campana.segmentos]


class Entorno:
    def __init__(self) -> None:
        self.engine = get_engine()
        self.repo = RepositorioCampanasWhatsmktPostgres(self.engine)
        self.lotes: list[int] = []
        with self.engine.begin() as cx:
            self.texto_id = cx.execute(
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
                {"t": self.texto_id, "c": '{"texto": "Hola [$MACRO1$]"}'},
            )
        definicion = RepositorioDefinicionesPostgres(self.engine).crear(
            PREFIJO + "definicion", CONTENIDO_DEFINICION, "whatsmkt"
        )
        self.definicion_id = definicion.id

    def campana(self, nombre: str, segmentos, **cambios) -> CampanaNueva:
        base = {
            "nombre": PREFIJO + nombre,
            "segmentos": segmentos,
            "definicion_id": self.definicion_id,
            "definicion_nombre": PREFIJO + "definicion",
            "definicion_version": 1,
            "texto_guardado_id": self.texto_id,
            "texto_version": 1,
            "mensaje_texto": "Hola [$MACRO1$]",
            "whatsapp_contacto": "900000123",
            "fecha_corte": date(2026, 11, 2),
            "filtros": ("dias_atraso:mayor_igual:0",),
            "orden": "-dias_atraso",
            "cantidad_pedida": 1000,
            "fecha_envio": date(2026, 11, 3),
            "horarios": (HorarioElegido("horario_1", time(8), time(14)),),
            "lo_antes_posible": False,
            "tipo_envio": TipoEnvio.SOLO_TEXTO,
            "foto_id": None,
            "adjunto_id": None,
            "etiqueta_vcard": None,
            "cantidad": 3,
            "productos": 1,
            "supervisores": ("51900000901", "51900000902"),
            "archivo_nombre": PREFIJO + nombre + ".xlsx",
            "archivo_contenido": XLSX,
            "filas": (
                FilaNueva(1, "51900000901", None, True, ("Ana", None)),
                FilaNueva(2, "51900000902", None, True, ("Ana", None)),
                FilaNueva(3, "51900000001", f"{1:018d}", False, ("Ana", None)),
            ),
            "exclusiones": (),
            "macros_renumeradas": False,
        }
        return CampanaNueva(**{**base, **cambios})

    def crear(self, *campanas: CampanaNueva, sin_campana: tuple = ()):
        lote = self.repo.crear_lote(
            LoteNuevo(
                ModoCampana.POR_SEGMENTO,
                campanas or (self.campana("uno", ()),),
                sin_campana,
            )
        )
        self.lotes.append(lote.lote_id)
        return lote

    def fila_de_la_campana(self, campana_id: int) -> tuple:
        """`segmento` y `segmento_etiqueta` tal como estan en la tabla: solo sirve con la
        migracion anterior."""
        with self.engine.connect() as cx:
            return tuple(
                cx.execute(
                    text("SELECT segmento, segmento_etiqueta FROM whatsmkt_campana WHERE id = :i"),
                    {"i": campana_id},
                ).one()
            )

    def contar(self, tabla: str, donde: str = "TRUE", **parametros) -> int:
        with self.engine.connect() as cx:
            return cx.execute(
                text(f"SELECT count(*) FROM {tabla} WHERE {donde}"), parametros
            ).scalar_one()

    def limpiar(self) -> None:
        with self.engine.begin() as cx:
            cx.execute(
                delete(WhatsmktCampana.__table__).where(WhatsmktCampana.nombre.like(PREFIJO + "%"))
            )
            cx.execute(text("DELETE FROM whatsmkt_lote WHERE id = ANY(:ids)"), {"ids": self.lotes})
            cx.execute(
                delete(TextoGuardado.__table__).where(TextoGuardado.nombre.like(PREFIJO + "%"))
            )
            cx.execute(
                delete(DefinicionCargaGuardada.__table__).where(
                    DefinicionCargaGuardada.nombre_normalizado.startswith(
                        normalizar_nombre(PREFIJO)
                    )
                )
            )


@pytest.fixture
def entorno():
    e = Entorno()
    try:
        yield e
    finally:
        command.upgrade(_configuracion(), "head")
        e.limpiar()


# --- Criterio 19: la columna y lo que se guarda ----------------------------------------------


def test_criterio_19_segmentos_reemplaza_a_las_dos_columnas_viejas_y_no_admite_nulo(
    entorno,
) -> None:
    columnas = {c["name"]: c for c in inspect(entorno.engine).get_columns("whatsmkt_campana")}

    assert "segmento" not in columnas and "segmento_etiqueta" not in columnas
    assert columnas["segmentos"]["nullable"] is False


def test_criterio_19_una_campana_unida_guarda_y_devuelve_sus_segmentos_en_orden(entorno) -> None:
    lote = entorno.crear(
        entorno.campana(
            "unida",
            (segmento_de_campana(*PREVENTIVA), segmento_de_campana(*TREINTA_Y_UNO)),
        )
    )

    [creada] = lote.campanas
    leida = entorno.repo.obtener(creada.id)
    assert _pares(creada) == [PREVENTIVA, TREINTA_Y_UNO]
    assert _pares(leida) == [PREVENTIVA, TREINTA_Y_UNO]


def test_criterio_19_la_columna_guarda_una_lista_json_y_no_un_nulo(entorno) -> None:
    lote = entorno.crear(entorno.campana("unida", (segmento_de_campana(*PREVENTIVA),)))

    with entorno.engine.connect() as cx:
        tipo = cx.execute(
            text("SELECT jsonb_typeof(segmentos) FROM whatsmkt_campana WHERE id = :i"),
            {"i": lote.campanas[0].id},
        ).scalar_one()
    assert tipo == "array"


def test_criterio_20_una_campana_global_se_guarda_con_la_lista_vacia(entorno) -> None:
    lote = entorno.crear(entorno.campana("global", ()))

    assert entorno.repo.obtener(lote.campanas[0].id).segmentos == ()


def test_criterio_15_cada_exclusion_guarda_su_segmento_y_vuelve_con_su_campana_y_fuera(
    entorno,
) -> None:
    """D10: `whatsmkt_exclusion.segmento` se guarda y se lee, en la campana y fuera del lote."""
    de_preventiva = ExclusionContacto(
        1, f"{1:018d}", CodigoWhatsmkt.SIN_TELEFONO, "Sin telefono", segmento="preventiva"
    )
    de_31 = ExclusionContacto(
        2, f"{2:018d}", CodigoWhatsmkt.SIN_TELEFONO, "Sin telefono", segmento="31_a_60"
    )
    de_9 = ExclusionContacto(
        3, f"{3:018d}", CodigoWhatsmkt.SIN_DIAS_ATRASO, "Sin dias", segmento="9_a_30"
    )
    lote = entorno.crear(
        entorno.campana(
            "exclusiones con segmento",
            (segmento_de_campana(*PREVENTIVA), segmento_de_campana(*TREINTA_Y_UNO)),
            exclusiones=(de_preventiva, de_31),
        ),
        sin_campana=(de_9,),
    )

    de_la_campana = entorno.repo.listar_exclusiones(lote.lote_id, lote.campanas[0].id, 10, 0)
    de_fuera = entorno.repo.listar_exclusiones(lote.lote_id, None, 10, 0)

    assert [(e.pagare, e.segmento) for e in de_la_campana.exclusiones] == [
        (f"{1:018d}", "preventiva"),
        (f"{2:018d}", "31_a_60"),
    ]
    assert [(e.pagare, e.segmento) for e in de_fuera.exclusiones] == [(f"{3:018d}", "9_a_30")]


def test_criterio_15_una_exclusion_de_campana_global_queda_con_segmento_nulo(entorno) -> None:
    sin_segmento = ExclusionContacto(
        1, f"{1:018d}", CodigoWhatsmkt.SIN_TELEFONO, "Sin telefono", segmento=None
    )
    lote = entorno.crear(entorno.campana("global con exclusion", (), exclusiones=(sin_segmento,)))

    [exclusion] = entorno.repo.listar_exclusiones(
        lote.lote_id, lote.campanas[0].id, 10, 0
    ).exclusiones

    assert exclusion.segmento is None


# --- Criterios 20 y 21: las campanas viejas y la migracion ------------------------------------


def test_criterio_20_una_campana_vieja_queda_con_un_solo_segmento_tal_cual(entorno) -> None:
    global_ = entorno.crear(entorno.campana("vieja global", ())).campanas[0]
    viejas = {
        clave: entorno.crear(entorno.campana(f"vieja {clave}", (segmento_de_campana(*PREVENTIVA),)))
        .campanas[0]
        .id
        for clave in ("preventivo", "tramo_2", "mayores_2")
    }
    try:
        command.downgrade(_configuracion(), REVISION_ANTERIOR)
        with entorno.engine.begin() as cx:
            for clave, campana_id in viejas.items():
                cx.execute(
                    text(
                        "UPDATE whatsmkt_campana SET segmento = :c, segmento_etiqueta = :e "
                        "WHERE id = :i"
                    ),
                    {"c": clave, "e": clave.replace("_", " ").capitalize(), "i": campana_id},
                )
        command.upgrade(_configuracion(), "head")

        for clave, campana_id in viejas.items():
            etiqueta = clave.replace("_", " ").capitalize()
            assert entorno.repo.obtener(campana_id).segmentos == (
                segmento_de_campana(clave, etiqueta),
            )
        assert entorno.repo.obtener(global_.id).segmentos == ()
    finally:
        command.upgrade(_configuracion(), "head")


def test_criterio_21_la_migracion_va_y_vuelve_y_la_unida_conserva_su_primer_segmento(
    entorno,
) -> None:
    lote = entorno.crear(
        entorno.campana(
            "ida y vuelta",
            (segmento_de_campana(*PREVENTIVA), segmento_de_campana(*TREINTA_Y_UNO)),
        )
    )
    campana_id = lote.campanas[0].id
    try:
        command.downgrade(_configuracion(), REVISION_ANTERIOR)
        assert entorno.fila_de_la_campana(campana_id) == PREVENTIVA

        command.upgrade(_configuracion(), "head")

        assert _pares(entorno.repo.obtener(campana_id)) == [PREVENTIVA]
        assert entorno.contar("whatsmkt_campana", "id = :i", i=campana_id) == 1
    finally:
        command.upgrade(_configuracion(), "head")
