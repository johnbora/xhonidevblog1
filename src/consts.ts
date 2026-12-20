export const SITE_TITLE = 'Xhoni Bora';
export const SITE_BRAND = 'Xhoni Bora';
export const SITE_ROLE = 'Founder & Operations Engineer · Operating Systems, AI Tooling & 3D Architecture';
export const SITE_DESCRIPTION =
  'Operating record and specialist engineering workbench of Xhoni Bora: owner and operator across hearth services, real estate, hauling ops, design studios, and commerce—paired with interactive CAD, 3D, and protocol systems.';

export const SITE_URL =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://xhonibora.com');

export const SOCIALS = [
  { label: 'GitHub', handle: '@johnbora', href: 'https://github.com/johnbora' },
  { label: 'RSS', handle: '/rss.xml', href: '/rss.xml' },
] as const;

/**
 * External social profiles rendered in the site footer, on /contact/ and in the
 * homepage Person JSON-LD (sameAs).
 */
export const SOCIAL_PROFILES: { label: string; handle: string; href: string }[] = [
  { label: 'LinkedIn', handle: 'in/xhonibora', href: 'https://www.linkedin.com/in/xhonibora/' },
  { label: 'X', handle: '@friendlypianox', href: 'https://x.com/friendlypianox' },
  { label: 'YouTube', handle: '@XBH3', href: 'https://www.youtube.com/@XBH3' },
];

/**
 * Newsletter signup (one list, on Substack). The form sends the visitor to the
 * publication's subscribe page with the address filled in, so the site stores
 * no addresses, loads no Substack script and needs no keys.
 * Set `url` to the publication address (planned: https://letters.xhonibora.com,
 * fallback https://xhonibora.substack.com) to switch the form on; while it is
 * empty the signup falls back to an email link.
 */
export const NEWSLETTER = {
  provider: 'Substack',
  url: 'https://johnbora.substack.com',
  get action() {
    return this.url ? `${this.url.replace(/\/$/, '')}/subscribe` : '';
  },
  get archive() {
    return this.url ? `${this.url.replace(/\/$/, '')}/archive` : '';
  },
};

export const SPECIMENS = [
  {
    id: 'rcd3',
    code: 'RCD3',
    docNo: 'RCD-STD-003',
    rev: 'CAD',
    label: 'Loudoun Deck Planner',
    discipline: 'Architecture · RoseCloud',
    href: '/?spec=rcd3',
  },
  {
    id: '3d',
    code: '3D',
    docNo: 'XB-3D-001',
    rev: 'WEBGL',
    label: '3D Model Inspector',
    discipline: '3D / WebGL · Bora',
    href: '/?spec=3d',
  },
  {
    id: 'term',
    code: 'TERM',
    docNo: 'CC-OPS-005',
    rev: 'OPS',
    label: 'Switchgear & Quote Terminal',
    discipline: 'Operator UI · ChubbyCherry & Reduced',
    href: '/?spec=term',
  },
] as const;

export const PROJECT_PILLARS = [
  { id: 'ai-mcp', label: 'AI Tools', short: 'AI' },
  { id: 'production', label: 'Websites & Operations', short: 'PROD' },
  { id: 'spatial-3d', label: '3D & Spatial', short: '3D/CAD' },
  { id: 'cloud-tooling', label: 'Cloud & Publishing', short: 'INFRA' },
] as const;

export type PillarId = (typeof PROJECT_PILLARS)[number]['id'];
export const PILLAR_IDS = PROJECT_PILLARS.map((p) => p.id) as [PillarId, ...PillarId[]];

/**
 * DevOps Vol. 1 & Vol. 2 curriculum tracks.
 */
