/**
 * The markup of an `.astro` component as plain HTML, so a DOM test mounts the real thing and not a copy that can drift: the
 * frontmatter goes away, the icons become an empty `svg`, and the `id` and the label are filled in.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CUERPO_TRAS_FRONTMATTER = 2;

// A line made only of `---` (the frontmatter fences): "---" matches, "a --- b" does not.
const CERCA = /^---\s*$/m;
// An icon of the component: `<Icon name="plus" size={16} />` matches, `<svg></svg>` does not.
const ICONO = /<Icon\b[^>]*?name="([^"]+)"[^>]*\/>/g;
// An attribute built from the id, whatever the number of times it appears: `id={`${id}-linea`}` and `{`${id}-a ${id}-b`}` match, `id="fijo"` does not.
const ATRIBUTO_CON_ID = /\{`([^`]*\$\{id\}[^`]*)`\}/g;
// The id as a whole attribute value: `id={id}` matches, `id={`${id}-x`}` does not.
const ID_SUELTO = /=\{id\}/g;
// The label key the page passes: ` data-i18n={claveEtiqueta}` matches, ` data-i18n="clave"` does not.
const CLAVE_ETIQUETA = /\sdata-i18n=\{claveEtiqueta\}/g;
// The visible label: `{etiqueta}` matches, `etiqueta` does not.
const ETIQUETA = /\{etiqueta\}/g;

export function marcadoDe(rutaDesdeTests: string, id: string): string {
  const fuente = readFileSync(fileURLToPath(new URL(rutaDesdeTests, import.meta.url)), 'utf8');
  const cuerpo = fuente.split(CERCA).slice(CUERPO_TRAS_FRONTMATTER).join('---');
  return cuerpo
    .replace(ICONO, '<svg data-icono-prueba="$1"></svg>')
    .replace(ATRIBUTO_CON_ID, (_, texto: string) => `"${texto.replaceAll('${id}', id)}"`)
    .replace(ID_SUELTO, `="${id}"`)
    .replace(CLAVE_ETIQUETA, '')
    .replace(ETIQUETA, 'Texto de prueba');
}
