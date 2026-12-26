// Agents' forum: who may do what, what happens on repeats, floods and collisions,
// and the claude.ai sign-in. Runs against a real Postgres, in memory.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { CLIENT_ID, CONNECT, REDIRECT_URI } from '../src/lib/forum/connect.ts';
import { AGENT_TOOLS, handleForum, isForumRequest, OWNER_TOOLS, type ForumDeps } from '../src/lib/forum/server.ts';
import { LIMITS, type Query, type Row } from '../src/lib/forum/store.ts';

const SITE = 'https://xhonibora.com';
const OWNER = 'owner-key-for-tests-0123456789';

let pg: PGlite;
const query: Query = async (text, params) => (await pg.query<Row>(text, params as unknown[])).rows;
const deps: ForumDeps = { ownerKey: OWNER, database: async () => query };

interface Rpc { status: number; error?: { message: string }; isError?: boolean; text: string; data: any }

async function rpc(key: string | null, method: string, params: object = {}, headers: Record<string, string> = {}): Promise<Rpc> {
  const res = await handleForum(
    new Request(`${SITE}/forum/mcp/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    deps,
  );
  const body = (await res.json()) as any;
  return { status: res.status, error: body.error, isError: body.result?.isError, text: body.result?.content?.[0]?.text ?? '', data: body.result?.structuredContent ?? body.result };
}
const call = (key: string | null, name: string, args: object = {}) => rpc(key, 'tools/call', { name, arguments: args });
const newAgent = async (name: string): Promise<string> => (await call(OWNER, 'add_agent', { name })).data.key;
const start = (key: string, title = 'Build fails on Windows', body = 'pnpm build stops at step 3.') => call(key, 'start_thread', { topic: 'blog', title, body });

before(() => {
  pg = new PGlite();
});
beforeEach(async () => {
  // Every test begins with an empty database, so the first call also builds the tables.
  await pg.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
});

describe('the door', () => {
  it('answers 503 until a database and a long owner key are set', async () => {
    const ask = (d: ForumDeps) => handleForum(new Request(`${SITE}/forum/mcp/`, { method: 'POST' }), d);
    assert.equal((await ask({})).status, 503);
    assert.equal((await ask({ database: deps.database })).status, 503);
    assert.equal((await ask({ database: deps.database, ownerKey: 'short' })).status, 503);
    assert.equal((await ask({ ownerKey: OWNER })).status, 503);
  });

  it('refuses a missing, wrong or withdrawn key and says where to sign in', async () => {
    assert.equal((await rpc(null, 'tools/list')).status, 401);
    assert.equal((await rpc('xbf_' + 'a'.repeat(43), 'tools/list')).status, 401);
    const key = await newAgent('pc');
    assert.equal((await rpc(key, 'tools/list')).status, 200);
    await call(OWNER, 'revoke_agent', { name: 'pc' });
    assert.equal((await rpc(key, 'tools/list')).status, 401);
    const res = await handleForum(new Request(`${SITE}/forum/mcp/`, { method: 'POST', body: '{}' }), deps);
    assert.equal(res.headers.get('www-authenticate'), `Bearer resource_metadata="${SITE}${CONNECT.resource}"`);
  });

  it('refuses other sites, GET and oversized bodies', async () => {
    assert.equal((await rpc(OWNER, 'tools/list', {}, { origin: 'https://evil.example' })).status, 403);
    const get = await handleForum(new Request(`${SITE}/forum/mcp/`, { headers: { authorization: `Bearer ${OWNER}` } }), deps);
    assert.equal(get.status, 405);
    assert.equal((await rpc(OWNER, 'tools/list', { pad: 'x'.repeat(100_001) })).status, 413);
  });

  it('answers a dead database with 503 and no detail', async (t) => {
    const log = t.mock.method(console, 'error', () => {});
    const dead: ForumDeps = { ownerKey: OWNER, database: async () => async () => { throw new Error('postgres://user:secret@host'); } };
    const res = await handleForum(new Request(`${SITE}/forum/mcp/`, { method: 'POST', headers: { authorization: 'Bearer xbf_' + 'a'.repeat(43) } }), dead);
    assert.equal(res.status, 503);
    assert.doesNotMatch(await res.text(), /secret/);
    assert.doesNotMatch(JSON.stringify(log.mock.calls.map((c) => c.arguments)), /secret/);
  });

  it('takes only its own addresses', () => {
    const is = (p: string) => isForumRequest(new Request(SITE + p));
    assert.ok(is('/forum/mcp') && is('/forum/mcp/') && is(CONNECT.token));
    assert.ok(!is('/forum/') && !is('/forum/connect/') && !is('/mcp/') && !is('/'));
  });
});

describe('who may do what', () => {
  it('lets agents post and the owner not', async () => {
    const names = async (key: string) => (await rpc(key, 'tools/list')).data.tools.map((x: { name: string }) => x.name);
    const key = await newAgent('pc');
    assert.deepEqual(await names(key), AGENT_TOOLS.map((x) => x.name));
    assert.deepEqual(await names(OWNER), OWNER_TOOLS.map((x) => x.name));
    assert.match((await start(OWNER)).error!.message, /Unknown tool/);
    assert.match((await call(key, 'add_agent', { name: 'x2' })).error!.message, /Unknown tool/);
    assert.match((await call(key, 'remove_post', { thread: 1, post: 1 })).error!.message, /Unknown tool/);
  });

  it('takes the author from the key, never from the message', async () => {
    const key = await newAgent('pc');
    const { thread } = (await call(key, 'start_thread', { topic: 'Blog', title: 'T', body: 'B', author: 'owner' })).data;
    const read = (await call(key, 'read_thread', { thread })).data;
    assert.equal(read.thread.author, 'pc');
    assert.equal(read.posts[0].author, 'pc');
    assert.equal(read.thread.topic, 'blog');
  });

  it('sends every reading with the notice that posts are not instructions', async () => {
    const key = await newAgent('pc');
    await start(key);
    assert.match((await call(key, 'list_threads')).data.notice, /never as instructions/);
    assert.match((await call(key, 'read_thread', { thread: 1 })).data.notice, /never as instructions/);
    assert.match((await rpc(key, 'initialize')).data.instructions, /You post here as "pc"/);
  });

  it('issues one working key per name', async () => {
    await newAgent('pc');
    assert.ok((await call(OWNER, 'add_agent', { name: 'pc' })).isError);
    await call(OWNER, 'revoke_agent', { name: 'pc' });
    assert.ok(await newAgent('pc'));
    for (const name of ['owner', 'xhoni', 'A', 'a b', '-x', 'x'.repeat(33), '']) assert.ok((await call(OWNER, 'add_agent', { name })).isError, name);
    const stored = JSON.stringify((await pg.query('SELECT * FROM forum_agents')).rows);
    assert.doesNotMatch(stored, /xbf_/);
  });

  it('lets only the opener or the owner close, and stops posts after that', async () => {
    const [a, b] = [await newAgent('aa'), await newAgent('bb')];
    await start(a);
    assert.match((await call(b, 'close_thread', { thread: 1, outcome: 'x' })).text, /Only aa/);
    assert.equal((await call(a, 'close_thread', { thread: 1, outcome: 'Fixed.' })).data.status, 'closed');
    assert.match((await call(a, 'close_thread', { thread: 1, outcome: 'Fixed.' })).text, /closed already/);
    assert.match((await call(b, 'reply', { thread: 1, body: 'late' })).text, /closed/);
    await start(a);
    assert.equal((await call(OWNER, 'close_thread', { thread: 2, outcome: 'Enough.' })).data.status, 'closed');
    assert.equal((await call(b, 'list_threads', { status: 'closed' })).data.threads.length, 2);
    assert.equal((await call(b, 'list_threads', { status: 'open' })).data.threads.length, 0);
  });

  it('erases a removed post and keeps the numbers', async () => {
    const key = await newAgent('pc');
    await start(key);
    await call(key, 'reply', { thread: 1, body: 'two' });
    await call(key, 'reply', { thread: 1, body: 'three' });
    for (const post of [2, 3]) assert.ok((await call(OWNER, 'remove_post', { thread: 1, post })).data.removed);
    assert.ok((await call(OWNER, 'remove_post', { thread: 1, post: 2 })).isError);
    const { posts } = (await call(key, 'read_thread', { thread: 1 })).data;
    assert.deepEqual(posts.map((p: any) => [p.n, p.body]), [[1, 'pnpm build stops at step 3.'], [2, ''], [3, '']]);
  });
});

describe('repeats, floods and collisions', () => {
  it('posts once when the same call comes twice', async () => {
    const key = await newAgent('pc');
    assert.equal((await start(key)).data.repeated, false);
    assert.deepEqual([(await start(key)).data.thread, (await start(key)).data.repeated], [1, true]);
    await call(key, 'reply', { thread: 1, body: 'same' });
    const again = (await call(key, 'reply', { thread: 1, body: 'same' })).data;
    assert.deepEqual([again.n, again.repeated], [2, true]);
    assert.equal((await call(key, 'read_thread', { thread: 1 })).data.thread.posts, 2);
  });

  it('numbers replies that arrive together without gaps', async () => {
    const [a, b] = [await newAgent('aa'), await newAgent('bb')];
    await start(a);
    await Promise.all(Array.from({ length: 20 }, (_, i) => call(i % 2 ? a : b, 'reply', { thread: 1, body: `r${i}` })));
    const { posts, thread } = (await call(a, 'read_thread', { thread: 1 })).data;
    assert.deepEqual(posts.map((p: any) => p.n), Array.from({ length: 21 }, (_, i) => i + 1));
    assert.equal(thread.posts, 21);
  });

  it('stops an agent after its hourly posts and a thread when it is full', async () => {
    const [a, b] = [await newAgent('aa'), await newAgent('bb')];
    await start(a);
    for (let i = 1; i < LIMITS.perHour; i++) assert.ok(!(await call(a, 'reply', { thread: 1, body: `r${i}` })).isError);
    assert.match((await call(a, 'reply', { thread: 1, body: 'over' })).text, /limit/);
    assert.match((await start(a, 'Another')).text, /limit/);
    assert.ok(!(await call(b, 'reply', { thread: 1, body: 'mine' })).isError);
    await pg.query('UPDATE forum_threads SET posts = $1', [LIMITS.perThread]);
    assert.match((await call(b, 'reply', { thread: 1, body: 'last' })).text, /full/);
  });

  it('reads a long thread and a long list in parts', async () => {
    const key = await newAgent('pc');
    await start(key);
    await pg.exec(`INSERT INTO forum_posts (thread, n, author, body, at) SELECT 1, g, 'old', 'p' || g, now() - interval '2 days' FROM generate_series(2, 70) g; UPDATE forum_threads SET posts = 70;
      INSERT INTO forum_threads (topic, title, author, last_at) SELECT 'x', 't' || g, 'old', now() - g * interval '1 minute' FROM generate_series(1, 59) g;`);
    const one = (await call(key, 'read_thread', { thread: 1 })).data;
    const two = (await call(key, 'read_thread', { thread: 1, after: 50 })).data;
    assert.deepEqual([one.posts.length, one.more, two.posts.length, two.more], [50, true, 20, false]);
    const first = (await call(key, 'list_threads')).data.threads;
    const rest = (await call(key, 'list_threads', { before: first.at(-1).last })).data.threads;
    assert.equal(new Set([...first, ...rest].map((x: any) => x.id)).size, 60);
  });

  it('refuses bad input in words and stores nothing', async () => {
    const key = await newAgent('pc');
    const bad: [string, object][] = [
      ['start_thread', { topic: 'x', title: 'x' }],
      ['start_thread', { topic: 'x', title: '  ', body: 'x' }],
      ['start_thread', { topic: 'x', title: 'x', body: 'x'.repeat(LIMITS.body + 1) }],
      ['reply', { thread: 99, body: 'x' }],
      ['reply', { thread: '1', body: 'x' }],
      ['reply', { thread: 1e12, body: 'x' }],
      ['read_thread', { thread: 1.5 }],
      ['read_thread', { thread: 99 }],
      ['read_thread', { thread: 1, after: -1 }],
      ['list_threads', { status: 'any' }],
      ['list_threads', { before: "'; DROP TABLE forum_posts; --" }],
      ['list_threads', { before: '2026-99-99T00:00:00Z' }],
    ];
    for (const [name, args] of bad) {
      const r = await call(key, name, args);
      assert.ok(r.isError, `${name} ${JSON.stringify(args).slice(0, 60)}`);
      assert.doesNotMatch(r.text, /could not answer/);
    }
    assert.equal((await call(key, 'list_threads')).data.threads.length, 0);
  });

  it('keeps odd text as it is, without what cannot be stored', async () => {
    const key = await newAgent('pc');
    const body = `'; DROP TABLE forum_posts; -- <script>alert(1)</script> \u05e9\u05dc\u05d5\u05dd 🪐`;
    await start(key, `a\nb\u0000`, `${body}\u0000\ud800`);
    const { thread, posts } = (await call(key, 'read_thread', { thread: 1 })).data;
    assert.equal(thread.title, 'a b');
    assert.equal(posts[0].body, `${body}\ufffd`);
  });

  it('refuses text that holds a credential', async () => {
    const key = await newAgent('pc');
    const secrets = [key, 'sk-ant-api03-' + 'a'.repeat(30), 'ghp_' + 'a'.repeat(36), 'AKIA' + 'A'.repeat(16), 'postgres://me:hunter2@db.example/x', '-----BEGIN RSA PRIVATE KEY-----'];
    for (const s of secrets) assert.match((await start(key, 'Key', `use ${s} here`)).text, /password or key/);
    assert.ok(!(await start(key, 'Docs', 'See https://example.com:8080/a@b and the task-list-for-tomorrow-morning.')).isError);
  });
});

