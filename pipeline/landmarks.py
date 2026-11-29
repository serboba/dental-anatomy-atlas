# Compute nerve paths and landmark curves by ray-casting the real mandible surface.
# usage: blender -b -P pipeline/landmarks.py -- <jaw.glb> <out.json>
#
# Frame for authoring: Blender world after glTF import = build frame:
#   +X patient's left (buccal for the left molars), +Y posterior, +Z up, centimetres.
# Output is converted to three.js (Y-up): (x, z, -y).
#
# Nerve courses are schematic but follow textbook anatomy:
#   IAN: mandibular foramen (medial ramus, ~occlusal level) -> canal below molar apices
#        (lingual half at M3, centre/buccal at premolars) -> mental foramen below 2nd premolar.
#   Lingual nerve: medial to ramus -> ~2 mm medial / ~3 mm below the lingual crest at M3
#        (Behnia 2000; Kiesselbach & Chamberlain 1984) -> forward/medially to tongue.
#   Long buccal nerve: crosses anterior ramus border near occlusal level -> buccal mucosa of molars.
import bpy, sys, json
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
glb, out = argv
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)


def world_bvh(prefix):
    ob = [o for o in bpy.context.scene.objects if o.name.startswith(prefix)][0]
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    return BVHTree.FromPolygons(vs, [list(p.vertices) for p in ob.data.polygons]), vs


bvh, mverts = world_bvh('mandible')
t38bvh, t38v = world_bvh('tooth_38')
t37bvh, t37v = world_bvh('tooth_37')


def cast(o, d):
    loc, n, i, dist = bvh.ray_cast(Vector(o), Vector(d).normalized())
    return loc


def lateral(y, z):
    return cast((9, y, z), (-1, 0, 0))


def medial(y, z):
    """Medial (lingual) surface of the LEFT half: cast from the midline outward."""
    return cast((0.3, y, z), (1, 0, 0))


def top(x, y):
    return cast((x, y, 6), (0, 0, -1))


def bottom(x, y):
    return cast((x, y, -6), (0, 0, 1))


def lerp(a, b, t):
    return a + (b - a) * t


def body_point(y, height_frac, bl_frac):
    """Point inside the body at cross-section y: height_frac 0=inferior border,1=crest;
    bl_frac 0=lingual surface, 1=buccal surface."""
    # find mid x at mid height iteratively
    lx = lateral(y, -1.6)
    xp = (lx.x - 0.5) if lx else 3.4
    zb = bottom(xp, y)
    zt = top(xp, y)
    if zb is None or zt is None:
        raise RuntimeError(f'no section at y={y}')
    z = lerp(zb.z, zt.z, height_frac)
    l, m = lateral(y, z), medial(y, z)
    x = lerp(m.x, l.x, bl_frac)
    return Vector((x, y, z))


def lowest_apex(verts):
    return min(verts, key=lambda v: v.z)


apex38 = lowest_apex(t38v)
apex37 = lowest_apex(t37v)
print('apex38', apex38, 'apex37', apex37)

# --- Inferior alveolar nerve (inside canal) ---
foramen = medial(1.7, 0.1)
foramen = foramen + Vector((0.12, 0, 0))  # just inside the bone
ian = [foramen + Vector((0.1, 0.35, 0.35)),  # entering from above-behind (pterygomandibular space)
       foramen]
for y, hf, bl in [(1.2, 0.30, 0.45), (0.6, 0.22, 0.40), (0.0, 0.22, 0.40), (-0.6, 0.24, 0.45),
                  (-1.2, 0.26, 0.5), (-1.8, 0.28, 0.55), (-2.3, 0.33, 0.62)]:
    ian.append(body_point(y, hf, bl))
mental_foramen = lateral(-2.7, ian[-1].z + 0.15)
ian.append(mental_foramen - Vector((0.1, 0, 0)))
# Distance from M3 apex to the canal (report only)
print('apex38 -> IAN min dist (cm)', min((apex38 - p).length for p in ian))

# --- Mental nerve fanning out to lip/chin ---
mf = mental_foramen
mental = [mf - Vector((0.1, 0, 0)), mf + Vector((0.12, -0.15, 0.05)), mf + Vector((0.25, -0.5, 0.2)),
          mf + Vector((0.3, -0.9, 0.45))]

# --- Lingual nerve ---
crest38 = top(3.2, 0.5)
lp = medial(0.5, crest38.z - 0.30)  # lingual plate ~3 mm below crest
lingual = [
    medial(2.3, 0.9) - Vector((0.45, 0, 0)),
    medial(1.6, 0.5) - Vector((0.30, 0, 0)),
    lp - Vector((0.20, 0, 0)) + Vector((0, 0.3, 0)),
    lp - Vector((0.20, 0, 0)),
    medial(-0.4, crest38.z - 0.55) - Vector((0.3, 0, 0)),
    medial(-1.3, crest38.z - 0.9) - Vector((0.6, 0, 0)),
    medial(-2.0, crest38.z - 0.8) - Vector((1.0, 0, -0.2)),
]

