"""Puerto de persistencia del modulo WhatsMKT: configuracion, segmentos y biblioteca de adjuntos."""

from typing import Protocol

from app.core.entities.whatsmkt import (
    AdjuntoWhatsmkt,
    ConfiguracionWhatsmkt,
    MensajeDeSegmento,
    TipoAdjunto,
)


class RepositorioWhatsmktPort(Protocol):
    def obtener_configuracion(self) -> ConfiguracionWhatsmkt: ...

    def guardar_configuracion(
        self, configuracion: ConfiguracionWhatsmkt
    ) -> ConfiguracionWhatsmkt: ...

    def listar_segmentos(self) -> list[MensajeDeSegmento]:
        """El mensaje de cada rango. Los rangos y sus etiquetas no se guardan: salen de Cartera
        (`segmentos.segmentos_con_mensaje` los junta)."""
        ...

    def reemplazar_segmentos(self, mensajes: list[MensajeDeSegmento]) -> list[MensajeDeSegmento]:
        """Guarda el mensaje de cada rango en una sola transaccion: si algo falla, queda como
        estaba."""
        ...

    def guardar_adjunto(self, tipo: TipoAdjunto, nombre: str, contenido: bytes) -> AdjuntoWhatsmkt:
        """Guarda el archivo; si su huella (SHA-256) ya existe devuelve el existente, archivado o
        no, sin tocarlo. La huella la calcula el repositorio."""
        ...

    def buscar_adjunto_por_huella(self, huella: str) -> AdjuntoWhatsmkt | None:
        """El adjunto con esa huella SHA-256 (archivado o no), sin contenido."""
        ...

    def listar_adjuntos(self, archivados: bool = False) -> list[AdjuntoWhatsmkt]:
        """Los activos o los archivados, sin contenido, del mas reciente al mas antiguo."""
        ...

    def obtener_adjunto(self, adjunto_id: int) -> AdjuntoWhatsmkt | None: ...

    def leer_contenido_adjunto(self, adjunto_id: int) -> bytes | None: ...

    def archivar_adjunto(self, adjunto_id: int) -> AdjuntoWhatsmkt | None:
        """Repetirlo conserva la primera fecha. None si no existe."""
        ...

    def desarchivar_adjunto(self, adjunto_id: int) -> AdjuntoWhatsmkt | None: ...
