# Blender 2.82 headless build: BodyParts3D OBJs -> public/models/jaw.glb
#
# usage: blender -b -P pipeline/build_jaw.py -- <obj_dir> <want.tsv> <out.glb>
#   e.g. blender -b -P pipeline/build_jaw.py -- pipeline/source pipeline/source/parts.tsv public/models/jaw.glb
#
# - keeps BodyParts3D's Z-up millimetre frame, recentres on the mandible, scales to centimetres
# - merges parts into the clickable structures the app knows (see src/content/types.ts)
# - smooths the low-poly source meshes a little (one subdivision level)
# - glTF exporter converts Z-up -> Y-up for the web
#
# Source data: BodyParts3D, (c) Database Center for Life Science, CC BY 4.0.
import bpy, sys, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
obj_dir, want, out = argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

parts = {}
for line in open(want):
    fma, name, fj = line.rstrip('\n').split('\t')
    bpy.ops.import_scene.obj(filepath=f'{obj_dir}/{fj}.obj', axis_forward='Y', axis_up='Z')
    ob = bpy.context.selected_objects[0]
    ob.name = name
    parts[name] = ob


# BodyParts3D's head is pitched forward ~30°; rotate everything back so the
# lower molars stand nearly upright (textbook orientation).
from mathutils import Matrix
HEAD_PITCH_FIX_DEG = -23
R = Matrix.Rotation(math.radians(HEAD_PITCH_FIX_DEG), 4, 'X')
for ob in parts.values():
    ob.matrix_world = R @ ob.matrix_world
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def join(name, members):
    members = [parts[m] for m in members if m in parts]
    bpy.ops.object.select_all(action='DESELECT')
    for m in members:
        m.select_set(True)
    bpy.context.view_layer.objects.active = members[0]
    if len(members) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


names = list(parts)
lower = [n for n in names if ' lower ' in n and 'tooth' in n]
upper = [n for n in names if ' upper ' in n and 'tooth' in n]
keep_lower = {
    'left lower second secondary molar tooth': 'tooth_37',
    'left lower first secondary molar tooth': 'tooth_36',
}

objs = {}
for src, dst in keep_lower.items():
    objs[dst] = join(dst, [src])
objs['other_teeth'] = join('other_teeth', [n for n in lower if n not in keep_lower])
objs['upper_teeth'] = join('upper_teeth', upper)
objs['maxilla'] = join('maxilla', ['left maxilla', 'right maxilla'])
objs['mandible'] = join('mandible', ['mandible'])
objs['gingiva'] = join('gingiva', ['gingiva of lower jaw'])
objs['gingiva_upper'] = join('gingiva_upper', ['gingiva of upper jaw'])

# --- wisdom tooth (38): BodyParts3D has no third molars, so derive one from 37 ---
t37 = objs['tooth_37']
bpy.ops.object.select_all(action='DESELECT')
t37.select_set(True)
bpy.context.view_layer.objects.active = t37
bpy.ops.object.duplicate()
t38 = bpy.context.view_layer.objects.active
t38.name = t38.data.name = 'tooth_38'
objs['tooth_38'] = t38

# Put origin of 38 at its own bbox centre so we can rotate around it.
bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')

# The BodyParts3D head is pitched, so teeth are not vertical in this frame.
# Measure 37's long axis (principal axis of its vertices, pointing to the crown)
# and express the impaction relative to the tooth row instead of world axes.
def long_axis(ob):
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    c = sum(vs, Vector()) / len(vs)
    # power iteration on the covariance matrix
    cov = [[sum((v - c)[i] * (v - c)[j] for v in vs) for j in range(3)] for i in range(3)]
    a = Vector((0, 0, 1))
    for _ in range(50):
        a = Vector([sum(cov[i][j] * a[j] for j in range(3)) for i in range(3)]).normalized()
    if a.z < 0:
        a = -a
    return c, a

