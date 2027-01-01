# Handoff — state of the project (last updated 2027-01-01)

## The user and how to work with them
- The owner is the project's dental expert; not a programmer, but technically curious.
- Messages are short, informal, sometimes typed on a phone. Infer intent generously,
  pick sensible defaults, ask only when it really changes the outcome (use concise multiple-choice).
- Explain results in plain language, without jargon; lead with the outcome. Show screenshots or videos —
  the user evaluates visually and often spots bugs on their own iPhone.
- Be honest about what was not verified (e.g. "tested in Chrome emulation, not on a real iPhone").
- They care about: professional look, phone experience, accuracy for dentists, free & non-profit, low cost.
- Be frugal with disk space and clean up temp files.

## Product
- **Odont** — https://odont.app (domain bought by the user at Cloudflare Registrar, Dec 2026).
  In-app name is now "Odont" with subtitle "3D dental anatomy atlas" (renamed 2026-12-05 as part of SEO).
- 433 structures (teeth FDI-numbered, bones, nerves incl. dental-anaesthesia branches, muscles,
  muscle attachments, vessels, lymph nodes, TMJ, glands/soft tissue, facial regions & neck triangles),
  61 bony landmarks (15 computed dental landmarks).
- Features: search (word-start matching, synonyms like IAN/TMJ/V3, FDI numbers), per-system
  Show/See-through/Hide, per-structure hide + L/R pickers, isolate, X-ray, view presets, landmarks,
  details with imported definition + "For dentists" notes, tooth facts, neighbours (touches / runs inside /
  close by, measured on the model, 3 per group, collapsible, "Show in 3D"), Back history (20 steps),
  pulsing highlight + fading of other nerves/vessels on selection, About & disclaimer page, first-visit
  notice, error boundary, WebGL context-loss recovery, phone bottom sheet (peek/half/full, swipe).
- Surgery prototype (impacted lower third molar, 9 animated steps) at `/#/surgery` — not linked; its
  clinical text needs review before it goes public.

## History (short)
1. 2026-11-29: research + surgery prototype (BodyParts3D jaw, wisdom-tooth removal animation), walkthrough video.
2. User redirected: launch an **anatomy-only atlas** first. Switched to Z-Anatomy data (Blender 3.6 pipeline),
   redesigned UI (soft-clean-ui), GitHub repo, Cloudflare.
3. Dental-syllabus research (Anatomical Society Core Syllabus for Dental Undergraduates, 2020) → added V2/V3
   anaesthesia nerves, computed landmarks, lymph nodes, ducts, neck muscles, attachments, regions.
4. Phone pass (iPhone sizes, touch targets, bottom sheet), About page, neighbours, Back, many bug fixes
   reported by the user (stuck hover label, X-ray crash hardening, details "+" parsing, About crash).
5. Instagram videos: 60 s story (1080×1920) and 30 s teaser (1320×2868), recorders in `pipeline/`.
6. 2026-12-01: odont.app live and verified with `tools/check.mjs`-equivalent run.
7. 2026-12-05: SEO overhaul (user: "double our findability on Google") — ~265 static pages with pictures,
   tooth numbering chart, sitemap, structured data, link preview, deep links `#s=<id>`, rename to Odont.
   Feature roadmap proposed in `docs/ROADMAP.md` (user asked for "the go-to app" for textbook visuals).
   See `docs/SEO.md` for the owner's to-dos (Search Console, Bing, www).
   Then three independent reviews (SEO audit, code review, dental-content check by separate agents) →
   fixed: broken tooth links, thin pages now noindex + out of sitemap (175 of 265 indexed), honest titles,
   sentence-based descriptions, wrong Wikipedia passages corrected, own text on tooth pages, note
   corrections (listed in docs/CONTENT.md for the user), hashchange/Escape bugs, Browse → page links.
   Deployed to main. Cloudflare had started injecting its Web Analytics beacon (breaks the no-tracking
   promise): blocked with `Cache-Control: no-transform` in `_headers`; the owner should also switch Web
   Analytics off in the Cloudflare dashboard.
