# ninaiseri.asia

The live site at **https://ninaiseri.asia/** and **https://www.ninaiseri.asia/** is currently a blank page. The previous personal-site content has been cleared so a full redo can start from empty. New content will be added later.

GitHub stores the source on the `ninaiseri-site` branch. Vercel hosts the site and auto-deploys that branch. Aliyun DNS manages domain resolution. No VPS is required.

Backup address: https://ninaiseri-site.vercel.app/

## Local preview and build

Install Node.js 18 or later, then from the project root:

```sh
npm run dev
```

Open http://127.0.0.1:4173. Press Ctrl+C in the preview terminal to stop. You can also open `public/index.html` directly.

```sh
npm run build
```

The build checks the blank page and local assets, then copies `public/` to `dist/`.

## GitHub and Vercel auto-deploy

1. This project uses the independent `ninaiseri-site` branch of `liyuxuan1305/liyuxuan`. Source includes `public/`, `scripts/`, `package.json`, `vercel.json`, `.gitignore`, `.vercelignore`, and this document. Do not upload `sites/`, `outputs/`, `.vercel/`, or any account credentials.
2. In Vercel, import `https://github.com/liyuxuan1305/liyuxuan/tree/ninaiseri-site`.
3. Use this configuration. Root `vercel.json` already declares the build command and output directory.

| Vercel option | Value |
| --- | --- |
| Framework Preset | Other |
| Root Directory | repository root `./` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Production Branch | `ninaiseri-site` |
| Environment Variables | none required |

4. Wait until the deployment status is **Ready**.
5. After the GitHub integration is connected, a commit to the production branch triggers a new deploy. If a deploy fails, check the Vercel Deployments logs.

GitHub auto-deploy is provided by the Vercel integration. No separate GitHub Actions publish job is required.

## Domain binding

Keep the existing Vercel domain and Aliyun DNS setup. Do not change DNS, Vercel project settings, or unrelated branches as part of ordinary content updates.

**Mainland China access:** Vercel has no mainland China region or edge nodes and does not guarantee mainland availability or performance.

Official references:

- [Vercel: project configuration](https://vercel.com/docs/project-configuration/vercel-json)
- [Vercel: GitHub auto-deploy](https://vercel.com/docs/git/vercel-for-github)
- [Vercel: custom domains](https://vercel.com/docs/domains/set-up-custom-domain)
- [Vercel: mainland China access](https://vercel.com/docs/regions#access-from-mainland-china)

## Current DNS targets

As recorded on 2026-12-12, the apex `@` A record is 216.198.79.1 and the `www` CNAME is 63a7a7d132b45d3b.vercel-dns-017.com. Apex connects directly to Production. Unrelated TXT records were left unchanged.
