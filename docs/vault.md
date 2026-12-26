# Obsidian vault and DevOps Tracks (Vol. 1 & Vol. 2)

Study notes and post drafts live inside the unified `regnum-os` Obsidian vault on Xhoni's PC:
`C:\Users\xhoni\HQ\20_Vaults\regnum-os\20_Ventures\XhoniBora_Blog`. The site never reads the vault at build time.
`pnpm vault:publish` copies finished posts into this repo, and they are committed like any other change.

## Tracks

Ten DevOps tracks span two volumes. Each is a folder in the vault and a `track` value on articles.

### Vol. 1 · Cloud & OS Foundations

| Track id | Code | Vault folder | Colour |
| --- | --- | --- | --- |
| `aws` | `AWS` | `10_DevOps_Vol_1/10_AWS` | `#67663c` |
| `azure` | `AZURE` | `10_DevOps_Vol_1/20_Azure` | `#0070c0` |
| `gcp` | `GCP` | `10_DevOps_Vol_1/30_GCP` | `#1e4e79` |
| `kubernetes` | `K8S` | `10_DevOps_Vol_1/40_Kubernetes` | `#757070` |
| `linux` | `LINUX` | `10_DevOps_Vol_1/50_Linux` | `#b2a1c7` |

### Vol. 2 · Production Delivery & Operations

| Track id | Code | Vault folder | Colour |
| --- | --- | --- | --- |
| `containers` | `CONT` | `20_DevOps_Vol_2/21_Containers` | `#1d7a8a` |
| `terraform` | `TF` | `20_DevOps_Vol_2/22_Terraform` | `#6b4c9a` |
| `cicd` | `CICD` | `20_DevOps_Vol_2/23_CICD` | `#2f7d4a` |
| `observability` | `OBS` | `20_DevOps_Vol_2/24_Observability` | `#c46d1b` |
| `security` | `SEC` | `20_DevOps_Vol_2/25_Security` | `#a63232` |

The list lives in `TRACKS` in `src/consts.ts`. It drives:

- `track` in the notes schema (`src/content.config.ts`), validated against the ids above
- `/tracks/` (the Vol. 1 & Vol. 2 checklist) and `/tracks/<id>/` (articles per track)
- the DevOps Tracks branch of the navigator, the desktop icon, and the command codes `DEVOPS`, `AWS`, `AZURE`, `GCP`, `K8S`, `LINUX`, `CONT`, `TF`, `CICD`, `OBS`, `SEC`
- the `[AWS]` chip above article titles and in the article index

Set `done: true` on a track to tick its box on `/tracks/`.

## Publishing from the vault

```powershell
# Defaults to C:\Users\xhoni\HQ\20_Vaults\regnum-os\20_Ventures\XhoniBora_Blog when present
pnpm vault:publish -- --dry-run   # print what would change
pnpm vault:publish                # write src/content/notes/vault/<slug>.md and assets/
pnpm vault:publish -- --prune     # also delete articles whose vault note is gone

# Or override explicitly:
$env:VAULT_DIR = "C:\Users\xhoni\HQ\20_Vaults\regnum-os\20_Ventures\XhoniBora_Blog"
```

Needs Node 22.6 or later (the script runs TypeScript with `--experimental-strip-types`).

The script reads `70_Posts/*.md` notes with `type: post`:

| `post_status` | Result |
| --- | --- |
| `idea`, `drafting` | skipped |
| `ready` | written with `published: false`, visible in `pnpm dev` and on preview deployments |
| `published` | written with `published: true` |

Conversion rules are in `scripts/lib/obsidian.ts` and covered by `pnpm test`:

- `[[Note]]` links become site links when the target is another outgoing post, plain text otherwise
- `![[image.png]]` embeds are copied to `src/content/notes/vault/assets/` and dithered at build time like any local image
- a picture alone on its line becomes a wide figure; a line in italics right after it is its caption
- two pictures on neighbouring lines become one figure, split by a line the reader drags (before first, after second)
- a table of four columns or more is laid out wide
- callouts become quotes with a bold title; `check`, `ship`, `todo`, `question`, `private` and `post` callouts are removed
- `%% comments %%`, Bases and Dataview blocks are removed; `==highlight==` becomes `<mark>`
- a leading `# Title` is removed because the layout prints the title
- only `topic/<name>` tags are published, as `<name>`

`company: <record id>` in the frontmatter (for example `reduced`) puts that company's picture above the text.
A text that opens with a picture of its own keeps that one instead.

Generated files carry `vaultSource` in frontmatter. Edit the vault note and re-run; do not edit files in `src/content/notes/vault/` by hand.

The vault's own copy of these rules is `90_System/Publishing to the Blog.md`.

## Code-along lessons

Practice repos for changes to this site live beside the vault in
`C:\Users\xhoni\HQ\90_Archive\Experiments\code-along-lessons\xhoni-blog\`. The vault links them from `95_Sources/Code-Along Lessons.md`.
