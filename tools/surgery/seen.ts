// Exact visibility in the real app: opens the walkthrough on a phone and a desktop screen, and in every step
// measures what that step must show with src/atlas/seen.ts (the live renderer, the live camera, the real
// interface on top). Writes docs/surgery/<id>/seen.md and one picture per step and screen into
// tools/out/surgery/seen-<screen>-<step>.png. Needs `npm run build && npm run preview:local` running.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { LAYOUTS } from '../../src/anatomy/camera.ts';
import { mainSteps } from '../../src/surgery/logic.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import { ROOT } from '../scene/model.ts';

interface Score {
  key: string;
  what: string;
  kind: string;
  shape: string;
  seen: number;
  size: number;
  score: number;
}

/** `pick`: where a step fails, measure each runner-up camera of the kit in the app and keep the best (written into
 *  public/models/surgery/<id>.json — rebuild afterwards). The fast model proposes cameras; the real renderer decides. */
export async function seenInApp(d: SurgeryDef, base = 'http://127.0.0.1:4173', pick = false, only?: number[]): Promise<number> {
  const kitPath = path.join(ROOT, 'public/models/surgery', `${d.id}.json`);
  const kitJson = JSON.parse(fs.readFileSync(kitPath, 'utf8'));
  let picked = 0;
  const { chromium } = createRequire(import.meta.url)('playwright');
  const outDir = path.join(ROOT, 'tools/out/surgery');
  fs.mkdirSync(outDir, { recursive: true });
  const steps = mainSteps(d);
  const rows: string[] = [];
  let failed = 0;
  // every step on every screen is its own job (a fresh page load), shared out over a few browsers at once
  const jobs = LAYOUTS.flatMap((layout) => steps.map((_, i) => ({ layout, i, lines: [] as string[] }))).filter((j) => !only || only.includes(j.i + 1));
  let next = 0;
  const worker = async () => {
    const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
    try {
      while (next < jobs.length) {
        const job = jobs[next++];
        const { layout, i } = job;
        const p = await b.newPage({ viewport: { width: layout.width, height: layout.height } });
        const errors: string[] = [];
        p.on('pageerror', (e: Error) => errors.push(e.message));
        // a fresh load per step: the camera and the state come from the link alone
        await p.goto(`${base}/?seen#g=surgery-${d.id}/${i + 1}`);
        await p.waitForFunction((s: number) => document.querySelector('.atlas-seen')?.getAttribute('data-done') === String(s), i, { timeout: 300000 });
        type Hooks = { __odontSurgery: { seen: () => Promise<Score[]>; view: (i: number) => number; camera: () => { position: number[] } } };
        const measure = (): Promise<Score[]> => p.evaluate(() => (window as unknown as Hooks).__odontSurgery.seen());
        const worst = (r: Score[]) => Math.min(...r.map((x) => x.score));
        let res: Score[] = await measure();
        if (pick && worst(res) < 1) {
          // try the runner-up cameras; wait for each camera move to settle before measuring
          const n: number = await p.evaluate(() => (window as unknown as Hooks).__odontSurgery.view(-1));
          let best = { k: -1, res };
          for (let k = 0; k < n; k++) {
            await p.evaluate((kk: number) => (window as unknown as Hooks).__odontSurgery.view(kk), k);
            await p.evaluate(async () => {
              const h = (window as unknown as Hooks).__odontSurgery;
              let last = '';
              for (let t = 0; t < 40; t++) {
                await new Promise((r) => setTimeout(r, 250));
                const now = h.camera().position.map((x) => x.toFixed(4)).join();
                if (now === last && t > 2) return;
                last = now;
              }
            });
            const r = await measure();
            if (worst(r) > worst(best.res) + 0.02) best = { k, res: r };
          }
          await p.evaluate((kk: number) => (window as unknown as Hooks).__odontSurgery.view(kk), best.k);
          await p.waitForTimeout(2500);
          res = best.res;
          if (best.k >= 0) {
            const v = kitJson.views[i];
            const cls = layout.name as 'phone' | 'desktop';
            const prev = v[cls];
            v[cls] = v.alt[cls][best.k];
            v.alt[cls][best.k] = prev;
            v.picked = { ...(v.picked ?? {}), [cls]: `runner-up ${best.k + 1} (exact score ${worst(best.res).toFixed(2)})` };
            picked++;
            console.log(`  → step ${i + 1} (${layout.name}): picked runner-up camera ${best.k + 1} by the exact score`);
          }
        }
        await p.screenshot({ path: path.join(outDir, `seen-${layout.name}-${i + 1}.png`) });
        for (const r of res) {
          const ok = r.score >= 1;
          if (!ok) failed++;
          const line = `${ok ? '✓' : '✗'} step ${i + 1} "${steps[i].scene.title}" (${layout.name}): ${r.what} — seen ${Math.round(r.seen * 100)}%, size ${Math.round(r.size * 100)}%`;
          console.log('  ' + line);
          job.lines.push(`- ${line}`);
        }
        if (errors.length) {
          console.log(`  ✗ page errors: ${errors.join('; ')}`);
          failed++;
        }
        await p.close();
      }
    } finally {
      await b.close();
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, jobs.length, os.availableParallelism()) }, worker));
  for (const j of jobs) rows.push(...j.lines);
  if (pick && picked) {
    fs.writeFileSync(kitPath, JSON.stringify(kitJson));
    console.log(`  → ${picked} camera(s) picked by the exact score, written to public/models/surgery/${d.id}.json — run npm run build`);
  }
  if (only) return failed ? 1 : 0; // (the written report is always about all steps)
  const doc = `# ${d.title}: what the viewer actually sees\n\nMeasured in the real app (\`npm run surgery -- seen ${d.id}\`, src/atlas/seen.ts): the live renderer and camera, with the\nstep card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):\n**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);\n**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.\nPass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%\nfor 37 (to know where you are). Every target is measured in the middle of its own animation.\n\n${rows.join('\n')}\n`;
  const docDir = path.join(ROOT, 'docs/surgery', d.id);
  fs.mkdirSync(docDir, { recursive: true });
  fs.writeFileSync(path.join(docDir, 'seen.md'), doc);
  console.log(`  → docs/surgery/${d.id}/seen.md, pictures in tools/out/surgery/seen-*.png`);
  return failed ? 1 : 0;
}
