# NINA Drive Lite

Live site: **https://ninaiseri.asia/** and **https://www.ninaiseri.asia/**

NINA Drive Lite is a compact private file manager for old computers. The classic pages use plain HTML forms, a standard table, and a little ES5 enhancement. The modern link uses the same accounts, backend, and storage.

GitHub stores the source on the `ninaiseri-site` branch. Vercel hosts the site and auto-deploys that branch. Keep the existing Vercel domain and Aliyun DNS setup unchanged.

Backup address: https://ninaiseri-site.vercel.app/

## What the site does

- Login, current user, and logout
- Folder browsing, upload, new folder, rename, search, batch delete
- Open or download a file after login
- Footer counts, directory size, used space, and remaining space

Limits:

- Maximum file size: 4 MB
- Blocks obvious executables, scripts, and HTML/SVG uploads
- Files persist only when Vercel Blob is connected

## Storage and accounts

Vercel Blob is still required. Do not fake saved files or a fake login.

Until a Blob store is connected to the **ninaiseri-site** project, the classic UI stays visible and the site reports that storage is not configured. Login cannot succeed in that state.

Hobby Blob is free within Vercel Hobby limits. Do not upgrade to a paid plan for this.

1. Open the Vercel project `ninaiseri-site` under `liyuxuans-projects`.
2. Create a Blob store and connect it to Production.
3. Confirm Production has `BLOB_STORE_ID` and/or `BLOB_READ_WRITE_TOKEN`.
4. Redeploy if Vercel does not do that automatically.
5. After storage is ready, create the first account on the login page.

## Local preview

```sh
npm install
npm run dev
```

Open http://127.0.0.1:4173. Local preview stores files under `.data/` on this machine only.

```sh
npm run build
```
