import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SandGlass } from '../src/lib/hourglass-sand.ts';

const NECK_Y = 0.078;
const X_SLOPE = 0.78 / 0.84;
const shape = { neckY: NECK_Y, neckR: NECK_Y * X_SLOPE, rimY: 0.84, rimR: 0.78 * 0.985 };
const opts = { cell: 0.0192, xMax: 1.15, zMax: 0.787, repose: (34 * Math.PI) / 180 };

function glass() {
  return new SandGlass(shape, opts);
}

test('a bulb on the grid holds what the cone holds', () => {
  const g = glass();
  const L = shape.rimY - shape.neckY;
  const cone = (Math.PI * L * (shape.rimR ** 2 + shape.rimR * shape.neckR + shape.neckR ** 2)) / 3;
  assert.ok(Math.abs(g.bulbVolume - cone) / cone < 0.01, `${g.bulbVolume} vs ${cone}`);
});

test('a full bulb is full', () => {
  const g = glass();
  g.fill(0, 1);
  assert.ok(Math.abs(g.held(0) - g.bulbVolume) < 1e-6);
  assert.equal(g.held(1), 0);
});

test('pouring keeps every grain and empties the upper bulb', () => {
  const g = glass();
  g.fill(0, 1);
  const total = g.mass[0];
  const step = total / 400;
  for (let i = 0; i < 600; i++) {
    g.pour(0, step);
    g.slide(4, 1);
  }
  for (let i = 0; i < 60; i++) g.slide(4, 1);
  assert.equal(g.mass[0], 0);
  assert.ok(Math.abs(g.mass[1] - total) < 1e-9);
  assert.ok(Math.abs(g.held(1) - total) / total < 0.002, `held ${g.held(1)} of ${total}`);
});

test('a full pour fills the lower bulb to the waist', () => {
  const g = glass();
  g.fill(0, 1);
  const total = g.mass[0];
  for (let i = 0; i < 800; i++) {
    g.pour(0, total / 500);
    g.slide(4, 1);
  }
  for (let i = 0; i < 80; i++) g.slide(4, 1);
  // The column under the neck is filled up to the neck.
  const top = g.surfaceAt(1, 0) ?? -1;
  assert.ok(top > -shape.neckY - 0.03, `surface at the axis ${top}`);
});

test('a heap stands at the angle of repose and no steeper', () => {
  const g = glass();
  g.fill(1, 0.0001);
  const vol = g.bulbVolume * 0.3;
  g.mass[1] = 0;
  g.depth[1].fill(0);
  g.mass[0] = vol;
  g.fill(0, 0.3);
  for (let i = 0; i < 900; i++) {
    g.pour(0, vol / 600);
    g.slide(4, 1);
  }
  for (let i = 0; i < 200; i++) g.slide(4, 1);
  const tan = Math.tan(opts.repose);
  const d = g.depth[1];
  const fl = g.floor[1];
  const ce = g.ceil[1];
  let steepest = 0;
  for (let k = 0; k < g.nz; k++) {
    for (let i = 0; i + 1 < g.nx; i++) {
      const a = k * g.nx + i;
      const b = a + 1;
      if (d[a] <= 0 || d[b] <= 0 || ce[a] <= fl[a] || ce[b] <= fl[b]) continue;
      steepest = Math.max(steepest, Math.abs(fl[a] + d[a] - fl[b] - d[b]) / g.cell);
    }
  }
  assert.ok(steepest <= tan * 1.05, `steepest ${steepest} vs ${tan}`);
  // And it is a heap, not a flat floor: the middle stands well above the edge.
  const mid = g.surfaceAt(1, 0) ?? 0;
  const edge = g.surfaceAt(1, 0.45) ?? 0;
  assert.ok(mid - edge > 0.12, `heap rise ${mid - edge}`);
});

test('turning the glass keeps the sand in each bulb', () => {
  const g = glass();
  g.fill(0, 0.6);
  const m0 = g.mass[0];
  for (let i = 1; i <= 90; i++) {
    g.turnTo((Math.PI * i) / 90);
    g.slide(4, 1);
  }
  assert.ok(Math.abs(g.held(0) - m0) / m0 < 0.003, `held ${g.held(0)} of ${m0}`);
  assert.equal(g.held(1), 0);
  // Upside down, bulb 0 is the lower one and its sand has run to its rim end.
  assert.equal(g.upperBulb(), 1);
  for (let i = 0; i < 120; i++) g.slide(6, 1);
  let m = 0;
  let my = 0;
  for (let c = 0; c < g.depth[0].length; c++) {
    const d = g.depth[0][c];
    if (d > 0) {
      m += d;
      my += d * (g.floor[0][c] + d / 2);
    }
  }
  assert.ok(my / m < -0.5, `centre of the sand at ${my / m}`);
});

test('sand only runs while it covers the neck', () => {
  const g = glass();
  g.fill(0, 0.5);
  assert.equal(g.neckCovered(0), true);
  g.turnTo(Math.PI);
  for (let i = 0; i < 40; i++) g.slide(4, 1);
  // Bulb 0 is now below, its neck at its top: nothing covers it.
  assert.equal(g.neckCovered(0), false);
});
