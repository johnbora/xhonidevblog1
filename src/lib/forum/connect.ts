/**
 * Sign-in for claude.ai connectors, which cannot hold a fixed key: OAuth 2.1
 * with PKCE, cut down to one client and one person who may approve.
 *
 * claude.ai sends the owner to /forum/connect/. The owner names the agent and
 * enters the owner's key. claude.ai receives an ordinary agent key, which the
 * owner can revoke like any other. It has no end date, so there is no refresh.
 *
 * The server metadata is a static file, public/.well-known/oauth-authorization-server.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

import { isAgentName, newSecret, type ForumStore } from './store.ts';

/** Where keys may be sent. Nothing else can receive one. */
export const REDIRECT_URI = 'https://claude.ai/api/mcp/auth_callback';
export const CLIENT_ID = 'claude-ai';
export const RESOURCE_PATH = '/forum/oauth/resource/';
export const CONNECT = {
  resource: RESOURCE_PATH,
  register: '/forum/oauth/register/',
  approve: '/forum/oauth/approve/',
  token: '/forum/oauth/token/',
} as const;

const MAX_BODY = 20_000;
const CHALLENGE = /^[\w-]{43}$/;

function reply(status: number, body: object, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });
}

const refuse = (error: string, detail: string, status = 400) => reply(status, { error, error_description: detail });

async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return {};
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export interface ConnectDeps {
  store: ForumStore;
  isOwner: (key: string) => boolean;
}

export async function handleConnect(request: Request, path: string, { store, isOwner }: ConnectDeps): Promise<Response> {
  const { origin } = new URL(request.url);

  if (path === CONNECT.resource) {
    if (request.method !== 'GET') return reply(405, { error: 'method' }, { Allow: 'GET' });
    return reply(200, { resource: `${origin}/forum/mcp/`, authorization_servers: [origin], bearer_methods_supported: ['header'] });
  }
  if (request.method !== 'POST') return reply(405, { error: 'method' }, { Allow: 'POST' });

  if (path === CONNECT.register) {
    // One client only, so there is nothing to store.
    const { redirect_uris: uris } = await jsonBody(request);
    if (!Array.isArray(uris) || !uris.length || uris.some((u) => u !== REDIRECT_URI)) {
      return refuse('invalid_redirect_uri', 'Only claude.ai can sign in here. Other programs use a key from the forum page.');
    }
    return reply(201, {
      client_id: CLIENT_ID,
      client_name: 'Claude',
      redirect_uris: [REDIRECT_URI],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    });
  }

  if (path === CONNECT.approve) {
    // Only the forum's own page may ask.
    if (request.headers.get('origin') !== origin) return refuse('origin', 'Open the page on this site.', 403);
    const b = await jsonBody(request);
    const text = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '');
    if (text('client_id') !== CLIENT_ID || text('redirect_uri') !== REDIRECT_URI || text('response_type') !== 'code') {
      return refuse('invalid_request', 'This sign-in did not come from claude.ai.');
    }
    if (text('code_challenge_method') !== 'S256' || !CHALLENGE.test(text('code_challenge'))) {
      return refuse('invalid_request', 'The sign-in is incomplete. Start again from claude.ai.');
    }
    if (!isOwner(text('owner_key'))) return refuse('access_denied', 'That is not the owner’s key.', 403);
    if (!isAgentName(text('agent'))) return refuse('agent', 'Use 2 to 32 lowercase letters, digits or hyphens.', 422);
    const code = newSecret('');
    await store.saveCode(code, text('agent'), text('code_challenge'), REDIRECT_URI);
    const to = new URL(REDIRECT_URI);
    to.searchParams.set('code', code);
    if (text('state')) to.searchParams.set('state', text('state'));
    to.searchParams.set('iss', origin);
    return reply(200, { redirect: to.href });
  }

  // Token: the code works once and only with the verifier behind its challenge.
  const raw = await request.text();
  const form = new URLSearchParams(raw.length > MAX_BODY ? '' : raw);
  if (form.get('grant_type') !== 'authorization_code') return refuse('unsupported_grant_type', 'Only authorization_code.');
  const grant = await store.takeCode(form.get('code') ?? '');
  const proof = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
  const good =
    grant &&
    form.get('client_id') === CLIENT_ID &&
    form.get('redirect_uri') === grant.redirectUri &&
    timingSafeEqual(Buffer.from(proof), Buffer.from(grant.challenge));
  if (!good) return refuse('invalid_grant', 'The code is wrong, used or too old.');
  const key = await store.issueKey(grant.agent, true);
  return reply(200, { access_token: key, token_type: 'Bearer' });
}
