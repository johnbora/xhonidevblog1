// Run with: pnpm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildArticle,
  convertBody,
  convertCallouts,
  parseFrontmatter,
  readPostMeta,
  slugify,
  type ConvertContext,
} from './obsidian.ts';

const ctx: ConvertContext = {
  resolveLink: (target) => (target === 'First Deploy' ? '/notes/first-deploy/' : undefined),
  resolveImage: (name) => (name === 'missing.png' ? undefined : name.replaceAll(' ', '-').toLowerCase()),
};

describe('parseFrontmatter', () => {
  it('reads scalars, quoted strings and both list styles', () => {
    const { data, body } = parseFrontmatter(
      [
        '---',
        'type: post',
        'title: "S3: the basics"',
        "kicker: 'Lab notes'",
        'tags:',
        '  - type/post',
        '  - topic/s3',
        'aliases: [one, "two"]',
        'empty:',
        '---',
        'Body text',
      ].join('\r\n'),
    );
    assert.equal(data.type, 'post');
    assert.equal(data.title, 'S3: the basics');
    assert.equal(data.kicker, 'Lab notes');
    assert.deepEqual(data.tags, ['type/post', 'topic/s3']);
    assert.deepEqual(data.aliases, ['one', 'two']);
    assert.deepEqual(data.empty, []);
    assert.equal(body, 'Body text');
  });

  it('returns the whole text as body when there is no frontmatter', () => {
    assert.deepEqual(parseFrontmatter('# Hi'), { data: {}, body: '# Hi' });
  });
});

describe('slugify', () => {
  it('lowercases, drops punctuation and joins with hyphens', () => {
    assert.equal(slugify('S3 + CloudFront: First Deploy!'), 's3-cloudfront-first-deploy');
    assert.equal(slugify('  Café  systemd  '), 'cafe-systemd');
  });
});

describe('convertCallouts', () => {
  it('turns a callout header into a bold line', () => {
    assert.equal(convertCallouts('> [!docs] From the AWS docs\n> Buckets are global.'), '> **From the AWS docs**\n>\n> Buckets are global.');
  });

  it('uses the type as the title when none is given', () => {
    assert.equal(convertCallouts('> [!lab]-\n> ran it'), '> **Lab**\n>\n> ran it');
  });

  it('removes private callouts with their body', () => {
    const md = 'Before\n\n> [!check] Self-test\n> - [ ] one\n> - [ ] two\n\nAfter';
    assert.equal(convertCallouts(md), 'Before\n\nAfter');
  });
});

describe('convertBody', () => {
  it('drops private comments whole, even with code in them', () => {
    const clean = (md: string) => convertBody(md, ctx).markdown;
    assert.equal(clean('Before %% secret `key` more %% after'), 'Before  after');
    assert.equal(clean('A\n\n%%\nsecret\n```sh\nhidden %% x\n```\nsecret\n%%\n\nB'), 'A\n\nB');
    assert.equal(clean('A %% one `x` %% public %% two `y` %% B'), 'A  public  B');
  });

  it('keeps %% that is code and not a comment', () => {
    const md = 'Use `%%time` or:\n\n```mermaid\n%% a note %%\ngraph TD\n```\n\nEnd';
    assert.equal(convertBody(md, ctx).markdown, md);
  });

  it('hides the rest of the note when a comment is never closed, and warns', () => {
    const r = convertBody('Public\n\n%% secret `key`\n\nmore', ctx);
    assert.equal(r.markdown, 'Public');
    assert.equal(r.warnings.length, 1);
  });

  it('links to published posts and flattens other wikilinks', () => {
    const { markdown } = convertBody('See [[First Deploy]], [[IAM Basics|IAM]] and [[First Deploy#Step 2: Upload|step 2]].', ctx);
    assert.equal(markdown, 'See [First Deploy](/notes/first-deploy/), IAM and [step 2](/notes/first-deploy/#step-2-upload).');
  });

  it('rewrites image embeds and records them', () => {
    const r = convertBody('![[Bucket Policy.png|420]]\n\n![[diagram.svg|The flow]]', ctx);
    assert.equal(r.markdown, '![Bucket Policy](./assets/bucket-policy.png)\n\n![The flow](./assets/diagram.svg)');
    assert.deepEqual(r.images, ['Bucket Policy.png', 'diagram.svg']);
  });

  it('warns on missing images and note embeds', () => {
    const r = convertBody('![[missing.png]]\n![[Some Note]]', ctx);
    assert.equal(r.markdown, '');
    assert.equal(r.warnings.length, 2);
  });

  it('drops a leading H1 because the site prints the title', () => {
    assert.equal(convertBody('# My post\n\nText', ctx).markdown, 'Text');
    assert.equal(convertBody('Intro\n\n# Later H1', ctx).markdown, 'Intro\n\n# Later H1');
  });

  it('leaves code untouched', () => {
    const md = 'Use `[[not a link]]` here.\n\n```bash\necho "==x==" [[y]]\n```';
    assert.equal(convertBody(md, ctx).markdown, md);
  });

  it('drops comments, base blocks and converts highlights', () => {
    const md = 'Keep ==this==%% private %%.\n\n```base\nviews: []\n```\n\nEnd';
    assert.equal(convertBody(md, ctx).markdown, 'Keep <mark>this</mark>.\n\nEnd');
  });
});

describe('readPostMeta', () => {
  it('ignores notes that are not posts', () => {
    assert.equal(readPostMeta({ type: 'concept' }, 'x.md'), null);
  });

  it('keeps only topic/ tags and derives the slug from the title', () => {
    const meta = readPostMeta(
      { type: 'post', post_status: 'ready', title: 'Hello AWS', pubDate: '2026-12-04', track: 'aws', tags: ['type/post', 'track/aws', 'topic/iam'] },
      'Hello AWS.md',
    );
    assert.ok(meta);
    assert.equal(meta.slug, 'hello-aws');
    assert.deepEqual(meta.tags, ['iam']);
  });

  it('refuses a ready post with no date', () => {
    assert.throws(() => readPostMeta({ type: 'post', post_status: 'ready' }, 'x.md'), /pubDate/);
  });

  it('refuses an unknown status', () => {
    assert.throws(() => readPostMeta({ type: 'post', post_status: 'done' }, 'x.md'), /post_status/);
  });
});

describe('buildArticle', () => {
  it('writes Astro frontmatter and marks only published posts as published', () => {
    const meta = readPostMeta({ type: 'post', post_status: 'ready', title: 'A "quoted" title', pubDate: '2026-12-04', track: 'linux' }, 'a.md');
    assert.ok(meta);
    const out = buildArticle(meta, 'Body', '70_Posts/a.md');
    assert.match(out, /^---\ntitle: "A \\"quoted\\" title"\npubDate: "2026-12-04"\nslug: "a-quoted-title"\ntrack: "linux"\npublished: false\nvaultSource: "70_Posts\/a.md"\n---/);
    assert.ok(out.endsWith('Body\n'));
  });
});
