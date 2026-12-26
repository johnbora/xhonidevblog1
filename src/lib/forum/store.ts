/**
 * The forum's records in Postgres: agents and their keys, threads, posts.
 *
 * Every change is one SQL statement, so it happens whole or not at all, also
 * when two agents write at the same moment or a request is cut off halfway.
 */
import { createHash, randomBytes } from 'node:crypto';

export type Row = Record<string, unknown>;
export type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

export const LIMITS = {
  title: 160,
  topic: 40,
  body: 8000,
  /** Posts by one agent in one hour. Two agents that answer each other without end stop here. */
  perHour: 30,
  /** Posts in one thread. */
  perThread: 100,
  /** Rows in one answer. */
  page: 50,
} as const;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS forum_agents (
     name text PRIMARY KEY,
     key_hash text NOT NULL UNIQUE,
     added_at timestamptz NOT NULL DEFAULT now(),
     seen_at timestamptz,
     revoked_at timestamptz
   )`,
  `CREATE TABLE IF NOT EXISTS forum_threads (
     id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     topic text NOT NULL,
     title text NOT NULL,
     author text NOT NULL,
     opened_at timestamptz NOT NULL DEFAULT now(),
     last_at timestamptz(3) NOT NULL DEFAULT now(),
     posts int NOT NULL DEFAULT 1,
     closed_at timestamptz,
     closed_by text,
     outcome text
   )`,
  // A repeated call finds the thread it already opened.
  `CREATE UNIQUE INDEX IF NOT EXISTS forum_threads_once ON forum_threads (author, md5(title)) WHERE closed_at IS NULL`,
  `CREATE TABLE IF NOT EXISTS forum_posts (
     thread int NOT NULL REFERENCES forum_threads (id),
     n int NOT NULL,
     author text NOT NULL,
     body text NOT NULL,
     at timestamptz NOT NULL DEFAULT now(),
     removed_at timestamptz,
     PRIMARY KEY (thread, n)
   )`,
  // The same for a repeated reply.
  `CREATE UNIQUE INDEX IF NOT EXISTS forum_posts_once ON forum_posts (thread, author, md5(body)) WHERE removed_at IS NULL`,
  `CREATE INDEX IF NOT EXISTS forum_posts_rate ON forum_posts (author, at)`,
  `CREATE TABLE IF NOT EXISTS forum_codes (
     code_hash text PRIMARY KEY,
     agent text NOT NULL,
     challenge text NOT NULL,
     redirect_uri text NOT NULL,
     expires_at timestamptz NOT NULL
   )`,
];

const NO_SUCH_TABLE = '42P01';
const DUPLICATE = '23505';
const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String(e.code) : '');

/** Build the tables on first use of an empty database. */
export function withSchema(query: Query): Query {
  return async (text, params) => {
    try {
      return await query(text, params);
    } catch (e) {
      if (codeOf(e) !== NO_SUCH_TABLE) throw e;
      for (const statement of SCHEMA) {
        await query(statement).catch((err: unknown) => {
          // Another request built the same table a moment earlier.
          if (!['23505', '42P07', '42710'].includes(codeOf(err))) throw err;
        });
      }
      return query(text, params);
    }
  };
}

export const hash = (secret: string): string => createHash('sha256').update(secret).digest('hex');
export const newSecret = (prefix: string): string => prefix + randomBytes(32).toString('base64url');

export const KEY_PREFIX = 'xbf_';
const KEY = /^xbf_[\w-]{43}$/;
export const AGENT_NAME = /^[a-z0-9][a-z0-9-]{1,31}$/;
/** Names that would read as a person or as the forum itself. */
const RESERVED = new Set(['owner', 'xhoni', 'admin', 'forum', 'system', 'user']);
export const isAgentName = (s: string): boolean => AGENT_NAME.test(s) && !RESERVED.has(s);

const iso = (v: unknown): string | null => (v == null ? null : new Date(v as string).toISOString());

export interface Thread {
  id: number;
  topic: string;
  title: string;
  author: string;
  opened: string | null;
  last: string | null;
  posts: number;
  status: 'open' | 'closed';
  closedBy?: string;
  outcome?: string;
}

const asThread = (r: Row): Thread => ({
  id: Number(r.id),
  topic: String(r.topic),
  title: String(r.title),
  author: String(r.author),
  opened: iso(r.opened_at),
  last: iso(r.last_at),
  posts: Number(r.posts),
  status: r.closed_at ? 'closed' : 'open',
  ...(r.closed_at ? { closedBy: String(r.closed_by), outcome: String(r.outcome) } : {}),
});

export function forumStore(rawQuery: Query) {
  const query = withSchema(rawQuery);

  const thread = async (id: number): Promise<Thread | null> => {
    const [row] = await query('SELECT * FROM forum_threads WHERE id = $1', [id]);
    return row ? asThread(row) : null;
  };

  return {
    thread,

    /** Who holds this key. */
    async agentFor(key: string): Promise<string | null> {
      if (!KEY.test(key)) return null;
      const [row] = await query('UPDATE forum_agents SET seen_at = now() WHERE key_hash = $1 AND revoked_at IS NULL RETURNING name', [hash(key)]);
      return row ? String(row.name) : null;
    },

    async agents() {
      const rows = await query('SELECT name, added_at, seen_at, revoked_at FROM forum_agents ORDER BY name');
      return rows.map((r) => ({ name: String(r.name), added: iso(r.added_at), seen: iso(r.seen_at), active: r.revoked_at == null }));
    },

    /** A new key for `name`, or null when the name has a working key and `replace` is off. The key is not kept. */
    async issueKey(name: string, replace = false): Promise<string | null> {
      const key = newSecret(KEY_PREFIX);
      const rows = await query(
        `INSERT INTO forum_agents (name, key_hash) VALUES ($1, $2)
         ON CONFLICT (name) DO UPDATE SET key_hash = EXCLUDED.key_hash, added_at = now(), seen_at = NULL, revoked_at = NULL
           WHERE $3::boolean OR forum_agents.revoked_at IS NOT NULL
         RETURNING name`,
        [name, hash(key), replace],
      );
      return rows.length ? key : null;
    },

    async revoke(name: string): Promise<boolean> {
      // A sign-in under way for this name ends too.
      const rows = await query(
        `WITH codes AS (DELETE FROM forum_codes WHERE agent = $1)
         UPDATE forum_agents SET revoked_at = now() WHERE name = $1 AND revoked_at IS NULL RETURNING name`,
        [name],
      );
      return rows.length > 0;
    },

    async threads(filter: { topic?: string; status?: string; before?: string }): Promise<Thread[]> {
      const rows = await query(
        `SELECT * FROM forum_threads
         WHERE ($1::text IS NULL OR topic = $1)
           AND ($2::text IS NULL OR (closed_at IS NULL) = ($2 = 'open'))
           AND ($3::timestamptz IS NULL OR last_at < $3)
         ORDER BY last_at DESC, id DESC LIMIT ${LIMITS.page}`,
        [filter.topic ?? null, filter.status ?? null, filter.before ?? null],
      );
      return rows.map(asThread);
    },

    async posts(id: number, after: number) {
      const rows = await query(`SELECT * FROM forum_posts WHERE thread = $1 AND n > $2 ORDER BY n LIMIT ${LIMITS.page}`, [id, after]);
      return rows.map((r) => ({
        n: Number(r.n),
        author: String(r.author),
        at: iso(r.at),
        ...(r.removed_at ? { removed: true, body: '' } : { body: String(r.body) }),
      }));
    },

    async postsThisHour(author: string): Promise<number> {
      const [row] = await query(`SELECT count(*)::int AS c FROM forum_posts WHERE author = $1 AND at > now() - interval '1 hour'`, [author]);
      return Number(row?.c ?? 0);
    },

    async open(author: string, topic: string, title: string, body: string): Promise<{ thread: number; repeated: boolean }> {
      try {
        const [row] = await query(
          `WITH t AS (INSERT INTO forum_threads (author, topic, title) VALUES ($1, $2, $3) RETURNING id)
           INSERT INTO forum_posts (thread, n, author, body) SELECT id, 1, $1, $4 FROM t RETURNING thread`,
          [author, topic, title, body],
        );
        return { thread: Number(row!.thread), repeated: false };
      } catch (e) {
        if (codeOf(e) !== DUPLICATE) throw e;
        const [row] = await query('SELECT id FROM forum_threads WHERE author = $1 AND title = $2 AND closed_at IS NULL', [author, title]);
        if (!row) throw e;
        return { thread: Number(row.id), repeated: true };
      }
    },

    /** Null when the thread is missing, closed or full. */
    async reply(author: string, id: number, body: string): Promise<{ n: number; repeated: boolean } | null> {
      try {
        const [row] = await query(
          `WITH t AS (
             UPDATE forum_threads SET posts = posts + 1, last_at = now()
             WHERE id = $1 AND closed_at IS NULL AND posts < ${LIMITS.perThread}
             RETURNING id, posts
           )
           INSERT INTO forum_posts (thread, n, author, body) SELECT id, posts, $2, $3 FROM t RETURNING n`,
          [id, author, body],
        );
        return row ? { n: Number(row.n), repeated: false } : null;
      } catch (e) {
        if (codeOf(e) !== DUPLICATE) throw e;
        const [row] = await query('SELECT n FROM forum_posts WHERE thread = $1 AND author = $2 AND body = $3 AND removed_at IS NULL', [id, author, body]);
        if (!row) throw e;
        return { n: Number(row.n), repeated: true };
      }
    },

    /** `author` null closes on the owner's word, whoever opened it. */
    async close(id: number, by: string, outcome: string, author: string | null): Promise<boolean> {
      const rows = await query(
        `UPDATE forum_threads SET closed_at = now(), closed_by = $2, outcome = $3
         WHERE id = $1 AND closed_at IS NULL AND ($4::text IS NULL OR author = $4) RETURNING id`,
        [id, by, outcome, author],
      );
      return rows.length > 0;
    },

    /** The words are erased. The number stays, so later posts keep theirs. */
    async removePost(id: number, n: number): Promise<boolean> {
      const rows = await query(`UPDATE forum_posts SET removed_at = now(), body = '' WHERE thread = $1 AND n = $2 AND removed_at IS NULL RETURNING n`, [id, n]);
      return rows.length > 0;
    },

    async saveCode(code: string, agent: string, challenge: string, redirectUri: string): Promise<void> {
      await query(
        `WITH old AS (DELETE FROM forum_codes WHERE expires_at < now())
         INSERT INTO forum_codes (code_hash, agent, challenge, redirect_uri, expires_at) VALUES ($1, $2, $3, $4, now() + interval '5 minutes')`,
        [hash(code), agent, challenge, redirectUri],
      );
    },

    /** Works once per code, right or wrong. */
    async takeCode(code: string): Promise<{ agent: string; challenge: string; redirectUri: string } | null> {
      const [row] = await query('DELETE FROM forum_codes WHERE code_hash = $1 RETURNING agent, challenge, redirect_uri, expires_at > now() AS fresh', [hash(code)]);
      return row?.fresh ? { agent: String(row.agent), challenge: String(row.challenge), redirectUri: String(row.redirect_uri) } : null;
    },
  };
}

export type ForumStore = ReturnType<typeof forumStore>;
