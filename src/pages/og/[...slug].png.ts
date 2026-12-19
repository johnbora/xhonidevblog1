import { readFile } from 'node:fs/promises';
import type { APIRoute, GetStaticPaths } from 'astro';
import satori from 'satori';
import sharp from 'sharp';

import { SITE_BRAND, SITE_ROLE } from '@/consts';
import { getNotes } from '@/lib/notes';
import { getProjects } from '@/lib/projects';

const font = await readFile('public/fonts/IBMPlexMono-Regular.woff2');
const markSvg = await readFile('public/brands/xhonibora/xb-mark-detail.svg', 'utf8');
const markDataUri = `data:image/svg+xml;base64,${Buffer.from(markSvg).toString('base64')}`;

export const getStaticPaths = (async () => {
  const [notes, projects] = await Promise.all([getNotes(), getProjects()]);
  return [
    { params: { slug: 'index' }, props: { title: SITE_ROLE, kicker: 'OPERATING RECORD' } },
    { params: { slug: 'experience' }, props: { title: "Where I've Been — Companies & Operating Record", kicker: '01_EXPERIENCE' } },
    { params: { slug: 'portfolio' }, props: { title: 'System Ledger & Architecture Dossiers', kicker: '03_LEDGER' } },
    { params: { slug: 'notes' }, props: { title: 'Technical Writing & Engineering Notes', kicker: '04_WRITING' } },
    { params: { slug: 'journal' }, props: { title: 'Visual Media Archive', kicker: '05_MEDIA' } },
    { params: { slug: 'links' }, props: { title: 'Live Endpoints & Directory', kicker: '07_ENDPOINTS' } },
    ...notes
      .filter((note) => !/[^\x00-\x7F]/.test(note.data.title))
      .map((note) => ({
        params: { slug: note.id },
        props: { title: note.data.title, kicker: (note.data.kicker ?? 'ENGINEERING NOTE').toUpperCase() },
      })),
    ...projects
      .filter((p) => !/[^\x00-\x7F]/.test(p.data.title))
      .map((p) => ({
        params: { slug: `work-${p.id}` },
        props: { title: p.data.title, kicker: 'CASE STUDY' },
      })),
  ];
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const svg = await satori(
    {
      type: 'div',
      props: {
        style: {
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          padding: 72,
          backgroundColor: '#0b0c0e',
          backgroundImage: 'radial-gradient(circle at 84% 50%, #152b36 0%, #121521 38%, #0b0c0e 74%)',
          color: '#f4f5f7',
          fontFamily: 'IBM Plex Mono',
          border: '2px solid #23272e',
          borderTop: '6px solid #5fd3f3',
        },
        children: [
          {
            type: 'div',
            props: {
              style: { display: 'flex', alignItems: 'center', gap: 14, fontSize: 22, color: '#5fd3f3', letterSpacing: '0.14em' },
              children: [
                {
                  type: 'div',
                  props: {
                    style: { width: 28, height: 8, borderRadius: 999, background: 'linear-gradient(90deg, #5fd3f3, #8b7cf6)' },
                  },
                },
                { type: 'span', props: { children: props.kicker } },
              ],
            },
          },
          {
            type: 'div',
            props: {
              style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 40 },
              children: [
                {
                  type: 'div',
                  props: {
                    style: { fontSize: 48, lineHeight: 1.2, color: '#f4f5f7', maxWidth: 760 },
                    children: props.title,
                  },
                },
                {
                  type: 'img',
                  props: { src: markDataUri, width: 220, height: 220 },
                },
              ],
            },
          },
          {
            type: 'div',
            props: {
              style: { display: 'flex', justifyContent: 'space-between', fontSize: 24, color: '#5fd3f3' },
              children: [
                { type: 'span', props: { children: SITE_BRAND } },
                { type: 'span', props: { style: { color: '#8c919b' }, children: 'FOUNDER & OPERATIONS ENGINEER' } },
              ],
            },
          },
        ],
      },
    },
    { width: 1200, height: 630, fonts: [{ name: 'IBM Plex Mono', data: font }] },
  );

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
