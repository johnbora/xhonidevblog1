import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { antlers, highlands, obelisks, pine, towerHouse } from '../../src/years/2026/planets/standing.ts';
import { cameraAt, facing, handMatrix, nearest, places, project, toView, flight, flightCurves } from '../../src/years/2026/planets/turn.ts';
import { CORNER, firelight, groundHeight, groundMesh, pines, refugeMesh } from '../../src/years/2026/planets/refuge.ts';
import { LAYERS, strataPixels } from '../../src/years/2026/planets/strata.ts';
import { blossomMesh, flagsMesh, housesMesh, tartansMesh, woodMesh } from '../../src/years/2026/planets/dressing.ts';
import { CORNER as MESH_CORNER } from '../../src/years/2026/planets/mesh.ts';
import { fireworks, flames, petals, signals, SPARK } from '../../src/years/2026/planets/sparks.ts';
import { TRAINS } from '../../src/years/2026/planets/trains.ts';
import { adventSunday, HOLIDAYS, holidaysOn, showsOn, today, turnOfYear } from '../../src/years/2026/seasons.ts';
import { SEA_ROUND, SWELL } from '../../src/years/2026/planets/shaders.ts';
import { chart, onPlanet } from './chart.ts';
import { readScopes } from '../../src/lib/scopes.ts';
import { COMPANY_WORLD, FIRST_PLACE, RECORDS, LOOKS, WORLDS } from '../../src/years/2026/planets/worlds.ts';

const companies = readdirSync(new URL('../../src/content/companies/', import.meta.url)).map((f) => f.replace(/\.mdx?$/, ''));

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
    const all = places(n, FIRST_PLACE.capital);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.5, `${n} places`)));
  }
});

test('a planet turns to a place by the short way round', () => {
  assert.ok(Math.abs(nearest(0.1, 12.6) - 0.1 - Math.PI * 4) < 1e-9);
  assert.ok(Math.abs(nearest(3, -3) - (3 - Math.PI * 2)) < 1e-9);
});

test('every company record gives at least three named scopes', () => {
  for (const id of companies) {
    const body = readFileSync(new URL(`../../src/content/companies/${id}.md`, import.meta.url), 'utf8');
    const scopes = readScopes(body);
    assert.ok(scopes.length >= 3, id);
    for (const s of scopes) assert.ok(!s.name.includes('*') && !s.name.endsWith(':') && s.text.length > 20, `${id}: ${s.name}`);
  }
});

test('the planet has its set size at low orbit and grows as the eye comes closer', () => {
  /** The circle the eye sees: the ground where the line of sight just touches it. */
  const radius = (near: number) => {
    const cam = cameraAt(near, 1.16, -0.4, -0.3);
    const z = 1 / cam.eye;
    return project(cam, [Math.sqrt(1 - z * z), 0, z]).x - cam.x;
  };
  assert.ok(Math.abs(radius(1) - 1.16) < 1e-9);
  assert.ok(radius(0.18) < radius(1) * 0.3 && radius(1.9) > radius(1) * 1.4);
});

test('a place behind the edge is not in sight', () => {
  const cam = cameraAt(1, 1, 0, 0);
  assert.ok(project(cam, [0, 0, 1]).over > 0);
  assert.ok(project(cam, [1, 0, 0]).over < 0, 'from close by, the edge is nearer than the middle of the side');
});

test('every company world has its map, its still pictures and its share card', () => {
  for (const w of Object.values(COMPANY_WORLD)) {
    for (const f of [`${w}-512.webp`, `${w}.webp`, `${w}-orbit.webp`, `${w}-card.jpg`]) {
      assert.ok(existsSync(new URL(`../../public/planets/${f}`, import.meta.url)), f);
    }
  }
});

test('the still picture and the live planet fly in on one path', () => {
  const { from, size, place } = flightCurves();
  const at = (curve: string, i: number) => Number(curve.slice(7, -1).split(', ')[i]);
  for (const i of [0, 4, 13, 27, 40]) {
    const { near, there } = flight(i / 40);
    const { eye, focal } = cameraAt(near, 1, 0, 0);
    assert.ok(Math.abs(from + (1 - from) * at(size, i) - focal / Math.sqrt(eye * eye - 1)) < 1e-3);
    assert.ok(Math.abs(at(place, i) - there) < 1e-3);
  }
  assert.equal(at(size, 40), 1);
});

