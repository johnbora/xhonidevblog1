# Hosting and publishing

## Where the site runs

Static build (`dist/`) served from a private S3 bucket through CloudFront (Origin Access Control),
TLS from ACM in us-east-1, DNS in Route 53. No server, no database.

The AWS resources are created once with the scripts in the AWS CLI deploy lesson
(`code-along-lessons\xhoni-blog\2026-12-04-aws-cli-deploy`), steps 1 to 7, using production names.

## How a post goes live

1. Write in the Obsidian vault, `70_Posts/`, `type: post`.
2. Set `post_status: published`.
3. `pnpm vault:publish` (see `docs/vault.md`), then `pnpm dev` to check it.
4. Commit and push to `main`.
5. `.github/workflows/deploy.yml` builds, syncs `dist/` to S3 and invalidates CloudFront.

Pull requests run the build and tests only.

## Cache headers

| Path | Cache-Control | Why |
| --- | --- | --- |
| `_astro/*`, `fonts/*` | `public,max-age=31536000,immutable` | File names carry a content hash or never change |
| everything else | `public,max-age=0,must-revalidate` | Same URL across builds |

## Repository variables the deploy job needs

`AWS_DEPLOY_ROLE_ARN`, `SITE_BUCKET`, `DISTRIBUTION_ID`. Until all exist the deploy job is skipped.
