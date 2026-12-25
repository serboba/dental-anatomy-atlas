import bpy, json, sys, math, os
import numpy as np
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
OUT, FR, SCALE, SPP = argv[0], argv[1], float(argv[2]), int(argv[3])
R = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..') + '/'
S = os.environ.get('FILM_DIR', '/tmp/odont-film') + '/'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=S + 'head_plain.glb', merge_vertices=False)
man = {s['id']: s for s in json.load(open(R + 'public/models/head.manifest.json'))['structures']}
jw = json.load(open(R + 'src/atlas/jaw.json'))
wb = np.frombuffer(open(R + 'public/models/jaw.bin', 'rb').read(), np.uint8)
W = {w['id']: wb[w['offset']:w['offset'] + w['count']].astype(np.float32) / 255 for w in jw['weights']}
motion = json.load(open(S + 'motion.json'))
sc = bpy.context.scene
FPS = 24

HIDE = ('attachments', 'regions', 'lymph')
SKIP_M = ('bucinator', 'platysma', 'fascia', 'orbicularis', 'zygomaticus', 'levator', 'nasalis', 'procerus', 'corrugator', 'occipito', 'frontal', 'epicran', 'auricul', 'risorius', 'depressor', 'mentalis', 'buccinator', 'sternocleido', 'trapez', 'splen', 'scalen', 'omohy', 'sternohy', 'thyrohy', 'sternothy', 'longus', 'rectus', 'oblique', 'semispin', 'constrictor', 'aponeur', 'galea', 'temporoparietal', 'procer', 'crico', 'palat', 'uvul', 'tensor', 'stylo')
NERVES = ('inferior_alveolar', 'lingual_nerve', 'mental_nerve', 'incisive', 'buccal_nerve', 'mylohyoid', 'infra_orbital', 'superior_alveolar', 'palatine', 'maxillary_nerve', 'mandibular_nerve', 'division_of_mandibular', 'trigeminal_gang', 'trigeminal_nerve')
keep = []
# glTF import turns +Y up into Blender's +Z up: (x, y, z) → (x, −z, y)
C = np.array(((1, 0, 0), (0, 0, -1), (0, 1, 0)), float)
C4 = np.eye(4); C4[:3, :3] = C
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        continue
    s = man.get(o.name)
    kind = None
    if s:
        sy = s['system']
        if sy == 'bones': kind = 'bone'
        elif sy == 'teeth': kind = 'tooth'
        elif sy == 'nerves' and any(k in o.name for k in NERVES): kind = 'nerve'
        elif sy == 'muscles' and not any(k in o.name for k in SKIP_M): kind = 'muscle'
        elif 'articular_disc' in o.name: kind = 'disc'
        elif o.name == 'gingiva': kind = 'gum'
    if not kind:
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    o['kind'] = kind
    keep.append(o)
objs = keep


def nt(m):
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    return t, t.nodes, t.links


def node(ns, kind, **kw):
    n = ns.new(kind)
    for k, v in kw.items():
        if k.startswith('i_'):
            n.inputs[k[2:].replace('_', ' ')].default_value = v
        else:
            setattr(n, k, v)
    return n


# sweeps: a plane moving through the head turns one look into another; values are keyed below
ctrl = bpy.data.objects.new('ctrl', None); bpy.context.collection.objects.link(ctrl)
for k in ('muscle', 'glass', 'nerve'):
    ctrl[k] = 0.0


def drv(sock, prop):
    d = sock.driver_add('default_value').driver
    d.type = 'SCRIPTED'
    v = d.variables.new(); v.name = 'v'; v.targets[0].id = ctrl; v.targets[0].data_path = f'["{prop}"]'
    d.expression = 'v'


def sweep(ns, ln, prop, soft=0.35):
    """0 → 1 as the plane passes (along x + a little noise)."""
    g = node(ns, 'ShaderNodeNewGeometry')
    sep = node(ns, 'ShaderNodeSeparateXYZ'); ln.new(g.outputs['Position'], sep.inputs[0])
    nz = node(ns, 'ShaderNodeTexNoise', i_Scale=0.9, i_Detail=4.0); ln.new(g.outputs['Position'], nz.inputs['Vector'])
    a = node(ns, 'ShaderNodeMath', operation='MULTIPLY_ADD'); a.inputs[1].default_value = 2.2; ln.new(nz.outputs[0], a.inputs[0]); ln.new(sep.outputs['Z'], a.inputs[2])
    v = node(ns, 'ShaderNodeValue'); drv(v.outputs[0], prop)
    m = node(ns, 'ShaderNodeMapRange', clamp=True); ln.new(a.outputs[0], m.inputs['Value'])
    lo = node(ns, 'ShaderNodeMath', operation='SUBTRACT'); lo.inputs[1].default_value = soft; ln.new(v.outputs[0], lo.inputs[0])
    ln.new(lo.outputs[0], m.inputs['From Min']); ln.new(v.outputs[0], m.inputs['From Max'])
    m.inputs['To Min'].default_value = 0; m.inputs['To Max'].default_value = 1
    # a glowing line where the plane is
    e = node(ns, 'ShaderNodeMath', operation='MULTIPLY')
    inv = node(ns, 'ShaderNodeMath', operation='SUBTRACT'); inv.inputs[0].default_value = 1; ln.new(m.outputs[0], inv.inputs[1])
    ln.new(m.outputs[0], e.inputs[0]); ln.new(inv.outputs[0], e.inputs[1])
    return m.outputs[0], e.outputs[0]  # share above the plane (1 = plane has not come down to here… see use), edge