test('the worlds made for a number of records have that many', () => {
  // The marks: one for each scope, system and tool (PlanetView.astro).
  const count = (id: string) => {
    const text = readFileSync(new URL(`../../src/content/companies/${id}.md`, import.meta.url), 'utf8');
    const list = (name: string) => (text.match(new RegExp(`^${name}:\\s*\\[([^\\]]*)\\]`, 'm'))?.[1] ?? '').split(',').filter((v) => v.trim()).length;
    return readScopes(text).length + list('systems') + list('specimens');
  };
  assert.equal(count('mcleans-hearth'), RECORDS.ice);
  assert.equal(count('silver-properties-group'), RECORDS.capital);
  assert.equal(count('antlerthorne'), RECORDS.highlands);
  assert.equal(count('altus-mare'), RECORDS.mare);
});

test('obelisks stand upright on the planet, apart from each other, some unfinished', () => {
  const all = obelisks();
  assert.ok(all.length > 150 && all.some((o) => o.built < 1));
  for (const o of all) assert.ok(Math.abs(Math.hypot(...o.place) - 1) < 1e-6 && o.height <= 0.3);
  all.forEach((a, i) => {
    for (const b of all.slice(i + 1)) assert.ok(Math.hypot(...a.place.map((v, k) => v - b.place[k]!)) > 0.05);
  });
});

test('the highlands have a house at each record, and nothing stands inside a house', () => {
  const { houses, antlers: horns, pines } = highlands();
  assert.deepEqual(houses.slice(0, 3).map((h) => h.place), places(RECORDS.highlands, FIRST_PLACE.highlands));
  assert.ok(horns.length > 15 && pines.length > 300);
  for (const h of houses) for (const o of [...horns, ...pines]) assert.ok(Math.hypot(...h.place.map((v, k) => v - o.place[k]!)) > h.height * 0.5);
  for (const mesh of [towerHouse(), antlers(), pine()]) {
    assert.equal(mesh.length % 21, 0, 'whole triangles of seven numbers a corner');
    assert.ok(mesh.every(Number.isFinite));
  }
});

test('the way down goes from snow that gives no light to rock that glows', () => {
  LAYERS.slice(1).forEach(([depth, , glow], i) => assert.ok(depth > LAYERS[i]![0] && glow >= LAYERS[i]![2]));
  assert.deepEqual([LAYERS[0]![0], LAYERS.at(-1)![0]], [0, 1]);
  const px = strataPixels(512);
  const mean = (from: number, k: number) => Array.from({ length: 40 }, (_, i) => px[(from + i) * 4 + k]!).reduce((a, b) => a + b) / 40;
  assert.equal(px[3], 0);
  assert.ok(mean(0, 2) > 180, 'snow is bright');
  assert.ok(mean(472, 0) > 2.5 * mean(472, 2) && mean(472, 3) > 100, 'the last rock is red and glows');
});

test('the fire lights the ground before the hearth and not the ground behind it', () => {
  assert.equal(firelight([0, 0.02, 3]), 1);
  assert.equal(firelight([0, 0.02, -3]), 0);
  // The jambs shade the ground close beside the opening.
  assert.equal(firelight([3, 0.02, 0.5]), 0);
  // Something in the way throws a shadow.
  assert.equal(firelight([0, 0.02, 6], [[0, 3, 0.5, 3]]), 0);
});

test('the landing is level at the hearth, with mountains far off and no pine near the fire', () => {
  assert.ok(Math.abs(groundHeight(0, 2)) < 0.01);
  assert.ok(groundHeight(0, -230) > 25);
  assert.ok(pines().length > 50);
  for (const [x, z] of pines()) assert.ok(Math.hypot(x, z) > 10);
});

test('every corner of the landing has a place, a direction and its share of firelight', () => {
  const mesh = refugeMesh();
  assert.equal(mesh.length % (CORNER * 3), 0);
  for (let i = 0; i < mesh.length; i += CORNER) {
    assert.ok(mesh.subarray(i, i + CORNER).every(Number.isFinite));
    assert.ok(mesh[i + 9]! >= 0 && mesh[i + 9]! <= 1);
  }
  const { corners, order } = groundMesh(false);
  assert.ok(order.every((n) => n < corners.length / 6));
});

const at = (text: string) => today(`?day=${text}`);