# --- Long buccal nerve ---
buccal = [
    medial(2.0, 0.9) - Vector((0.2, 0, 0)),
    top(3.9, 1.1) + Vector((0, 0, 0.12)),          # crossing anterior border of ramus
    lateral(0.4, -0.1) + Vector((0.15, 0, 0)),
    lateral(-0.6, -0.55) + Vector((0.2, 0, 0)),
    lateral(-1.4, -0.65) + Vector((0.2, 0, 0)),
]

# --- External oblique ridge (on buccal surface) ---
eor = [lateral(1.3, 0.9), lateral(0.8, 0.2), lateral(0.3, -0.4), lateral(-0.3, -0.85), lateral(-0.9, -1.15),
       lateral(-1.5, -1.35)]
eor = [p + Vector((0.03, 0, 0)) for p in eor]

# Retromolar region centre (top of bone just distal to 37)
retromolar = top(3.5, 0.45)
crest_d37 = top(3.3, -0.15)


def T(v):
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]


data = {
    'ian': [T(p) for p in ian],
    'mentalNerve': [T(p) for p in mental],
    'lingualNerve': [T(p) for p in lingual],
    'longBuccalNerve': [T(p) for p in buccal],
    'externalObliqueRidge': [T(p) for p in eor],
    'mandibularForamen': T(foramen),
    'mentalForamen': T(mental_foramen),
    'retromolar': T(retromolar),
    'crestDistal37': T(crest_d37),
    'crest38': T(crest38),
    'apex38': T(apex38),
}

# --- Mucosa sheet over the retromolar / M3 site (becomes the surgical flap) ---
# Grid: u along the arch (distal of 37 -> ramus), v around the ridge from lingual
# (phi=-100deg) over the crest (phi~0) to the buccal vestibule (phi=+115deg).
# Each grid point is projected onto bone OR the wisdom tooth crown, then lifted
# 1.2 mm along the surface normal (mucosa thickness).
import math
allv = mverts + t38v
ob_m = [o for o in bpy.context.scene.objects if o.name.startswith('mandible')][0]
ob_t = [o for o in bpy.context.scene.objects if o.name.startswith('tooth_38')][0]
polys = [list(p.vertices) for p in ob_m.data.polygons] + \
        [[i + len(mverts) for i in p.vertices] for p in ob_t.data.polygons]
site_bvh = BVHTree.FromPolygons(allv, polys)

NU, NV = 26, 30
Y0, Y1 = -0.22, 0.95
PHI0, PHI1 = -100.0, 95.0
THICK = 0.12
grid = []
crest_v = None
for j in range(NV):
    phi = math.radians(PHI0 + (PHI1 - PHI0) * j / (NV - 1))
    if crest_v is None and math.degrees(phi) >= 0:
        crest_v = j
for i in range(NU):
    y = Y0 + (Y1 - Y0) * i / (NU - 1)
    zt = top(3.4, y)
    l = lateral(y, zt.z - 0.5)
    m = medial(y, zt.z - 0.5)
    c = Vector(((l.x + m.x) / 2, y, zt.z - 0.75))
    row = []
    for j in range(NV):
        phi = math.radians(PHI0 + (PHI1 - PHI0) * j / (NV - 1))
        d = Vector((math.sin(phi), 0, math.cos(phi)))
        loc, n, idx, dist = site_bvh.ray_cast(c + d * 1.4, -d, 1.4)
        if loc is None:
            loc, n = c + d * 0.6, d
        if n.dot(d) < 0:
            n = -n
        p = loc + n.normalized() * THICK
        row.append(p)
    grid.append(row)
# Laplacian smoothing to remove jaggies from the low-poly source
for _ in range(3):
    new = [[q.copy() for q in r] for r in grid]
    for i in range(1, NU - 1):
        for j in range(1, NV - 1):
            avg = (grid[i-1][j] + grid[i+1][j] + grid[i][j-1] + grid[i][j+1]) / 4
            new[i][j] = grid[i][j].lerp(avg, 0.5)
    grid = new
grid = [[T(q) for q in r] for r in grid]
data['mucosa'] = {'nu': NU, 'nv': NV, 'crestV': crest_v, 'grid': grid}
json.dump(data, open(out, 'w'), indent=1)
print('MUCOSA crestV', crest_v)
json.dump(data, open(out, 'w'), indent=1)
print('LANDMARKS written')
