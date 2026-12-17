"""El WhatsApp de contacto compartido, sobre PostgreSQL: una sola fila (`id = 1`)."""

from sqlalchemy import Engine, select
from sqlalchemy.dialects.postgresql import insert

from app.adapters.persistence.modelos import Contacto
from app.core.ports.repositorio_contacto_port import RepositorioContactoPort

_CONTACTO = Contacto.__table__
_FILA = 1


class RepositorioContactoPostgres(RepositorioContactoPort):
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def obtener_whatsapp(self) -> str | None:
        consulta = select(_CONTACTO.c.whatsapp_contacto).where(_CONTACTO.c.id == _FILA)
        with self._engine.connect() as cx:
            return cx.execute(consulta).scalar_one_or_none()

    def guardar_whatsapp(self, numero: str | None) -> None:
        consulta = insert(_CONTACTO).values(id=_FILA, whatsapp_contacto=numero)
        consulta = consulta.on_conflict_do_update(
            index_elements=[_CONTACTO.c.id], set_={"whatsapp_contacto": numero}
        )
        with self._engine.begin() as cx:
            cx.execute(consulta)
