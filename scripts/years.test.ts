import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { noteYear } from '../src/lib/year-seen.ts';

function box(kept?: string) {
  const m = new Map<string, string>(kept === undefined ? [] : [['xb-year', kept]]);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('noteYear', () => {
  it('says nothing on a first visit, and remembers it', () => {
    const b = box();
    assert.equal(noteYear(b, 2026), null);
    assert.equal(b.getItem('xb-year'), '2026');
  });
  it('names the earlier year once', () => {
    const b = box('2026');
    assert.equal(noteYear(b, 2028), 2026);
    assert.equal(noteYear(b, 2028), null);
  });
  it('ignores a later year and a damaged value', () => {
    assert.equal(noteYear(box('2027'), 2026), null);
    assert.equal(noteYear(box('x'), 2027), null);
  });
  it('is silent when storage is refused', () => {
    const refuse = () => { throw new Error('denied'); };
    assert.equal(noteYear({ getItem: refuse, setItem: refuse }, 2027), null);
  });
});