test('Christmas runs from the first Sunday of Advent until the new year, every year', () => {
  const sundays = { 2026: '11-29', 2027: '11-28', 2028: '12-3', 2029: '12-2', 2033: '11-27' };
  for (const [year, day] of Object.entries(sundays)) {
    const d = adventSunday(Number(year));
    assert.equal(`${d.getMonth() + 1}-${d.getDate()}`, day);
    assert.equal(d.getDay(), 0);
    assert.deepEqual(showsOn('ice', new Date(d.getTime() - 1)), []);
    assert.deepEqual(showsOn('ice', d), ['santa']);
  }
  assert.deepEqual(showsOn('ice', new Date(2026, 11, 31, 23, 59)), ['santa']);
  assert.deepEqual(showsOn('ice', new Date(2027, 0, 1)), []);
});

test('equinoxes and solstices fall within half an hour of the almanac', () => {
  const almanac = { march: '2027-03-20T20:25Z', june: '2027-06-21T14:11Z', september: '2027-09-23T06:02Z', december: '2026-12-21T20:50Z' } as const;
  for (const [which, time] of Object.entries(almanac)) {
    const t = new Date(time);
    const off = Math.abs(turnOfYear(which as keyof typeof almanac, t.getFullYear()).getTime() - t.getTime());
    assert.ok(off < 30 * 60_000, `${which}: ${off / 60_000} minutes`);
  }
});

test('the sea chart lies on the planet, with its first rose in open water', () => {
  const all = chart();
  assert.ok(all.length > 100);
  for (const s of all) for (const p of s.points) assert.ok(Math.abs(Math.hypot(...p) - 1) < 1e-6);
  // Vlorë lies north and a little east of the rose, and near enough to be in view with it.
  const { yaw, pitch } = facing(FIRST_PLACE.mare);
  const [x, y, z] = toView(handMatrix(yaw, pitch), onPlanet(19.48, 40.47));
  assert.ok(x > 0 && y > x && z > 0.9, `${[x, y, z]}`);
});

test('the sea comes round to where it began without a jump', () => {
  for (const [many, speed] of Object.values(SWELL).flat()) {
    const turns = (many! * speed! * SEA_ROUND) / (Math.PI * 2);
    assert.ok(Math.abs(turns - Math.round(turns)) < 1e-6, `${many} waves at ${speed}`);
  }
});

test('holidays that move fall on their days', () => {
  const names = (world: Parameters<typeof showsOn>[0], day: string) => holidaysOn(world, at(day)).map((h) => h.name);
  assert.deepEqual(names('capital', '2027-02-15'), ["Washington's Birthday"]);
  assert.deepEqual(names('capital', '2027-02-14'), []);
  assert.deepEqual(names('capital', '2027-02-22'), ["Washington's Birthday"]);
  assert.deepEqual(names('sea', '2027-09-18'), ['International Coastal Cleanup']);
  assert.deepEqual(names('dusk', '2027-10-04'), ['World Architecture Day']);
  assert.deepEqual(names('ice', '2027-06-24'), ['Midsummer']);
  assert.deepEqual(showsOn('ice', at('2026-12-21')), ['santa', 'bonfires']);
  assert.deepEqual(showsOn('capital', at('2027-07-04')), ['flags', 'fireworks']);
});

test('every company planet keeps a holiday, and each runs forward within its year', () => {
  for (const w of Object.values(COMPANY_WORLD)) assert.ok(HOLIDAYS.some((h) => h.world === w), w);
  for (const h of HOLIDAYS) {
    for (let y = 2026; y < 2046; y++) {
      const [first, last] = h.days(y);
      assert.ok(first <= last && first.getFullYear() === y && last.getFullYear() === y, `${h.name} ${y}`);
    }
  }
});

test('the address can ask for a day, and anything else in it is left alone', () => {
  assert.equal(at('2026-12-24').getDate(), 24);
  assert.ok(Math.abs(today('?day=soon').getTime() - Date.now()) < 5000);
});

test('what the holidays show is made of whole triangles and whole points', () => {
  const meshes = [...Object.values(TRAINS).map((t) => t.mesh()), blossomMesh(), flagsMesh(), housesMesh(), tartansMesh(), woodMesh('ice'), woodMesh('highlands')];
  for (const mesh of meshes) assert.ok(mesh.length > 0 && mesh.length % (MESH_CORNER * 3) === 0 && mesh.every(Number.isFinite));
  for (const points of [fireworks(), flames('ice'), flames('highlands'), signals(), petals([[1, 1, 1]], 10, 0.1)]) {
    assert.ok(points.length > 0 && points.length % SPARK === 0 && points.every(Number.isFinite));
  }
});
