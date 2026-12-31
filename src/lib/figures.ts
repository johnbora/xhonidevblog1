/**
 * Turns plain Markdown into the figures of an entry, so a note written in
 * Obsidian needs no markup of its own (src/styles/entry.css lays them out):
 *
 *   a picture alone in its paragraph     a wide figure
 *   two pictures in one paragraph        one figure split by a line to drag
 *   a line in italics right after it     its caption
 *   a table of four columns or more      a wide table
 */
export interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const isBlank = (n: HastNode) => (n.type === 'text' && !n.value?.trim()) || n.tagName === 'br';
/** MDX writes `![]()` as an element, or as an `img` component. */
const isPicture = (n: HastNode) => n.tagName === 'img';
const solid = (n: HastNode) => (n.children ?? []).filter((c) => !isBlank(c));

function pictures(node: HastNode): HastNode[] {
  if (node.tagName !== 'p') return [];
  const inner = solid(node);
  return inner.length > 0 && inner.length <= 2 && inner.every(isPicture) ? inner : [];
}

function caption(node?: HastNode): HastNode[] | undefined {
  if (node?.tagName !== 'p') return undefined;
  const inner = solid(node);
  return inner.length === 1 && inner[0].tagName === 'em' ? inner[0].children : undefined;
}

const el = (tagName: string, properties: Record<string, unknown>, children: HastNode[]): HastNode => ({
  type: 'element',
  tagName,
  properties,
  children,
});

function columns(table: HastNode): number {
  const row = (n: HastNode): HastNode | undefined => (n.tagName === 'tr' ? n : (n.children ?? []).map(row).find(Boolean));
  return (row(table)?.children ?? []).filter((c) => c.tagName === 'th' || c.tagName === 'td').length;
}

export function rehypeFigures() {
  return (tree: HastNode): void => {
    // Only the text itself: a picture in a list or a quote stays where it is.
    const from = tree.children ?? [];
    const to: HastNode[] = [];
    for (let i = 0; i < from.length; i++) {
      const node = from[i];
      if (node.tagName === 'table' && columns(node) >= 4) {
        node.properties = { ...node.properties, className: ['is-wide'] };
      }
      const pics = pictures(node);
      if (!pics.length) {
        to.push(node);
        continue;
      }
      let next = i + 1;
      while (next < from.length && isBlank(from[next])) next++;
      const words = caption(from[next]);
      if (words) i = next;
      const body = pics.length === 2 ? [el('div', { className: ['compare-stage'] }, pics)] : pics;
      to.push(el('figure', {}, words ? [...body, el('figcaption', {}, words)] : body));
    }
    tree.children = to;
  };
}
