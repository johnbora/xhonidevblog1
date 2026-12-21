/**
 * Lead form on /contact/. The page posts JSON to LEAD_PATH and the routing
 * middleware hands it to `handleLead`, which emails it through Resend.
 *
 * Environment:
 * - RESEND_API_KEY: required. Without it the endpoint answers 503 and the page
 *   offers the visitor the same message as a ready-made email.
 * - LEAD_FROM: optional sender. The default test sender only reaches the
 *   address that owns the Resend account; set this once the domain is verified.
 */
export const LEAD_PATH = '/contact/send/';
export const LEAD_KINDS = ['Contract', 'Hire', 'Co-found', 'Something else'] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

export interface Lead {
  kind: LeadKind;
  name: string;
  reach: string;
  message: string;
}

const DEFAULT_FROM = 'xhonibora.com <onboarding@resend.dev>';
const MAX_BODY = 20_000;
const LIMITS = { name: 120, reach: 200, message: 5000 };

export const isEmail = (s: string): boolean => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(s);
const isPhone = (s: string): boolean => /^[\d\s()+.\-x]+$/i.test(s) && s.replace(/\D/g, '').length >= 7;

/** Returns the clean lead, or the name of the first field that needs work. */
export function parseLead(input: unknown): { lead: Lead } | { field: keyof Lead } {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const text = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string).trim() : '');
  const kind = LEAD_KINDS.find((k) => k === text('kind'));
  // One line only: these two go into the subject and the reply address.
  const name = text('name').replace(/\s+/g, ' ');
  const reach = text('reach').replace(/\s+/g, ' ');
  const message = text('message');
  if (!kind) return { field: 'kind' };
  if (!name || name.length > LIMITS.name) return { field: 'name' };
  if (reach.length > LIMITS.reach || !(isEmail(reach) || isPhone(reach))) return { field: 'reach' };
  if (!message || message.length > LIMITS.message) return { field: 'message' };
  return { lead: { kind, name, reach, message } };
}

export function leadEmail(lead: Lead): { subject: string; text: string } {
  return {
    subject: `${lead.kind}: ${lead.name}`,
    text: `${lead.message}\n\nName: ${lead.name}\nReach them at: ${lead.reach}\nAbout: ${lead.kind}\n`,
  };
}

export interface LeadDeps {
  to: string;
  apiKey?: string;
  from?: string;
  send?: typeof fetch;
}

const reply = (status: number, body: object, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });

export async function handleLead(request: Request, deps: LeadDeps): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { error: 'method' }, { Allow: 'POST' });

  // Only this site's own page may post here.
  let sameSite = false;
  try {
    sameSite = new URL(request.headers.get('origin') ?? '').host === new URL(request.url).host;
  } catch {
    /* no usable Origin header */
  }
  if (!sameSite) return reply(403, { error: 'origin' });

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(413, { error: 'size' });
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return reply(400, { error: 'json' });
  }

  // People never see the `website` field. Programs that fill in every box do.
  if (body && typeof body === 'object' && body.website) return reply(200, { ok: true });

  const parsed = parseLead(body);
  if ('field' in parsed) return reply(422, { error: 'field', field: parsed.field });
  if (!deps.apiKey) return reply(503, { error: 'not-configured' });

  const { subject, text } = leadEmail(parsed.lead);
  try {
    const res = await (deps.send ?? fetch)('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${deps.apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'website-contact-form',
      },
      body: JSON.stringify({
        from: deps.from || DEFAULT_FROM,
        to: [deps.to],
        subject,
        text,
        ...(isEmail(parsed.lead.reach) ? { reply_to: parsed.lead.reach } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return reply(200, { ok: true });
    // Status only: the lead's own words stay out of the logs.
    console.error(`lead email refused: ${res.status}`);
  } catch (e) {
    console.error(`lead email failed: ${e instanceof Error ? e.name : 'unknown'}`);
  }
  return reply(502, { error: 'send' });
}
