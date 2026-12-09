"""Derived structures for the dental atlas (run inside Blender by build_head.py).

Z-Anatomy stores a nerve as ONE curve object with several splines. Many splines are named
branches in reality, so we split them by where they run:
  - Inferior alveolar nerve  -> spline reaching the midline = incisive nerve
  - Maxillary nerve          -> trunk is split at the infra-orbital canal: maxillary n. / infra-orbital n.
  - Facial nerve (VII)       -> temporal, zygomatic, buccal, marginal mandibular, cervical branches
Nerves Z-Anatomy lacks are drawn along their companion arteries (PSA, greater palatine,
nasopalatine) or schematically to real tooth apices (MSA, ASA, lesser palatine).
Dental landmarks are computed from nerve/artery entry points and the bone meshes.

Frames: "world" = Z-Anatomy metres (Z up). "atlas" = cm, Y up, centred on the mandible
(three.js frame used by the app). Thresholds below are in the atlas frame (+x = patient's left,
+y = up, +z = anterior).
"""
import math
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree


class Frame:
    def __init__(self, centre):
        self.c = centre

    def to_atlas(self, w):
        b = (w - self.c) * 100
        return Vector((b.x, b.z, -b.y))

    def to_world(self, a):
        return self.c + Vector((a.x, -a.z, a.y)) / 100


def spline_points(ob, sp):
    pts = [p.co for p in sp.bezier_points] if sp.type == 'BEZIER' else [Vector(p.co[:3]) for p in sp.points]
    return [ob.matrix_world @ Vector(p) for p in pts]


