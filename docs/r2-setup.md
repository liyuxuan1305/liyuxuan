# Cloudflare R2 and Postgres setup

Do not paste API keys, secrets, or passwords into chat. Put them only in Vercel environment variables or a local `.env` file that is not committed.

## 1. Cloudflare R2

1. Open https://dash.cloudflare.com and sign in or register.
2. Left nav: **Storage & databases > R2 > Overview**. Enable R2 only if the free tier checkout is required. Do not buy a paid add-on.
3. The private bucket already in use is `ninaiseri`. Leave public access off. Do not attach a public `r2.dev` URL.
4. Open the bucket, then **Settings > CORS Policy > Add CORS policy**. Allow:
   - `https://ninaiseri.asia`
   - `https://www.ninaiseri.asia`
   - the Vercel Preview origin used for testing
   - Methods: `GET`, `PUT`, `HEAD`, `POST`
   - Headers: `Content-Type`
   - Expose: `ETag`
5. Back on R2 **Overview**, under **Account Details**, click **Manage** next to **API Tokens**.
6. Create an Account API token with **Object Read & Write**, scoped to `ninaiseri` only.
7. Copy Access Key ID and Secret Access Key into Vercel yourself. Cloudflare will not show the secret again.
8. S3 endpoint: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`. Copy the account ID from the R2 dashboard. A one-character typo makes the TLS handshake fail with `EPROTO`.

## 2. Postgres

Create a free Neon Postgres database at https://console.neon.tech or from the Vercel Marketplace. Do not upgrade.

The app reads `DATABASE_URL`. Neon may also create `DATABASE_URL_UNPOOLED`; that extra name can stay unused.

## 3. Vercel environment variables

On project `ninaiseri-site`, set these names for Preview first. Do not change Production until Lee approves.

- `S3_ENDPOINT`
- `S3_ACCESS_KEY_ID`
- `S3_SECRET_ACCESS_KEY`
- `S3_BUCKET` = `ninaiseri`
- `S3_REGION` = `auto`
- `DATABASE_URL`
- `APP_URL` = `https://ninaiseri.asia`
- `SESSION_SECRET`

Leave existing variables in place. Do not change DNS or Vercel domains.

## 4. After the variables exist

Redeploy Preview. `/api/health` should report `storageReady: true`. Then test upload, share link, download, and delete on Preview only.
