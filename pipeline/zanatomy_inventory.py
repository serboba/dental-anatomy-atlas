# Blender 3.6+: dump the Z-Anatomy object inventory (name, collection path, verts, bbox).
# usage: blender -b <Startup.blend> -P pipeline/zanatomy_inventory.py -- <out.tsv>
import bpy, sys
from mathutils import Vector

out = sys.argv[sys.argv.index('--') + 1]

def coll_path(ob):
    paths = []
    for c in ob.users_collection:
        p = [c.name]
        parent = c
        # walk up the collection tree
        while True:
            par = next((x for x in bpy.data.collections if parent.name in x.children), None)
            if not par:
                break
            p.insert(0, par.name)
            parent = par
        paths.append('/'.join(p))
    return ' | '.join(paths)

with open(out, 'w') as f:
    f.write('name\ttype\tverts\tcollection\tminx\tminy\tminz\tmaxx\tmaxy\tmaxz\n')
    for ob in bpy.data.objects:
        if ob.type not in ('MESH', 'CURVE'):
            continue
        n = len(ob.data.vertices) if ob.type == 'MESH' else 0
        bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        mn = [min(p[i] for p in bb) for i in range(3)]
        mx = [max(p[i] for p in bb) for i in range(3)]
        f.write('\t'.join([ob.name, ob.type, str(n), coll_path(ob)] + ['%.3f' % v for v in mn + mx]) + '\n')
print('WROTE', out)
