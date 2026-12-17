/**
 * A sentence with a link inside it (T-HI-F28; docs/herramientas-interfaz.md §3.3, «El enlace `{enlace}`»).
 *
 * A text that says «… Agrégalo en {enlace}.» is split at the marker and a real `<a>` goes in its place. Everything is set as
 * text (`textContent`, text nodes), never as HTML: a translation or a label with `<b>` shows literally. `t()` leaves `{enlace}`
 * as it is when it is not given that value, so the caller passes `t(clave)` and this does the rest.
 *
 * Painting again (language change) reuses the `<a>` that is already there, so it is never duplicated and, if it had the
 * focus, keeps it.
 */
export function pintarConEnlace(elemento: HTMLElement, texto: string, enlace: { texto: string; href: string }): void {
  const [antes, ...resto] = texto.split('{enlace}');
  if (resto.length === 0) {
    elemento.textContent = texto;
    return;
  }
  // shortcut: only the first marker takes the link; a second one stays literal. No text has two, upgrade if one ever does.
  const despues = resto.join('{enlace}');
  const a = elemento.querySelector<HTMLAnchorElement>(':scope > a') ?? elemento.ownerDocument.createElement('a');
  for (const nodo of [...elemento.childNodes]) if (nodo !== a) nodo.remove();
  a.textContent = enlace.texto;
  a.setAttribute('href', enlace.href);
  if (!a.parentNode) elemento.append(a);
  if (antes) a.before(antes);
  if (despues) a.after(despues);
}
