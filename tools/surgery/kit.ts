// Build a surgery's 3D kit (src/surgery/kit.ts): the discrete surgical field (field.ts), the planned and
// collision-checked movements (mechanics.ts), packed for the app.
//   npm run surgery -- kit <id>     → public/models/surgery/<id>.json + <id>.bin, prints every check
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import type { Vec3 } from '../../src/anatomy/frame.ts';
import { boundary, tcount, vcount } from '../../src/anatomy/mesh.ts';
import type { BinRef, KitCheck, KitMotion, SurgeryKit } from '../../src/surgery/kit.ts';
import type { SurgeryDef } from '../../src/surgery/types.ts';
import { Model, ROOT } from '../scene/model.ts';
import { buildField } from './field.ts';
import { planMechanics } from './mechanics.ts';
import { checkVisibility } from './visibility.ts';

const r3 = (v: THREE.Vector3): Vec3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];

class Bin {
  parts: Buffer[] = [];
  size = 0;
  add(type: 'f32' | 'u32', data: ArrayLike<number>): BinRef {
    const arr = type === 'f32' ? Float32Array.from(data) : Uint32Array.from(data);
    const ref = { type, offset: this.size, length: arr.length };
    this.parts.push(Buffer.from(arr.buffer));
    this.size += arr.byteLength;
    return ref;
  }
}

export interface KitReport {
  kit: SurgeryKit;
  checks: KitCheck[];
}

