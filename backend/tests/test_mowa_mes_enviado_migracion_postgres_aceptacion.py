"""Criterios 11 y 12 de T-GES-B1 contra PostgreSQL real: ida y vuelta de la columna `enviado`.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base migrada. Baja con el nombre de la revision anterior
(no con `-1`: la base puede tener migraciones posteriores) y sube con el nombre de la revision de
`enviado`, no a head, comprobando la version tras subir. El `finally` deja la base en head pase lo
que pase. Las lecturas hechas con la base bajada o a media cadena son SQL de texto: un modelo de hoy
puede tener columnas que esa revision aun no tiene. Usa la cadena de
`test_mowa_mes_campanas_postgres.py`, con sus datos sinteticos.

Los casos con filas repetidas fijan a mano el valor esperado y lo comparan dos veces: al importar
y despues de bajar y subir la migracion. Las filas se comparan por posicion, no por numero, porque
las identicas repiten numero. La posicion empieza en 1; los indices de las listas, en 0.
"""

import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text

from app.adapters.persistence.repositorio_campanas_mowa_mes_postgres import (
    RepositorioCampanasMowaMesPostgres,
)
from tests import test_mowa_mes_campanas_postgres as base
from tests.test_mowa_mes_campanas_postgres import (
    MES_IDS,
    _crear_campana,
    _filas_de_la_campana,
    _importar,
    _reporte,
)

# El fixture de la base (sabana, supervisores y limpieza) se toma de la prueba de campanas.
cliente = base.cliente

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

# Un solo sitio: la revision anterior a la de `enviado` (la de la columna que no existe antes).
REVISION_ANTERIOR = "c5a9d2e7f418"
# La revision de `enviado` se ubica por este sufijo de archivo, no por su id (`_revision_nueva`).
SUFIJO_ARCHIVO = "_enviado_por_fila_cargada_de_mowa_mes.py"
TABLA_CAMPANA = "mowa_mes_campana"
TABLA_FILAS = "mowa_mes_fila_cargada"
TABLA_REPORTE = "mowa_mes_reporte"
TABLA_REPORTE_FILA = "mowa_mes_reporte_fila"


def _alembic() -> Config:
    backend = Path(__file__).resolve().parents[1]
    configuracion = Config(str(backend / "alembic.ini"))
    configuracion.set_main_option("script_location", str(backend / "migrations"))
    return configuracion


def _revision_nueva() -> str:
    """La unica revision que cuelga de `c5a9d2e7f418`; no se supone su id."""
    directorio = ScriptDirectory.from_config(_alembic())
    hijas = [r for r in directorio.walk_revisions() if r.down_revision == REVISION_ANTERIOR]
    assert len(hijas) == 1, f"debe colgar de {REVISION_ANTERIOR} una revision, hay {len(hijas)}"
    (revision,) = hijas
    assert Path(revision.path).name.endswith(SUFIJO_ARCHIVO)
    return revision.revision


def _version(engine) -> str:
    with engine.connect() as cx:
        return cx.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def _subir_a_enviado(cfg: Config, engine) -> None:
    """Sube a la revision de `enviado`, no a head, y comprueba que quedo ahi."""
    command.upgrade(cfg, _revision_nueva())
    assert _version(engine) == _revision_nueva()


def _columnas_de_filas(engine) -> list[str]:
    return [c["name"] for c in inspect(engine).get_columns(TABLA_FILAS)]


def _marcas(engine, campana_id: int) -> list[tuple[str, str, bool | None]]:
    if "enviado" not in _columnas_de_filas(engine):
        raise AssertionError("la columna enviado no existe")
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                f"SELECT numero, dni, enviado FROM {TABLA_FILAS} "
                "WHERE campana_id = :campana ORDER BY posicion"
            ),
            {"campana": campana_id},
        ).all()
    return [tuple(fila) for fila in filas]


def _enviados(engine, campana_id: int) -> list[bool | None]:
    """Un valor por fila cargada, en su posicion."""
    return [enviado for _, _, enviado in _marcas(engine, campana_id)]


def _filas_sin_enviado(engine, campana_id: int) -> list[tuple]:
    """Las columnas de las filas cargadas salvo la nueva: lo que la migracion no debe tocar."""
    columnas = [c for c in _columnas_de_filas(engine) if c != "enviado"]
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                f"SELECT {', '.join(columnas)} FROM {TABLA_FILAS} "
                "WHERE campana_id = :campana ORDER BY posicion"
            ),
            {"campana": campana_id},
        ).all()
    return [tuple(fila) for fila in filas]


def _fila_de_campana(engine, campana_id: int) -> dict:
    """La fila de la campana por SQL de texto: sirve con la base bajada o a media cadena."""
    with engine.connect() as cx:
        fila = cx.execute(
            text(f"SELECT * FROM {TABLA_CAMPANA} WHERE id = :campana"), {"campana": campana_id}
        ).one()
    return dict(fila._mapping)


