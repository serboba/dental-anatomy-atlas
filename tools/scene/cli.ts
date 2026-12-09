// Agent tool: ask the 3D atlas model where things are, how far apart they are, which way is "buccal of 38",
// where a camera should stand — and take a picture of a scene to check the result.
//
//   npm run scene -- <command> [args]        (or: node tools/scene/cli.ts <command> [args])
//
// Commands (positions are atlas cm: +x patient's left, +y up, +z forward; distances printed in mm):
//   find <words…>                    structures + landmarks matching a name, abbreviation (IAN) or FDI (38)
//   info <id>                        system, side, FDI, size, bounding box, centre (+ dental frame for teeth)
//   dirs <fdi>                       mesial / distal / buccal / lingual / occlusal / apical unit vectors
//   axis <fdi> [--vs <fdi>]         long axis of a tooth, tilt from vertical, angle to another tooth (Winter's
//                                    angle: 38 vs 37 — ~0 vertical, 11–79° mesioangular, ~90° horizontal)
//   near <ref> [--mm 4] [--system s] structures within N mm of a structure, landmark or point
//   dist <refA> <refB>               closest distance and the closest point on each
//   ray <target> --from <ref> --dir <dir>   first hit on <target> along a direction (e.g. buccal@38)
//   surface <target> --near <ref>    closest point on <target>'s surface to a reference
//   frame <ref…> --dir <dir> [--margin 1.15] [--aspect 1.6]   camera {position, target} framing the refs
//   shot <scene.json> [--out f.png] [--size 1200x800] [--base URL]   picture of a scene (needs `npm run preview:local`)
//
// <ref> = structure id, landmark id (lm_…), FDI number (38) or a point "x,y,z".
// <dir> = anterior|posterior|superior|inferior|left|right, a tooth direction "buccal@38", blends "buccal+occlusal@38",
//         or a vector "x,y,z". See docs/SURGERY.md.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as THREE from 'three';
import { parseDir, toothFrame, type Vec3 } from '../../src/anatomy/frame.ts';
import { SYNONYMS } from '../../src/atlas/systems.ts';
import { Model, ROOT, round, v3 } from './model.ts';

const args = process.argv.slice(2);
const cmd = args.shift();
const flag = (name: string, def?: string) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const out = (x: unknown) => console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 1).replace(/\n\s*(?=[\d\-\]])/g, ' '));
const die = (msg: string): never => {
  console.error(msg);
  process.exit(2);
};
const mm = (cm: number) => round(cm * 10, 1);
/** Search words dentists use that are not in the structure names. */
const EXTRA: Record<string, string[]> = {
  wisdom: ['third molar'],
  'wisdom tooth': ['third molar'],
  eight: ['third molar'],
  psa: ['posterior superior alveolar'],
  msa: ['middle superior alveolar'],
  gum: ['gingiva'],
  jaw: ['mandible', 'maxilla'],
  'lower jaw': ['mandible'],
  'upper jaw': ['maxilla'],
};

if (!cmd || cmd === 'help' || cmd === '--help') {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  process.exit(0);
}

if (cmd === 'shot') await shot();
else await query();

