# Blender 3.6+: peek at Z-Anatomy metadata (custom props, text blocks, curve bevel, units).
# usage: blender -b --factory-startup --disable-autoexec <Startup.blend> -P pipeline/zanatomy_probe.py
import bpy

names = ['Mandible', 'Inferior alveolar nerve.l', 'Masseter.el', 'Lower first molar tooth.l', 'Oblique line of mandible.j',
         'Lingual nerve.l', 'Tongue']
for n in names:
    ob = bpy.data.objects.get(n)
    if not ob:
        print('MISSING', n)
        continue
    props = {k: (str(ob[k])[:200]) for k in ob.keys()}
    extra = ''
    if ob.type == 'CURVE':
        extra = f'bevel_depth={ob.data.bevel_depth} bevel_obj={ob.data.bevel_object} splines={len(ob.data.splines)}'
    print('OBJ', n, ob.type, 'props=', props, extra, 'mats=', [m.name for m in ob.data.materials if m][:3],
          'loc=', tuple(round(v, 3) for v in ob.matrix_world.translation), 'parent=', ob.parent.name if ob.parent else None)
print('TEXTS', len(bpy.data.texts), [t.name for t in bpy.data.texts][:20])
for t in list(bpy.data.texts)[:3]:
    print('TEXT', t.name, repr(t.as_string()[:300]))
print('UNITS', bpy.context.scene.unit_settings.system, bpy.context.scene.unit_settings.scale_length)
