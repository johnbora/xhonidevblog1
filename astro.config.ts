import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import remarkMath from 'remark-math';
import rehypeMathjax from 'rehype-mathjax';

import agentReadiness from './src/integrations/agent-readiness.ts';
import { SITE_BRAND, SITE_DESCRIPTION, SITE_URL } from './src/consts';

export default defineConfig({
  site: SITE_URL,
  integrations: [
    sitemap(),
    mdx(),
    agentReadiness({ site: SITE_URL, name: SITE_BRAND, description: SITE_DESCRIPTION }),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeMathjax],
    shikiConfig: { theme: 'css-variables' },
  },
});