async function query() {
  const m = await Model.load();
  const centres = m.toothCentres();
  const byFdi = new Map(m.structures.filter((s) => s.fdi).map((s) => [String(s.fdi), s.id]));
  const lmById = new Map(m.landmarks.map((l) => [l.id, l]));

  /** A reference → a structure id (mesh) and/or a point. */
  const ref = (r: string): { id?: string; point: THREE.Vector3; label: string } => {
    const id = byFdi.get(r) ?? r;
    if (m.geometries.has(id)) {
      const c = m.geometries.get(id)!.boundingBox!.getCenter(new THREE.Vector3());
      return { id, point: c, label: m.byId.get(id)?.name ?? id };
    }
    const lm = lmById.get(r);
    if (lm) return { point: new THREE.Vector3(...lm.position), label: lm.name };
    const v = r.split(',').map(Number);
    if (v.length === 3 && v.every(Number.isFinite)) return { point: new THREE.Vector3(...v), label: r };
    return die(`unknown reference "${r}" — try: npm run scene -- find ${r}`);
  };
  const dir = (s: string | undefined) => {
    if (!s) return die('missing --dir');
    const d = parseDir(s, centres);
    return d ? new THREE.Vector3(...d) : die(`unknown direction "${s}"`);
  };

  switch (cmd) {
    case 'find': {
      const q = args.join(' ').toLowerCase().trim();
      if (!q) die('find <words>');
      const terms = [q, ...(SYNONYMS[q] ?? []), ...(EXTRA[q] ?? [])];
      // short words (ian, psa) must start a word: "ian" is not "triangle"
      const has = (name: string, t: string) => (t.length <= 3 ? new RegExp(`(^|[^a-z0-9])${t.replace(/[^a-z0-9 ]/g, '')}`).test(name) : name.includes(t));
      const hit = (raw: string) => {
        const name = raw.toLowerCase();
        return terms.some((t) => has(name, t)) || q.split(/\s+/).every((w) => has(name, w));
      };
      const rows = m.structures
        .filter((s) => hit(s.name) || String(s.fdi) === q)
        .map((s) => `${s.id.padEnd(48)} ${s.system.padEnd(10)} ${s.fdi ? `FDI ${s.fdi}  ` : ''}${s.name}${s.note ? `  [${s.note}]` : ''}`);
      const lms = m.landmarks.filter((l) => hit(l.name)).map((l) => `${l.id.padEnd(48)} landmark   ${l.name}${l.computed ? '  [computed]' : l.approx ? '  [approx]' : ''}`);
      out([...rows, ...lms].join('\n') || 'no match');
      break;
    }
    case 'info': {
      const r = args[0] ?? die('info <ref>');
      const id = byFdi.get(r) ?? r;
      const s = m.byId.get(id);
      const lm = lmById.get(r);
      if (s) {
        const g = m.geometries.get(id)!;
        const b = g.boundingBox!;
        const size = b.getSize(new THREE.Vector3());
        out({
          id,
          name: s.name,
          system: s.system,
          side: s.side,
          ...(s.fdi ? { fdi: s.fdi } : {}),
          ...(s.note ? { note: s.note } : {}),
          centre: v3(b.getCenter(new THREE.Vector3())),
          sizeMm: [mm(size.x), mm(size.y), mm(size.z)],
          bboxMin: v3(b.min),
          bboxMax: v3(b.max),
          ...(s.fdi ? { dirs: 'npm run scene -- dirs ' + s.fdi } : {}),
        });
      } else if (lm) out(lm);
      else die(`unknown id ${r}`);
      break;
    }
    case 'dirs': {
      const f = toothFrame(Number(args[0]), centres);
      out(f ? Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => round(x, 3)) : v])) : `no tooth ${args[0]}`);
      break;
    }
    case 'axis': {
      const id = byFdi.get(args[0] ?? die('axis <fdi> [--vs <fdi>]')) ?? die(`no tooth ${args[0]}`);
      const vs = flag('vs');
      const a = m.longAxis(id);
      const deg = (x: number) => round(THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.max(-1, x)))), 0);
      const f = toothFrame(Number(args[0]), centres);
      const res: Record<string, unknown> = { fdi: Number(args[0]), axis: v3(a), tiltFromVerticalDeg: deg(a.y) };
      if (f) res.leansTo = a.clone().setY(0).dot(new THREE.Vector3(...f.mesial)) > 0 ? 'mesial' : 'distal';
      if (vs) {
        const b = m.longAxis(byFdi.get(vs) ?? die(`no tooth ${vs}`));
        res[`angleTo${vs}Deg`] = deg(a.dot(b));
      }
      out(res);
      break;
    }
    case 'near': {
      const r = ref(args[0] ?? die('near <ref>'));
      const lim = Number(flag('mm', '4')) / 10;
      const sys = flag('system');
      const rows: { id: string; d: number }[] = [];
      const box = r.id ? m.geometries.get(r.id)!.boundingBox!.clone().expandByScalar(lim) : new THREE.Box3().setFromCenterAndSize(r.point, new THREE.Vector3(2 * lim, 2 * lim, 2 * lim));
      for (const s of m.structures) {
        if (s.id === r.id || (sys && s.system !== sys) || s.system === 'attachments') continue;
        const g = m.geometries.get(s.id);
        if (!g || !g.boundingBox!.intersectsBox(box)) continue;
        let d: number;
        if (r.id) {
          const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
          const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
          m.bvh(r.id).closestPointToGeometry(g, new THREE.Matrix4(), t1, t2, 0, lim);
          d = t1.distance;
          if (!Number.isFinite(d) || t1.distance === 0 && !t1.point.lengthSq()) continue;
        } else {
          const hit = m.bvh(s.id).closestPointToPoint(r.point, { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, 0, lim);
          if (!hit) continue;
          d = hit.distance;
        }
        if (d <= lim) rows.push({ id: s.id, d });
      }
      rows.sort((a, b) => a.d - b.d);
      out(rows.map((x) => `${String(mm(x.d)).padStart(5)} mm  ${x.id.padEnd(48)} ${m.byId.get(x.id)!.name}`).join('\n') || `nothing within ${mm(lim)} mm`);
      break;
    }
    case 'dist': {
      const a = ref(args[0] ?? die('dist <a> <b>'));
      const b = ref(args[1] ?? die('dist <a> <b>'));
      const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
      const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
      if (a.id && b.id) {
        m.bvh(a.id).closestPointToGeometry(m.geometries.get(b.id)!, new THREE.Matrix4(), t1, t2);
        out({ distanceMm: mm(t1.distance), onA: v3(t1.point), onB: v3(t2.point) });
      } else if (a.id || b.id) {
        const [s, p] = a.id ? [a, b] : [b, a];
        m.bvh(s.id!).closestPointToPoint(p.point, t1);
        out({ distanceMm: mm(t1.distance), onSurface: v3(t1.point), point: v3(p.point) });
      } else out({ distanceMm: mm(a.point.distanceTo(b.point)) });
      break;
    }
    case 'ray': {
      const target = ref(args[0] ?? die('ray <target> --from <ref> --dir <dir>'));
      const from = ref(flag('from') ?? die('missing --from'));
      const d = dir(flag('dir'));
      if (!target.id) die('ray target must be a structure');
      const hit = m.bvh(target.id!).raycastFirst(new THREE.Ray(from.point, d), THREE.DoubleSide);
      out(hit ? { hit: v3(hit.point), distanceMm: mm(hit.distance), from: v3(from.point), dir: v3(d) } : { hit: null, note: 'no hit along that direction — try surface --near' });
      break;
    }
    case 'surface': {
      const target = ref(args[0] ?? die('surface <target> --near <ref>'));
      const near = ref(flag('near') ?? die('missing --near'));
      if (!target.id) die('surface target must be a structure');
      const t = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
      m.bvh(target.id!).closestPointToPoint(near.point, t);
      out({ point: v3(t.point), distanceMm: mm(t.distance) });
      break;
    }
    case 'frame': {
      const d = dir(flag('dir'));
      const margin = Number(flag('margin', '1.15'));
      const aspect = Number(flag('aspect', '1.6'));
      const box = new THREE.Box3();
      for (const r of args) {
        const x = ref(r);
        if (x.id) box.union(m.geometries.get(x.id)!.boundingBox!);
        else box.expandByPoint(x.point);
      }
      if (box.isEmpty()) die('frame <ref…> --dir <dir>');
      const centre = box.getCenter(new THREE.Vector3());
      const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1.2);
      const fov = THREE.MathUtils.degToRad(32); // same as the atlas camera
      const fitH = radius / Math.sin(fov / 2);
      const fitW = radius / Math.sin(Math.atan(Math.tan(fov / 2) * aspect));
      const dist = Math.max(fitH, fitW) * margin;
      out({ camera: { position: v3(centre.clone().addScaledVector(d, dist)), target: v3(centre) }, radiusMm: mm(radius) });
      break;
    }
    default:
      die(`unknown command ${cmd} — run: npm run scene -- help`);
  }
}