c37, axis37 = long_axis(t37)
mesial = Vector((0, -1, 0))                      # anterior = mesial for posterior teeth
mesial = (mesial - axis37 * mesial.dot(axis37)).normalized()  # make it perpendicular to the tooth axis
bucco_lingual = axis37.cross(mesial).normalized()
print('AXIS37', tuple(round(x, 3) for x in axis37), 'tilt from vertical',
      round(math.degrees(axis37.angle(Vector((0, 0, 1)))), 1))

# Tunables (mm / degrees), relative to 37's own frame:
IMPACTION = dict(distal=11.0, apical=4.5, buccal=5.0, mesial_tilt_deg=35, scale=0.94)
from mathutils import Matrix
tilt = Matrix.Rotation(math.radians(IMPACTION['mesial_tilt_deg']), 4, -bucco_lingual)
# sanity: rotating the axis should move the crown toward mesial
if (tilt @ axis37).dot(mesial) < 0:
    tilt = Matrix.Rotation(math.radians(IMPACTION['mesial_tilt_deg']), 4, bucco_lingual)
t38.scale = (IMPACTION['scale'],) * 3
t38.rotation_mode = 'QUATERNION'
t38.rotation_quaternion = tilt.to_quaternion()
t38.location = (c37 - mesial * IMPACTION['distal'] - axis37 * IMPACTION['apical']
                + Vector((1, 0, 0)) * IMPACTION['buccal'])
axis38 = (tilt @ axis37).normalized()
print('AXIS38', tuple(round(x, 3) for x in axis38))

# --- recentre on the mandible and scale mm -> cm ---
mand = objs['mandible']
pts = [mand.matrix_world @ Vector(c) for c in mand.bound_box]
centre = sum(pts, Vector()) / 8
for ob in objs.values():
    ob.location -= centre
bpy.ops.object.select_all(action='SELECT')
for ob in objs.values():
    ob.scale *= 0.1
    ob.location *= 0.1
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# --- smoothing ---
# Only the low-poly bones/gums and the teeth at the surgical site get smoothed;
# the rest of the dentition is detailed enough and would just bloat the file.
SMOOTH = {'mandible', 'maxilla', 'gingiva', 'gingiva_upper', 'tooth_36', 'tooth_37', 'tooth_38'}
for name, ob in objs.items():
    for p in ob.data.polygons:
        p.use_smooth = True
    if name not in SMOOTH:
        continue
    mod = ob.modifiers.new('subd', 'SUBSURF')
    mod.levels = 1
    mod.render_levels = 1
    for p in ob.data.polygons:
        p.use_smooth = True

print('CENTRE_MM', tuple(round(c, 2) for c in centre))
for name, ob in objs.items():
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    mn = [round(min(p[i] for p in bb), 2) for i in range(3)]
    mx = [round(max(p[i] for p in bb), 2) for i in range(3)]
    print('PART', name, 'min', mn, 'max', mx)

import json
def to_three(v):  # Blender Z-up -> glTF/three Y-up
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]
def bbox(ob):
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    return sum(bb, Vector()) / 8
c38_cm = bbox(objs['tooth_38'])
meta = {
    'units': 'cm',
    'tooth38': {'center': to_three(c38_cm), 'axis': to_three(axis38)},
    'tooth37': {'center': to_three(bbox(objs['tooth_37'])), 'axis': to_three(axis37)},
    'mesial': to_three(mesial),
    'buccal': [1, 0, 0],
    'source': 'BodyParts3D (c) DBCLS, CC BY 4.0; tooth_38 derived from tooth_37',
}
json.dump(meta, open(out.replace('.glb', '.meta.json'), 'w'), indent=1)
print('META', meta)

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    export_apply=True,  # apply modifiers (subdivision)
    export_yup=True,
    export_normals=True,
    export_materials=False,
    export_colors=False,
    export_texcoords=False,
)
print('WROTE', out)
