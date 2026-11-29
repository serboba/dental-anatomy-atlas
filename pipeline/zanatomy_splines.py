# Blender 3.6+: list the splines (branches) of selected Z-Anatomy nerve/artery curves,
# with start/end points in the atlas frame (cm, Y-up, centred like build_head.py).
# usage: blender -b --factory-startup --disable-autoexec Startup.blend -P pipeline/zanatomy_splines.py
import bpy
from mathutils import Vector

mand = bpy.data.objects['Mandible']
centre = sum((mand.matrix_world @ Vector(c) for c in mand.bound_box), Vector()) / 8


def T(v):
    v = (v - centre) * 100
    return '(%.1f,%.1f,%.1f)' % (v.x, v.z, -v.y)


for name in ['Maxillary nerve.l', 'Facial nerve (VII).l', 'Inferior alveolar nerve.l', 'Posterior division of mandibular nerve.l',
             'Anterior division of mandibular nerve.l', 'Ophthalmic nerve.l', 'Infra-orbital artery.l',
             'Posterior superior alveolar artery.l', 'Greater palatine artery.l', 'Descending palatine artery.l',
             'Posterior septal branches of sphenopalatine artery.l']:
    ob = bpy.data.objects.get(name)
    if not ob:
        print('MISSING', name)
        continue
    print('==', name, 'splines', len(ob.data.splines))
    mw = ob.matrix_world
    for i, sp in enumerate(ob.data.splines):
        pts = [p.co for p in sp.bezier_points] if sp.type == 'BEZIER' else [Vector(p.co[:3]) for p in sp.points]
        if not pts:
            continue
        print('  ', i, sp.type, len(pts), 'start', T(mw @ pts[0]), 'end', T(mw @ pts[-1]))
