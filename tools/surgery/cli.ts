// Check and preview surgeries (src/surgery).
//
//   npm run surgery -- check [id] [--strict]   structure, main walkthrough, 3D references, anatomy facts on the model,
//                                              then a TLA+ model check of EVERY possible step order (statechart skill):
//                                              writes docs/surgery/<id>/{chart.mmd,report.md,<Module>.tla}
//   npm run surgery -- shots <id> [--size 1200x800]   one picture per main step → tools/out/surgery/<id>-<n>.png
//                                              (needs `npm run build && npm run preview:local` running)
//   npm run surgery -- kit <id>                measure the 3D kit (flap, incision, bone window, section, sutures) on the
//                                              model → public/models/surgery/<id>.json, with its anatomy checks
//   npm run surgery -- seen <id> [--pick] [--steps 3,8] [--url U]  EXACT visibility in the real app (phone + desktop): every step's targets
//                                              scored in the live renderer → docs/surgery/<id>/seen.md (needs preview)
//   npm run surgery -- guide <id>              print the steps as a #scene= guide JSON (for the app / scene shot)
//
// Exit 0 = all good, 1 = a rule breaks / a check fails, 2 = bad input.
import { tasksOf } from '../../src/surgery/turn.ts';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as THREE from 'three';
import { SURGERIES } from '../../src/surgery/index.ts';
import { lint, toGuide, toTla, unguardedPreconditions, walk } from '../../src/surgery/logic.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import { parseDir } from '../../src/anatomy/frame.ts';
import { Model, ROOT, round } from '../scene/model.ts';

const args = process.argv.slice(2);
const cmd = args.shift();
const strict = args.includes('--strict');
const sizeArg = args.includes('--size') ? args[args.indexOf('--size') + 1] : '1200x800';
const ids = args.filter((a, i) => !a.startsWith('--') && !['--size', '--steps', '--url'].includes(args[i - 1]));
const pick = (): SurgeryDef[] => {
  const list = ids.length ? SURGERIES.filter((s) => ids.includes(s.id)) : SURGERIES;
  if (!list.length) {
    console.error(`unknown surgery ${ids.join(', ')} — known: ${SURGERIES.map((s) => s.id).join(', ')}`);
    process.exit(2);
  }
  return list;
};
const moduleName = (d: SurgeryDef) => d.id.replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase()).replace(/[^A-Za-z]/g, '');

if (cmd === 'check') process.exit(await check(pick()));
else if (cmd === 'guide') console.log(JSON.stringify(toGuide(pick()[0])));
else if (cmd === 'kit') process.exit(await kit(pick()[0]))
else if (cmd === 'shots') process.exit(shots(pick()[0]));
else if (cmd === 'seen') process.exit(await (await import('./seen.ts')).seenInApp(pick()[0], args.includes('--url') ? args[args.indexOf('--url') + 1] : undefined, args.includes('--pick'), args.includes('--steps') ? args[args.indexOf('--steps') + 1].split(',').map(Number) : undefined));
else {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  process.exit(cmd ? 2 : 0);
}

async function kit(d: SurgeryDef): Promise<number> {
  const { buildKit } = await import('./kit.ts');
  const rep = await buildKit(d);
  console.log(`kit ${d.id}: ${JSON.stringify(rep.kit.stats)}`);
  for (const c of rep.checks) console.log(`  ${c.ok ? '✓' : '✗'} [${c.layer}] ${c.what}${c.value !== undefined ? `: ${c.value}${c.unit ? ' ' + c.unit : ''}` : ''}`);
  return rep.checks.every((c) => c.ok) ? 0 : 1;
}

