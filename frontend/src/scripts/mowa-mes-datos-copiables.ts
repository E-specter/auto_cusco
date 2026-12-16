/**
 * The form data of MES as a list: name, value in mono and a button that copies exactly what is read.
 * Shared by «Para subir a MES» (campaña) and «Datos del formulario de MES» (seguimiento).
 */
import { copiarTexto } from '../lib/portapapeles';
import { t } from '../lib/i18n';
import type { DatoParaMes } from '../lib/mowa-mes-campana';

export function pintarDatosCopiables(
  lista: HTMLElement,
  datos: DatoParaMes[],
  anunciar: (texto: string) => void,
  icono: (nombre: 'copiar' | 'copiado') => Node,
): void {
  lista.replaceChildren();
  datos.forEach((dato) => {
    const fila = document.createElement('div');
    fila.className = 'mm-subir__dato';
    const nombre = document.createElement('dt');
    nombre.textContent = dato.etiqueta;
    const valor = document.createElement('dd');
    const copiar = document.createElement('dd');
    copiar.className = 'mm-subir__copiar';
    const texto = document.createElement('span');
    texto.className = 'mono mm-subir__valor';
    texto.textContent = dato.valor;
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'btn btn--sm btn--icon';
    boton.setAttribute('aria-label', t('mowaMes.accion.copiar', { dato: dato.etiqueta }));
    boton.title = t('mowaMes.accion.copiar', { dato: dato.etiqueta });
    boton.append(icono('copiar'));
    let devolver: number | undefined;
    boton.addEventListener('click', async () => {
      const resultado = await copiarTexto(dato.valor);
      if (resultado === 'fallo') {
        // Left selected so Ctrl+C is one key away.
        window.getSelection()?.selectAllChildren(texto);
        anunciar(t('mowaMes.campana.subir.copiarFallo', { dato: dato.etiqueta }));
        return;
      }
      anunciar(t('mowaMes.estado.copiado', { dato: dato.etiqueta }));
      // The icon says «copied» for 2 s, then goes back.
      boton.replaceChildren(icono('copiado'));
      window.clearTimeout(devolver);
      devolver = window.setTimeout(() => boton.replaceChildren(icono('copiar')), 2000);
    });
    valor.append(texto);
    copiar.append(boton);
    fila.append(nombre, valor, copiar);
    lista.append(fila);
  });
}
