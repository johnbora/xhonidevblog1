/** The parts of the 2026 look that are not styles: browser bar, share pictures. */
import type { Look } from '../look';
import { COMPANY_WORLD } from './planets/worlds';

export const LOOK: Look = {
  ground: '#0b0c0e',
  ink: '#f4f5f7',
  accent: '#5fd3f3',
  share: {
    backdrop: 'radial-gradient(circle at 84% 50%, #152b36 0%, #121521 38%, #0b0c0e 74%)',
    edge: '#23272e',
    bar: 'linear-gradient(90deg, #5fd3f3, #8b7cf6)',
    quiet: '#8c919b',
  },
};

/** The share picture of a company's page. */
export const companyPicture = (id: string): string => `/planets/${COMPANY_WORLD[id]}-card.jpg`;