async function shot() {
  const file = args[0] ?? die('shot <scene.json> [--out f.png]');
  const scene = JSON.parse(fs.readFileSync(file, 'utf8'));
  const outFile = flag('out', path.join(ROOT, 'tools/out', path.basename(file).replace(/\.json$/, '') + '.png'))!;
  const [w, h] = flag('size', '1200x800')!.split('x').map(Number);
  // ≤ 1100 px the app uses its phone layout (3D view in the top part of the screen only)
  if (w <= 1100) console.error('note: width ≤ 1100 px renders the phone layout; use ≥ 1200 for a full-frame picture');
  const base = flag('base', 'http://127.0.0.1:4173')!;
  const step = Number(flag('step', '1'));
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.on('console', (msg: { type(): string; text(): string }) => msg.type() === 'error' && errors.push(msg.text()));
  try {
    await page.goto(`${base}/?shot${process.env.SHOT_QS ?? ''}#scene=${encodeURIComponent(JSON.stringify(scene))}&step=${step}`, { timeout: 30000 });
  } catch {
    die(`cannot open ${base} — start it first: npm run build && npm run preview:local`);
  }
  await page.waitForSelector('canvas', { timeout: 60000 });
  await page.waitForFunction(() => (window as unknown as { __odontScene?: string }).__odontScene, null, { timeout: 60000 });
  await page.waitForTimeout(2500); // camera move + fades
  const report = await page.evaluate(() => (window as unknown as { __odontScene?: string }).__odontScene);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await page.screenshot({ path: outFile });
  await browser.close();
  out({ picture: outFile, scene: JSON.parse(report ?? '{}'), errors });
}