def glassy(ns, ln, col, strength):
    """See-through with a bright rim: like an X-ray hologram."""
    lw = node(ns, 'ShaderNodeLayerWeight', i_Blend=0.28)
    p = node(ns, 'ShaderNodeMath', operation='POWER'); p.inputs[1].default_value = 2.2; ln.new(lw.outputs['Facing'], p.inputs[0])
    tr = node(ns, 'ShaderNodeBsdfTransparent'); em = node(ns, 'ShaderNodeEmission', i_Color=(*col, 1), i_Strength=strength)
    k = node(ns, 'ShaderNodeMath', operation='MULTIPLY'); k.inputs[1].default_value = 0.55; ln.new(p.outputs[0], k.inputs[0])
    mx = node(ns, 'ShaderNodeMixShader'); ln.new(k.outputs[0], mx.inputs[0]); ln.new(tr.outputs[0], mx.inputs[1]); ln.new(em.outputs[0], mx.inputs[2])
    return mx.outputs[0]


def mat_bone(name, base, base2, rough, sss, glass_col, glass_strength, coat=0.0):
    m = bpy.data.materials.new(name); t, ns, ln = nt(m)
    g = node(ns, 'ShaderNodeNewGeometry')
    n1 = node(ns, 'ShaderNodeTexNoise', i_Scale=1.1, i_Detail=8.0, i_Roughness=0.62); ln.new(g.outputs['Position'], n1.inputs['Vector'])
    cr = node(ns, 'ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.36; cr.color_ramp.elements[1].position = 0.66
    cr.color_ramp.elements[0].color = (*base2, 1); cr.color_ramp.elements[1].color = (*base, 1); ln.new(n1.outputs[0], cr.inputs[0])
    b = node(ns, 'ShaderNodeBsdfPrincipled'); ln.new(cr.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (0.35, 0.2, 0.12); b.inputs['Subsurface Scale'].default_value = 0.5
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.12
    n2 = node(ns, 'ShaderNodeTexNoise', i_Scale=9.0, i_Detail=6.0); ln.new(g.outputs['Position'], n2.inputs['Vector'])
    bp = node(ns, 'ShaderNodeBump', i_Strength=0.16 if rough > 0.3 else 0.03, i_Distance=0.05); ln.new(n2.outputs[0], bp.inputs['Height']); ln.new(bp.outputs[0], b.inputs['Normal'])
    sw, edge = sweep(ns, ln, 'glass')
    gl = glassy(ns, ln, glass_col, glass_strength)
    mx = node(ns, 'ShaderNodeMixShader'); ln.new(sw, mx.inputs[0]); ln.new(b.outputs[0], mx.inputs[1]); ln.new(gl, mx.inputs[2])
    em = node(ns, 'ShaderNodeEmission', i_Color=(0.25, 0.85, 1, 1)); k = node(ns, 'ShaderNodeMath', operation='MULTIPLY'); k.inputs[1].default_value = 5; ln.new(edge, k.inputs[0]); ln.new(k.outputs[0], em.inputs['Strength'])
    ad = node(ns, 'ShaderNodeAddShader'); ln.new(mx.outputs[0], ad.inputs[0]); ln.new(em.outputs[0], ad.inputs[1])
    o = node(ns, 'ShaderNodeOutputMaterial'); ln.new(ad.outputs[0], o.inputs['Surface'])
    return m


def mat_muscle():
    m = bpy.data.materials.new('muscle'); t, ns, ln = nt(m)
    g = node(ns, 'ShaderNodeNewGeometry')
    n1 = node(ns, 'ShaderNodeTexNoise', i_Scale=2.2, i_Detail=6.0); ln.new(g.outputs['Position'], n1.inputs['Vector'])
    cr = node(ns, 'ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.35; cr.color_ramp.elements[1].position = 0.7
    cr.color_ramp.elements[0].color = (0.16, 0.012, 0.012, 1); cr.color_ramp.elements[1].color = (0.42, 0.05, 0.04, 1); ln.new(n1.outputs[0], cr.inputs[0])
    b = node(ns, 'ShaderNodeBsdfPrincipled'); ln.new(cr.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.38; b.inputs['Subsurface Weight'].default_value = 0.15; b.inputs['Subsurface Radius'].default_value = (0.5, 0.1, 0.08); b.inputs['Subsurface Scale'].default_value = 0.35
    b.inputs['Coat Weight'].default_value = 0.35; b.inputs['Coat Roughness'].default_value = 0.18
    sw, edge = sweep(ns, ln, 'muscle', 0.25)   # comes in from the top
    out, edge2 = sweep(ns, ln, 'glass', 0.25)  # and leaves with the bone
    inv = node(ns, 'ShaderNodeMath', operation='SUBTRACT'); inv.inputs[0].default_value = 1; ln.new(out, inv.inputs[1])
    vis = node(ns, 'ShaderNodeMath', operation='MULTIPLY'); ln.new(sw, vis.inputs[0]); ln.new(inv.outputs[0], vis.inputs[1])
    tr = node(ns, 'ShaderNodeBsdfTransparent')
    mx = node(ns, 'ShaderNodeMixShader'); ln.new(vis.outputs[0], mx.inputs[0]); ln.new(tr.outputs[0], mx.inputs[1]); ln.new(b.outputs[0], mx.inputs[2])
    em = node(ns, 'ShaderNodeEmission', i_Color=(1, 0.35, 0.18, 1)); k = node(ns, 'ShaderNodeMath', operation='MULTIPLY'); k.inputs[1].default_value = 7; ln.new(edge, k.inputs[0]); ln.new(k.outputs[0], em.inputs['Strength'])
    ad = node(ns, 'ShaderNodeAddShader'); ln.new(mx.outputs[0], ad.inputs[0]); ln.new(em.outputs[0], ad.inputs[1])
    o = node(ns, 'ShaderNodeOutputMaterial'); ln.new(ad.outputs[0], o.inputs['Surface'])
    return m


def mat_nerve():
    m = bpy.data.materials.new('nerve'); t, ns, ln = nt(m)
    sw, edge = sweep(ns, ln, 'glass', 0.5)
    v = node(ns, 'ShaderNodeValue'); drv(v.outputs[0], 'nerve')
    em = node(ns, 'ShaderNodeEmission', i_Color=(1, 0.27, 0.012, 1)); lw = node(ns, 'ShaderNodeLayerWeight', i_Blend=0.5); iv = node(ns, 'ShaderNodeMath', operation='SUBTRACT'); iv.inputs[0].default_value = 1.15; ln.new(lw.outputs['Facing'], iv.inputs[1]); mu = node(ns, 'ShaderNodeMath', operation='MULTIPLY'); ln.new(iv.outputs[0], mu.inputs[0]); ln.new(v.outputs[0], mu.inputs[1]); ln.new(mu.outputs[0], em.inputs['Strength'])
    tr = node(ns, 'ShaderNodeBsdfTransparent')
    mx = node(ns, 'ShaderNodeMixShader'); ln.new(sw, mx.inputs[0]); ln.new(tr.outputs[0], mx.inputs[1]); ln.new(em.outputs[0], mx.inputs[2])
    o = node(ns, 'ShaderNodeOutputMaterial'); ln.new(mx.outputs[0], o.inputs['Surface'])
    return m


M = {
    'bone': mat_bone('bone', (0.78, 0.68, 0.52), (0.52, 0.41, 0.28), 0.5, 0.12, (0.25, 0.75, 1.0), 0.9),
    'tooth': mat_bone('tooth', (0.86, 0.82, 0.72), (0.78, 0.71, 0.57), 0.16, 0.25, (0.75, 0.95, 1.0), 1.3, 0.5),
    'muscle': mat_muscle(), 'nerve': mat_nerve(),
    'gum': None, 'disc': mat_bone('disc', (0.75, 0.75, 0.72), (0.6, 0.6, 0.6), 0.3, 0.2, (1, 0.8, 0.5), 1.0),
}
mov = []
for o in objs:
    k = o['kind']
    if M[k] is None:
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    o.data.materials.clear(); o.data.materials.append(M[k])
    # weld the seams of the import for smooth shading, keep the original index
    me = o.data
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    mw = np.array(o.matrix_world)
    co = co @ mw[:3, :3].T + mw[:3, 3]
    w = W.get(o.name)
    if w is not None and len(w) != n:
        print('!! weights', o.name, len(w), n); w = None
    key = np.round(co, 4)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    nf = len(me.polygons); idx = np.empty(nf * 3, np.int32); me.polygons.foreach_get('vertices', idx)
    tri = inv[idx].reshape(-1, 3)
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    nm = bpy.data.meshes.new(o.name + '_w')
    base = co[first]
    nm.from_pydata(base.tolist(), [], tri.tolist())
    nm.materials.append(M[k])
    nm.polygons.foreach_set('use_smooth', np.ones(len(nm.polygons), bool))
    o.data = nm; o.parent = None; o.matrix_world = Matrix.Identity(4)
    if k in ('bone', 'tooth', 'muscle') and len(tri) < 30000:
        sm = o.modifiers.new('s', 'CORRECTIVE_SMOOTH' if False else 'SUBSURF'); sm.levels = sm.render_levels = 1; sm.subdivision_type = 'CATMULL_CLARK' if k != 'tooth' else 'CATMULL_CLARK'
    if w is not None and w.max() > 0.01:
        which = 'jaw' if 'articular_disc' not in o.name else ('R' if o.name.endswith('_right') else 'L')
        mov.append((o, base.copy(), w[first][:, None], which))

# ---- light: dark studio, big soft key from the left front, cool rim, warm kicker
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.012, 0.03, 0.036, 1); bg.inputs[1].default_value = 1
for loc, e, size, col in (((26, -30, 22), 9000, 14, (1, 0.93, 0.84)), ((-30, 14, 16), 9000, 10, (0.45, 0.82, 1)), ((24, 26, 6), 5200, 8, (0.5, 0.85, 1)), ((-8, -36, -14), 1500, 16, (1, 0.75, 0.6))):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = size; l.color = col
    lo = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(lo); lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 70; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36
cam.data.dof.use_dof = True; cam.data.dof.aperture_fstop = 0.55 * 10


def ez(a, b, t):
    x = min(1, max(0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)


def frame(f):
    t = f / FPS
    m = motion[min(f, len(motion) - 1)]
    J = {k: C4 @ np.array(m[k]).reshape(4, 4).T @ C4.T for k in ('jaw', 'L', 'R')}
    for o, base, wt, which in mov:
        A = J[which]
        p = base @ A[:3, :3].T + A[:3, 3]
        q = base + (p - base) * wt
        o.data.vertices.foreach_set('co', q.astype(np.float32).ravel()); o.data.update()
    ctrl['muscle'] = 21 - 28 * ez(4.2, 5.9, t)
    ctrl['glass'] = 21 - 32 * ez(9.5, 11.7, t)
    ctrl['nerve'] = 1.5 + 1.3 * math.sin(max(0, t - 11.4) * 2.2) ** 2
    ctrl.update_tag()
    # orbit: from the front past the left side, closing in, and back out for the end
    a = math.radians(18 + 34 * ez(0, 5.0, t) + 24 * ez(4.5, 10.0, t) - 22 * ez(10, 15, t))
    r = 66 - 13 * ez(0, 4, t) + 3 * ez(4.0, 7, t) + 4 * ez(10, 13.5, t)
    h = 6 + 1.5 * math.sin(t * 0.35)
    tgt = Vector((0.2, 1.6 + 1.6 * ez(4, 7, t) - 0.8 * ez(10, 13, t), 0.6 + 1.0 * (1 - ez(0, 4, t)) + 0.9 * ez(4, 7, t)))
    cam.location = tgt + Vector((r * math.sin(a), -r * math.cos(a), h))
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.shift_y = 0.06
    cam.data.dof.focus_distance = (cam.location - tgt).length - 5
    sc.frame_set(f)
    bpy.context.view_layer.update()


sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.05
sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 2; sc.cycles.glossy_bounces = 2; sc.cycles.transparent_max_bounces = 24
sc.render.use_persistent_data = True
sc.render.resolution_x, sc.render.resolution_y = int(1080 * SCALE), int(1920 * SCALE)
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.image_settings.file_format = 'PNG'
import time
fr = list(range(*map(int, FR.split(':')))) if ':' in FR else [int(x) for x in FR.split(',')]
os.makedirs(OUT, exist_ok=True)
for f in fr:
    p = f'{OUT}/{f:04d}.png'
    if os.path.exists(p):
        continue
    t0 = time.time()
    frame(f)
    sc.render.filepath = p; sc.cycles.seed = f
    t1 = time.time()
    bpy.ops.render.render(write_still=True)
    print('FRAME', f, f'{t1 - t0:.1f}+{time.time() - t1:.1f}s', flush=True)