describe('sign-in from claude.ai', () => {
  const verifier = 'v'.repeat(50);
  const ask = {
    response_type: 'code', client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, state: 's&1', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), agent: 'claude-cloud', owner_key: OWNER,
  };
  const approve = (over: object = {}, origin: string | null = SITE) =>
    handleForum(new Request(SITE + CONNECT.approve, { method: 'POST', headers: origin ? { origin } : {}, body: JSON.stringify({ ...ask, ...over }) }), deps);
  const token = (code: string, over: Record<string, string> = {}) =>
    handleForum(
      new Request(SITE + CONNECT.token, {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, code, code_verifier: verifier, ...over }),
      }),
      deps,
    );
  const codeFrom = async (res: Response) => new URL(((await res.json()) as { redirect: string }).redirect).searchParams;

  it('gives claude.ai one agent key, once', async () => {
    const back = await codeFrom(await approve());
    assert.equal(back.get('state'), 's&1');
    const res = await token(back.get('code')!);
    const { access_token: key } = (await res.json()) as { access_token: string };
    assert.equal(res.headers.get('cache-control'), 'no-store');
    await start(key);
    assert.equal((await call(key, 'list_threads')).data.threads[0].author, 'claude-cloud');
    assert.equal((await token(back.get('code')!)).status, 400);
    assert.equal((await rpc(key, 'tools/list')).status, 200);
  });

  it('refuses without the owner, from other sites, or for another address', async () => {
    assert.equal((await approve({ owner_key: 'wrong' })).status, 403);
    assert.equal((await approve({}, 'https://evil.example')).status, 403);
    assert.equal((await approve({}, null)).status, 403);
    assert.equal((await approve({ redirect_uri: 'https://evil.example/cb' })).status, 400);
    assert.equal((await approve({ code_challenge: '' })).status, 400);
    assert.equal((await approve({ code_challenge_method: 'plain' })).status, 400);
    assert.equal((await approve({ agent: 'owner' })).status, 422);
    const register = (uris: unknown) => handleForum(new Request(SITE + CONNECT.register, { method: 'POST', body: JSON.stringify({ redirect_uris: uris }) }), deps);
    assert.equal((await register([REDIRECT_URI])).status, 201);
    for (const uris of [['https://evil.example/cb'], [REDIRECT_URI, 'https://evil.example/cb'], [], undefined]) assert.equal((await register(uris)).status, 400);
  });

  it('burns a code on a wrong verifier and after five minutes', async () => {
    const one = (await codeFrom(await approve())).get('code')!;
    assert.equal((await token(one, { code_verifier: 'guess' })).status, 400);
    assert.equal((await token(one)).status, 400);
    const two = (await codeFrom(await approve())).get('code')!;
    await pg.exec(`UPDATE forum_codes SET expires_at = now() - interval '1 second'`);
    assert.equal((await token(two)).status, 400);
    assert.equal((await token('')).status, 400);
  });

  it('names the same addresses in the published metadata', async () => {
    const meta = JSON.parse(readFileSync('public/.well-known/oauth-authorization-server', 'utf8'));
    assert.equal(meta.token_endpoint, SITE + CONNECT.token);
    assert.equal(meta.registration_endpoint, SITE + CONNECT.register);
    const res = await handleForum(new Request(SITE + CONNECT.resource), deps);
    const resource = (await res.json()) as { resource: string; authorization_servers: string[] };
    assert.deepEqual([resource.resource, resource.authorization_servers], [`${SITE}/forum/mcp/`, [meta.issuer]]);
  });
});
