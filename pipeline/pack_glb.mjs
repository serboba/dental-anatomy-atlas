// Compress a .glb with Draco (the pip version of Blender cannot): node pack_glb.mjs in.glb out.glb
// Needs, in the folder it is run from: npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions draco3dgltf
// (kept out of package.json: only needed when the instruments are rebuilt)
import { NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { weld, prune, dedup, draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
const [,, a, b, q = 13] = process.argv;
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule(), 'draco3d.decoder': await draco3d.createDecoderModule() });
const d = await io.read(a);
await d.transform(dedup(), weld(), prune(), draco({ quantizePosition: +q, quantizeNormal: 9, method: 'edgebreaker' }));
await io.write(b, d);
