# Obsidian vault and DevOps Vol. 1

Study notes and post drafts live in an Obsidian vault on Xhoni's PC:
`C:\Users\xhoni\Vaults\XhoniBora.com [Blog]`. The site never reads the vault at build time.
`pnpm vault:publish` copies finished posts into this repo, and they are committed like any other change.

## Tracks

DevOps Vol. 1 has five tracks. Each is a folder in the vault and a `track` value on articles.

| Track id | Code | Vault folder | Colour |
| --- | --- | --- | --- |
| `aws` | `AWS` | `10_AWS` | `#67663c` |
| `azure` | `AZURE` | `20_Azure` | `#0070c0` |
| `gcp` | `GCP` | `30_GCP` | `#1e4e79` |
| `kubernetes` | `K8S` | `40_Kubernetes` | `#757070` |
| `linux` | `LINUX` | `50_Linux` | `#b2a1c7` |

The list lives in `TRACKS` in `src/consts.ts`. It drives:

- `track` in the notes schema (`src/content.config.ts`), validated against the ids above
- `/tracks/` (the Vol. 1 checklist) and `/tracks/<id>/` (articles per track)
- the DevOps Vol. 1 branch of the navigator, the desktop icon, and the command codes `DEVOPS`, `AWS`, `AZURE`, `GCP`, `K8S`, `LINUX`
- the `[AWS]` chip above article titles and in the article index

Set `done: true` on a track to tick its box on `/tracks/`.

## Publishing from the vault

```powershell
$env:VAULT_DIR = "C:\Users\xhoni\Vaults\XhoniBora.com [Blog]"
pnpm vault:publish -- --dry-run   # print what would change
pnpm vault:publish                # write src/content/notes/vault/<slug>.md and assets/
pnpm vault:publish -- --prune     # also delete articles whose vault note is gone
```

Needs Node 22.6 or later (the script runs TypeScript with `--experimental-strip-types`).

The script reads `70_Posts/*.md` notes with `type: post`:

| `post_status` | Result |
| --- | --- |
| `idea`, `drafting` | skipped |
| `ready` | written with `published: false`, visible in `pnpm dev` only |
| `published` | written with `published: true` |

Conversion rules are in `scripts/lib/obsidian.ts` and covered by `pnpm test`:

- `[[Note]]` links become site links when the target is another outgoing post, plain text otherwise
- `![[image.png]]` embeds are copied to `src/content/notes/vault/assets/` and dithered at build time like any local image
- callouts become quotes with a bold title; `check`, `ship`, `todo`, `question`, `private` and `post` callouts are removed
- `%% comments %%`, Bases and Dataview blocks are removed; `==highlight==` becomes `<mark>`
- a leading `# Title` is removed because the layout prints the title
- only `topic/<name>` tags are published, as `<name>`

Generated files carry `vaultSource` in frontmatter. Edit the vault note and re-run; do not edit files in `src/content/notes/vault/` by hand.

The vault's own copy of these rules is `90_System/Publishing to the Blog.md`.

## Code-along lessons

Practice repos for changes to this site live beside the vault in
`C:\Users\xhoni\Vaults\code-along-lessons\xhoni-blog\`. The vault links them from `95_Sources/Code-Along Lessons.md`.
