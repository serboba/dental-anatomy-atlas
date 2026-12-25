# Deploy & hosting

## How it works today
- **Host:** Cloudflare, as a **Worker with static assets** named `dental-anatomy-atlas`
  (created by the user in the dashboard via *Workers & Pages → Create → Import a repository*).
- **CI:** Cloudflare *Workers Builds* is connected to GitHub `serboba/dental-anatomy-atlas`.
  Every push to `main` runs: `npm ci` → build command `npm run build` → deploy command `npx wrangler deploy`.
  Node version comes from `.node-version` (20).
- **Config:** `wrangler.jsonc` — serves `./dist` as static files; the only script, `worker/films.js`, runs for `/films/*` alone (Safari needs
  Range/206 answers to play video, static assets always send the whole file with 200). `workers_dev: true`.
  Its presence stops Wrangler's Vite auto-configuration, which failed with
  *"The version of Vite used in the project (5.4.x) cannot be automatically configured… at least 6.0.0"*.
  Don't delete it; if you ever upgrade to Vite 6+, keep the file anyway.
- **Headers:** `public/_headers` (Workers static assets honour it): models cached 1 day, draco 7 days,
  hashed `/assets/*` immutable.
- **Domain:** `odont.app` — registrar Cloudflare, DNS on Cloudflare (nameservers drew/nadia.ns.cloudflare.com),
  attached to the Worker as a custom domain (proxied A/AAAA records exist). HTTPS works.
  `www.odont.app` is **not** set up (no DNS record).
- Also reachable at `https://dental-anatomy-atlas.<account-subdomain>.workers.dev` (subdomain chosen by the user).

## Deploying
Just push to `main`. Watch it in the dashboard: *Workers & Pages → dental-anatomy-atlas → Deployments*.
Then verify the live site:
```bash
npm run check -- https://odont.app
```
A brand-new domain may not resolve on a machine's DNS yet. Workaround used before: point Chrome directly
at the Cloudflare IP — `--host-resolver-rules=MAP odont.app 104.21.84.71` (IP from
`curl -s -H 'accept: application/dns-json' 'https://cloudflare-dns.com/dns-query?name=odont.app&type=A'`).

## Manual deploy (only if CI is broken)
Needs a Cloudflare API token with *Workers Scripts: Edit* (ask the user to create it in the dashboard and
set it as an env var themselves — never paste tokens into chat or commit them):
```bash
npm run build
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… npx wrangler@4 deploy
npx wrangler@4 deploy --dry-run    # safe check without credentials: should "Read 26+ files from dist"
```
Or `npx wrangler login` (browser OAuth on the machine).

## Rollback
Dashboard → Deployments → pick an older version → *Rollback*. Or `git revert` + push.

## Adding www / other domains
Dashboard → Worker → *Settings → Domains & Routes → Add → Custom domain* → `www.odont.app`.
(Alternatively add `"routes": [{ "pattern": "odont.app", "custom_domain": true }, …]` to `wrangler.jsonc`;
the zone must be in the same Cloudflare account.)

## Things to keep true
- No Cloudflare Web Analytics / Zaraz / third-party scripts (About page promises no tracking).
- Every file < 25 MiB (Workers static assets limit). Current largest: `jaw.glb` 3.4 MB, `head.glb` 2.3 MB.
- Free plan is fine: static asset requests are free and unlimited.

## E-mail (suggested, not set up)
Cloudflare *Email Routing* on odont.app can forward e.g. `hello@odont.app` to the user's inbox (free) — use
it for the About page "Found a mistake?" contact so their personal address stays private.
