import { NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
const io = new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
const d = await io.read(process.argv[2]);
d.createExtension(KHRDracoMeshCompression).dispose();
for (const e of d.getRoot().listExtensionsUsed()) e.dispose();
await io.write(process.argv[3], d);
