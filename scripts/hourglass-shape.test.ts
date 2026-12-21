import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RIM_R, RIM_Y, WAIST_R, wallOutline } from '../src/lib/hourglass-shape.ts';

const wall = wallOutline(60);

test('the wall runs from rim to rim and is narrowest at the waist', () => {
  const [r0, y0] = wall[0];
  const [r1, y1] = wall[wall.length - 1];
  assert.ok(Math.abs(r0 - RIM_R) < 1e-9 && Math.abs(y0 + RIM_Y) < 1e-9);
  assert.ok(Math.abs(r1 - RIM_R) < 1e-9 && Math.abs(y1 - RIM_Y) < 1e-9);
  const least = wall.reduce((a, b) => (b[0] < a[0] ? b : a));
  assert.deepEqual(least, [WAIST_R, 0]);
});

test('the bottom half is the top half turned over', () => {
  const n = wall.length;
  for (let i = 0; i < n; i++) {
    assert.ok(Math.abs(wall[i][0] - wall[n - 1 - i][0]) < 1e-12);
    assert.ok(Math.abs(wall[i][1] + wall[n - 1 - i][1]) < 1e-12);
  }
});

test('the stroke is an ogee: upright at both ends, slanted between', () => {
  const up = wall.slice((wall.length - 1) / 2);
  const slope = up.slice(1).map(([r, y], i) => (r - up[i][0]) / (y - up[i][1]));
  const steepest = Math.max(...slope);
  assert.ok(Math.abs(slope[0]) < 0.15);
  assert.ok(Math.abs(slope[slope.length - 1]) < 0.15);
  assert.ok(steepest > 0.9);
  assert.ok(up.every(([r]) => r < RIM_R * 1.02));
});
