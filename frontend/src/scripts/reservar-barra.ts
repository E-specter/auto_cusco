/**
 * The page keeps free, at its foot, the real height of its pinned action bar (`--barra-alto`), as the header does with
 * `--chrome-alto`: a focused control is never left under the bar. `media` is where the bar is pinned; elsewhere it reserves nothing.
 */
export function reservarBarra(barra: HTMLElement, media: string): void {
  const fija = window.matchMedia(media);
  const medir = () => {
    const alto = fija.matches ? barra.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty('--barra-alto', `${alto}px`);
  };
  new ResizeObserver(medir).observe(barra);
  fija.addEventListener('change', medir);
  medir();
}
