/**
 * The planets inside the glass folders. One world stands for one company; the
 * study tracks share a banded planet that takes the track's own colour.
 */
export const WORLDS = ['ice', 'moon', 'sea', 'dusk', 'forest', 'trench', 'bands'] as const;
export type World = (typeof WORLDS)[number];

export interface WorldLook {
  /** Colour of the air at the lit edge. */
  air: string;
  /** Colour of what shines by itself on the night side. */
  light: string;
}

export const LOOKS: Record<World, WorldLook> = {
  // McLean's Hearth: a frozen planet with one fire on it.
  ice: { air: '#cfe6ff', light: '#ff7a3d' },
  // Silver Properties: a silver moon of lots, crossed by one lit road.
  moon: { air: '#aeb6c6', light: '#ffe2a6' },
  // Reduced: a sea with shell beaches and pearl cloud.
  sea: { air: '#a5f0e2', light: '#fbfaf8' },
  // RoseCloud: a drawn planet at dusk, its towns lit.
  dusk: { air: '#ffb08f', light: '#ffd9a0' },
  // Antlerthorne: a dark forest with gilt branches.
  forest: { air: '#e6d49c', light: '#f3dd9a' },
  // Agency Interregnum: a deep ocean, listening posts on the night side.
  trench: { air: '#6f9cff', light: '#2fd4e4' },
  bands: { air: '#ffffff', light: '#ffffff' },
};

export const COMPANY_WORLD: Record<string, World> = {
  'mcleans-hearth': 'ice',
  'silver-properties-group': 'moon',
  reduced: 'sea',
  'rosecloud-design': 'dusk',
  antlerthorne: 'forest',
  'agency-interregnum': 'trench',
};

/** Glass colour for each company. The two without a brand colour use warm ember and plain silver. */
export const COMPANY_TINT: Record<string, string> = {
  'mcleans-hearth': '#d9743f',
  'silver-properties-group': '#8b93a3',
  reduced: '#75ccbc',
  'rosecloud-design': '#eb6747',
  antlerthorne: '#b09d68',
  'agency-interregnum': '#5773e0',
};

/** Where the first record stands on each world. On the ice world it is the fire (FIRE in shaders.ts). */
export const FIRST_PLACE: Record<World, [number, number, number]> = {
  ice: [0.44, 0.16, 0.884],
  moon: [0, 0.2, 0.98],
  sea: [0.3, 0.24, 0.923],
  dusk: [0.2, 0.18, 0.963],
  forest: [-0.2, 0.2, 0.959],
  trench: [0.3, 0.1, 0.949],
  bands: [0, 0, 1],
};
