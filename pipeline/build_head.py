# Blender 3.6+ headless: Z-Anatomy Startup.blend -> public/models/head.glb + head.manifest.json
#
# usage (embedded scripts in the .blend are NOT executed):
#   blender -b --factory-startup --disable-autoexec Startup.blend -P pipeline/build_head.py -- public/models
#
# - selects the dental / head-and-neck structures (rules in head_selection.py)
# - converts nerve & vessel curves to tube meshes, decimates heavy meshes
# - recentres on the mandible, converts metres -> centimetres, exports Draco-compressed glTF (Y-up)
# - writes a manifest: id, display name, system, side, FDI number (teeth), definition text, landmarks
#
# Source: Z-Anatomy (CC BY-SA 4.0), derived from BodyParts3D (DBCLS). Definitions are based on Wikipedia.
import bpy, bmesh, sys, os, re, json
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from head_selection import wanted, wanted_label, ATTACH  # noqa: E402
import derived  # noqa: E402

out_dir = sys.argv[sys.argv.index('--') + 1]
os.makedirs(out_dir, exist_ok=True)

# ---------- collection paths ----------
parent_of = {}
for c in bpy.data.collections:
    for ch in c.children:
        parent_of[ch.name] = c.name


def coll_path(ob):
    paths = []
    for c in ob.users_collection:
        p, n = [c.name], c.name
        while n in parent_of:
            n = parent_of[n]
            p.insert(0, n)
        paths.append('/'.join(p))
    return ' | '.join(paths)


def slug(s):
    return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')


SIDE = {'l': 'left', 'r': 'right'}


def split_side(name):
    m = re.match(r'^(.*)\.([lr])$', name)
    return (m.group(1), SIDE[m.group(2)]) if m else (name, None)


# FDI tooth numbers: quadrant 1 upper right, 2 upper left, 3 lower left, 4 lower right.
TOOTH_INDEX = [('medial incisor', 1), ('lateral incisor', 2), ('canine', 3), ('first premolar', 4),
               ('second premolar', 5), ('first molar', 6), ('second molar', 7), ('third molar', 8)]


def fdi(base, side):
    upper = base.lower().startswith('upper')
    q = {(True, 'right'): 1, (True, 'left'): 2, (False, 'left'): 3, (False, 'right'): 4}[(upper, side)]
    for key, idx in TOOTH_INDEX:
        if key in base.lower():
            return q * 10 + idx
    return None


def definition(base, name):
    for key in (name, base, f'({base})', f'({name})'):
        t = bpy.data.texts.get(key)
        if t:
            txt = t.as_string()
            # drop the UPPERCASE heading line(s), normalise whitespace
            lines = [l.strip() for l in txt.split('\n')]
            lines = [l for l in lines if l and not (l.isupper() and len(l) < 120)]
            txt = '\n\n'.join(lines).strip()
            txt = re.sub(r'([.,;)])\s*:\s*\d+(?:[–-]\d+)?', r'\1', txt)   # page-ref artefacts ".: 543"
            txt = re.sub(r'\[\d+\]', '', txt)
            return txt
    return ''


# ---------- select ----------
dg = bpy.context.evaluated_depsgraph_get()
selected, labels = [], []
for ob in bpy.data.objects:
    if ob.type not in ('MESH', 'CURVE'):
        continue
    verts = len(ob.data.vertices) if ob.type == 'MESH' else 0
    cp = coll_path(ob)
    s = wanted(ob.name, ob.type, verts, cp)
    if s:
        selected.append((ob, s))
    elif wanted_label(ob.name, ob.type, verts, cp):
        labels.append(ob)
print('SELECTED', len(selected), 'LABELS', len(labels))

# Thicker tubes for nerves so they are visible and clickable (real IAN ~2–3 mm).
for ob, s in selected:
    if ob.type == 'CURVE':
        cu = ob.data
        if s == 'nerves':
            cu.bevel_depth = max(cu.bevel_depth, 0.0008)
        else:
            cu.bevel_depth = max(cu.bevel_depth, 0.0007)
        cu.bevel_resolution = 2
        cu.resolution_u = min(cu.resolution_u, 6)
        cu.use_fill_caps = True
dg.update()

# ---------- frame: mandible centre, cm ----------
mand = bpy.data.objects['Mandible']
bb = [mand.matrix_world @ Vector(c) for c in mand.bound_box]
centre = sum(bb, Vector()) / 8
SCALE = 100.0
print('CENTRE (m)', centre)

# ---------- derived nerves (split branches, nerves drawn along arteries) & dental landmarks ----------
new_objs, drop, derived_landmarks = derived.build(derived.Frame(centre))
DISPLAY_FIX = {'Bucinator': 'Buccinator'}  # Z-Anatomy uses the Latin spelling
override = {}  # object name -> (display base, definition keys, note)
selected = [(ob, s) for ob, s in selected if ob.name not in drop]
for ob, s, base, defs, note in new_objs:
    selected.append((ob, s))
    override[ob.name] = (base, defs, note)
dg.update()
print('DERIVED', len(new_objs), 'objects, dropped', sorted(drop), 'landmarks', len(derived_landmarks))

# ---------- build export scene ----------
export = bpy.data.scenes.new('export')
manifest = {'source': 'Z-Anatomy (CC BY-SA 4.0), derived from BodyParts3D (DBCLS, CC BY 4.0); definitions based on Wikipedia (CC BY-SA)',
            'units': 'cm', 'structures': [], 'landmarks': []}
