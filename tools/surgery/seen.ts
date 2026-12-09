// Exact visibility in the real app: opens the walkthrough on a phone and a desktop screen, and in every step
// measures what that step must show with src/atlas/seen.ts (the live renderer, the live camera, the real
// interface on top). Writes docs/surgery/<id>/seen.md and one picture per step and screen into
// tools/out/surgery/seen-<screen>-<step>.png. Needs `npm run build && npm run preview:local` running.
import fs from 'node:fs';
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

export async function seenInApp(d: SurgeryDef, base = 'http://127.0.0.1:4173'): Promise<number> {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const outDir = path.join(ROOT, 'tools/out/surgery');
  fs.mkdirSync(outDir, { recursive: true });
  const steps = mainSteps(d);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
  const rows: string[] = [];
  let failed = 0;
  try {
    for (const layout of LAYOUTS) {
      const p = await b.newPage({ viewport: { width: layout.width, height: layout.height } });
      const errors: string[] = [];
      p.on('pageerror', (e: Error) => errors.push(e.message));
      for (let i = 0; i < steps.length; i++) {
        // a fresh load per step: the camera and the state come from the link alone
        await p.goto(`${base}/?seen#g=surgery-${d.id}/${i + 1}`);
        await p.waitForFunction((s: number) => document.querySelector('.atlas-seen')?.getAttribute('data-done') === String(s), i, { timeout: 300000 });
        const res: Score[] = await p.evaluate(() => (window as unknown as { __odontSurgery: { seen: () => Promise<Score[]> } }).__odontSurgery.seen());
        await p.screenshot({ path: path.join(outDir, `seen-${layout.name}-${i + 1}.png`) });
        for (const r of res) {
          const ok = r.score >= 1;
          if (!ok) failed++;
          const line = `${ok ? '✓' : '✗'} step ${i + 1} "${steps[i].scene.title}" (${layout.name}): ${r.what} — seen ${Math.round(r.seen * 100)}%, size ${Math.round(r.size * 100)}%`;
          console.log('  ' + line);
          rows.push(`- ${line}`);
        }
        if (errors.length) {
          console.log(`  ✗ page errors: ${errors.join('; ')}`);
          failed++;
        }
      }
      await p.close();
    }
  } finally {
    await b.close();
  }
  const doc = `# ${d.title}: what the viewer actually sees\n\nMeasured in the real app (\`npm run surgery -- seen ${d.id}\`, src/atlas/seen.ts): the live renderer and camera, with the\nstep card, labels and buttons on top. Each target is a probe (the same geometry the kit's visibility layer scores):\n**seen** = share of it clearly visible (in the picture, not behind anything solid, not under the interface);\n**size** = for a surface √(visible area / free screen area), for a curve its length on screen / the free diagonal.\nPass: seen ≥ 60% and size ≥ 20% (surface) or 25% (curve) for what the step operates on; seen ≥ 15% and size ≥ 8%\nfor 37 (to know where you are). Every target is measured in the middle of its own animation.\n\n${rows.join('\n')}\n`;
  const docDir = path.join(ROOT, 'docs/surgery', d.id);
  fs.mkdirSync(docDir, { recursive: true });
  fs.writeFileSync(path.join(docDir, 'seen.md'), doc);
  console.log(`  → docs/surgery/${d.id}/seen.md, pictures in tools/out/surgery/seen-*.png`);
  return failed ? 1 : 0;
}
