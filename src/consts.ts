export const SITE_TITLE = 'Xhoni Bora';
export const SITE_BRAND = 'XhoniBora.com';
export const SITE_ROLE = 'Forward Deployed Engineer · AI Systems, Full-Stack Delivery & 3D Technical Architecture';
export const SITE_DESCRIPTION =
  'Engineering dossier, proof-of-work ledger, DevOps tracks, and visual journal by Xhoni Bora — custom MCP servers, production web systems, and interactive 3D.';

export const SITE_URL =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://xhonibora.com');

export const SOCIALS = [
  { label: 'GitHub', handle: '@johnbora', href: 'https://github.com/johnbora' },
  { label: 'RSS', handle: '/rss.xml', href: '/rss.xml' },
] as const;

export const NAV_ITEMS = [
  { label: 'Work', code: 'WORK', href: '/portfolio/' },
  { label: 'Writing', code: 'NOTES', href: '/notes/' },
  { label: 'Journal', code: 'JRNL', href: '/journal/' },
  { label: 'DevOps', code: 'DEVOPS', href: '/tracks/' },
  { label: 'Links', code: 'LINKS', href: '/links/' },
] as const;

/**
 * Four original visual themes built into XhoniBora.com.
 * Default is `instrument` (IVUDEA Field Instrument).
 * Switch via topbar selector, ⌘K palette, or `?theme=<id>`.
 */
export const THEMES = [
  { id: 'instrument', label: 'Instrument', tag: 'IVUDEA Dark', desc: 'Obsidian ground, Sea Glass & Brass Gold accents, WebGL contour field' },
  { id: 'paper', label: 'Paper', tag: 'IVUDEA Light', desc: 'Warm drafting vellum, deep sea-teal & burnished brass ink' },
  { id: 'monograph', label: 'Monograph', tag: 'Swiss Editorial', desc: 'Stark gallery paper, editorial serif headlines, vermilion index accent' },
  { id: 'telemetry', label: 'Telemetry', tag: 'Ops Workbench', desc: 'Contour grid dark ground, warm tactical amber, live status telemetry' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

export const PROJECT_PILLARS = [
  { id: 'ai-mcp', label: 'AI & MCP Tooling', short: 'AI / MCP' },
  { id: 'production', label: 'Production Web & Ops', short: 'Production' },
  { id: 'spatial-3d', label: '3D, WebGL & Spatial', short: '3D / Spatial' },
  { id: 'cloud-tooling', label: 'Cloud & Publishing Infra', short: 'Cloud / Infra' },
] as const;

export type PillarId = (typeof PROJECT_PILLARS)[number]['id'];
export const PILLAR_IDS = PROJECT_PILLARS.map((p) => p.id) as [PillarId, ...PillarId[]];

/**
 * DevOps Vol. 1 & Vol. 2 learning tracks. Each mirrors a folder in IVUDEA-OS
 * ("C:\\Users\\xhoni\\Vaults\\IVUDEA-OS\\20_Ventures\\XhoniBora_Blog")
 * and validates the `track` field in article frontmatter.
 */
export const TRACKS = [
  { id: 'aws', volume: 1, code: 'AWS', label: 'AWS', color: '#8f8d54', folder: '10_DevOps_Vol_1/10_AWS', done: false, blurb: 'Accounts, IAM, S3, CloudFront, EC2, VPC, Lambda, CloudFormation.' },
  { id: 'azure', volume: 1, code: 'AZURE', label: 'Azure', color: '#2b88d8', folder: '10_DevOps_Vol_1/20_Azure', done: false, blurb: 'Entra ID, resource groups, Storage, App Service, VNets, Bicep.' },
  { id: 'gcp', volume: 1, code: 'GCP', label: 'GCP', color: '#4582b4', folder: '10_DevOps_Vol_1/30_GCP', done: false, blurb: 'Projects, IAM, Cloud Storage, Cloud Run, VPC, GKE, Terraform.' },
  { id: 'kubernetes', volume: 1, code: 'K8S', label: 'Kubernetes', color: '#9aa0a6', folder: '10_DevOps_Vol_1/40_Kubernetes', done: false, blurb: 'Pods, Deployments, Services, Ingress, config, storage, Helm.' },
  { id: 'linux', volume: 1, code: 'LINUX', label: 'Linux', color: '#b2a1c7', folder: '10_DevOps_Vol_1/50_Linux', done: false, blurb: 'Shell, files and permissions, processes, systemd, networking, SSH.' },
  { id: 'containers', volume: 2, code: 'CONT', label: 'Containers', color: '#75ccbc', folder: '20_DevOps_Vol_2/21_Containers', done: false, blurb: 'Docker/OCI internals, multi-stage builds, hardening and verifiable supply-chain artifacts.' },
  { id: 'terraform', volume: 2, code: 'TF', label: 'Terraform', color: '#969cd0', folder: '20_DevOps_Vol_2/22_Terraform', done: false, blurb: 'Multi-cloud IaC across AWS, Azure and GCP with modules and safe remote state.' },
  { id: 'cicd', volume: 2, code: 'CICD', label: 'CI/CD & GitOps', color: '#53b87a', folder: '20_DevOps_Vol_2/23_CICD', done: false, blurb: 'GitHub Actions, OIDC, automated builds, ArgoCD and progressive delivery.' },
  { id: 'observability', volume: 2, code: 'OBS', label: 'Observability', color: '#dab464', folder: '20_DevOps_Vol_2/24_Observability', done: false, blurb: 'OpenTelemetry, Prometheus, Grafana, structured logging, traces and SLOs.' },
  { id: 'security', volume: 2, code: 'SEC', label: 'Security', color: '#df6b6b', folder: '20_DevOps_Vol_2/25_Security', done: false, blurb: 'Threat modeling, secrets, Trivy, IaC scanning, Kubernetes RBAC, OPA and TLS.' },
] as const;

export type TrackId = (typeof TRACKS)[number]['id'];
export const TRACK_IDS = TRACKS.map((t) => t.id) as [TrackId, ...TrackId[]];

export const COMMANDS: { code: string; href: string; label: string; group: 'Navigation' | 'DevOps Tracks' }[] = [
  { code: 'HOME', href: '/', label: 'Overview / Dossier', group: 'Navigation' },
  { code: 'WORK', href: '/portfolio/', label: 'Proof-of-Work Ledger', group: 'Navigation' },
  { code: 'NOTES', href: '/notes/', label: 'Engineering Writing', group: 'Navigation' },
  { code: 'JRNL', href: '/journal/', label: 'Visual Journal', group: 'Navigation' },
  { code: 'DEVOPS', href: '/tracks/', label: 'DevOps Vol. 1 & 2', group: 'Navigation' },
  { code: 'LINKS', href: '/links/', label: 'Links & Live Deployments', group: 'Navigation' },
  { code: 'RSS', href: '/rss.xml', label: 'RSS Feed', group: 'Navigation' },
  ...TRACKS.map((t) => ({
    code: t.code,
    href: `/tracks/${t.id}/`,
    label: `Vol. ${t.volume} · ${t.label}`,
    group: 'DevOps Tracks' as const,
  })),
];

export const COLOPHON = ['Astro 7', 'Vercel Edge', 'WebGL2', 'IBM Plex Mono'];
export const SYSTEM_ID = 'XB-01';
