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
 * DevOps Vol. 1 & Vol. 2 learning tracks. Each one is a folder in the Obsidian vault
 * ("C:\\Users\\xhoni\\Vaults\\IVUDEA-OS\\20_Ventures\\XhoniBora_Blog") and a `track`
 * value in article frontmatter.
 * Set `done: true` to tick the track's box on /tracks/.
 */
export const TRACKS = [
  { id: 'aws', volume: 1, code: 'AWS', label: 'AWS', color: '#67663c', folder: '10_DevOps_Vol_1/10_AWS', done: false, blurb: 'Accounts, IAM, S3, CloudFront, EC2, VPC, Lambda, CloudFormation.' },
  { id: 'azure', volume: 1, code: 'AZURE', label: 'Azure', color: '#0070c0', folder: '10_DevOps_Vol_1/20_Azure', done: false, blurb: 'Entra ID, resource groups, Storage, App Service, VNets, Bicep.' },
  { id: 'gcp', volume: 1, code: 'GCP', label: 'GCP', color: '#1e4e79', folder: '10_DevOps_Vol_1/30_GCP', done: false, blurb: 'Projects, IAM, Cloud Storage, Cloud Run, VPC, GKE, Terraform.' },
  { id: 'kubernetes', volume: 1, code: 'K8S', label: 'Kubernetes', color: '#757070', folder: '10_DevOps_Vol_1/40_Kubernetes', done: false, blurb: 'Pods, Deployments, Services, Ingress, config, storage, Helm.' },
  { id: 'linux', volume: 1, code: 'LINUX', label: 'Linux', color: '#b2a1c7', folder: '10_DevOps_Vol_1/50_Linux', done: false, blurb: 'Shell, files and permissions, processes, systemd, networking, SSH.' },
  { id: 'containers', volume: 2, code: 'CONT', label: 'Containers', color: '#1d7a8a', folder: '20_DevOps_Vol_2/21_Containers', done: false, blurb: 'Docker/OCI internals, multi-stage builds, hardening and verifiable supply-chain artifacts.' },
  { id: 'terraform', volume: 2, code: 'TF', label: 'Terraform', color: '#6b4c9a', folder: '20_DevOps_Vol_2/22_Terraform', done: false, blurb: 'Multi-cloud IaC across AWS, Azure and GCP with modules and safe remote state.' },
  { id: 'cicd', volume: 2, code: 'CICD', label: 'CI/CD & GitOps', color: '#2f7d4a', folder: '20_DevOps_Vol_2/23_CICD', done: false, blurb: 'GitHub Actions, OIDC, automated builds, ArgoCD and progressive delivery.' },
  { id: 'observability', volume: 2, code: 'OBS', label: 'Observability', color: '#c46d1b', folder: '20_DevOps_Vol_2/24_Observability', done: false, blurb: 'OpenTelemetry, Prometheus, Grafana, structured logging, traces and SLOs.' },
  { id: 'security', volume: 2, code: 'SEC', label: 'Security', color: '#a63232', folder: '20_DevOps_Vol_2/25_Security', done: false, blurb: 'Threat modeling, secrets, Trivy, IaC scanning, Kubernetes RBAC, OPA and TLS.' },
] as const;

export type TrackId = (typeof TRACKS)[number]['id'];
export const TRACK_IDS = TRACKS.map((t) => t.id) as [TrackId, ...TrackId[]];

/**
 * Command-field codes. Type one into the toolbar field and press Enter.
 * A leading "/n" is accepted, as in classic enterprise GUIs.
 */
export const COMMANDS: { code: string; href: string; label: string; toolbar?: boolean }[] = [
  { code: 'HOME', href: '/', label: 'Desktop' },
  { code: 'NOTES', href: '/notes/', label: 'Articles' },
  { code: 'DEVOPS', href: '/tracks/', label: 'DevOps' },
  { code: 'PORT', href: '/portfolio/', label: 'Portfolio' },
  { code: 'LINKS', href: '/links/', label: 'Links' },
  { code: 'RSS', href: '/rss.xml', label: 'RSS feed', toolbar: false },
  // One code per learning track; kept off the toolbar to save room
  ...TRACKS.map((t) => ({ code: t.code, href: `/tracks/${t.id}/`, label: `${t.label} track`, toolbar: false })),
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
