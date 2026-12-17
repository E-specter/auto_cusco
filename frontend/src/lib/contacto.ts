/**
 * The contact WhatsApp rules, shared by Datos de contacto and by the block of a campaign (W-1): the number every channel's `[whatsapp]`
 * turns into a link with. It depends on nothing, so a block that is not tied to any channel can import it.
 */

/** 9 digits that start with 9 (the same field as MOWA MES, RF-MM-16). */
const WHATSAPP = /^9\d{8}$/;

/** The field holds a valid value if it is empty (the number is optional) or a 9-digit number that starts with 9. */
export const whatsappValido = (texto: string): boolean => texto.trim() === '' || WHATSAPP.test(texto.trim());

/** What to send for what was typed: the number, or `null` to clear it when the field is empty. */
export const whatsappAEnviar = (texto: string): string | null => (texto.trim() === '' ? null : texto.trim());