async function check(list: SurgeryDef[]): Promise<number> {
  const model = await Model.load();
  const centres = model.toothCentres();
  const fdis = new Set(model.structures.filter((s) => s.fdi).map((s) => s.fdi));
  const bases = new Set(model.structures.map((s) => s.base));
  const lms = new Set(model.landmarks.map((l) => l.id));
  let worst = 0;
  for (const d of list) {
    console.log(`\n== ${d.title} (${d.id})`);
    const problems: string[] = [...lint(d)];
    // every picture reference must exist in the model
    for (const st of d.steps) {
      for (const g of st.scene.groups) {
        for (const id of g.ids ?? []) if (!model.byId.has(id)) problems.push(`${st.action}: no structure "${id}" (npm run scene -- find …)`);
        for (const b of g.bases ?? []) if (!bases.has(b)) problems.push(`${st.action}: no structure named "${b}"`);
        for (const f of g.fdi ?? []) if (!fdis.has(f)) problems.push(`${st.action}: no tooth ${f}`);
        for (const l of g.landmarks ?? []) if (!lms.has(l)) problems.push(`${st.action}: no landmark "${l}"`);
      }
      for (const id of st.atRisk ?? []) if (!model.byId.has(id)) problems.push(`${st.action}: atRisk "${id}" is not a structure`);
      if (st.scene.look && !parseDir(st.scene.look, centres)) problems.push(`${st.action}: unknown look "${st.scene.look}"`);
    }
    const w = walk(d);
    problems.push(...w.errors);
    console.log(problems.length ? problems.map((p) => `  ✗ ${p}`).join('\n') : `  ✓ structure, 3D references and the ${w.states.length - 1}-step walkthrough`);
    if (problems.length) worst = Math.max(worst, 1);

    // "Test yourself": one right answer each, no two answers alike
    const tasks = tasksOf(d), odd = tasks.filter((t) => t.choices.length < 2 || new Set(t.choices.map((c) => c.text)).size < t.choices.length || t.choices.filter((c) => c.right).length !== 1);
    console.log(odd.length ? odd.map((t) => `  ✗ question with no single right answer: ${JSON.stringify(t.choices.map((c) => c.text))}`).join('\n') : `  ✓ ${tasks.length} questions, each with one right answer`);
    if (odd.length) worst = Math.max(worst, 1);

    // would the rules notice a forgotten precondition? (mutation test, no TLC needed)
    const loose = unguardedPreconditions(d);
    console.log(loose.length ? `  ! no rule would catch these preconditions being forgotten (add a rule, or drop them if not needed):\n${loose.map((x) => `      - ${x}`).join('\n')}` : '  ✓ every precondition is guarded by a safety rule');

    // facts the model must agree with for the pictures to be truthful
    for (const f of d.anatomy ?? []) {
      const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
      const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
      model.bvh(f.a).closestPointToGeometry(model.geometries.get(f.b)!, new THREE.Matrix4(), t1, t2);
      const mm = round(t1.distance * 10, 1);
      const ok = (f.minMm === undefined || mm >= f.minMm) && (f.maxMm === undefined || mm <= f.maxMm);
      console.log(`  ${ok ? '✓' : strict ? '✗' : '!'} model: ${f.a} ↔ ${f.b} = ${mm} mm (${f.minMm !== undefined ? `≥ ${f.minMm}` : ''}${f.maxMm !== undefined ? ` ≤ ${f.maxMm}` : ''} mm) — ${f.why}`);
      if (!ok && strict) worst = Math.max(worst, 1);
    }

    // every possible order of steps, checked against every rule
    const out = path.join(ROOT, 'docs/surgery', d.id);
    const work = path.join(ROOT, 'tools/out/surgery', d.id);
    fs.rmSync(work, { recursive: true, force: true });
    fs.mkdirSync(work, { recursive: true });
    const mod = moduleName(d);
    const { tla, cfg } = toTla(d, mod);
    fs.writeFileSync(path.join(work, `${mod}.tla`), tla);
    fs.writeFileSync(path.join(work, `${mod}.cfg`), cfg);
    fs.writeFileSync(
      path.join(work, 'view.mjs'),
      `import { SURGERIES } from ${JSON.stringify(path.join(ROOT, 'src/surgery/index.ts'))};
const d = SURGERIES.find((x) => x.id === ${JSON.stringify(d.id)});
const titles = Object.fromEntries(d.steps.map((s) => [s.action, s.scene.title.toLowerCase() + (s.optional ? ' (alternative)' : '')]));
export const title = d.title;
export const state = (v) => d.describe(v);
export const step = (action) => (action === 'Done' ? null : titles[action] ?? action);
`,
    );
    const r = spawnSync(path.join(ROOT, 'tools/statechart.sh'), [`${mod}.tla`, '--config', `${mod}.cfg`, '--view', 'view.mjs', '--out', 'chart'], { cwd: work, encoding: 'utf8' });
    const report = path.join(work, 'chart/report.md');
    if (r.status === 2 || !fs.existsSync(report)) {
      console.log(`  ✗ statechart failed (exit ${r.status}):\n${r.stderr || r.stdout}`);
      worst = 2;
      continue;
    }
    fs.mkdirSync(out, { recursive: true });
    fs.copyFileSync(path.join(work, `${mod}.tla`), path.join(out, `${mod}.tla`));
    fs.copyFileSync(report, path.join(out, 'report.md'));
    if (fs.existsSync(path.join(work, 'chart/chart.mmd'))) {
      const mmd = fs.readFileSync(path.join(work, 'chart/chart.mmd'), 'utf8');
      fs.writeFileSync(path.join(out, 'chart.mmd'), mmd);
      // GitHub draws Mermaid in Markdown: the chart is readable straight from the repository
      fs.writeFileSync(path.join(out, 'chart.md'), `# ${d.title}\n\nEvery state the procedure can be in (generated by \`npm run surgery -- check ${d.id}\`; all safety rules hold in each).\n\n\`\`\`mermaid\n${mmd.trim()}\n\`\`\`\n`);
    }
    const text = fs.readFileSync(report, 'utf8');
    const holdsLine = text.match(/## Rules that hold\n([^\n]*)/)?.[1] ?? '';
    const broken = [...text.matchAll(/^## (\w+) breaks/gm)].map((m) => m[1]);
    const reached = text.match(/TLC reached (\d+) states/)?.[1];
    console.log(`  ${broken.length ? '✗' : '✓'} model check: ${reached} reachable states, every order of the ${d.steps.length} steps — ${broken.length ? `BROKEN: ${broken.join(', ')} (see docs/surgery/${d.id}/report.md)` : `all ${d.rules.length} rules hold`}${holdsLine ? ` [${holdsLine}]` : ''}`);
    if (broken.length) worst = Math.max(worst, 1);
    // the kit's geometric layers (region, anatomy, mechanics, visibility), computed by `surgery -- kit`
    if (d.field) {
      const kitPath = path.join(ROOT, 'public/models/surgery', `${d.id}.json`);
      if (!fs.existsSync(kitPath)) {
        console.log(`  ✗ no 3D kit — run: npm run surgery -- kit ${d.id}`);
        worst = Math.max(worst, 1);
      } else {
        const kit = JSON.parse(fs.readFileSync(kitPath, 'utf8')) as { checks: { layer: string; what: string; ok: boolean; value?: number; unit?: string }[] };
        const srcAge = Math.max(...['src/surgery', 'tools/surgery'].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir)).map((f) => fs.statSync(path.join(ROOT, dir, f)).mtimeMs)));
        if (fs.statSync(kitPath).mtimeMs < srcAge) console.log(`  ! the 3D kit is older than the surgery code — rebuild: npm run surgery -- kit ${d.id}`);
        const layers = [...new Set(kit.checks.map((c) => c.layer))];
        const lines: string[] = [];
        for (const layer of layers) {
          const cs = kit.checks.filter((c) => c.layer === layer);
          const bad = cs.filter((c) => !c.ok);
          console.log(`  ${bad.length ? '✗' : '✓'} ${layer}: ${cs.length - bad.length}/${cs.length} checks pass${bad.length ? ' — ' + bad.map((c) => c.what).join('; ') : ''}`);
          lines.push(`\n### ${layer}\n`);
          for (const c of cs) lines.push(`- ${c.ok ? '✓' : '✗'} ${c.what}${c.value !== undefined ? `: ${c.value}${c.unit ? ' ' + c.unit : ''}` : ''}`);
          if (bad.length) worst = Math.max(worst, 1);
        }
        fs.appendFileSync(path.join(out, 'report.md'), `\n## 3D checks (field, mechanics, visibility)\n\nFrom \`npm run surgery -- kit ${d.id}\`: the gum is a discrete mesh owned tooth by tooth, every movement is collision-checked, every step is checked for visibility on desktop and phone.\n${lines.join('\n')}\n`);
      }
    }
    console.log(`  → docs/surgery/${d.id}/chart.mmd, report.md`);
  }
  return worst;
}

function shots(d: SurgeryDef): number {
  const dir = path.join(ROOT, 'tools/out/surgery');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${d.id}.json`);
  const guide = toGuide(d);
  fs.writeFileSync(file, JSON.stringify(guide));
  let failed = 0;
  guide.steps.forEach((_, i) => {
    const png = path.join(dir, `${d.id}-${i + 1}.png`);
    const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/scene/cli.ts'), 'shot', file, '--step', String(i + 1), '--out', png, '--size', sizeArg], { encoding: 'utf8' });
    const res = r.status === 0 ? JSON.parse(r.stdout) : null;
    const missing = res?.scene?.missing ?? [];
    console.log(`${r.status === 0 && !missing.length && !res.errors.length ? '✓' : '✗'} step ${i + 1}: ${png}${missing.length ? ` missing ${missing.join(', ')}` : ''}${res?.errors?.length ? ` errors ${res.errors.join('; ')}` : ''}${r.status ? ` ${r.stderr.trim()}` : ''}`);
    if (r.status !== 0 || missing.length) failed++;
  });
  return failed ? 1 : 0;
}
