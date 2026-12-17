"""El historial de gestiones, leido de la vista `gestion` (docs/gestiones.md, T-GES-B2).

La vista no es una tabla de `Base.metadata` (la crea la migracion): se describe aqui con `table()`.
"""

from sqlalchemy import (
    BigInteger,
    Date,
    Engine,
    Integer,
    Text,
    any_,
    bindparam,
    column,
    func,
    select,
    table,
)
from sqlalchemy.dialects.postgresql import ARRAY

from app.adapters.persistence.modelos import Carga, CargaFila
from app.core.entities.gestiones import (
    CanalGestion,
    EstadoGestion,
    FiltroGestiones,
    Gestion,
    PaginaGestiones,
)
from app.core.ports.repositorio_gestiones_port import RepositorioGestionesPort

_GESTION = table(
    "gestion",
    column("canal", Text),
    column("plataforma", Text),
    column("campana_id", BigInteger),
    column("posicion", Integer),
    column("campana", Text),
    column("pagare", Text),
    column("numero", Text),
    column("fecha", Date),
    column("estado", Text),
)
_FILA = CargaFila.__table__
_CARGA = Carga.__table__
_ORDEN = (
    _GESTION.c.fecha.desc(),
    _GESTION.c.plataforma,
    _GESTION.c.campana_id,
    _GESTION.c.posicion,
)


def _en(columna, valores):
    return columna == any_(bindparam(None, [str(v) for v in valores], ARRAY(Text)))


class RepositorioGestionesPostgres(RepositorioGestionesPort):
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def buscar(
        self, filtro: FiltroGestiones, limite: int, desplazamiento: int = 0
    ) -> PaginaGestiones:
        if filtro.pagares is not None and not filtro.pagares:
            return PaginaGestiones(0, ())
        # REPEATABLE READ: el documento, el total y la pagina ven la misma foto de los datos.
        with self._engine.connect().execution_options(isolation_level="REPEATABLE READ") as cx:
            condiciones = []
            if filtro.pagares is not None:
                condiciones.append(_en(_GESTION.c.pagare, filtro.pagares))
            if filtro.documento is not None:
                # Antes, aparte: un `IN (SELECT ...)` no baja al UNION ALL de la vista.
                pagares = cx.execute(
                    select(_FILA.c.pagare)
                    .join(_CARGA, _CARGA.c.id == _FILA.c.carga_id)
                    .where(_CARGA.c.vigente, _FILA.c.documento_numero == filtro.documento)
                    .distinct()
                ).scalars()
                pagares = list(pagares)
                if not pagares:
                    return PaginaGestiones(0, ())
                condiciones.append(_en(_GESTION.c.pagare, pagares))
            if filtro.numero is not None:
                condiciones.append(_GESTION.c.numero == filtro.numero[-9:])
            if filtro.canales:
                condiciones.append(_en(_GESTION.c.canal, filtro.canales))
            if filtro.estados:
                condiciones.append(_en(_GESTION.c.estado, filtro.estados))
            if filtro.desde is not None:
                condiciones.append(_GESTION.c.fecha >= filtro.desde)
            if filtro.hasta is not None:
                condiciones.append(_GESTION.c.fecha <= filtro.hasta)

            total = cx.execute(
                select(func.count()).select_from(_GESTION).where(*condiciones)
            ).scalar_one()
            filas = cx.execute(
                select(_GESTION)
                .where(*condiciones)
                .order_by(*_ORDEN)
                .limit(limite)
                .offset(desplazamiento)
            ).all()
        return PaginaGestiones(
            total,
            tuple(
                Gestion(
                    CanalGestion(f.canal),
                    f.plataforma,
                    f.campana_id,
                    f.posicion,
                    f.campana,
                    f.pagare,
                    f.numero,
                    f.fecha,
                    EstadoGestion(f.estado),
                )
                for f in filas
            ),
        )
