# Render quick preview images of jaw.glb from a few angles (Cycles CPU, low samples).
# usage: blender -b -P pipeline/render_check.py -- <jaw.glb> <out_prefix> [xray]
import bpy, sys, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
glb, prefix = argv[0], argv[1]
xray = len(argv) > 2 and argv[2] == 'xray'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 16
scene.render.resolution_x = 900
scene.render.resolution_y = 700
scene.world = bpy.data.worlds.new('w')
scene.world.color = (0.9, 0.9, 0.92)

COLORS = {
    'mandible': (0.85, 0.78, 0.62, 1), 'maxilla': (0.85, 0.78, 0.62, 1),
    'tooth_38': (0.2, 0.6, 1.0, 1), 'tooth_37': (1, 0.4, 0.3, 1), 'tooth_36': (0.95, 0.95, 0.9, 1),
    'other_teeth': (0.95, 0.95, 0.9, 1), 'upper_teeth': (0.95, 0.95, 0.9, 1),
    'gingiva': (0.9, 0.5, 0.5, 1), 'gingiva_upper': (0.9, 0.5, 0.5, 1),
}
for ob in scene.objects:
    if ob.type != 'MESH':
        continue
    name = ob.name.split('.')[0]
    if name in ('maxilla', 'upper_teeth', 'gingiva_upper'):
        ob.hide_render = True
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = COLORS.get(name, (0.5, 0.5, 0.5, 1))
    if xray and name in ('mandible', 'gingiva'):
        bsdf.inputs['Alpha'].default_value = 0.25
        m.blend_method = 'BLEND'
    ob.data.materials.clear()
    ob.data.materials.append(m)

# Light
bpy.ops.object.light_add(type='SUN', location=(0, 0, 10))
bpy.context.object.data.energy = 4
bpy.context.object.rotation_euler = (math.radians(40), math.radians(20), 0)

# glTF import gives Y-up converted back to Blender Z-up: x=left, y=-posterior?  Use target near tooth 38.
target = None
for ob in scene.objects:
    if ob.name.startswith('tooth_38'):
        target = sum((ob.matrix_world @ Vector(c) for c in ob.bound_box), Vector()) / 8
print('T38 centre (blender frame)', target)

cam_data = bpy.data.cameras.new('cam')
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

views = {
    'buccal': Vector((9, 0, 1)),      # from patient's left side
    'occlusal': Vector((1.5, 0, 9)),   # from above
    'lingual': Vector((-9, 0, 2)),
    'front': Vector((2, -12, 2)),
}
for name, off in views.items():
    cam.location = target + off
    d = target - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = 50
    scene.render.filepath = f'{prefix}_{name}.png'
    bpy.ops.render.render(write_still=True)
