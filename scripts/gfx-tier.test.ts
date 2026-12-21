import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameGovernor, guessTier, lowerTier, settingsFor } from '../src/lib/gfx-tier.ts';

test('software drawing and old Intel chips start low', () => {
  assert.equal(guessTier('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'), 'min');
  assert.equal(guessTier('ANGLE (Intel, Intel(R) HD Graphics 520 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'low');
  assert.equal(guessTier('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'low');
  assert.equal(guessTier('none'), 'low');
});

test('tiers step down in order and stop at the bottom', () => {
  assert.equal(lowerTier('high'), 'mid');
  assert.equal(lowerTier('mid'), 'low');
  assert.equal(lowerTier('low'), 'min');
  assert.equal(lowerTier('min'), null);
  assert.ok(settingsFor('low').maxMegapixels < settingsFor('high').maxMegapixels);
});

function feed(g: FrameGovernor, frames: number[], work = 2) {
  let now = 1000;
  let verdict = false;
  for (const f of frames) {
    now += f;
    verdict = g.push(now, f, work) || verdict;
  }
  return verdict;
}

test('uneven frames step down, an even 30 a second does not', () => {
  const uneven = Array.from({ length: 90 }, (_, i) => (i % 2 ? 16.7 : 50));
  const g1 = new FrameGovernor();
  g1.reset(0);
  assert.equal(feed(g1, uneven), true);

  const even30 = Array.from({ length: 90 }, () => 33.3);
  const g2 = new FrameGovernor();
  g2.reset(0);
  assert.equal(feed(g2, even30), false);

  const smooth = Array.from({ length: 90 }, () => 16.7);
  const g3 = new FrameGovernor();
  g3.reset(0);
  assert.equal(feed(g3, smooth), false);
});

test('heavy main-thread work steps down even at a steady rate', () => {
  const g = new FrameGovernor();
  g.reset(0);
  assert.equal(feed(g, Array.from({ length: 90 }, () => 16.7), 11), true);
});

test('a very slow scene is judged after two seconds, not ninety frames', () => {
  const g = new FrameGovernor();
  g.reset(0);
  assert.equal(feed(g, Array.from({ length: 14 }, () => 200)), true);
});
