/**
 * The WhatsApp of a campaign (`components/WhatsappCampana.astro`, docs/interfaz-comun.md 4.2.1): behaviour of the block. It knows no channel
 * and calls no API; the page hands in what it shows and is told what the campaign uses.
 *
 *     const whatsapp = montarWhatsappCampana(raiz, { propio: borrador.whatsapp, alCambiar });
 *     whatsapp.pintar({ visible: elMensajeLlevaElEnlace, compartido: contacto.whatsapp, href });
 *
 * The page paints on load, whenever something it depends on changes, and on a language change: the texts written here are not
 * `data-i18n`, so `applyTranslations()` leaves them and this paints them again. Painting what is already there touches neither
 * the focus nor what was typed, and hiding the block keeps what was typed (whether it is used is the page's call).
 */

import { whatsappAEnviar, whatsappValido } from '../lib/contacto';
import { t } from '../lib/i18n';
import { pintarConEnlace } from '../lib/texto-con-enlace';

/** What the campaign uses: `numero` is what was typed, trimmed, or `null` if it is empty or the field is closed (then the shared one is used). */
export interface WhatsappDeCampana {
  numero: string | null;
  valido: boolean;
}

export interface DatosDeWhatsapp {
  /** The block shows only when the message carries the link. */
  visible: boolean;
  /** The number every channel shares, or `null` when there is none. */
  compartido: string | null;
  /** Where «Datos de contacto» goes, with its way back. */
  href: string;
}

export interface ControlDeWhatsapp {
  pintar(datos: DatosDeWhatsapp): void;
  valor(): WhatsappDeCampana;
  /** The field when it is open, the button when it is not. */
  enfocar(): void;
}

export function montarWhatsappCampana(
  raiz: HTMLElement,
  opciones: { propio?: string | null; alCambiar: (valor: WhatsappDeCampana) => void },
): ControlDeWhatsapp {
  const q = <T extends HTMLElement>(selector: string): T => raiz.querySelector<T>(selector)!;
  const linea = q('[data-wc-linea]');
  const falta = q('[data-wc-falta]');
  const faltaTexto = q('[data-wc-falta-texto]');
  const boton = q<HTMLButtonElement>('[data-wc-alternar]');
  const campo = q('[data-wc-campo]');
  const entrada = q<HTMLInputElement>('[data-wc-numero]');
  const error = q('[data-wc-error]');

  let datos: DatosDeWhatsapp = { visible: false, compartido: null, href: '' };
  let abierto = false;
  let conError = false;

  const valor = (): WhatsappDeCampana => ({
    numero: abierto ? whatsappAEnviar(entrada.value) : null,
    valido: !abierto || whatsappValido(entrada.value),
  });

  function decirError(): void {
    conError = true;
    error.textContent = t('textoEnriquecido.codigo.telefono_invalido');
    entrada.setAttribute('aria-invalid', 'true');
  }

  function quitarError(): void {
    conError = false;
    error.textContent = '';
    entrada.removeAttribute('aria-invalid');
  }

  function repintar(): void {
    raiz.hidden = !datos.visible;
    campo.hidden = !abierto;
    boton.setAttribute('aria-expanded', String(abierto));
    boton.textContent = t(abierto ? 'canal.contacto.volver' : 'canal.contacto.otro');
    // The line and the notice are for the closed field: open, what is typed is what counts.
    linea.hidden = abierto || datos.compartido === null;
    falta.hidden = abierto || datos.compartido !== null;
    const enlace = { texto: t('canal.contacto.enlace'), href: datos.href };
    if (!linea.hidden) pintarConEnlace(linea, t('canal.contacto.usa', { numero: datos.compartido! }), enlace);
    if (!falta.hidden) pintarConEnlace(faltaTexto, t('canal.contacto.sinNumero'), enlace);
    if (conError) decirError();
  }

  let ultimo = valor();
  function avisar(): void {
    const ahora = valor();
    if (ahora.numero === ultimo.numero && ahora.valido === ultimo.valido) return;
    ultimo = ahora;
    opciones.alCambiar(ahora);
  }

  // A press on the button keeps the focus where it is: the error that leaving the field would show must not move the button from under the pointer.
  boton.addEventListener('mousedown', (evento) => evento.preventDefault());
  boton.addEventListener('click', () => {
    abierto = !abierto;
    if (!abierto) {
      entrada.value = '';
      quitarError();
    }
    repintar();
    (abierto ? entrada : boton).focus();
    avisar();
  });

  entrada.addEventListener('input', () => {
    // An error on screen follows what is typed; a new one waits for leaving the field.
    if (conError && whatsappValido(entrada.value)) quitarError();
    avisar();
  });
  entrada.addEventListener('blur', () => {
    if (abierto && !whatsappValido(entrada.value)) decirError();
  });

  if (opciones.propio) {
    abierto = true;
    entrada.value = opciones.propio;
    ultimo = valor();
    repintar();
  }

  return {
    pintar(nuevos) {
      datos = nuevos;
      repintar();
    },
    valor,
    enfocar: () => (abierto ? entrada : boton).focus(),
  };
}