MAX_VERTS = 7000
NECK_CLIP = -9.0  # cm below the mandible centre
bone_meshes = []
for ob, s in selected:
    ob_eval = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ob_eval, preserve_all_data_layers=False, depsgraph=dg)
    if len(me.vertices) == 0:
        continue
    me.transform(ob.matrix_world)
    me.transform(Matrix.Translation(-centre))
    me.transform(Matrix.Scale(SCALE, 4))
    me.materials.clear()
    # Clip at mid-neck: vagus, accessory nerve, carotids, jugulars otherwise run down to the chest.
    bm = bmesh.new()
    bm.from_mesh(me)
    if min(v.co.z for v in bm.verts) < NECK_CLIP:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, NECK_CLIP),
                               plane_no=(0, 0, 1), clear_inner=True)
        bm.to_mesh(me)
    bm.free()
    if len(me.vertices) == 0:
        continue
    base, side = split_side(ob.name)
    defs, note, attach = [base, ob.name], None, None
    if ob.name in override:
        base, defs, note = override[ob.name]
    if s == 'attachments':
        m = ATTACH.match(ob.name)
        muscle, kind, idx, sd = m.group(1), m.group(2), m.group(3), m.group(4)
        side = SIDE.get(sd)
        kind = 'origin' if kind == 'o' else 'insertion'
        base = f'{muscle} — {kind}' + (f' {int(idx) + 1}' if idx else '')
        defs = [muscle]
        attach = {'kind': kind, 'muscle': muscle}
    sid = slug(base + (f' {side}' if side else ''))
    me.name = sid
    new = bpy.data.objects.new(sid, me)
    export.collection.objects.link(new)
    # decimate very heavy meshes
    if len(me.vertices) > MAX_VERTS:
        mod = new.modifiers.new('dec', 'DECIMATE')
        mod.ratio = MAX_VERTS / len(me.vertices)
    for p in me.polygons:
        p.use_smooth = True
    entry = {
        'id': sid,
        'name': base + (f' ({side})' if side else ''),
        'base': base,
        'system': s,
        'side': side,
        'definition': next((d for d in (definition(k, k) for k in defs) if d), ''),
    }
    # spelling fixes for display only (ids stay as they were: pictures and links use them)
    entry['name'] = entry['name'].replace('medial incisor', 'central incisor')  # dental usage; base keeps the key
    for wrong, right in DISPLAY_FIX.items():
        entry['name'] = entry['name'].replace(wrong, right)
        entry['base'] = entry['base'].replace(wrong, right)
        if attach:
            attach['muscle'] = attach['muscle'].replace(wrong, right)
    if note:
        entry['note'] = note
    if attach:
        entry['attach'] = attach
    if s == 'teeth' and side:
        entry['fdi'] = fdi(base, side)
    manifest['structures'].append(entry)
    if s == 'bones':
        bone_meshes.append(new)

# ---------- landmarks (snap the anchor vertex that lies on bone) ----------
verts, polys = [], []
for o in bone_meshes:
    off = len(verts)
    verts += [v.co.copy() for v in o.data.vertices]
    polys += [[i + off for i in p.vertices] for p in o.data.polygons]
bvh = BVHTree.FromPolygons(verts, polys)
for ob in labels:
    pts = [((ob.matrix_world @ v.co) - centre) * SCALE for v in ob.data.vertices]
    best = min(pts, key=lambda p: bvh.find_nearest(p)[3] or 1e9)
    near = bvh.find_nearest(best)
    pos = near[0] if near[0] is not None and near[3] < 0.6 else best
    base = ob.name[:-2].strip('() ').strip()
    if base in ('Condylar fossa', 'Condylar canal'):
        base += ' (occipital bone)'  # not the TMJ — avoid confusion with the mandibular condyle
    entry = {
        'id': 'lm_' + slug(base),
        'name': base,
        'position': [round(pos.x, 3), round(pos.z, 3), round(-pos.y, 3)],  # Z-up -> Y-up
        'definition': definition(base, ob.name[:-2]),
    }
    if base in derived.PLACED:  # anchor far off in the source: use the computed position
        a = derived.PLACED[base]
        entry['position'] = [round(a.x, 3), round(a.y, 3), round(a.z, 3)]
        entry['computed'] = True
    manifest['landmarks'].append(entry)

for name, pos, defs in derived_landmarks:
    manifest['landmarks'].append({
        'id': 'lm_' + slug(name),
        'name': name,
        'position': [round(pos.x, 3), round(pos.y, 3), round(pos.z, 3)],  # already atlas frame (Y-up)
        'definition': next((d for d in (definition(k, k) for k in defs) if d), ''),
        'computed': True,
    })

# ---------- export ----------
glb = os.path.join(out_dir, 'head.glb')
with bpy.context.temp_override(scene=export, view_layer=export.view_layers[0]):
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format='GLB', use_active_scene=True, export_apply=True, export_yup=True,
        export_normals=True, export_materials='NONE', export_texcoords=False, export_colors=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
    )
manifest['structures'].sort(key=lambda e: (e['system'], e['base'], e['side'] or ''))
json.dump(manifest, open(os.path.join(out_dir, 'head.manifest.json'), 'w'), indent=0, ensure_ascii=False)
n_def = sum(1 for e in manifest['structures'] if e['definition'])
print('EXPORTED', glb, 'structures', len(manifest['structures']), 'with definitions', n_def,
      'landmarks', len(manifest['landmarks']))