8. 2026-12-05: user asked for "visual instead of text, like a children's book" + step-by-step explanations
   with linked highlighting → **Visual guides** (4 guides, app + picture-book pages). See docs/ROADMAP.md.

9. 2026-12-25 (overnight, "surprise me"): dental instruments modelled in Blender (`pipeline/build_instruments.py`) replace the
   stick tools in every procedure; the jaw moves (guide "How the jaw opens", "Open mouth" button, `docs/JAW.md`); the
   Caldwell-Luc flap peels; the extraction socket has the shape of the root (`src/atlas/socket.ts`); path-traced film in
   Blender (on `/guides/how-the-jaw-moves/`, `public/films/`; full size in `media/`, script `pipeline/film/`); teeth are really
   opened in the root canal and the filling (`src/atlas/access.ts`). The new texts are on the review list in `docs/CONTENT.md`.

10. 2026-12-26: owner OK ("look fine") → root canal + Caldwell-Luc public. Request: "students need visuals… more surgeries".
   Every step can be replayed, dragged and looked into (`src/atlas/player.ts`, `StepPlayer.tsx`), instruments have pictures.
   New: **dental implant at 36** (`src/surgery/implant.ts`, `tools/surgery/implant.ts`), with measured distances.
   Second: **root-end surgery (apicoectomy) at 23** (`src/surgery/apical.ts`, `tools/surgery/apical.ts`).
   Third: **impacted wisdom tooth 38** (`src/surgery/wisdomTooth.ts`, `tools/surgery/wisdom.ts`), replaces the old `third-molar`.
   Found on the way: on phones every guide was drawn too small and ~100 px too high (the card's height was taken off twice);
   fixed in `guideLayout` (`src/anatomy/camera.ts`), so the phone picture is now what the checks assume.
   Owner: "they look good but also get them reviewed on the fly" → implant + root-end surgery read by AI reviewers (text against
   sources, all pictures), clinical findings fixed, then published. Every new procedure gets such a review before it is public.
11. 2026-12-27: owner: "yes publish the wisdom tooth, then do more surgeries" → wisdom tooth 38 public. Then: **lower first molar 36 taken out by dividing its
   roots** (`src/surgery/sectionedMolar.ts`, `tools/surgery/sectioned.ts`), reviewed by two AI agents, public since 2027-01-01.
   Found on the way and fixed in published procedures too: the scalpel ran through the crown (extraction of 35), a corner of 38 showed
   through the jaw, emergency wording (wisdom tooth). Then: **sinus lift through the cheek wall with an implant at 26**
   (`src/surgery/sinusLift.ts`, `tools/surgery/lift.ts`), reviewed by two AI agents, public since 2027-01-01. More ideas: nerve blocks,
   flap designs, suturing.
12. 2027-01-01: owner's idea: **underlined words** that explain themselves and light up in 3D (hover on the PC, tap on the phone), in all
   procedures, guides and our notes; and **numbered injection points** in every numbing step.
13. 2027-01-01 (overnight): owner chose the voice ("american woman"): all 112 steps are recorded and live (`tools/voice/`). Sectioned
   molar and sinus lift published. Request: "improve the lecturing of the surgeries and add more… find some book… it should become
   a surgery library". → **"Test yourself"** in every procedure, the list is now a **surgery library** (fields, levels, best
   score). Main source for new surgeries: *Oral and Maxillofacial Surgery for the Clinician* (Springer/AOMSI 2021, **CC BY 4.0**;
   its drug doses contradict each other, so we show none), plus CC BY articles. Ranked plan: `docs/SURGERY.md` → "Library plan".

