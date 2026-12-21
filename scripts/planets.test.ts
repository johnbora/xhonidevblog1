import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { COMPANY_WORLD, LOOKS, WORLDS } from '../src/lib/planets/worlds.ts';

const companies = readdirSync(new URL('../src/content/companies/', import.meta.url)).map((f) => f.replace(/\.mdx?$/, ''));

test('every company has a world of its own', () => {
  assert.deepEqual(Object.keys(COMPANY_WORLD).sort(), companies.sort());
  assert.equal(new Set(Object.values(COMPANY_WORLD)).size, companies.length);
});

test('every world has six-digit colours for its air and its light', () => {
  for (const w of WORLDS) for (const c of Object.values(LOOKS[w])) assert.match(c, /^#[0-9a-f]{6}$/, w);
});
