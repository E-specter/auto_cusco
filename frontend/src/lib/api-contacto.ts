/**
 * The contact details shared by every channel (`/contacto`, D-2): one WhatsApp for all of them.
 * Shapes come from the generated contract; the transport is the shared `request` of `api.ts`.
 */

import { conJson, request } from './api';
import type { components } from './contrato-api';

type Esquemas = components['schemas'];

export type Contacto = Esquemas['ContactoRespuesta'];
export type ContactoEntrada = Esquemas['ContactoEntrada'];

export function obtenerContacto(): Promise<Contacto> {
  return request<Contacto>('/contacto');
}

export function guardarContacto(entrada: ContactoEntrada): Promise<Contacto> {
  return request<Contacto>('/contacto', conJson('PUT', entrada));
}
