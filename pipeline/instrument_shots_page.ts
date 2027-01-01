// The page pipeline/instrument_shots.mjs photographs: one instrument, seen from the side, on a transparent ground.
import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { materials, studio, type Look } from '../src/atlas/instrumentLook';

/** parts · turn about the handle (°) · lean (°) */
export const PICTURES: Record<string, [string[], number, number]> = {
  syringe: [['syringe.body', 'syringe.glass', 'syringe.cap', 'syringe.plunger', 'syringe.hub'], 30, 40],
  scalpel: [['scalpel.blade', 'scalpel.handle'], 90, 40],
  molt: [['molt.body'], 40, 40],
  hemostat: [['hemostat.a', 'hemostat.b', 'hemostat.joint'], 0, 40],
  retractor: [['retractor.body'], 55, 40],
  forceps: [['forceps.a', 'forceps.b', 'forceps.joint'], 50, 20],
  elevator: [['elevator.body'], 40, 40],
  highspeed: [['highspeed.body', 'bur.round'], 80, 20],
  straight: [['straight.body', 'bur.round'], 40, 40],
  fissurebur: [['bur.fissure'], 0, 40],
  roundbur: [['bur.round'], 0, 40],
  curette: [['curette.body'], 60, 40],
  suction: [['suction.body'], 80, 30],
  needleholder: [['needleholder.body', 'needleholder.needle'], 0, 40],
  curelight: [['curelight.body', 'curelight.lens'], 80, 20],
  drills: [['drill.b'], 0, 40],
  implant: [['implant.body'], 0, 40],
  implantdriver: [['implantdriver.body'], 0, 40],
  healingcap: [['healingcap.body'], 0, 25],
  ultrasonic: [['ultrasonic.body'], 90, 0],
  microplugger: [['microplugger.body'], 90, 0],
  kfile: [['kfile.handle', 'kfile.stop'], 0, 40],
};
const SIZE = 216;
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
gl.setSize(SIZE, SIZE, false);
document.body.append(gl.domElement);
const pm = new THREE.PMREMGenerator(gl);
const looks = materials(pm.fromScene(studio(), 0.02).texture);
const draco = new DRACOLoader().setDecoderPath('/draco/');
const { scene: all } = await new GLTFLoader().setDRACOLoader(draco).loadAsync('/models/instruments.glb');

(window as unknown as { shot: (id: string) => string }).shot = (id) => {
  const [parts, turn, lean] = PICTURES[id];
  const sc = new THREE.Scene();
  const sun = new THREE.DirectionalLight('white', 1.6);
  sun.position.set(3, 5, 6);
  sc.add(sun, new THREE.AmbientLight('white', 0.7));
  const tool = new THREE.Group();
  for (const name of parts) {
    const part = all.getObjectByName(name.replace(/\./g, ''));
    if (!part) throw new Error(`no part ${name}`);
    const c = part.clone();
    c.position.set(0, 0, 0);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = looks[(m.material as THREE.Material).name as Look] ?? looks.steel;
    });
    tool.add(c);
  }
  if (id === 'kfile') {
    // the file itself (drawn along each canal in the app): a thin tapered wire below the stop
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.012, 2.4, 10).translate(0, -1.2, 0), looks.steel);
    const low = new THREE.Box3().setFromObject(tool, true);
    wire.position.y = low.min.y + 0.02;
    tool.add(wire);
  }
  tool.rotation.y = (turn * Math.PI) / 180;
  const leaned = new THREE.Group();
  leaned.add(tool);
  leaned.rotation.z = (-lean * Math.PI) / 180;
  sc.add(leaned);
  leaned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(leaned, true), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const h = Math.max(size.x, size.y) * 0.53;
  const cam = new THREE.OrthographicCamera(-h, h, h, -h, 0.01, 200);
  cam.position.copy(mid).add(new THREE.Vector3(0, 0, 60));
  cam.lookAt(mid);
  gl.render(sc, cam);
  return gl.domElement.toDataURL('image/png');
};
(window as unknown as { pictures: string[] }).pictures = Object.keys(PICTURES);
