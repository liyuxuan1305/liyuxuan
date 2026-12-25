# NINA Drive

Live production stays on `ninaiseri-site` until Lee approves a production deploy.

- Modern UI: `/`
- Classic UI: `/lite`
- Anyone can upload. A share link can open or download the file.
- Login is only for the private file manager.

Permanent files belong in a private Cloudflare R2 bucket. Users, folders, shares, and quotas belong in Postgres. Do not store file bytes in Vercel, Git, or the browser.

If `DATABASE_URL` or R2 settings are missing on Vercel, the site shows an honest error and does not pretend to save files.

## Setup

See `docs/r2-setup.md`. Copy `.env.example` and fill values locally. Do not commit secrets.

```sh
npm install
npm run migrate
npm run dev
```

## Limits

- Site quota: 10 GB
- Anonymous file cap: 100 MB
- Logged-in file cap: 2 GB
- Plain form upload through Vercel: 4 MB
- Larger files use a short-lived R2 upload URL
