import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { facing, handMatrix, nearest, places, toView } from '../src/lib/planets/turn.ts';
import { readScopes } from '../src/lib/scopes.ts';
import { COMPANY_WORLD, FIRST_PLACE, LOOKS, WORLDS } from '../src/lib/planets/worlds.ts';

const companies = readdirSync(new URL('../src/content/companies/', import.meta.url)).map((f) => f.replace(/\.mdx?$/, ''));

test('every company has a world of its own', () => {
  assert.deepEqual(Object.keys(COMPANY_WORLD).sort(), companies.sort());
  assert.equal(new Set(Object.values(COMPANY_WORLD)).size, companies.length);
});

test('every world has six-digit colours for its air and its light', () => {
  for (const w of WORLDS) for (const c of Object.values(LOOKS[w])) assert.match(c, /^#[0-9a-f]{6}$/, w);
});

test('every world says where its first record stands', () => {
  for (const w of WORLDS) assert.ok(Math.abs(Math.hypot(...FIRST_PLACE[w]) - 1) < 0.01, w);
});

test('a chosen place comes to the middle of the view', () => {
  for (const p of places(8, FIRST_PLACE.ice)) {
    const { yaw, pitch } = facing(p);
    const [x, y, z] = toView(handMatrix(yaw, pitch), p);
    assert.ok(Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6 && z > 0.99, `${p} -> ${[x, y, z]}`);
  }
});

test('places stand apart, so their names do not run into each other', () => {
  for (let n = 2; n <= 8; n++) {
    const all = places(n, FIRST_PLACE.moon);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.5, `${n} places`)));
  }
});

test('a planet turns to a place by the short way round', () => {
  assert.ok(Math.abs(nearest(0.1, 12.6) - 0.1 - Math.PI * 4) < 1e-9);
  assert.ok(Math.abs(nearest(3, -3) - (3 - Math.PI * 2)) < 1e-9);
});

test('every company record gives at least three named scopes', () => {
  for (const id of companies) {
    const body = readFileSync(new URL(`../src/content/companies/${id}.md`, import.meta.url), 'utf8');
    const scopes = readScopes(body);
    assert.ok(scopes.length >= 3, id);
    for (const s of scopes) assert.ok(!s.name.includes('*') && !s.name.endsWith(':') && s.text.length > 20, `${id}: ${s.name}`);
  }
});