export async function buildKit(d: SurgeryDef, model?: Model): Promise<KitReport> {
  if (!d.field) throw new Error(`${d.id}: no field spec`);
  const m = model ?? (await Model.load());
  const f = buildField(m, d.field);
  const mech = planMechanics(m, f);
  const bin = new Bin();
  const { M, B, O } = f.frame;

  // ---- bone: drop the source triangles that hold removed bone; draw their refined children instead
  const removedParents = new Set<number>();
  for (let t = 0; t < tcount(f.patch); t++) if (mech.removed[t]) removedParents.add(f.patchOrig[t]);
  const patchPos: number[] = [], patchRemoveAt: number[] = [];
  for (let t = 0; t < tcount(f.patch); t++) {
    if (!removedParents.has(f.patchOrig[t])) continue;
    for (let k = 0; k < 3; k++) {
      const v = f.patch.tris[3 * t + k];
      patchPos.push(f.patch.pos[3 * v], f.patch.pos[3 * v + 1], f.patch.pos[3 * v + 2]);
      patchRemoveAt.push(mech.removeAt[t]);
    }
  }
  const mandG = m.geometries.get('mandible')!;

  // ---- gingiva: drop its triangles inside the field (the tissue shell replaces them)
  const gG = m.geometries.get('gingiva')!;
  const gp = gG.getAttribute('position'), gi = gG.getIndex()!;
  const gDrop: number[] = [];
  for (let t = 0; t < gi.count / 3; t++) {
    const cen = new THREE.Vector3();
    for (let k = 0; k < 3; k++) cen.add(new THREE.Vector3().fromBufferAttribute(gp, gi.getX(3 * t + k)));
    cen.divideScalar(3);
    // the field (our tissue shell replaces it) and the upper gingiva (above the occlusal plane: it would hide the
    // surgical view)
    const [oa, ob, od] = f.occlusalPlane;
    if ((f.inROI(cen) && f.frame.hc(cen) < 0.6) || cen.y > oa * cen.x + ob * cen.z + od - 0.2) gDrop.push(t);
  }

  // ---- tissue shell: outer layer, inner layer, walls along every edge of the tissue (cuts and sulci)
  const N = vcount(f.tissue);
  const pos = [...f.outer, ...f.inner];
  const tris: number[] = [];
  for (let t = 0; t < tcount(f.tissue); t++) {
    const [a, b, c] = [f.tissue.tris[3 * t], f.tissue.tris[3 * t + 1], f.tissue.tris[3 * t + 2]];
    tris.push(a, b, c, N + a, N + c, N + b);
  }
  // walls only along the cut (both sides): elsewhere the field's edge meets the model's own gingiva
  const onCut = new Set<number>(f.incision);
  for (const [o, n2] of f.dupOf) if (onCut.has(o)) onCut.add(n2);
  for (const e of boundary(f.tissue, () => true)) if (onCut.has(e.a) && onCut.has(e.b)) tris.push(e.a, N + e.b, e.b, e.a, N + e.a, N + e.b);
  const flapA: number[] = [], bendA: number[] = [], rawA: number[] = [], ownerA: number[] = [];
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < N; i++) {
      flapA.push(f.inFlapT[i]);
      bendA.push(f.bend[i]);
      rawA.push(layer);
      const s = f.srcOf[i];
      ownerA.push(f.flapV[s] ? 8 + f.flapV[s] : f.own.src[s]);
    }

  // ---- sutures: across the incision every ~4 mm (not in the last 1.5 mm at either end)
  const inc = f.incisionPoints;
  const sutures: SurgeryKit['sutures'] = [];
  let acc = 0;
  const total = inc.slice(1).reduce((s, p, i) => s + p.distanceTo(inc[i]), 0);
  let run = 0;
  for (let k = 1; k < inc.length; k++) {
    const seg = inc[k].distanceTo(inc[k - 1]);
    acc += seg;
    run += seg;
    if (acc < 0.4 || run < 0.15 || total - run < 0.15) continue;
    acc = 0;
    const t = inc[k].clone().sub(inc[k - 1]).normalize();
    const n = inc[k].clone().sub(new THREE.Vector3(...f.frame.c.toArray())).projectOnPlane(t).normalize();
    sutures.push({ p: r3(inc[k]), n: r3(n), t: r3(t) });
  }

  const motion = (mo: (typeof mech)['crown']): KitMotion | null =>
    mo ? { offsets: mo.offsets, axis: mo.axis, degrees: mo.degrees, pivot: r3(mo.pivot) } : null;
  const side = f.frame.side;
  const numb = m.structures
    .filter((s) => s.side === side && ((s.system === 'teeth' && s.fdi && Math.floor(s.fdi / 10) === (side === 'left' ? 3 : 4)) || /^(inferior_alveolar|lingual|incisive|mental)_nerve|^(inferior_alveolar_nerve|incisive_nerve|mental_nerve)/.test(s.id)))
    .map((s) => s.id);

  const pull = B.clone().multiplyScalar(0.25).addScaledVector(O, -0.1);
  const vis = checkVisibility(m, d, f, mech, { hinge: f.hinge, angle: flapAngle(f), pull });
  const checks = [...f.checks, ...mech.checks, ...vis.checks];
  const kit: SurgeryKit = {
    version: 2,
    id: d.id,
    bin: `${d.id}.bin`,
    replaces: [f.toothId],
    solid: ['mandible', 'gingiva', ...m.structures.filter((s) => s.fdi && Math.floor(s.fdi / 10) >= 3 && s.id !== f.toothId).map((s) => s.id)],
    tooth: { id: f.toothId },
    bone: {
      source: 'mandible',
      sourceTris: mandG.getIndex()!.count / 3,
      drop: bin.add('u32', [...removedParents]),
      patchPos: bin.add('f32', patchPos),
      patchRemoveAt: bin.add('f32', patchRemoveAt),
    },
    gingiva: { source: 'gingiva', sourceTris: gi.count / 3, drop: bin.add('u32', gDrop) },
    tissue: {
      pos: bin.add('f32', pos),
      tris: bin.add('u32', tris),
      flap: bin.add('f32', flapA),
      bend: bin.add('f32', bendA),
      raw: bin.add('f32', rawA),
      owner: bin.add('f32', ownerA),
    },
    flap: { hinge: [r3(f.hinge[0]), r3(f.hinge[1])], angle: flapAngle(f), pull: r3(pull) },
    incision: inc.map(r3),
    section: { point: r3(mech.section.point), normal: r3(mech.section.normal) },
    crown: motion(mech.crown),
    roots: motion(mech.roots),
    whole: motion(mech.whole),
    needle: mech.needle ? { entry: r3(mech.needle.entry), tip: r3(mech.needle.tip), barrel: r3(mech.needle.barrel) } : null,
    numb,
    sutures,
    checks: checks.map((c) => ({ ...c, value: c.value !== undefined && Number.isFinite(c.value) ? +c.value.toFixed(2) : undefined })),
    stats: { ...f.stats, binBytes: bin.size, removedBone: mech.removed.reduce((a, b) => a + b, 0) },
  };
  void M;
  const dir = path.join(ROOT, 'public/models/surgery');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${d.id}.json`), JSON.stringify(kit));
  fs.writeFileSync(path.join(dir, `${d.id}.bin`), Buffer.concat(bin.parts));
  return { kit, checks: kit.checks };
}

/** The flap turns away from the bone: the sign that moves its free edge towards the cheek. */
function flapAngle(f: ReturnType<typeof buildField>) {
  const [h0, h1] = f.hinge;
  const axis = h1.clone().sub(h0).normalize();
  const top = f.incisionPoints[Math.floor(f.incisionPoints.length / 2)] ?? h0;
  const moved = top.clone().sub(h0).applyAxisAngle(axis, 0.2).add(h0);
  return moved.sub(top).dot(f.frame.B) > 0 ? 35 : -35;
}
