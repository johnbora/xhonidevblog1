import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import remarkMath from 'remark-math';
import rehypeMathjax from 'rehype-mathjax';

import agentReadiness from './src/integrations/agent-readiness.ts';
import { SITE_BRAND, SITE_DESCRIPTION, SITE_KEPT, SITE_URL, SITE_YEAR, UNLISTED_PAGES } from './src/consts';
import { rehypeFigures } from './src/lib/figures';
import { isOwnPage } from './src/lib/kept';
import { yearFolder } from './src/years/parts';

export default defineConfig({
  site: SITE_URL,
  // The look of the year. SITE_YEAR=2027 builds the next one beside the live site.
  vite: { resolve: { alias: { '@year': fileURLToPath(yearFolder(SITE_YEAR)).replace(/\/$/, '') } } },
  integrations: [
    sitemap({
      filter: (page) => {
        const { pathname } = new URL(page);
        return isOwnPage(pathname) && !UNLISTED_PAGES.includes(pathname);
      },
    }),
    mdx(),
    ...(SITE_KEPT ? [] : [agentReadiness({ site: SITE_URL, name: SITE_BRAND, description: SITE_DESCRIPTION, unlisted: UNLISTED_PAGES })]),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeMathjax, rehypeFigures],
    shikiConfig: { theme: 'css-variables' },
  },
});
