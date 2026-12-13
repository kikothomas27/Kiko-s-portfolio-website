# Kiko Thomas portfolio

[Website](https://kiko-s-portfolio-website.pages.dev/) · [Manage](https://kiko-s-portfolio-website.pages.dev/admin/) · [Backup runs](https://github.com/kikothomas27/Kiko-s-portfolio-website/actions/workflows/portfolio.yml) · [中文架构与维护手册](docs/architecture.zh-CN.md)

This repository contains the public portfolio, the editor and the automatic backup of published work. Cloudflare Pages deploys `main` with no build command. Serve `dist/` and keep `functions/` at the repository root.

## For the artist

1. Open **Manage** below the footer and sign in. Choose **Works** or **Shows**. Search by title, select an existing entry or add one.
2. Enter a title and add at least one image before publishing. The first image is the cover. Each thumbnail shows its filename. Edit Caption under each image. Blank captions use the title. Captions follow the image when reordered. Use arrows to change the image order and **Move item earlier/later** to change list order.
3. For a show, optionally add a PDF or HTTPS link. Check **Feature this show on the homepage** to replace the featured show. The old show stays in Shows. Update its category manually if needed.
4. **Preview** includes unsaved edits. **Save draft** saves privately. **Publish changes** saves and publishes the entire workspace, including edits in the other tab. Check both lists first.
5. To remove an entry, move it to the recycle bin and publish. To bring it back, enable **Show recycle bin**, restore it and publish again. Sign out when finished.

## Where changes go

| Change | Edit here | What visitors see |
| --- | --- | --- |
| Art, exhibitions, order, featured show | Manage → Publish changes | The next page load reads the published D1 record |
| Logo, About, navigation, layout | [HTML](dist/index.html), [renderer](dist/app.js), [styles](dist/style.css), [assets](dist/assets/) | After a successful Pages deployment |
| Editor or API behavior | [Editor](dist/admin/admin.js), [dialog](dist/manage.js), [API](functions/api/%5B%5Bpath%5D%5D.js) | After deployment |
| Public backup | [Workflow](.github/workflows/portfolio.yml), [sync](scripts/sync.mjs), [GitHub writer](lib/github.js) | Copies the latest public state into Git. Does not import it into D1 |

**D1 is authoritative after initialization.** Editing [content.json](dist/content.json) alone will not update live D1 content. The next sync may replace that edit. Git history does not preserve drafts or every intermediate publication.

## Development

Use a recent Node.js version compatible with the locked Wrangler and Miniflare packages. Run from the repository root.

```sh
npm ci
npm run db:local
npm test
npm run dev
```

Before testing login, run `npm run password --silent`, enter a unique local password on standard input and send EOF. Store the resulting value as `ADMIN_PASSWORD_HASH=<hash>` in ignored `.dev.vars`. Do not reuse production credentials. The local database defined in [wrangler.local.jsonc](wrangler.local.jsonc) is disposable. Opening HTML directly skips the API.

Tests exercise authentication, draft isolation, uploads, publication, conflicts and mocked GitHub writes. For a manual check, sign in locally, preview a change, verify a private window still shows the old content, publish, reload and verify the new content. Test restore and sign out. Local publishing does not trigger the production backup.

## Production checklist

- Pages project **kiko-s-portfolio-website** uses production binding **DB** → **kiko-portfolio-content**. For a new database apply [schema](migrations/0001_cms.sql) then [media and lock](migrations/0002_github_media.sql). Never point previews at production data.
- Store **ADMIN_PASSWORD_HASH** as a production Secret and redeploy after changes. Keep credentials out of Git. The editor initializes an empty database from the deployed snapshot on first authenticated use.
- Enable GitHub Actions with repository contents write access for the backup job. No personal token or Pages GitHub secret is needed. Check the workflow after prolonged inactivity and run it manually if necessary.
- Keep the Pages hostname available even after connecting a custom domain. The sync script reads it directly and rejects redirects. The public HTML currently requests no indexing. Review that setting at launch.

See the [maintenance guide](docs/architecture.zh-CN.md) for routes, field mapping, data flow, failure recovery and domain cutover.
