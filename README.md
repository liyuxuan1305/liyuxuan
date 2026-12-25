# ninaiseri.asia 文件分享

Live site: **https://ninaiseri.asia/** and **https://www.ninaiseri.asia/**

Anyone can upload a file and get an unguessable share link. Anyone with the link can open the file in the browser when the type allows it, or download it. There is no public file listing.

GitHub stores the source on the `ninaiseri-site` branch. Vercel hosts the site and auto-deploys that branch. Aliyun DNS manages domain resolution. Keep the existing Vercel domain and DNS setup unchanged.

Backup address: https://ninaiseri-site.vercel.app/

## What the site does

- Chinese upload page at `/`
- Share page at `/f/<id>`
- Upload API at `POST /api/upload`
- File open/download at `/api/file?id=<id>`
- Optional delete with the token returned only to the uploader

Limits:

- Maximum file size: 4 MB
- Blocks obvious executables, scripts, and HTML/SVG uploads
- Best-effort upload rate limit per IP
- Files are stored in Vercel Blob, not in the static site files

## Storage Lee must provide

This Vercel project was a static site. Uploaded files persist only after a Vercel Blob store is connected to the **ninaiseri-site** project.

Hobby Blob is free within Vercel Hobby limits. Do not upgrade to a paid plan for this.

1. Open the Vercel project `ninaiseri-site` under `liyuxuans-projects`.
2. Create a Blob store. Private is preferred; public also works.
3. Connect the store to the `ninaiseri-site` project for Production.
4. Confirm Production has `BLOB_STORE_ID` (OIDC) and/or `BLOB_READ_WRITE_TOKEN`.
5. Redeploy Production if Vercel does not do that automatically.

Until that store is connected, `/api/health` reports `storageReady: false` and uploads fail instead of pretending to save files.

Do not change DNS, custom domains, or unrelated branches as part of this setup.

## Local preview and build

Install Node.js 22 or later, then from the project root:

```sh
npm install
npm run dev
```

Open http://127.0.0.1:4173. Local preview stores files under `.data/` on this machine only. Production never uses that folder.

```sh
npm run build
```

## GitHub and Vercel auto-deploy

1. This project uses the independent `ninaiseri-site` branch of `liyuxuan1305/liyuxuan`.
2. Vercel project settings stay: Framework Other, root `./`, build `npm run build`, output `dist`, production branch `ninaiseri-site`.
3. A commit to `ninaiseri-site` triggers a new deploy.

**Mainland China access:** Vercel has no mainland China region or edge nodes and does not guarantee mainland availability or performance.

## Current DNS targets

As recorded on 2026-12-12, the apex `@` A record is 216.198.79.1 and the `www` CNAME is 63a7a7d132b45d3b.vercel-dns-017.com. Apex connects directly to Production. Unrelated TXT records were left unchanged.
