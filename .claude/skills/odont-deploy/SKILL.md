---
name: odont-deploy
description: Deploy and verify the Odont atlas on Cloudflare (Worker with static assets, auto-deployed from GitHub main, custom domain odont.app). Use when shipping changes, when a Cloudflare build fails, when setting up www/other domains or e-mail routing, or when the user asks about hosting, the domain or the server.
---

# Deploy Odont

Normal path:
1. Verify locally first (skill `odont-verify`).
2. Commit with a clear message and `git push origin main`. Cloudflare Workers Builds runs `npm run build`
   then `npx wrangler deploy` (config `wrangler.jsonc`, Node from `.node-version`).
3. Wait 1–3 minutes, then `npm run check -- https://odont.app` and look at the screenshots.
   If the domain doesn't resolve locally, use Chrome `--host-resolver-rules=MAP odont.app <ip>` (see docs/DEPLOY.md).

When a build fails: ask the user to paste the Cloudflare build log (Workers & Pages → dental-anatomy-atlas →
Deployments). Reproduce with `npm ci && npm run build` in a fresh clone and `npx wrangler@4 deploy --dry-run`.
Never delete `wrangler.jsonc` (it prevents the Vite ≥ 6 auto-config error).

Things only the user can do in the dashboard (give them exact click paths): domains (`www.odont.app`:
Worker → Settings → Domains & Routes → Add → Custom domain), Email Routing, API tokens, rollbacks.
Never ask for or commit tokens; if a manual deploy is unavoidable they set `CLOUDFLARE_API_TOKEN` themselves.
Keep the privacy promise: no analytics, no third-party scripts.

Full reference: `docs/DEPLOY.md`.
