// Loads the atlas model (public/models/head.glb + head.manifest.json) in Node for the agent tools.
// Meshes are decoded from Draco with their triangles; a BVH per mesh answers distance and ray queries.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Vec3 } from '../../src/anatomy/frame.ts';

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export interface Structure {
  id: string;
  name: string;
  base: string;
  system: string;
  side: 'left' | 'right' | null;
  fdi?: number;
  note?: string;
}
export interface Landmark {
  id: string;
  name: string;
  position: Vec3;
  computed?: boolean;
  approx?: boolean;
  hidden?: boolean;
}

export class Model {
  structures: Structure[];
  landmarks: Landmark[];
  geometries = new Map<string, THREE.BufferGeometry>();
  private bvhs = new Map<string, MeshBVH>();
  byId: Map<string, Structure>;

  private constructor(manifest: { structures: Structure[]; landmarks: Landmark[] }) {
    this.structures = manifest.structures;
    this.landmarks = manifest.landmarks.filter((l) => !l.hidden);
    this.byId = new Map(this.structures.map((s) => [s.id, s]));
  }

  static async load(dir = path.join(ROOT, 'public/models')): Promise<Model> {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'head.manifest.json'), 'utf8'));
    const m = new Model(manifest);
    const buf = fs.readFileSync(path.join(dir, 'head.glb'));
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
    const bin = buf.subarray(20 + jsonLen + 8);
    const draco = await require('draco3d').createDecoderModule({});
    for (const node of gltf.nodes) {
      if (node.mesh === undefined) continue;
      const positions: number[] = [];
      const indices: number[] = [];
      for (const prim of gltf.meshes[node.mesh].primitives) {
        const ext = prim.extensions?.KHR_draco_mesh_compression;
        if (!ext) continue;
        const bv = gltf.bufferViews[ext.bufferView];
        const data = new Int8Array(bin.buffer, bin.byteOffset + (bv.byteOffset ?? 0), bv.byteLength);
        const dec = new draco.Decoder();
        const mesh = new draco.Mesh();
        dec.DecodeArrayToMesh(data, data.length, mesh);
        const attr = dec.GetAttributeByUniqueId(mesh, ext.attributes.POSITION);
        const arr = new draco.DracoFloat32Array();
        dec.GetAttributeFloatForAllPoints(mesh, attr, arr);
        const offset = positions.length / 3;
        const t = node.translation ?? [0, 0, 0];
        for (let i = 0; i < arr.size(); i += 3) positions.push(arr.GetValue(i) + t[0], arr.GetValue(i + 1) + t[1], arr.GetValue(i + 2) + t[2]);
        const face = new draco.DracoInt32Array();
        for (let f = 0; f < mesh.num_faces(); f++) {
          dec.GetFaceFromMesh(mesh, f, face);
          indices.push(face.GetValue(0) + offset, face.GetValue(1) + offset, face.GetValue(2) + offset);
        }
        for (const o of [face, arr, mesh, dec]) draco.destroy(o);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      g.setIndex(indices);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      m.geometries.set(node.name, g);
    }
    return m;
  }

  bvh(id: string): MeshBVH {
    let b = this.bvhs.get(id);
    if (!b) {
      const g = this.geometries.get(id);
      if (!g) throw new Error(`no mesh for ${id}`);
      // indirect: never reorder the geometry's own triangles (kits store triangle numbers the app must read alike)
      b = new MeshBVH(g, { indirect: true });
      this.bvhs.set(id, b);
    }
    return b;
  }

  /** The same model with one mesh put elsewhere (new vertex positions, in their own order; the original stays as it is). */
  withMoved(id: string, pos: Float32Array): Model {
    const m = Object.assign(Object.create(Model.prototype) as Model, this);
    m.geometries = new Map(this.geometries);
    m.bvhs = new Map(this.bvhs);
    const g = this.geometries.get(id)!.clone();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    m.geometries.set(id, g);
    m.bvhs.delete(id);
    return m;
  }

  /** Long axis of a mesh (principal component), pointing up (+y, i.e. occlusal for lower teeth). */
  longAxis(id: string): THREE.Vector3 {
    const p = this.geometries.get(id)!.getAttribute('position');
    const c = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) c.add(v.fromBufferAttribute(p, i));
    c.divideScalar(p.count);
    const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      const a = v.fromBufferAttribute(p, i).sub(c).toArray();
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) C[r * 3 + k] += a[r] * a[k];
    }
    let e = new THREE.Vector3(0, 1, 0);
    for (let it = 0; it < 100; it++) e = new THREE.Vector3(...e.toArray()).applyMatrix3(new THREE.Matrix3().fromArray(C)).normalize();
    return e.y < 0 ? e.negate() : e;
  }

  /** Centre of each tooth by FDI number (bounding-box centre). */
  toothCentres(): Record<number, Vec3> {
    const out: Record<number, Vec3> = {};
    for (const s of this.structures) {
      const g = s.fdi ? this.geometries.get(s.id) : undefined;
      if (!g) continue;
      const c = g.boundingBox!.getCenter(new THREE.Vector3());
      out[s.fdi!] = [c.x, c.y, c.z];
    }
    return out;
  }
}

export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const v3 = (v: THREE.Vector3): Vec3 => [round(v.x, 3), round(v.y, 3), round(v.z, 3)];
