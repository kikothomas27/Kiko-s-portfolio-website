# Kiko Thomas portfolio

The public website lives in `dist/`. GitHub's `main` branch deploys automatically to Cloudflare Pages. The management window adds password-protected editing for works and shows, private drafts, previews, image/PDF upload, homepage selection, ordering and a recoverable recycle bin.

## Content and deployment

- `dist/content.json` is the original content fallback and first-login seed. After initialization, D1 is the source of truth; Git pushes do not overwrite the artist's edits.
- `functions/api/[[path]].js` implements authentication and content/media APIs.
- `dist/admin/` is the management interface; the public site opens it from the lower-right Manage button.
- `migrations/0001_cms.sql` initializes D1. Draft uploads are temporarily staged in D1 in bounded chunks. Publish commits images/PDFs to `dist/assets/` and the published content snapshot to `dist/content.json` in GitHub. Cloudflare deploys that commit automatically. Unpublished media require a session; published files remain in Git history even if later removed from the website.
- Build command: none. Output directory: `dist`. Functions directory: repository-root `functions`.

## Production setup (Kiko's account only)

1. Open Cloudflare account `1d8e73e15039c95d8a73a4b9eb6e9d7b`, Pages project `kiko-s-portfolio-website`.
2. Create a D1 database named `kiko-portfolio-content` and run both `migrations/0001_cms.sql` and `migrations/0002_github_media.sql` using the D1 console or Wrangler. Bind it to the Pages production environment as `DB` under Settings > Bindings.
3. Configure a fine-grained GitHub token as the Pages production secret `GITHUB_TOKEN`. Select only `kikothomas27/Kiko-s-portfolio-website`, with Contents read/write and Metadata read access. The repository owner may need to create this authorization because it is a personal-account repository. Do not use a broad personal CLI token or expose any token in browser code. R2 is not used.
4. Generate a salted password hash with `npm run password --silent`, piping a strong password via standard input from a secure source. Minimum 8 characters; prefer a long unique password. Output format: `100000:<salt>:<hash>`. Store the hash as the Pages **secret** `ADMIN_PASSWORD_HASH`. Do not commit the password, its hash, or `.dev.vars`.
5. Redeploy the GitHub commit after the bindings and secret exist. Preview deployments must use separate databases/secrets (or have no bindings), never the production data.
6. Open `/admin/`, log in, and verify the original five works and one exhibition. First login seeds existing content without changing what visitors see. Test with a draft, preview, then publish intended content only.
7. Confirm `/api/content` returns published content, anonymous edits return 401, uploaded files display after publication, and logout invalidates the session.

Changing the hash requires redeployment. To revoke existing sessions immediately, run `DELETE FROM sessions` in the D1 console. Sessions otherwise expire after eight hours. Login attempts are limited to ten per IP per fifteen minutes.

## Local development

```sh
npm ci
npm run db:local
# Create .dev.vars with a locally generated ADMIN_PASSWORD_HASH (never production credentials).
npm run dev
npm test
```

`wrangler.local.jsonc` is explicitly local-only; do not use it for deployment. Tests use isolated disposable D1 stores and mocked GitHub API calls (tests do not write to GitHub). Production bindings remain dashboard-managed to preserve the existing Pages configuration.

## Artist workflow

Manage → password → Works or Shows → select/add an item. Edit text, upload images, reorder using arrows, and optionally upload a show PDF. Save draft preserves private changes. Preview shows the current draft. Publish changes commits the public text and media to GitHub before updating the live content. The code uses a base tree and non-forced branch update so concurrent code pushes are not overwritten; retry publishing if GitHub changed. Changes in another editing window are detected rather than overwritten. Recycle-bin items can be restored and republished.

Images: JPEG, PNG or WebP, up to 20 MB each, at most 40 per item. PDF: up to 20 MB. The first image is the cover. Publish up to 10 newly uploaded files (30 MB total) at once. Draft uploads and recovery copies remain in D1; published copies are served from the GitHub-deployed Pages assets once deployment completes. Removed media remain stored for recovery; no automatic permanent deletion is performed. Text is plain text with paragraph breaks, not HTML.

## Remaining launch tasks

Cloudflare production database binding, GitHub publishing token, and password must be configured before management works online. The original domain is a separate DNS cutover; keep Squarespace DNS unchanged until the full records have been reviewed. The existing `noindex` setting is retained until the final site is approved for search indexing. The November artwork email assets are not part of this management change.

D1 database created in Kiko’s account: `kiko-portfolio-content` (`24fe40e8-d68a-46a0-af58-f6e3ccceab96`), production binding `DB`. No R2 subscription was enabled.