def _filas_del_reporte(engine, campana_id: int) -> list[tuple]:
    """Las filas del reporte en el orden del repositorio, por SQL de texto."""
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                f"SELECT r.mes_id, f.* FROM {TABLA_REPORTE_FILA} f "
                f"JOIN {TABLA_REPORTE} r ON r.id = f.reporte_id "
                "WHERE r.campana_id = :campana ORDER BY r.mes_id, f.fila"
            ),
            {"campana": campana_id},
        ).all()
    return [tuple(fila) for fila in filas]


def _posicion(indice: int) -> int:
    """La posicion de la fila de indice `indice` (de cero) de la carga: la posicion empieza en 1."""
    return indice + 1


def _esperado(largo: int, enviadas: set[int]) -> list[bool]:
    """Un valor por fila de la carga, en su orden: verdadero en los indices de `enviadas`."""
    return [indice in enviadas for indice in range(largo)]


def _fila_cargada(engine, campana_id: int, indice: int) -> tuple[str, str, str]:
    with engine.connect() as cx:
        fila = cx.execute(
            text(
                f"SELECT numero, mensaje, dni FROM {TABLA_FILAS} "
                "WHERE campana_id = :campana AND posicion = :posicion"
            ),
            {"campana": campana_id, "posicion": _posicion(indice)},
        ).one()
    return tuple(fila)


def _igualar(engine, campana_id: int, indice: int, numero: str, mensaje: str, dni: str) -> None:
    """Un UPDATE de prueba: la fila pasa a tener el mismo numero, mensaje y DNI que otra."""
    with engine.begin() as cx:
        cx.execute(
            text(
                f"UPDATE {TABLA_FILAS} SET numero = :numero, mensaje = :mensaje, dni = :dni "
                "WHERE campana_id = :campana AND posicion = :posicion"
            ),
            {
                "numero": numero,
                "mensaje": mensaje,
                "dni": dni,
                "campana": campana_id,
                "posicion": _posicion(indice),
            },
        )


def _reescribir(engine, campana_id: int, indice: int) -> None:
    """Un UPDATE sin cambio de valor: PostgreSQL escribe otra version de la fila al final."""
    with engine.begin() as cx:
        cx.execute(
            text(
                f"UPDATE {TABLA_FILAS} SET mensaje = mensaje "
                "WHERE campana_id = :campana AND posicion = :posicion"
            ),
            {"campana": campana_id, "posicion": _posicion(indice)},
        )


# --- Criterios 11 y 12: bajar quita la columna y subir deja cada fila como la importacion ---


def test_bajar_quita_la_columna_y_subir_deja_cada_fila_como_la_importacion(cliente):
    client, engine = cliente
    cfg = _alembic()
    activa = _crear_campana(client)
    descartada = _crear_campana(client)
    sin_reporte = _crear_campana(client)
    todas_fallidas = _crear_campana(client)
    filas = _filas_de_la_campana(client, activa)
    _importar(
        client,
        activa["id"],
        _reporte(
            [(MES_IDS[0], f) for f in filas[::2]],
            estado_de=lambda i: "enviado" if i % 3 else "fallido",
        ),
    )
    _importar(client, descartada["id"], _reporte([(MES_IDS[1], f) for f in filas[1::2]]))
    # Cero enviados: todas las filas de la carga en fallido, ninguna en nulo.
    _importar(
        client,
        todas_fallidas["id"],
        _reporte([(MES_IDS[2], f) for f in filas], estado_de=lambda _: "fallido"),
    )
    RepositorioCampanasMowaMesPostgres(engine).descartar(descartada["id"])
    campanas = (activa["id"], descartada["id"], sin_reporte["id"], todas_fallidas["id"])
    antes = {c: _marcas(engine, c) for c in campanas}
    assert any(enviado is True for _, _, enviado in antes[activa["id"]])
    assert any(enviado is False for _, _, enviado in antes[descartada["id"]])
    assert {enviado for _, _, enviado in antes[todas_fallidas["id"]]} == {False}

    try:
        command.downgrade(cfg, REVISION_ANTERIOR)
        assert "enviado" not in _columnas_de_filas(engine)
        assert _version(engine) == REVISION_ANTERIOR

        _subir_a_enviado(cfg, engine)

        assert {c: _marcas(engine, c) for c in campanas} == antes
        assert {enviado for _, _, enviado in _marcas(engine, todas_fallidas["id"])} == {False}
        assert all(enviado is None for _, _, enviado in antes[sin_reporte["id"]])
    finally:
        command.upgrade(cfg, "head")