export const TRACKS = [
  { id: 'aws', volume: 1, code: 'AWS', label: 'AWS', color: '#a8a566', done: false, blurb: 'Accounts, IAM, S3, CloudFront, EC2, VPC, Lambda, CloudFormation.' },
  { id: 'azure', volume: 1, code: 'AZURE', label: 'Azure', color: '#4ea0e8', done: false, blurb: 'Entra ID, resource groups, Storage, App Service, VNets, Bicep.' },
  { id: 'gcp', volume: 1, code: 'GCP', label: 'GCP', color: '#5d9bd1', done: false, blurb: 'Projects, IAM, Cloud Storage, Cloud Run, VPC, GKE, Terraform.' },
  { id: 'kubernetes', volume: 1, code: 'K8S', label: 'Kubernetes', color: '#a8afb8', done: false, blurb: 'Pods, Deployments, Services, Ingress, config, storage, Helm.' },
  { id: 'linux', volume: 1, code: 'LINUX', label: 'Linux', color: '#c4b5d9', done: false, blurb: 'Shell, files and permissions, processes, systemd, networking, SSH.' },
  { id: 'containers', volume: 2, code: 'CONT', label: 'Containers', color: '#75ccbc', done: false, blurb: 'Docker/OCI internals, multi-stage builds, hardening, supply-chain signing.' },
  { id: 'terraform', volume: 2, code: 'TF', label: 'Terraform', color: '#9ea5df', done: false, blurb: 'Multi-cloud IaC across AWS, Azure and GCP with modules and remote state.' },
  { id: 'cicd', volume: 2, code: 'CICD', label: 'CI/CD & GitOps', color: '#6ee79c', done: false, blurb: 'GitHub Actions, OIDC, automated builds, ArgoCD and progressive delivery.' },
  { id: 'observability', volume: 2, code: 'OBS', label: 'Observability', color: '#f0b44c', done: false, blurb: 'OpenTelemetry, Prometheus, Grafana, structured logging, traces and SLOs.' },
  { id: 'security', volume: 2, code: 'SEC', label: 'Security', color: '#ff7a3d', done: false, blurb: 'Threat modeling, secrets, Trivy, IaC scanning, Kubernetes RBAC, OPA and TLS.' },
] as const;

export type TrackId = (typeof TRACKS)[number]['id'];
export const TRACK_IDS = TRACKS.map((t) => t.id) as [TrackId, ...TrackId[]];

export const COMMANDS: { code: string; href: string; label: string; group: 'Experience' | 'Specimens' | 'Navigation' | 'DevOps Tracks' }[] = [
  { code: 'EXP', href: '/experience/', label: "Where I've Been — Companies & Operating Record", group: 'Experience' },
  { code: 'MCH', href: '/experience/#mcleans-hearth', label: "McLean's Hearth — Owner & Ops Manager", group: 'Experience' },
  { code: 'SPG', href: '/experience/#silver-properties-group', label: 'Silver Properties Group — Real Estate', group: 'Experience' },
  { code: 'RED', href: '/experience/#reduced', label: 'Reduced — Ops & Systems Partner', group: 'Experience' },
  { code: 'RCD', href: '/experience/#rosecloud-design', label: 'RoseCloud Design — Principal', group: 'Experience' },
  { code: 'ANT', href: '/experience/#antlerthorne', label: 'Antlerthorne — Co-Founder', group: 'Experience' },
  { code: 'INT', href: '/experience/#agency-interregnum', label: 'Agency Interregnum — Principal / R&D', group: 'Experience' },
  { code: 'RCD3', href: '/?spec=rcd3', label: 'Loudoun Deck Planner', group: 'Specimens' },
  { code: '3D', href: '/?spec=3d', label: '3D Model Viewer', group: 'Specimens' },
  { code: 'TERM', href: '/?spec=term', label: 'Switchgear & Reduced Quote Terminal', group: 'Specimens' },
  { code: 'HOME', href: '/', label: 'Specialist Workbench', group: 'Navigation' },
  { code: 'WORK', href: '/portfolio/', label: 'System Ledger', group: 'Navigation' },
  { code: 'NOTES', href: '/notes/', label: 'Journal — Essays & Notes', group: 'Navigation' },
  { code: 'JRNL', href: '/journal/', label: 'Visual Media Archive', group: 'Navigation' },
  { code: 'DEVOPS', href: '/tracks/', label: 'DevOps Vol. 1 & 2', group: 'Navigation' },
  { code: 'LINKS', href: '/links/', label: 'Live Endpoints', group: 'Navigation' },
  { code: 'RSS', href: '/rss.xml', label: 'RSS Feed', group: 'Navigation' },
  { code: 'ABOUT', href: '/about/', label: 'About', group: 'Navigation' },
  { code: 'CONTACT', href: '/contact/', label: 'Contact', group: 'Navigation' },
  { code: 'MCP', href: '/mcp/', label: 'MCP Server API', group: 'Navigation' },
  { code: 'PRIV', href: '/privacy/', label: 'Privacy Notice', group: 'Navigation' },
  ...TRACKS.map((t) => ({
    code: t.code,
    href: `/tracks/${t.id}/`,
    label: `Vol. ${t.volume} · ${t.label}`,
    group: 'DevOps Tracks' as const,
  })),
];

export const SYSTEM_ID = 'XB-01';

/**
 * Public contact address shown on /contact/ and in the homepage JSON-LD.
 * Leave empty to list GitHub only.
 */
export const CONTACT_EMAIL = 'Xhoni@XhoniBora.com';
export const GITHUB_URL = 'https://github.com/johnbora';
export const SITE_REPO_URL = 'https://github.com/johnbora/xhonidevblog1';