## Decisions & why
| Decision | Why |
|---|---|
| Z-Anatomy (CC BY-SA) as 3D source | Only free model with real V3/facial nerves + masticatory muscles; derived assets must stay CC BY-SA |
| Missing nerves drawn along companion arteries / schematically, labelled in UI | No free model has PSA/MSA/ASA/palatine/nasopalatine nerves |
| Landmarks computed (nerve entry points, mesh extremes) and labelled "Computed position" | Z-Anatomy lacks mandibular foramen, lingula, coronoid… anchors |
| Cloudflare **Worker with static assets** (not Pages) + `wrangler.jsonc` | The user's project was created as a Worker; auto-config needed Vite 6, config file avoids it |
| No analytics/cookies/third-party requests | Promised on About page; keeps it simple and private |
| Self-hosted Inter + Draco decoder | No third-party requests |
| Neighbours measured at runtime (three-mesh-bvh, ~50–250 ms) | No anatomical relations data available; geometric proximity is a useful guide |
| Videos at iPhone 17 Pro Max resolution | User's phone; asked explicitly |

## Waiting for the owner's yes (2027-01-01)
Hidden drafts, open with `https://odont.app/?drafts` → Surgeries; review lists in `docs/CONTENT.md`:
coronectomy (38), draining an abscess (36), closing a hole into the sinus (26), and the "What if it goes wrong?" cards in all surgeries
(shown while `SHOW_DRAFTS`). To publish one: checklist in `docs/SURGERY.md`/git history of the sinus lift (status, page text, pictures, voice, README).
Next candidates, researched but not built: surgical removal of a retained root, flap designs and suturing, crown lengthening.

## Backlog (ordered)
1. **SEO round 2026-12-10 (live):** procedure pages, Universal↔FDI, nerve-supply table, numbering quiz, muscles of
   mastication, pterygomandibular space, V3, 8 tooth comparisons, longer notes (214 URLs in the sitemap, IndexNow
   pinged). All new text AI-fact-checked, waiting for the owner's review (`docs/CONTENT.md`). See `docs/SEO.md`.
   Still blocked on the owner: Google Search Console (nothing is indexed yet).
1. **Waiting for the user:** Search Console + Bing verification (`docs/SEO.md`), pick the first roadmap
   feature (`docs/ROADMAP.md`), teaser end card with "odont.app", corrections contact for About (`SITE.contact` in `src/atlas/site.ts`; suggest
   Cloudflare Email Routing e.g. hello@odont.app → their inbox).
2. **Medical review** of `src/atlas/dental.ts` (notes, tooth facts, landmark notes) — by the user, ideally a lecturer.
3. `www.odont.app` has no DNS/custom domain yet (Worker → Settings → Domains & Routes → add custom domain).
4. Content gaps (not in any free model): maxillary sinus, third molars, fascial spaces as volumes,
   tensor/levator veli palatini, palatoglossus, styloglossus, lingual artery, pterygoid venous plexus,
   auriculotemporal nerve, pterygopalatine/otic/submandibular ganglia. See `docs/CONTENT.md`.
5. Ideas offered, not started: quiz mode ("click the mental foramen"), "Other resources" section in About,
   phone back-gesture integration with the Back history.
6. Known data issue: left parotid "touches" a *right* TMJ ligament — left/right naming mix-up in source data.

## Setting up a new machine
```bash
# 1. Tools: git, gh (logged in as serboba), Node 20, Google Chrome (for tests/videos), ffmpeg (videos only)
gh auth login
gh repo clone serboba/dental-anatomy-atlas && cd dental-anatomy-atlas
npm ci && npm run build

# 2. Design skills used for all UI work (private repo, same account)
gh repo clone serboba/design-skills ~/design-skills && ~/design-skills/install.sh
# Account-synced skills (docs, pptx, xlsx, …) arrive automatically with the Claude account.
# Optional, not needed here: security-audit (github.com/cloudflare/security-audit-skill).

# 3. Smoke test (two terminals)
npm run preview:local
npm run check            # expect "ALL CHECKS PASSED", then look at tools/out/*.png
```
Nothing else is needed to deploy: Cloudflare builds from GitHub. Blender is only needed to rebuild the
3D model (`docs/MODEL_PIPELINE.md`). The project skills in `.claude/skills/` load automatically.
