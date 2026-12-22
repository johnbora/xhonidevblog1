/**
 * The sliding underline for a row of words (.g-tabs in controls.css).
 *
 * One line is shared by the row. It is moved with a transform only, so the
 * browser does not lay the page out again while it slides. The line is 100 px
 * wide and scaled to the width of the word it sits under.
 */
export function slideTabs(row: HTMLElement): () => void {
  const line = document.createElement('span');
  line.className = 'g-tabs-line';
  line.setAttribute('aria-hidden', 'true');
  row.append(line);

  const place = () => {
    const on = row.querySelector<HTMLElement>('.g-tab.is-active:not([hidden])');
    // A row inside a closed section has no size yet.
    if (!on || on.offsetWidth === 0) return;
    const first = !line.classList.contains('is-placed');
    if (first) line.style.transition = 'none';
    line.style.setProperty('--lx', `${on.offsetLeft}px`);
    line.style.setProperty('--ly', `${on.offsetTop + on.offsetHeight - 2}px`);
    line.style.setProperty('--lw', String(on.offsetWidth / 100));
    line.classList.add('is-placed');
    // On a phone the row scrolls: bring the word into the middle.
    if (row.scrollWidth > row.clientWidth) {
      const still = first || matchMedia('(prefers-reduced-motion: reduce)').matches;
      row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' });
    }
    if (first) {
      void line.offsetWidth;
      line.style.transition = '';
    }
  };

  // Fires when a section opens, when the window changes and when fonts land.
  new ResizeObserver(place).observe(row);
  place();
  return place;
}
