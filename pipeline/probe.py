# Probe the mandible surface with ray casts to place nerves / landmarks.
# usage: blender -b -P pipeline/probe.py -- <jaw.glb>
# Frame here = Blender frame of the build: +X patient's left, +Y posterior, +Z up (cm).
import bpy, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

glb = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
dg = bpy.context.evaluated_depsgraph_get()
mand = [o for o in bpy.context.scene.objects if o.name.startswith('mandible')][0]
mw = mand.matrix_world
print('MW', [list(r) for r in mw])
me = mand.data
verts = [mw @ v.co for v in me.vertices]
bvh = BVHTree.FromPolygons(verts, [list(p.vertices) for p in me.polygons])
zs=[v.z for v in verts]; ys=[v.y for v in verts]; xs=[v.x for v in verts]
print('WORLD BBOX', min(xs),max(xs),min(ys),max(ys),min(zs),max(zs))

def hits(origin, direction, maxn=8):
    out, o = [], Vector(origin)
    d = Vector(direction).normalized()
    for _ in range(maxn):
        loc, nrm, idx, dist = bvh.ray_cast(o, d)
        if loc is None:
            break
        out.append(loc.copy())
        o = loc + d * 1e-3
    return out

fmt = lambda v: '(%.2f,%.2f,%.2f)' % tuple(v)

# Vertical profile of the left body/ramus: for y in steps, cast down at x where the body is.
print('--- lateral (+X) / medial casts at several heights, left side ---')
for y in [-2.5, -2.0, -1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0]:
    for z in [-3.0, -2.5, -2.0, -1.5, -1.0, -0.5, 0.0, 0.5, 1.0, 1.5, 2.0]:
        h = hits((8, y, z), (-1, 0, 0), 2)
        if len(h) == 2 and h[0].x > 0.5:
            print('y=%5.2f z=%5.2f  lateral x=%.2f medial x=%.2f' % (y, z, h[0].x, h[1].x))
