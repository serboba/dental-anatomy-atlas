// Read vertex positions of named meshes from the Draco-compressed public/models/head.glb (Node, no browser).
// Used by fix_manifest.mjs to place landmarks on the right bone.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const draco3d = require('draco3d');

export async function loadMeshes(file) {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = buf.subarray(binStart);
  const decoderModule = await draco3d.createDecoderModule({});
  const out = {};
  for (const node of gltf.nodes) {
    if (node.mesh === undefined) continue;
    const pts = [];
    for (const prim of gltf.meshes[node.mesh].primitives) {
      const ext = prim.extensions?.KHR_draco_mesh_compression;
      if (!ext) continue;
      const bv = gltf.bufferViews[ext.bufferView];
      const data = new Int8Array(bin.buffer, bin.byteOffset + (bv.byteOffset ?? 0), bv.byteLength);
      const decoder = new decoderModule.Decoder();
      const mesh = new decoderModule.Mesh();
      decoder.DecodeArrayToMesh(data, data.length, mesh);
      const attr = decoder.GetAttributeByUniqueId(mesh, ext.attributes.POSITION);
      const arr = new decoderModule.DracoFloat32Array();
      decoder.GetAttributeFloatForAllPoints(mesh, attr, arr);
      const t = node.translation ?? [0, 0, 0];
      for (let i = 0; i < arr.size(); i += 3) pts.push([arr.GetValue(i) + t[0], arr.GetValue(i + 1) + t[1], arr.GetValue(i + 2) + t[2]]);
      decoderModule.destroy(arr);
      decoderModule.destroy(mesh);
      decoderModule.destroy(decoder);
    }
    out[node.name] = pts;
  }
  return out;
}
