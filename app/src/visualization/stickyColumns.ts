/**
 * Keeps the visualisation column of every `.split` layout in view while the explanation beside it
 * scrolls (CSS `position: sticky`, see `.split > :first-child` in global.css).
 *
 * A column shorter than the window sticks 16 px below the top. A taller one would have its bottom
 * (legend, readout) out of reach, so its `top` is set negative: it scrolls with the page until its
 * bottom is in view, then sticks there. This sets that offset from each column's height, kept up
 * to date as columns appear, resize (e.g. a <details> opens) or the window changes size.
 */

const MARGIN = 16;

export function installStickyColumns(root: HTMLElement = document.body): () => void {
  const watched = new Set<HTMLElement>();
  const update = (el: HTMLElement) => {
    const top = Math.min(MARGIN, window.innerHeight - el.offsetHeight - MARGIN);
    el.style.setProperty("--sticky-top", `${top}px`);
  };
  const resize = new ResizeObserver((entries) => entries.forEach((e) => update(e.target as HTMLElement)));
  const scan = () => {
    root.querySelectorAll<HTMLElement>(".split > :first-child").forEach((el) => {
      if (watched.has(el)) return;
      watched.add(el);
      resize.observe(el);
      update(el);
    });
    for (const el of watched) {
      if (!el.isConnected) {
        resize.unobserve(el);
        watched.delete(el);
      }
    }
  };
  const mutations = new MutationObserver(scan);
  mutations.observe(root, { childList: true, subtree: true });
  const onWindow = () => watched.forEach(update);
  window.addEventListener("resize", onWindow);
  scan();
  return () => {
    mutations.disconnect();
    resize.disconnect();
    window.removeEventListener("resize", onWindow);
  };
}