def test_la_subida_llena_las_filas_y_no_cambia_el_total_ni_las_demas_columnas(cliente):
    client, engine = cliente
    cfg = _alembic()
    # su total se pone en NULL tras la baja (campana anterior a B8)
    antes_de_b8 = _crear_campana(client)
    normal = _crear_campana(client)
    filas = _filas_de_la_campana(client, antes_de_b8)
    _importar(
        client,
        antes_de_b8["id"],
        _reporte(
            [(MES_IDS[0], f) for f in filas[:7]],
            estado_de=lambda i: "enviado" if i < 3 else "fallido",
        ),
    )
    _importar(
        client,
        normal["id"],
        _reporte(
            [(MES_IDS[1], f) for f in filas], estado_de=lambda i: "enviado" if i % 2 else "fallido"
        ),
    )
    marcas = {c["id"]: _marcas(engine, c["id"]) for c in (antes_de_b8, normal)}
    total_normal = _fila_de_campana(engine, normal["id"])["enviados_conciliados"]
    assert total_normal is not None
    reportes = {c["id"]: _filas_del_reporte(engine, c["id"]) for c in (antes_de_b8, normal)}

    try:
        command.downgrade(cfg, REVISION_ANTERIOR)
        with engine.begin() as cx:
            cx.execute(
                text(f"UPDATE {TABLA_CAMPANA} SET enviados_conciliados = NULL WHERE id = :campana"),
                {"campana": antes_de_b8["id"]},
            )
        campanas_antes = {c: _fila_de_campana(engine, c) for c in marcas}
        filas_antes = {c: _filas_sin_enviado(engine, c) for c in marcas}

        _subir_a_enviado(cfg, engine)

        assert {c: _marcas(engine, c) for c in marcas} == marcas
        assert _fila_de_campana(engine, antes_de_b8["id"])["enviados_conciliados"] is None
        assert _fila_de_campana(engine, normal["id"])["enviados_conciliados"] == total_normal
        assert {c: _fila_de_campana(engine, c) for c in marcas} == campanas_antes
        assert {c: _filas_sin_enviado(engine, c) for c in marcas} == filas_antes
        assert {c: _filas_del_reporte(engine, c) for c in marcas} == reportes
    finally:
        command.upgrade(cfg, "head")


# --- Filas repetidas: el valor esperado se escribe a mano, antes y despues de bajar y subir ---


@pytest.mark.parametrize(
    ("estado_menor", "estado_mayor", "esperado"),
    [("fallido", "enviado", False), ("enviado", "fallido", True)],
    ids=["gana_el_menor_fallido", "gana_el_menor_enviado"],
)
def test_una_fila_en_dos_ids_la_decide_el_id_menor_al_importar_y_al_subir(
    cliente, estado_menor, estado_mayor, esperado
):
    client, engine = cliente
    cfg = _alembic()
    campana = _crear_campana(client)
    filas = _filas_de_la_campana(client, campana)
    indice = 5  # el primer producto: la supervision va al inicio
    fila = filas[indice]

    # El id mayor se importa primero: ni la conciliacion ni la migracion pueden decidir por el
    # orden de importacion. Decide el id menor, y el valor esperado es el de su estado.
    mayor = _importar(
        client, campana["id"], _reporte([(MES_IDS[1], fila)], estado_de=lambda _: estado_mayor)
    )
    menor = _importar(
        client, campana["id"], _reporte([(MES_IDS[0], fila)], estado_de=lambda _: estado_menor)
    )
    assert (mayor.status_code, menor.status_code) == (201, 201), (mayor.text, menor.text)
    esperado_por_fila = _esperado(len(filas), {indice} if esperado else set())
    assert _enviados(engine, campana["id"]) == esperado_por_fila

    try:
        command.downgrade(cfg, REVISION_ANTERIOR)
        _subir_a_enviado(cfg, engine)

        assert _enviados(engine, campana["id"]) == esperado_por_fila
    finally:
        command.upgrade(cfg, "head")


def test_dos_filas_identicas_con_un_envio_marcan_solo_la_de_menor_posicion_al_importar_y_al_subir(
    cliente,
):
    client, engine = cliente
    cfg = _alembic()
    campana = _crear_campana(client)
    filas = _filas_de_la_campana(client, campana)
    primera, gemela = 5, 7  # indices: la primera de la carga y una identica mas adelante
    numero, mensaje, dni = _fila_cargada(engine, campana["id"], primera)
    _igualar(engine, campana["id"], gemela, numero, mensaje, dni)
    # La primera se reescribe despues de la gemela, para que el almacenamiento no siga el orden de
    # la posicion. La prueba no depende de ese orden: el valor esperado va por posicion.
    _reescribir(engine, campana["id"], primera)

    importado = _importar(client, campana["id"], _reporte([(MES_IDS[0], (numero, mensaje, dni))]))
    assert importado.status_code == 201, importado.text
    esperado = _esperado(len(filas), {primera})
    assert _enviados(engine, campana["id"]) == esperado

    try:
        command.downgrade(cfg, REVISION_ANTERIOR)
        _subir_a_enviado(cfg, engine)

        assert _enviados(engine, campana["id"]) == esperado
    finally:
        command.upgrade(cfg, "head")
