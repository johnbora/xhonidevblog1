// Lead form tests: field rules, who may post, and what happens when email is down.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { handleLead, parseLead, type LeadDeps } from '../src/lib/lead.ts';

const SITE = 'https://xhonibora.com';
const good = { kind: 'Contract', name: 'Dana Reyes', reach: 'dana@example.com', message: 'Quotes take two days.', website: '' };

function post(body: unknown, headers: Record<string, string> = { origin: SITE }) {
  return new Request(`${SITE}/contact/send/`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function mailer(status = 200) {
  const sent: { url: string; body: Record<string, unknown>; auth: string | null }[] = [];
  const deps: LeadDeps = {
    to: 'owner@example.com',
    apiKey: 'key',
    send: (async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get('authorization') });
      return new Response('{}', { status });
    }) as unknown as typeof fetch,
  };
  return { sent, deps };
}

describe('parseLead', () => {
  it('accepts an email address or a phone number', () => {
    assert.ok('lead' in parseLead(good));
    assert.ok('lead' in parseLead({ ...good, reach: '(703) 555-0100' }));
  });

  it('names the first field that needs work', () => {
    assert.deepEqual(parseLead({ ...good, kind: 'Spam' }), { field: 'kind' });
    assert.deepEqual(parseLead({ ...good, name: '  ' }), { field: 'name' });
    assert.deepEqual(parseLead({ ...good, reach: 'call me' }), { field: 'reach' });
    assert.deepEqual(parseLead({ ...good, message: 'x'.repeat(5001) }), { field: 'message' });
    assert.deepEqual(parseLead(null), { field: 'kind' });
  });
});

describe('handleLead', () => {
  it('emails the lead and sets the reply address', async () => {
    const { sent, deps } = mailer();
    const res = await handleLead(post({ ...good, name: 'Dana\r\nBcc: x@example.com' }), deps);
    assert.equal(res.status, 200);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]!.auth, 'Bearer key');
    assert.deepEqual(sent[0]!.body.to, ['owner@example.com']);
    assert.equal(sent[0]!.body.reply_to, 'dana@example.com');
    assert.doesNotMatch(String(sent[0]!.body.subject), /[\r\n]/);
    assert.match(String(sent[0]!.body.text), /Quotes take two days\./);
  });

  it('leaves the reply address out for a phone number', async () => {
    const { sent, deps } = mailer();
    await handleLead(post({ ...good, reach: '703 555 0100' }), deps);
    assert.ok(!('reply_to' in sent[0]!.body));
  });

  it('refuses other sites, other methods, bad JSON and oversized bodies', async () => {
    const { sent, deps } = mailer();
    assert.equal((await handleLead(post(good, { origin: 'https://evil.example' }), deps)).status, 403);
    assert.equal((await handleLead(post(good, {}), deps)).status, 403);
    assert.equal((await handleLead(new Request(`${SITE}/contact/send/`), deps)).status, 405);
    assert.equal((await handleLead(post('{'), deps)).status, 400);
    assert.equal((await handleLead(post({ ...good, message: 'x'.repeat(30000) }), deps)).status, 413);
    assert.equal(sent.length, 0);
  });

  it('drops a filled trap field without sending', async () => {
    const { sent, deps } = mailer();
    assert.equal((await handleLead(post({ ...good, website: 'http://spam' }), deps)).status, 200);
    assert.equal(sent.length, 0);
  });

  it('never reports success when the email did not go out', async () => {
    assert.equal((await handleLead(post(good), { to: 'owner@example.com' })).status, 503);
    assert.equal((await handleLead(post(good), mailer(403).deps)).status, 502);
    const down = { to: 'o@example.com', apiKey: 'k', send: (async () => { throw new TypeError('down'); }) as unknown as typeof fetch };
    assert.equal((await handleLead(post(good), down)).status, 502);
  });
});
