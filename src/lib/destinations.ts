import { GITHUB_URL } from '@/consts';

/**
 * Where the home screen leads besides the seven companies. Every year shows all
 * seven, in its own arrangement. `open` names the pane shown in place, if any.
 */
export const DESTINATIONS: { open?: string; name: string; href: string }[] = [
  { open: 'work', name: 'My Work', href: '/portfolio/' },
  { name: 'My Method', href: '/method/' },
  { open: 'specimens', name: 'Specimens', href: '/?spec=rcd3' },
  { open: 'media', name: 'Media Archive', href: '/journal/' },
  { open: 'devops', name: 'DevOps', href: '/tracks/' },
  { open: 'writing', name: 'Journal', href: '/notes/' },
  { open: 'about', name: 'About', href: '/about/' },
];

/** What the About destination holds. */
export const ABOUT = [
  { name: 'About me', text: 'Who runs these companies and why the systems exist.', href: '/about/' },
  { name: "Where I've Been", text: 'The full record of all seven companies on one page.', href: '/experience/' },
  { name: 'The Years', text: 'Each year of the site has a name, a subject and its own look.', href: '/years/' },
  { name: 'Contact', text: 'Phone, email and a form.', href: '/contact/' },
  { name: 'Live endpoints', text: 'Every site and service that is up now.', href: '/links/' },
  { name: 'GitHub', text: 'Public code.', href: GITHUB_URL },
  { name: 'RSS', text: 'New essays and notes in a feed reader.', href: '/rss.xml' },
  { name: 'MCP server', text: 'This site for AI assistants.', href: '/mcp/' },
  { name: 'Privacy', text: 'What the site keeps and how the contact form is handled.', href: '/privacy/' },
];
