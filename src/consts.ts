export const SITE_TITLE = 'XhoniBora.com';
export const SITE_DESCRIPTION =
  'Development documentation and portfolio work by Xhoni Bora.';
export const SITE_DESCRIPTION_ZH =
  '一款支持中英双语、自动抖动图像与数学排版的极简 Astro 笔记主题。';
export const SITE_URL =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://xhonibora.com');
export const SITE_AVATAR = `${SITE_URL.replace(/\/$/, '')}/favicon.png`;

// Set to { light: '/portrait-light.webp', dark: '/portrait-dark.webp' } to show a portrait on the desktop
export const PORTRAIT: { light: string; dark?: string } | undefined = undefined;

export const LINKS: { label: string; labelZh?: string; href: string }[] = [
  { label: 'GitHub', href: 'https://github.com/johnbora' },
  { label: 'Links', labelZh: '友链', href: '/links/' },
];

/**
 * Command-field codes. Type one into the toolbar field and press Enter.
 * A leading "/n" is accepted, as in classic enterprise GUIs.
 */
export const COMMANDS: { code: string; href: string; label: string }[] = [
  { code: 'HOME', href: '/', label: 'Desktop' },
  { code: 'NOTES', href: '/notes/', label: 'Articles' },
  { code: 'PORT', href: '/portfolio/', label: 'Portfolio' },
  { code: 'LINKS', href: '/links/', label: 'Links' },
  { code: 'RSS', href: '/rss.xml', label: 'RSS feed' },
];

/** Colour schemes, in the order the toolbar button cycles through them */
export const SCHEMES = [
  { id: 'light', label: 'Standard' },
  { id: 'dark', label: 'Night shift' },
  { id: 'survey', label: 'Survey' },
] as const;

export type SchemeId = (typeof SCHEMES)[number]['id'];

/** Shown under Help > About this site */
export const COLOPHON = ['Astro', 'Trebuchet MS', 'IBM Plex Mono'];

/** Short system id shown in the status bar */
export const SYSTEM_ID = 'XB1';