def make_curve(name, polylines, radius=0.0008, coll=None):
    """Curve object from world-space polylines (list of lists of Vectors)."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 2
    cu.resolution_u = 6
    cu.use_fill_caps = True
    for pts in polylines:
        if len(pts) < 2:
            continue
        sp = cu.splines.new('BEZIER')
        sp.bezier_points.add(len(pts) - 1)
        for bp, p in zip(sp.bezier_points, pts):
            bp.co = p
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
    ob = bpy.data.objects.new(name, cu)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def nearest_index(pts, target):
    return min(range(len(pts)), key=lambda i: (pts[i] - target).length)


def mesh_bvh(ob, F):
    vs = [F.to_atlas(ob.matrix_world @ v.co) for v in ob.data.vertices]
    return BVHTree.FromPolygons(vs, [list(p.vertices) for p in ob.data.polygons]), vs


def apex(ob, F, up=True):
    """Root apex of an upper (up=True: highest point) or lower tooth (lowest point), atlas frame."""
    vs = [F.to_atlas(ob.matrix_world @ v.co) for v in ob.data.vertices]
    return max(vs, key=lambda v: v.y) if up else min(vs, key=lambda v: v.y)


def inside(bvh, p, depth=0.08):
    """Move an atlas point that lies outside a bone mesh to just inside its nearest surface."""
    hit, nrm, _, _ = bvh.find_nearest(p)
    if hit is None:
        return p
    return hit - nrm * depth if (p - hit).dot(nrm) > -depth else p


def copy_tooth(src, name, shift, scale, F, coll):
    """Approximate a missing tooth: copy of a neighbour, scaled about its centre and shifted (atlas cm)."""
    ob = src.copy()
    ob.data = src.data.copy()
    ob.name = name
    me = ob.data
    c = sum((v.co for v in me.vertices), Vector()) / len(me.vertices)
    me.transform(Matrix.Translation(c) @ Matrix.Scale(scale, 4) @ Matrix.Translation(-c))
    ob.matrix_world = Matrix.Translation(F.to_world(shift) - F.to_world(Vector())) @ src.matrix_world
    coll.objects.link(ob)
    return ob


def pose_tooth(ob, F, axis, theta, scale, shift):
    """Re-pose a copied tooth in the atlas frame: scale + rotate (axis, degrees) about its bbox centre, then shift (cm)."""
    mw = ob.matrix_world
    inv = mw.inverted()
    pts = [F.to_atlas(mw @ v.co) for v in ob.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = (lo + hi) / 2
    R = Matrix.Rotation(math.radians(theta), 3, Vector(axis).normalized())
    for v, p in zip(ob.data.vertices, pts):
        v.co = inv @ F.to_world(c + Vector(shift) + R @ ((p - c) * scale))
    ob.data.update()


# Label landmarks whose Z-Anatomy anchor is far off: name -> atlas-frame position (set by build()).
PLACED = {}


def build(F):
    """Returns (new_objects, drop_names, landmarks).
    new_objects: list of (object, system, display_base_name, definition_keys, note_key)
    landmarks:   list of (name, atlas Vector, definition_keys)"""
    O = bpy.data.objects
    new, drop, landmarks = [], set(), []
    coll = bpy.context.scene.collection

    for side, sgn in (('l', 1), ('r', -1)):
        S = lambda a: Vector((a[0] * sgn, a[1], a[2]))  # mirror helper for atlas-frame constants
        sfx = f'.{side}'
        sd = ' (left)' if side == 'l' else ' (right)'
        mand_b = mesh_bvh(O['Mandible'], F)[0]

        # ---------- third molars (missing from the source data): approximate copies ----------
        # A scaled copy of the second molar, set one tooth further back along the arch. Shape, size and
        # position are approximate (labelled in the app); real third molars vary most of all teeth.
        for jaw, shift in (('Lower', (0.45, -0.1, -1.05)), ('Upper', (0.05, 0.25, -0.8))):
            m7 = O.get(f'{jaw} second molar tooth' + sfx)
            if m7:
                ob = copy_tooth(m7, f'{jaw} third molar tooth' + sfx, S(shift), 0.9, F, coll)
                if jaw == 'Lower':
                    # Mesioangular impaction (the commonest type): tilted 50 deg so the crown leans on the distal of
                    # the second molar below its contact, roots in the bone above the canal. Pose found by
                    # tools/scene/fit38.ts: >= 1 mm from the IAN, >= 1 mm from the lingual nerve, crown touching 37.
                    pose_tooth(ob, F, S((0.917, 0, 0.398)), 50 * sgn, 0.85, S((0.4, 0.4, 0.4)))
                    # correction found by the mechanics check (tools/surgery): the first pose overlapped 37 by 1.4 mm.
                    # Teeth may touch but never interpenetrate: now 0.15 mm from 37, 1.2 mm from the IAN.
                    pose_tooth(ob, F, S((0.917, 0, 0.398)), 8 * sgn, 1.0, S((0.05, 0, -0.15)))
                new.append((ob, 'teeth', f'{jaw} third molar tooth', ['Third molar', 'Wisdom tooth'], 'added'))

        # ---------- lingual nerve: redrawn anterior-medial to the IAN ----------
        # Z-Anatomy runs it behind the IAN at the mandibular foramen. Clinically it lies in front of and medial
        # to the IAN in the pterygomandibular space, then just under the lingual plate beside the third molar.
        lnv = O.get('Lingual nerve' + sfx)
        if lnv:
            orig = [F.to_atlas(p) for p in spline_points(lnv, lnv.data.splines[0])]
            hit = mand_b.ray_cast(S((0.5, -0.45, -1.05)), S((1, 0, 0)))[0]
            by_m8 = (hit - S((0.18, 0, 0))) if hit is not None else S((2.7, -0.45, -1.05))
            pts = [orig[0], orig[1] + Vector((0, 0, 0.13)), S((2.95, 1.5, -1.95)), S((2.85, 0.6, -1.7)), by_m8,
                   S((2.05, -1.2, -0.2)), S((1.5, -1.75, 0.2)), S((0.95, -1.68, 0.6))] + [p for p in orig if p.z > 0.9]
            drop.add(lnv.name)
            new.append((make_curve('Lingual nerve obj' + sfx, [[F.to_world(p) for p in pts]], coll=coll), 'nerves',
                        'Lingual nerve', ['Lingual nerve'], 'schematic'))

        # ---------- pterygomandibular raphe (not in the source data) ----------
        sph = O.get('Sphenoid bone')
        if sph:
            sv = [F.to_atlas(sph.matrix_world @ v.co) for v in sph.data.vertices]
            ham = min((v for v in sv if v.x * sgn > 0.3), key=lambda v: v.y)
            hit = mand_b.ray_cast(S((0.5, -0.75, -1.6)), S((1, 0, 0)))[0]
            if hit is not None:
                end = hit - S((0.1, 0, 0))
                mid = ham.lerp(end, 0.5) + S((0.15, 0, 0))
                if side == 'l':
                    PLACED['Pterygoid hamulus'] = ham  # the source label sits by the mandibular angle
                    PLACED['Groove of pterygoid hamulus'] = ham + Vector((0.05, 0.12, 0))
                new.append((make_curve('Pterygomandibular raphe' + sfx, [[F.to_world(p) for p in (ham, mid, end)]], 0.0009, coll),
                            'muscles', 'Pterygomandibular raphe', ['Pterygomandibular raphe'], 'schematic'))

        # ---------- inferior alveolar nerve: incisive branch ----------
        ian = O.get('Inferior alveolar nerve' + sfx)
        if ian:
            keep, inc = [], []
            for sp in ian.data.splines:
                pts = spline_points(ian, sp)
                end = F.to_atlas(pts[-1])
                (inc if abs(end.x) < 0.8 else keep).append(pts)
            if inc:
                drop.add(ian.name)
                new.append((make_curve('IAN' + sfx, keep, coll=coll), 'nerves', 'Inferior alveolar nerve', ['Inferior alveolar nerve'], None))
                new.append((make_curve('Incisive nerve' + sfx, inc, coll=coll), 'nerves', 'Incisive nerve', ['Incisive nerve'], None))
            # mandibular foramen = where the IAN enters the mandible (start of the main spline)
            main = max((spline_points(ian, sp) for sp in ian.data.splines), key=len)
            mf = F.to_atlas(main[0])
            landmarks.append(('Mandibular foramen' + (' (left)' if side == 'l' else ' (right)'), mf, ['Mandibular foramen']))

        # ---------- maxillary nerve: split off infra-orbital nerve ----------
        mx = O.get('Maxillary nerve' + sfx)
        ioa = O.get('Infra-orbital artery' + sfx)
        ifo = None
        if mx and ioa:
            splines = [spline_points(mx, sp) for sp in mx.data.splines]
            trunk = max(splines, key=len)
            canal_start = spline_points(ioa, ioa.data.splines[0])[0]
            k = nearest_index(trunk, canal_start)
            branches = [s for s in splines if s is not trunk]
            drop.add(mx.name)
            new.append((make_curve('Maxillary nerve trunk' + sfx, [trunk[:k + 1]], coll=coll), 'nerves', 'Maxillary nerve', ['Maxillary nerve'], None))
            new.append((make_curve('Infra-orbital nerve' + sfx, [trunk[k:]] + branches, coll=coll), 'nerves', 'Infra-orbital nerve', ['Infra-orbital nerve', 'Infraorbital nerve'], None))
            # infra-orbital foramen: where the terminal branches fan out
            if branches:
                ifo = sum((F.to_atlas(b[0]) for b in branches), Vector()) / len(branches)
                landmarks.append(('Infra-orbital foramen' + (' (left)' if side == 'l' else ' (right)'), ifo, ['Infra-orbital foramen', 'Infraorbital foramen']))
            canal = [F.to_atlas(p) for p in trunk[k:]]
            if ifo is not None:  # the trunk spline runs on over the face: keep only the part inside the canal
                canal = [p for p in canal if p.z < ifo.z - 0.25] or canal[:2]
            mxb = mesh_bvh(O['Maxilla' + sfx], F)[0] if O.get('Maxilla' + sfx) else None
            keep_in = (lambda p: inside(mxb, p)) if mxb else (lambda p: p)

            # ---------- superior alveolar nerves ----------
            up = lambda n: O.get(n + sfx)
            pm2, can, li, ci = up('Upper second premolar'), up('Upper canine'), up('Upper lateral incisor'), up('Upper medial incisor')
            # PSA: leaves the maxillary nerve in the pterygopalatine fossa, runs down the back of the maxilla
            # (with the PSA artery) to the tuberosity, enters it and fans out to the molar roots.
            psa_a = O.get('Posterior superior alveolar artery' + sfx)
            m6, m7, m8 = up('Upper first molar tooth'), up('Upper second molar tooth'), up('Upper third molar tooth')
            if psa_a and m6 and m7:
                art = [F.to_atlas(p) for p in spline_points(psa_a, psa_a.data.splines[0])]
                tr = [F.to_atlas(p) for p in trunk[:k + 1]]
                s0 = min(tr, key=lambda p: (p - art[len(art) // 3]).length)  # leaves the trunk in the fossa
                down = [p + S((0.12, 0, -0.12)) for p in art if p.y < s0.y - 0.3 and p.z > s0.z - 0.4]  # beside the artery
                entry = down[-1] if down else art[-1]
                main = [s0] + down
                fan = [[entry, keep_in(entry.lerp(apex(t, F), 0.5)), apex(t, F) + Vector((0, 0.1, 0))] for t in (m8, m7, m6) if t]
                new.append((make_curve('PSA nerve' + sfx, [[F.to_world(p) for p in pl] for pl in [main] + fan], 0.0006, coll),
                            'nerves', 'Posterior superior alveolar nerve',
                            ['Posterior superior alveolar nerve', 'Posterior superior alveolar branches'], 'schematic'))
            if pm2 and len(canal) > 2:
                s = canal[len(canal) // 2]
                a = apex(pm2, F) + Vector((0, 0.15, 0))
                mid = keep_in(s.lerp(a, 0.5))
                new.append((make_curve('MSA nerve' + sfx, [[F.to_world(s), F.to_world(mid), F.to_world(a)]], 0.0005, coll), 'nerves',
                            'Middle superior alveolar nerve', ['Middle superior alveolar nerve', 'Middle superior alveolar branch'], 'schematic'))
            if can and li and ci and len(canal) > 2:
                # leaves the infra-orbital nerve inside the canal and runs down the front wall of the maxilla
                # (canalis sinuosus) to the canine, then under the nose to the incisors
                s = canal[max(0, len(canal) - 2)]
                pts = [s, apex(can, F) + Vector((0, 0.2, 0)), apex(li, F) + Vector((0, 0.15, 0)), apex(ci, F) + Vector((0, 0.15, 0))]
                pts.insert(1, keep_in(s.lerp(pts[1], 0.35)))
                pts.insert(2, keep_in(s.lerp(pts[2], 0.7)))
                new.append((make_curve('ASA nerve' + sfx, [[F.to_world(p) for p in pts]], 0.0005, coll), 'nerves',
                            'Anterior superior alveolar nerve', ['Anterior superior alveolar nerve', 'Anterior superior alveolar branches'], 'schematic'))

        # ---------- palatine & nasopalatine nerves (along their arteries) ----------
        dpa, gpa = O.get('Descending palatine artery' + sfx), O.get('Greater palatine artery' + sfx)
        if dpa and gpa:
            d = spline_points(dpa, dpa.data.splines[0])
            if F.to_atlas(d[0]).y < F.to_atlas(d[-1]).y:
                d = d[::-1]  # fossa -> foramen
            g = spline_points(gpa, gpa.data.splines[0])
            if F.to_atlas(g[0]).z > F.to_atlas(g[-1]).z:
                g = g[::-1]  # foramen -> front
            gpf = F.to_atlas(d[-1])
            can = O.get('Upper canine' + sfx)
            cz = apex(can, F).z if can else 99
            g_front = [p for p in g if F.to_atlas(p).z < cz + 0.2]
            off = Vector((0, 0, -0.0008))
            new.append((make_curve('Greater palatine nerve' + sfx, [[p + off for p in d + g_front]], 0.0006, coll), 'nerves',
                        'Greater palatine nerve', ['Greater palatine nerve'], None))
            lp = [gpf, gpf + S((-0.2, -0.1, -0.6)), gpf + S((-0.35, -0.25, -1.3))]
            new.append((make_curve('Lesser palatine nerve' + sfx, [[F.to_world(p) for p in lp]], 0.0004, coll), 'nerves',
                        'Lesser palatine nerve', ['Lesser palatine nerves', 'Lesser palatine nerve'], 'schematic'))
            landmarks.append(('Greater palatine foramen' + (' (left)' if side == 'l' else ' (right)'), gpf, ['Greater palatine foramen']))
            if side == 'l':
                inc_f = F.to_atlas(g[-1])
                landmarks.append(('Incisive foramen', Vector((0, inc_f.y, inc_f.z)), ['Incisive foramen', 'Incisive fossa']))
        nps = O.get('Posterior septal branches of sphenopalatine artery' + sfx)
        if nps:
            pts = [p + Vector((0, 0, 0.0008)) for p in spline_points(nps, nps.data.splines[0])]
            new.append((make_curve('Nasopalatine nerve' + sfx, [pts], 0.0005, coll), 'nerves', 'Nasopalatine nerve', ['Nasopalatine nerve'], None))

        # ---------- facial nerve branches ----------
        fn = O.get('Facial nerve (VII)' + sfx)
        if fn:
            splines = [spline_points(fn, sp) for sp in fn.data.splines]
            trunk = max(splines, key=len)
            groups = {k: [] for k in ('trunk', 'temporal', 'zygomatic', 'buccal', 'marginal', 'cervical')}

            def classify(pts):
                s, e = F.to_atlas(pts[0]), F.to_atlas(pts[-1])
                if abs(s.x) < 1.5:
                    return 'trunk'
                if e.y > 5:
                    return 'temporal'
                if e.y < -1.5:
                    return 'cervical' if e.z < -1 else 'marginal'
                if e.y > 3.0 and e.z > 2:
                    return 'zygomatic'
                if e.z > 2.5:
                    return 'buccal'
                return 'trunk'

            cervical_starts = []
            for sp in splines:
                if sp is trunk:
                    continue
                c = classify(sp)
                groups[c].append(sp)
                if c == 'cervical':
                    cervical_starts.append(sp[0])
            # trunk spline runs on into the marginal mandibular branch: split where the cervical branch leaves
            k = nearest_index(trunk, cervical_starts[0]) if cervical_starts else len(trunk) - 1
            groups['trunk'].append(trunk[:k + 1])
            if k < len(trunk) - 1:
                groups['marginal'].append(trunk[k:])
            drop.add(fn.name)
            names = {
                'trunk': ('Facial nerve (VII)', ['Facial nerve (VII)', 'Facial nerve']),
                'temporal': ('Temporal branches of facial nerve', ['Temporal branches', 'Temporal branches of facial nerve']),
                'zygomatic': ('Zygomatic branches of facial nerve', ['Zygomatic branches', 'Zygomatic branches of facial nerve']),
                'buccal': ('Buccal branches of facial nerve', ['Buccal branches', 'Buccal branches of facial nerve']),
                'marginal': ('Marginal mandibular branch of facial nerve', ['Marginal mandibular branch', 'Marginal mandibular branch of facial nerve']),
                'cervical': ('Cervical branch of facial nerve', ['Cervical branch', 'Cervical branch of facial nerve']),
            }
            for key, pls in groups.items():
                if pls:
                    base, defs = names[key]
                    new.append((make_curve(base + ' obj' + sfx, pls, coll=coll), 'nerves', base, defs, None))

    # ---------- mandible & maxilla landmarks (left side) ----------
    mand = O['Mandible']
    mb, mv = mesh_bvh(mand, F)
    ram = [v for v in mv if v.x > 2.5 and v.y > 0.0]
    if ram:
        zmid = (min(v.z for v in ram) + max(v.z for v in ram)) / 2
        cor = max((v for v in ram if v.z > zmid), key=lambda v: v.y)
        con = max((v for v in ram if v.z <= zmid), key=lambda v: v.y)
        landmarks.append(('Coronoid process (left)', cor, ['Coronoid process of mandible', 'Coronoid process']))
        landmarks.append(('Condylar process — head of mandible (left)', con, ['Head of mandible', 'Condylar process of mandible', 'Condylar process']))
        # mandibular notch: lowest of the upper edge between coronoid and condyle
        lo, hi = sorted((cor.z, con.z))
        bins = {}
        for v in ram:
            if lo < v.z < hi:
                b = round(v.z * 4)
                if b not in bins or v.y > bins[b].y:
                    bins[b] = v
        inner = [bins[b] for b in sorted(bins)][1:-1]
        if inner:
            landmarks.append(('Mandibular notch (left)', min(inner, key=lambda v: v.y), ['Mandibular notch']))
    left = [v for v in mv if v.x > 2]
    if left:
        landmarks.append(('Angle of mandible — gonion (left)', min(left, key=lambda v: v.y + v.z), ['Angle of mandible', 'Gonion']))
    m7 = O.get('Lower second molar tooth.l')
    if m7:
        c = sum((F.to_atlas(m7.matrix_world @ v.co) for v in m7.data.vertices), Vector()) / len(m7.data.vertices)
        hit = mb.ray_cast(Vector((c.x + 0.1, 8, c.z - 0.95)), Vector((0, -1, 0)))
        if hit[0] is not None:
            landmarks.append(('Retromolar triangle (left)', hit[0], ['Retromolar triangle', 'Retromolar trigone']))
    # lingula: just above the mandibular foramen on the inner ramus
    for name, pos, defs in list(landmarks):
        if name == 'Mandibular foramen (left)':
            near = mb.find_nearest(pos + Vector((-0.05, 0.4, 0.1)))
            if near[0] is not None:
                landmarks.append(('Lingula of mandible (left)', near[0], ['Lingula of mandible', 'Lingula']))

    mxl = O.get('Maxilla.l')
    um7, uci = O.get('Upper second molar tooth.l'), O.get('Upper medial incisor.l')
    if mxl and um7:
        xb, xv = mesh_bvh(mxl, F)
        c2 = sum((F.to_atlas(um7.matrix_world @ v.co) for v in um7.data.vertices), Vector()) / len(um7.data.vertices)
        cand = [v for v in xv if v.x > 1.5 and abs(v.y - (c2.y + 0.7)) < 0.6]
        if cand:
            landmarks.append(('Maxillary tuberosity (left)', min(cand, key=lambda v: v.z), ['Maxillary tuberosity', 'Tuberosity of maxilla']))
        if uci:
            top = apex(uci, F).y
            cand = [v for v in xv if abs(v.x) < 0.6 and v.y > top + 0.5]
            if cand:
                ans = max(cand, key=lambda v: v.z)
                landmarks.append(('Anterior nasal spine', Vector((0, ans.y, ans.z)), ['Anterior nasal spine']))  # midline

    # snap foramina to the nearest bone surface
    bones = [o for o in (O.get('Mandible'), O.get('Maxilla.l'), O.get('Maxilla.r'), O.get('Palatine bone.l'), O.get('Palatine bone.r')) if o]
    verts, polys = [], []
    for o in bones:
        off = len(verts)
        verts += [F.to_atlas(o.matrix_world @ v.co) for v in o.data.vertices]
        polys += [[i + off for i in p.vertices] for p in o.data.polygons]
    bb = BVHTree.FromPolygons(verts, polys)
    snapped = []
    for name, pos, defs in landmarks:
        n = bb.find_nearest(pos)
        snapped.append((name, n[0] if n[0] is not None and n[3] < 0.8 else pos, defs))
    return new, drop, snapped
