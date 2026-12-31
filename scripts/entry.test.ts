// The blog entry page: figures made from plain Markdown, and reading time.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { rehypeFigures, type HastNode } from '../src/lib/figures.ts';
import { opensWithPicture, readingMinutes } from '../src/lib/reading.ts';

const text = (value: string): HastNode => ({ type: 'text', value });
const el = (tagName: string, ...children: HastNode[]): HastNode => ({ type: 'element', tagName, properties: {}, children });
const run = (...children: HastNode[]) => {
  const tree: HastNode = { type: 'root', children };
  rehypeFigures()(tree);
  return tree.children!;
};
const names = (nodes: HastNode[] = []) => nodes.map((n) => n.tagName ?? n.type);

describe('rehypeFigures', () => {
  it('makes a figure of a picture alone, with the italic line after it as caption', () => {
    const [fig, rest] = run(el('p', el('img')), text('\n'), el('p', el('em', text('A caption'))), el('p', text('Body')));
    assert.equal(fig.tagName, 'figure');
    assert.deepEqual(names(fig.children), ['img', 'figcaption']);
    assert.equal(rest.tagName, 'p');
  });

  it('leaves a paragraph that only starts in italics alone', () => {
    const out = run(el('p', el('img')), el('p', el('em', text('Note')), text(' that this is text')));
    assert.deepEqual(names(out), ['figure', 'p']);
    assert.deepEqual(names(out[0].children), ['img']);
  });

  it('splits two pictures in one paragraph, and leaves three as they are', () => {
    const [fig] = run(el('p', el('img'), text('\n'), el('img')));
    assert.deepEqual(fig.children![0].properties, { className: ['compare-stage'] });
    assert.deepEqual(names(fig.children![0].children), ['img', 'img']);
    assert.deepEqual(names(run(el('p', el('img'), el('img'), el('img')))), ['p']);
  });

  it('leaves a picture inside a sentence alone', () => {
    assert.deepEqual(names(run(el('p', text('See '), el('img')))), ['p']);
  });

  it('widens a table from four columns up', () => {
    const table = (n: number) => el('table', el('thead', el('tr', ...Array.from({ length: n }, () => el('th')))));
    const [three, four] = run(table(3), table(4));
    assert.deepEqual(three.properties, {});
    assert.deepEqual(four.properties, { className: ['is-wide'] });
  });
});

describe('reading', () => {
  it('counts words, not pictures or comments, and never says zero', () => {
    assert.equal(readingMinutes(undefined), 1);
    assert.equal(readingMinutes('word '.repeat(690)), 3);
    assert.equal(readingMinutes(`<!-- ${'word '.repeat(690)} -->\n![${'word '.repeat(690)}](a.png)`), 1);
  });

  it('knows a text that opens with its own picture', () => {
    assert.ok(opensWithPicture('\n<!-- Generated -->\n\n![Alt](./a.png)\n\nText'));
    assert.ok(!opensWithPicture('Text ![Alt](./a.png)'));
  });
});
