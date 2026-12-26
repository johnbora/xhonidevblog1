/**
 * The planets inside the glass folders. One world stands for one company; the
 * study tracks share a banded planet that takes the track's own colour.
 */
export const WORLDS = ['ice', 'capital', 'sea', 'dusk', 'highlands', 'trench', 'bands', 'mare'] as const;
export type World = (typeof WORLDS)[number];

export interface WorldLook {
  /** Colour of the air at the lit edge. */
  air: string;
  /** Colour of what shines by itself on the night side. */
  light: string;
}

export const LOOKS: Record<World, WorldLook> = {
  // McLean's Hearth: a frozen planet, thawed round a fire for each part of the work. Heat is what the company brings.
  ice: { air: '#cfe6ff', light: '#ff7a3d' },
  // Silver Properties: a planned city of silver stone, with an obelisk for every closed transaction.
  capital: { air: '#b9c8e0', light: '#ffe2a6' },
  // Reduced: a sea with shell beaches and pearl cloud.
  sea: { air: '#a5f0e2', light: '#fbfaf8' },
  // RoseCloud: a drawn planet at dusk, its towns lit.
  dusk: { air: '#ffb08f', light: '#ffd9a0' },
  // Antlerthorne: Highland hills under tartan, with tower houses, antlers and pines.
  highlands: { air: '#c9d6dd', light: '#ffd38a' },
  // Agency Interregnum: a deep ocean, listening posts on the night side.
  trench: { air: '#6f9cff', light: '#2fd4e4' },
  bands: { air: '#ffffff', light: '#ffffff' },
  // ALTUS Mare: a fast sea under a chart that holds still, with the Mediterranean coast and the winds drawn on it.
  mare: { air: '#86e6ff', light: '#ffe7b0' },
};

/** What a world looks like from low orbit (ORBIT in shaders.ts). */
export interface OrbitLook {
  cloud: string;
  /** Cloud thinner than this is not there: 1 is a clear sky. */
  clear: number;
  /** How thick the air is. */
  breath: number;
  /** How rough the ground is close up. */
  grain: number;
  /** Where the sun stands, seen from the eye. Left out, it is high at the left (SUN). */
  sun?: [number, number, number];
  /** Lit by its own fires as well, one at each record (ORBIT_LIT in shaders.ts), and finished (finish.ts). */
  lit?: boolean;
  /** Open water: waves run over it, under the chart (WAVES in shaders.ts). */
  waves?: boolean;
}

export const SUN: [number, number, number] = [-0.62, 0.52, 0.58];

export const ORBITS: Record<World, OrbitLook> = {
  ice: { cloud: '#f2f8ff', clear: 0.42, breath: 1, grain: 0.5, sun: [-0.8, 0.5, 0.06], lit: true },
  capital: { cloud: '#ffffff', clear: 0.6, breath: 0.6, grain: 0.35 },
  sea: { cloud: '#fbfaf8', clear: 0.56, breath: 1, grain: 0.3 },
  dusk: { cloud: '#ffd9c6', clear: 0.46, breath: 1, grain: 0.55 },
  highlands: { cloud: '#e9edf0', clear: 0.5, breath: 0.95, grain: 0.6 },
  trench: { cloud: '#a9c4ff', clear: 0.48, breath: 1.1, grain: 0.25 },
  bands: { cloud: '#ffffff', clear: 1, breath: 1, grain: 0 },
  mare: { cloud: '#ffffff', clear: 1, breath: 1.25, grain: 0.3, waves: true },
};

export const COMPANY_WORLD: Record<string, World> = {
  'mcleans-hearth': 'ice',
  'silver-properties-group': 'capital',
  reduced: 'sea',
  'rosecloud-design': 'dusk',
  antlerthorne: 'highlands',
  'agency-interregnum': 'trench',
  'altus-mare': 'mare',
};

/** Glass colour for each company. The three without a brand colour use warm ember, plain silver and the blue of the shallows. */
export const COMPANY_TINT: Record<string, string> = {
  'mcleans-hearth': '#d9743f',
  'silver-properties-group': '#8b93a3',
  reduced: '#75ccbc',
  'rosecloud-design': '#eb6747',
  antlerthorne: '#b09d68',
  'agency-interregnum': '#5773e0',
  'altus-mare': '#4fb4e0',
};

/** Worlds that are shaped round their company's records are made for this many: a fire, a tall obelisk, a tower house or a compass rose at each. */
export const RECORDS = { ice: 4, capital: 3, highlands: 3, mare: 3 };

/** Where the first record stands on each world. On the ice world it is the largest fire. */
export const FIRST_PLACE: Record<World, [number, number, number]> = {
  ice: [0.44, 0.16, 0.884],
  capital: [0, 0.2, 0.98],
  sea: [0.3, 0.24, 0.923],
  dusk: [0.2, 0.18, 0.963],
  highlands: [-0.2, 0.2, 0.959],
  trench: [0.3, 0.1, 0.949],
  bands: [0, 0, 1],
  mare: [0.2, 0.2, 0.959],
};
