/**
 * schema.org JSON-LD for the homepage: a WebSite and the Person behind it.
 * Product terms in knowsAbout must also appear in the homepage's visible text
 * (scripts/agent.test.ts checks this against the build).
 */

export const HOME_KNOWS_ABOUT = ['AI Tooling', 'MCP Tooling', 'Operating Systems', '3D Architecture', 'DevOps', 'Real Estate'];

export interface HomeJsonLdInput {
  site: string;
  name: string;
  jobTitle: string;
  description: string;
  sameAs: string[];
  email?: string;
  knowsAbout: string[];
  organizations: { name: string; url?: string }[];
}

export function buildHomeJsonLd(input: HomeJsonLdInput): Record<string, unknown> {
  const site = input.site.replace(/\/$/, '');
  const personId = `${site}/#person`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${site}/#website`,
        url: `${site}/`,
        name: input.name,
        description: input.description,
        inLanguage: 'en',
        publisher: { '@id': personId },
      },
      {
        '@type': 'Person',
        '@id': personId,
        name: input.name,
        url: `${site}/`,
        jobTitle: input.jobTitle,
        description: input.description,
        sameAs: input.sameAs,
        ...(input.email ? { email: `mailto:${input.email}` } : {}),
        knowsAbout: input.knowsAbout,
        worksFor: input.organizations.map((o) => ({
          '@type': 'Organization',
          name: o.name,
          ...(o.url ? { url: o.url } : {}),
        })),
        mainEntityOfPage: `${site}/about/`,
      },
    ],
  };
}
