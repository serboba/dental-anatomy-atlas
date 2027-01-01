"""Dental instruments for the procedure animations, modelled from scratch (our own work, MIT) with Blender's Python.

  python3 -m venv v && v/bin/pip install bpy numpy && v/bin/python pipeline/build_instruments.py -- public/models/instruments.glb
  (or: blender -b --factory-startup -P pipeline/build_instruments.py -- public/models/instruments.glb)
  add --preview DIR for a rendered contact sheet (Cycles)

Units: cm. Every instrument has its working tip at the origin and its handle along +Y (the app's axes, exported
unrotated). Angled ones (handpiece, forceps, curing light) leave the mouth along +Z. Working ends are life-size;
handles are a little shorter and slimmer than life, so they do not hide the field.
Node names = <instrument>.<part>; material names (steel, satin, glass, rubber, plastic, gold, hub, blue, thread) are given
their look by the app (src/atlas/instruments.ts).
"""
import math
import sys

import bpy
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = argv[0]
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None

bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
LOOK = {  # (base colour, metallic, roughness, transmission) — preview only
    'steel': ((0.72, 0.74, 0.77), 1, 0.16, 0), 'satin': ((0.62, 0.64, 0.67), 1, 0.38, 0), 'glass': ((0.9, 0.96, 1), 0, 0.03, 0.95),
    'rubber': ((0.55, 0.12, 0.1), 0, 0.6, 0), 'plastic': ((0.9, 0.92, 0.94), 0, 0.35, 0), 'gold': ((0.9, 0.66, 0.28), 1, 0.3, 0),
    'hub': ((0.95, 0.72, 0.1), 0, 0.4, 0), 'blue': ((0.15, 0.35, 1), 0, 0.2, 0), 'thread': ((0.05, 0.08, 0.2), 0, 0.6, 0),
}


def mat(name):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF')
        c, met, ro, tr = LOOK[name]
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Metallic'].default_value = met
        b.inputs['Roughness'].default_value = ro
        b.inputs['Transmission Weight'].default_value = tr
        MATS[name] = m
    return MATS[name]


def obj(name, verts, faces, material, sharp=35):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(mat(material))
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(sharp))
    o.select_set(False)
    return o


def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    o.select_set(False)
    return o


def smoothkeys(keys, m):
    """Monotone cubic (PCHIP) through rows of numbers, resampled to m rows, evenly along the row index of arc length."""
    k = np.array(keys, float)
    d = np.linalg.norm(np.diff(k[:, :3], axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(np.maximum(d, 1e-4))])
    x = np.unique(np.concatenate([np.linspace(0, s[-1], m), s]))
    out = np.empty((len(x), k.shape[1]))
    h = np.diff(s)
    for c in range(k.shape[1]):
        y = k[:, c]
        dl = np.diff(y) / h
        g = np.zeros(len(y))
        for i in range(1, len(y) - 1):
            if dl[i - 1] * dl[i] > 0:
                w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                g[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i])
        g[0], g[-1] = dl[0], dl[-1]
        i = np.clip(np.searchsorted(s, x, side='right') - 1, 0, len(h) - 1)
        t = (x - s[i]) / h[i]
        out[:, c] = (2 * t**3 - 3 * t**2 + 1) * y[i] + (t**3 - 2 * t**2 + t) * h[i] * g[i] + (-2 * t**3 + 3 * t**2) * y[i + 1] + (t**3 - t**2) * h[i] * g[i + 1]
    return out


def loft(name, keys, material, m=40, n=28, side=(1, 0, 0), flutes=None, sharp=35, capped=True):
    """Solid along a path. key = (x, y, z, half-width along `side`, half-depth across, squareness 2 = ellipse … 8 = box,
    dish = hollow of the front face as a share of the half-depth)."""
    k = smoothkeys([tuple(q) + (2, 0)[len(q) - 5:] if len(q) < 7 else q for q in keys], m)
    p = k[:, :3]
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    verts, faces = [], []
    th = np.linspace(0, 2 * math.pi, n, endpoint=False)
    for i in range(len(k)):
        s = np.array(side, float)
        s -= t[i] * s.dot(t[i])
        s /= np.linalg.norm(s)
        u = np.cross(t[i], s)
        a, b, e, dish = k[i, 3:7]
        for q in th:
            c, sn = math.cos(q), math.sin(q)
            cx = math.copysign(abs(c) ** (2 / e), c)
            cy = math.copysign(abs(sn) ** (2 / e), sn)
            r = 1.0
            if flutes and flutes[1] <= i / (len(k) - 1) <= flutes[2]:
                f = (i / (len(k) - 1) - flutes[1]) / (flutes[2] - flutes[1])
                r = 1 - flutes[3] * (0.5 + 0.5 * math.cos(flutes[0] * q)) * math.sin(math.pi * f) ** 0.4
            yy = cy * b * r
            if dish and cy > 0:
                yy -= dish * b * (1 - (cx) ** 2) * 1.9 * min(1, cy * 1.4)
            verts.append(p[i] + s * cx * a * r + u * yy)
    M = len(k)
    for i in range(M - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    if capped:
        faces.append(tuple(range(n))[::-1])
        faces.append(tuple((M - 1) * n + j for j in range(n)))
    return obj(name, verts, faces, material, sharp)


def lathe(name, prof, material, n=32, sharp=35, at=(0, 0, 0), axis='y'):
    """Solid of revolution about +Y: prof = [(radius, y), …]."""
    verts, faces = [], []
    for r, y in prof:
        for j in range(n):
            q = 2 * math.pi * j / n
            v = (r * math.cos(q), y, r * math.sin(q))
            if axis == 'z':
                v = (v[0], -v[2], v[1])
            if axis == 'x':
                v = (v[1], v[0], v[2])
            verts.append((v[0] + at[0], v[1] + at[1], v[2] + at[2]))
    for i in range(len(prof) - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.append(tuple(range(n))[::-1])
    faces.append(tuple((len(prof) - 1) * n + j for j in range(n)))
    return obj(name, verts, faces, material, sharp)


def torus(name, R, r, material, at=(0, 0, 0), plane='xy', n=40, k=14, arc=1.0, start=0.0, squash=1.0):
    verts, faces = [], []
    N = n if arc >= 1 else n + 1
    for i in range(N):
        a = 2 * math.pi * (start + arc * i / n)
        for j in range(k):
            b = 2 * math.pi * j / k
            rr = R + r * math.cos(b)
            x, y, z = rr * math.cos(a), rr * math.sin(a) * squash, r * math.sin(b)
            v = {'xy': (x, y, z), 'yz': (z, x, y), 'xz': (x, z, y)}[plane]
            verts.append(tuple(v[c] + at[c] for c in range(3)))
    for i in range(n if arc >= 1 else N - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            c, d = ((i + 1) % N) * k + j, ((i + 1) % N) * k + (j + 1) % k
            faces.append((a, b, d, c))
    if arc < 1:
        faces.append(tuple(range(k))[::-1])
        faces.append(tuple((N - 1) * k + j for j in range(k)))
    return obj(name, verts, faces, material)


def tube(name, pts, r, material, m=60, n=14):
    r = r if hasattr(r, '__len__') else [r] * len(pts)
    return loft(name, [(*p, q, q) for p, q in zip(pts, r)], material, m, n, side=(0.31, 0.17, 0.93))


def cut(o, cutter):
    md = o.modifiers.new('b', 'BOOLEAN')
    md.operation = 'DIFFERENCE'
    md.solver = 'EXACT'
    md.object = cutter
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='b')
    bpy.data.objects.remove(cutter)
    o.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
    o.select_set(False)
    return o


def box(x0, x1, y0, y1, z0, z1):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    return obj('box', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], 'steel')


def grooves(r, y0, y1, count, depth=0.018):
    """Lathe profile of a grip with rounded grooves."""
    out, step = [], (y1 - y0) / count
    for i in range(count):
        y = y0 + i * step
        out += [(r, y), (r, y + step * 0.45), (r - depth, y + step * 0.6), (r - depth, y + step * 0.85)]
    return out + [(r, y1)]


# ---------------------------------------------------------------- syringe (origin = needle hub, thumb ring at +Y)
def syringe():
    join('syringe.hub', [lathe('h', [(0.03, -0.12), (0.075, -0.05), (0.1, 0.0), (0.12, 0.28), (0.17, 0.3), (0.17, 0.5)], 'hub', 20)])
    barrel = lathe('b', [(0.13, 0.42), (0.2, 0.48), (0.24, 0.62), (0.24, 0.78), (0.36, 0.95), (0.4, 1.05), (0.4, 5.5), (0.43, 5.56), (0.43, 5.95), (0.3, 6.05)], 'steel', 40)
    barrel = cut(barrel, lathe('c', [(0.335, 1.0), (0.335, 5.75)], 'steel', 40))
    barrel = cut(barrel, box(-0.29, 0.29, 1.35, 5.2, -1, 1))  # windows front and back: the cartridge shows
    wings = loft('w', [(-1.15, 5.82, 0, 0.16, 0.13, 3), (-0.95, 5.74, 0, 0.17, 0.12, 3), (-0.4, 5.72, 0, 0.17, 0.13, 3), (0.4, 5.72, 0, 0.17, 0.13, 3), (0.95, 5.74, 0, 0.17, 0.12, 3), (1.15, 5.82, 0, 0.16, 0.13, 3)], 'steel', 30, 18, side=(0, 1, 0))
    wings = cut(wings, lathe('c', [(0.34, 5), (0.34, 7)], 'steel', 32))
    join('syringe.body', [barrel, wings])
    lathe('syringe.glass', [(0.12, 0.98), (0.2, 1.02), (0.21, 1.2), (0.31, 1.35), (0.315, 5.45), (0.3, 5.47)], 'glass', 28)
    lathe('syringe.cap', [(0.215, 0.99), (0.225, 1.0), (0.225, 1.22), (0.21, 1.23)], 'satin', 24)
    # the plunger with its stopper: slides (app: 0 → −2.6 as the anaesthetic is given)
    rod = lathe('r', [(0.075, 5.0), (0.075, 8.2), (0.14, 8.24), (0.14, 8.4), (0.08, 8.44)], 'steel', 16)
    ring = torus('t', 0.72, 0.11, 'steel', at=(0, 9.18, 0), n=44)
    stop = lathe('s', [(0.29, 4.75), (0.3, 4.78), (0.27, 4.84), (0.3, 4.9), (0.27, 4.96), (0.3, 5.02), (0.29, 5.05)], 'rubber', 24)
    join('syringe.plunger', [rod, ring, stop])


# ---------------------------------------------------------------- scalpel, No. 15 blade (cutting edge faces +Z)
def scalpel():
    # blade outline: back (spine) and edge as functions of height
    ys = np.concatenate([np.linspace(0, 0.12, 8), np.linspace(0.16, 1.15, 16)])
    v, f = [], []
    for y in ys:
        u = y / 1.15
        spine = -0.02 - 0.15 * min(1, y / 0.42) ** 0.8
        edge = 0.16 * min(1, max(0, y / 0.3)) ** 0.5 if y < 0.62 else 0.16 - 0.07 * min(1, (y - 0.62) / 0.12)
        th = 0.02 * min(1, 0.25 + u * 4)
        bev = edge - 0.07 * min(1, y / 0.2) if y < 0.62 else edge - 0.01
        for x, z in ((-th, spine), (-th, bev), (0 if y < 0.62 else -th * 0.9, edge), (0 if y < 0.62 else th * 0.9, edge), (th, bev), (th, spine)):
            v.append((x, y, z))
    for i in range(len(ys) - 1):
        for j in range(6):
            a, b = i * 6 + j, i * 6 + (j + 1) % 6
            f.append((a, b, b + 6, a + 6))
    f += [tuple(range(6))[::-1], tuple((len(ys) - 1) * 6 + j for j in range(6))]
    blade = obj('scalpel.blade', v, f, 'steel', 20)
    h = [(0, 0.85, -0.03, 0.05, 0.1, 4), (0, 1.3, -0.03, 0.06, 0.12, 4), (0, 1.5, -0.02, 0.1, 0.2, 5), (0, 1.9, 0, 0.12, 0.28, 5), (0, 6.6, 0, 0.12, 0.3, 5), (0, 7.4, 0, 0.12, 0.26, 5), (0, 7.55, 0, 0.09, 0.18, 4)]
    handle = loft('h', h, 'satin', 34, 24)
    grips = [box(-0.135, 0.135, 2.1 + i * 0.16, 2.17 + i * 0.16, -0.25, 0.25) for i in range(9)]
    for g in grips:
        g.data.materials.clear()
        g.data.materials.append(mat('satin'))
    join('scalpel.handle', [handle, *grips])
    return blade


# ---------------------------------------------------------------- straight elevator (gouge blade; hollow side faces +Z)
def elevator():
    blade = loft('b', [(0, 0, 0, 0.1, 0.018, 2.4, 0.4), (0, 0.06, 0, 0.145, 0.03, 2.4, 0.7), (0, 0.5, 0, 0.16, 0.05, 2.2, 0.8), (0, 1.0, 0, 0.15, 0.08, 2.2, 0.5), (0, 1.35, 0, 0.12, 0.12, 2, 0), (0, 2.6, 0, 0.125, 0.125), (0, 2.9, 0, 0.17, 0.17)], 'steel', 46, 28)
    collar = lathe('c', [(0.17, 2.85), (0.24, 2.9), (0.24, 3.02), (0.19, 3.08)], 'steel', 28)
    handle = loft('h', [(0, 3.02, 0, 0.18, 0.18), (0, 3.3, 0, 0.27, 0.27), (0, 4.4, 0, 0.36, 0.36), (0, 5.7, 0, 0.44, 0.44), (0, 6.3, 0, 0.4, 0.4), (0, 6.6, 0, 0.24, 0.24), (0, 6.66, 0, 0.06, 0.06)], 'satin', 44, 64, flutes=(8, 0.08, 0.86, 0.13), sharp=60)
    join('elevator.body', [blade, collar, handle])


# ---------------------------------------------------------------- lower premolar forceps: beaks down the tooth, handles out (+Z)
def forceps():
    # half `s`: its beak on side s, crossing at the joint, its handle on the other side; hinge axis = Y at z = HZ
    for s, nm in ((1, 'forceps.a'), (-1, 'forceps.b')):
        k = [
            (s * 0.3, 0.0, 0, 0.14, 0.03, 3, 0.0), (s * 0.34, 0.25, 0.0, 0.2, 0.05, 3, 0.3), (s * 0.48, 0.8, 0.02, 0.24, 0.09, 3, 0.35), (s * 0.5, 1.35, 0.12, 0.25, 0.13, 3, 0.1),
            (s * 0.36, 1.85, 0.5, 0.26, 0.15, 3, 0), (s * 0.1, 2.12, 1.0, 0.27, 0.14, 4, 0), (-s * 0.12, 2.2, 1.55, 0.25, 0.14, 4, 0),
            (-s * 0.34, 2.22, 2.3, 0.2, 0.14, 3, 0), (-s * 0.62, 2.2, 3.6, 0.22, 0.15, 3, 0), (-s * 0.72, 2.12, 5.2, 0.23, 0.15, 3, 0), (-s * 0.6, 2.0, 6.8, 0.23, 0.14, 3, 0), (-s * 0.55, 1.9, 7.6, 0.2, 0.12, 3, 0), (-s * 0.56, 1.88, 7.75, 0.1, 0.05, 2.4, 0),
        ]
        # width axis: along the arch (Z) in the beaks, upright (Y) in the handles → one loft with a turning side vector
        half = loft_turn(nm, k, 'steel', s)
        ridges = []
        for i in range(12):
            z = 3.6 + i * 0.24
            f = np.interp(z, [2.3, 3.6, 5.2, 6.8], [0.34, 0.62, 0.72, 0.6])
            y = np.interp(z, [2.3, 3.6, 5.2, 6.8], [2.22, 2.2, 2.12, 2.0])
            r = loft('r', [(-s * (f + 0.135), y - 0.17, z, 0.045, 0.05), (-s * (f + 0.15), y, z, 0.045, 0.06), (-s * (f + 0.135), y + 0.17, z, 0.045, 0.05)], 'satin', 6, 10, side=(0, 0, 1))
            ridges.append(r)
        join(nm, [half, *ridges])
    j = lathe('j', [(0.3, 1.86), (0.34, 1.9), (0.34, 2.42), (0.3, 2.46)], 'steel', 32, at=(0, 0, 1.28))
    pin = lathe('p', [(0.12, 2.45), (0.12, 2.5), (0.09, 2.52)], 'satin', 20, at=(0, 0, 1.28))
    join('forceps.joint', [j, pin])


def loft_turn(name, keys, material, s, m=70, n=24):
    k = smoothkeys(keys, m)
    p = k[:, :3]
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    v, f = [], []
    th = np.linspace(0, 2 * math.pi, n, endpoint=False)
    for i in range(len(k)):
        thick = np.array((s * 1.0, 0, 0))  # thickness always across (X): beaks and handles are flat side to side
        thick -= t[i] * thick.dot(t[i])
        thick /= np.linalg.norm(thick)
        wide = np.cross(t[i], thick)
        a, b, e, dish = k[i, 3:7]
        for q in th:
            c, sn = math.cos(q), math.sin(q)
            cx = math.copysign(abs(c) ** (2 / e), c)
            cy = math.copysign(abs(sn) ** (2 / e), sn)
            yy = cy * b
            if dish and cy < 0:  # hollow inner face: follows the crown
                yy += dish * b * (1 - cx * cx) * 1.6 * min(1, -cy * 1.4)
            v.append(p[i] + wide * cx * a + thick * yy)
    for i in range(len(k) - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n
            f.append((a, b, b + n, a + n))
    f += [tuple(range(n))[::-1], tuple((len(k) - 1) * n + j for j in range(n))]
    return obj(name, v, f, material, 40)


# ---------------------------------------------------------------- burs + handpieces
def bur(name, kind):
    y = 0
    parts = []
    if kind == 'round':
        r = 0.09
        prof = [(r * math.sin(math.pi * i / 14), r - r * math.cos(math.pi * i / 14)) for i in range(1, 13)]
        parts.append(loft('b', [(0, yy, 0, rr, rr) for rr, yy in prof], 'gold', 16, 48, flutes=(8, 0.0, 1.0, 0.16), sharp=50))
        y = 0.16
        parts.append(lathe('n', [(0.045, y - 0.02), (0.05, 0.4), (0.08, 0.6), (0.08, 1.5)], 'steel', 16))
    else:  # fissure: a long fluted cylinder
        parts.append(loft('b', [(0, 0, 0, 0.03, 0.03), (0, 0.02, 0, 0.055, 0.055), (0, 0.45, 0, 0.06, 0.06), (0, 0.5, 0, 0.05, 0.05)], 'gold', 24, 48, flutes=(6, 0.02, 0.98, 0.25), sharp=50))
        parts.append(lathe('n', [(0.05, 0.48), (0.055, 0.6), (0.08, 0.75), (0.08, 1.5)], 'steel', 16))
    return join(name, parts)


def handpieces():
    bur('bur.round', 'round')
    bur('bur.fissure', 'fissure')
    # high-speed (contra-angle): head over the bur, body leaving along +Z
    head = lathe('h', [(0.12, 0.98), (0.3, 1.0), (0.42, 1.06), (0.44, 1.12), (0.44, 1.62), (0.46, 1.66), (0.46, 1.72), (0.42, 1.76), (0.42, 1.9), (0.37, 1.97), (0.2, 2.0)], 'steel', 44)
    button = lathe('b', [(0.3, 1.96), (0.29, 2.02), (0.2, 2.05), (0.05, 2.06)], 'satin', 32)
    neck = loft('n', [(0, 1.38, 0.2, 0.3, 0.26), (0, 1.42, 0.6, 0.29, 0.25), (0, 1.62, 1.5, 0.3, 0.28), (0, 1.86, 2.4, 0.36, 0.35), (0, 1.94, 3.1, 0.42, 0.42), (0, 1.86, 3.9, 0.45, 0.45)], 'steel', 36, 32)
    grip = loft('g', [(0, 1.88, 3.8, 0.47, 0.47), (0, 1.74, 4.6, 0.5, 0.5), (0, 1.4, 6.0, 0.49, 0.49), (0, 1.12, 7.0, 0.44, 0.44)], 'satin', 30, 48, flutes=(16, 0.08, 0.92, 0.05), sharp=60)
    d = np.array((0, -0.28, 1.0)); d /= np.linalg.norm(d)
    end = np.array((0, 1.12, 7.0))
    ring = loft('r', [(*end, 0.47, 0.47), (*(end + d * 0.28), 0.47, 0.47)], 'steel', 4, 32)
    hose = tube('hs', [tuple(end + d * 0.25), tuple(end + d * 1.0), tuple(end + d * 1.9 + np.array((0, -0.25, 0)))], 0.3, 'plastic', 16, 20)
    join('highspeed.body', [head, button, neck, grip, ring, hose])
    # straight surgical handpiece: along the bur
    nose = lathe('n', [(0.1, 1.25), (0.17, 1.3), (0.2, 1.7), (0.24, 2.3), (0.34, 2.7), (0.36, 2.78), (0.36, 2.9), (0.34, 2.95)], 'steel', 36)
    g = lathe('g', [(0.34, 2.93)] + grooves(0.4, 3.05, 5.2, 12), 'satin', 40, sharp=60)
    b = lathe('b', [(0.4, 5.18), (0.44, 5.25), (0.46, 5.6), (0.46, 7.0), (0.42, 7.1), (0.3, 7.15)], 'steel', 36)
    wire = tube('w', [(0.42, 2.75, 0), (0.33, 2.2, 0), (0.2, 1.1, 0), (0.12, 0.75, 0)], 0.028, 'satin', 20, 10)  # saline line to the bur
    cable = tube('c', [(0, 7.1, 0), (0, 7.8, 0), (0.1, 8.6, 0.1)], 0.22, 'plastic', 14, 18)
    join('straight.body', [nose, g, b, wire, cable])


# ---------------------------------------------------------------- periosteal elevator (Molt No. 9): broad rounded blade
def molt():
    blade = loft('b', [(0, 0.0, 0.0, 0.05, 0.008, 2.2, 0), (0, 0.05, 0.0, 0.17, 0.014, 2.2, 0.3), (0, 0.18, 0.0, 0.26, 0.022, 2.2, 0.5), (0, 0.42, 0.02, 0.29, 0.03, 2.2, 0.5), (0, 0.75, 0.05, 0.22, 0.05, 2.2, 0.3), (0, 1.1, 0.1, 0.12, 0.09, 2, 0), (0, 1.7, 0.1, 0.11, 0.11), (0, 2.1, 0.06, 0.13, 0.13), (0, 2.3, 0.03, 0.2, 0.2)], 'steel', 50, 28)
    handle = lathe('h', [(0.2, 2.25), (0.25, 2.32)] + grooves(0.27, 2.5, 5.7, 16) + [(0.25, 5.85), (0.2, 5.92)], 'satin', 36, sharp=60)
    back = loft('k', [(0, 5.88, 0, 0.18, 0.18), (0, 6.1, 0, 0.12, 0.12), (0, 6.8, -0.05, 0.1, 0.09), (0, 7.3, -0.12, 0.12, 0.05), (0, 7.75, -0.2, 0.03, 0.02)], 'steel', 24, 20)
    join('molt.body', [blade, handle, back])


# ---------------------------------------------------------------- Lucas curette: small spoon on a bent neck
def curette():
    spoon = loft('s', [(0, -0.09, 0, 0.03, 0.012, 2, 0), (0, -0.06, 0, 0.09, 0.03, 2, 0.8), (0, 0.04, 0, 0.13, 0.05, 2, 1.0), (0, 0.16, 0, 0.1, 0.05, 2, 0.6), (0, 0.27, -0.02, 0.05, 0.045, 2, 0), (0, 0.7, -0.14, 0.05, 0.05), (0, 1.3, -0.1, 0.065, 0.065), (0, 2.1, 0, 0.09, 0.09), (0, 2.4, 0, 0.17, 0.17)], 'steel', 56, 24)
    handle = lathe('h', [(0.17, 2.36), (0.22, 2.45)] + grooves(0.24, 2.6, 5.4, 18, 0.02) + [(0.22, 5.55), (0.12, 5.7), (0.03, 5.74)], 'satin', 32, sharp=60)
    join('curette.body', [spoon, handle])


# ---------------------------------------------------------------- surgical suction (Frazier): bent tube, thumb plate, hose
def suction():
    t = tube('t', [(0, 0, 0), (0, 1.4, 0), (0, 2.6, 0.05), (0, 3.3, 0.4), (0, 4.1, 1.1), (0, 4.6, 1.55)], [0.085, 0.09, 0.1, 0.12, 0.14, 0.15], 'steel', 60, 24)
    t = cut(t, lathe('c', [(0.055, -0.2), (0.055, 0.9)], 'satin', 16))
    d = np.array((0, 0.5, 0.45)); d /= np.linalg.norm(d)
    e = np.array((0, 4.6, 1.55))
    plate = loft('p', [(*(np.array((0, 3.75, 0.86)) + np.array((0, 0.12, -0.13))), 0.12, 0.03, 3), (*(np.array((0, 4.05, 1.13)) + np.array((0, 0.12, -0.13))), 0.24, 0.035, 2.4), (*(np.array((0, 4.4, 1.44)) + np.array((0, 0.12, -0.13))), 0.12, 0.03, 3)], 'satin', 14, 22)
    con = loft('n', [(*(e - d * 0.1), 0.2, 0.2), (*(e + d * 0.2), 0.24, 0.24), (*(e + d * 0.5), 0.2, 0.2)], 'steel', 10, 24)
    hose = tube('h', [tuple(e + d * 0.35), tuple(e + d * 1.6), tuple(e + d * 3.0 + np.array((0, -0.5, 0.3)))], 0.27, 'glass', 24, 20)
    join('suction.body', [t, plate, con])
    hose.name = 'suction.hose'


# ---------------------------------------------------------------- broad retractor (Minnesota-like): blade in XY at the origin, facing +Z,
# its handle leaving from the +X end, out (+Z) and along (+X)
def retractor():
    d = np.array((0.62, -0.12, 0.78))
    k = [(-0.62, 0, 0.02, 0.2, 0.02, 4), (-0.5, 0, 0.0, 0.3, 0.025, 5), (0.35, 0, 0.0, 0.32, 0.028, 5), (0.62, -0.01, 0.06, 0.29, 0.03, 5), (0.85, -0.04, 0.3, 0.26, 0.032, 5)]
    p = np.array((0.85, -0.04, 0.3))
    k += [(*(p + d * 0.8), 0.25, 0.032, 5), (*(p + d * 2.4), 0.28, 0.032, 5), (*(p + d * 4.2), 0.34, 0.032, 5), (*(p + d * 4.7 + np.array((0.1, -0.25, -0.05))), 0.32, 0.032, 5), (*(p + d * 4.9 + np.array((0.15, -0.6, -0.12))), 0.26, 0.028, 4)]
    loft('retractor.body', k, 'steel', 60, 28, side=(0, 1, 0), sharp=50)


# ---------------------------------------------------------------- needle holder closed on a curved needle (tip at the needle's middle)
def needleholder():
    parts = []
    for s in (1, -1):
        parts.append(loft('j', [(s * 0.035, 0.02, 0, 0.035, 0.05, 3), (s * 0.045, 0.3, 0, 0.045, 0.08, 3), (s * 0.07, 1.0, 0, 0.07, 0.12, 3), (s * 0.05, 1.5, 0, 0.12, 0.16, 4), (-s * 0.06, 2.0, 0, 0.11, 0.14, 4), (-s * 0.16, 2.8, 0, 0.09, 0.1), (-s * 0.32, 4.6, 0, 0.09, 0.1), (-s * 0.5, 5.9, 0, 0.09, 0.09)], 'steel', 44, 20))
        parts.append(torus('r', 0.44, 0.09, 'steel', at=(-s * 0.72, 6.3, 0), n=32, k=12, squash=1.15))
        parts.append(loft('g', [(s * 0.012, 0.03, 0, 0.012, 0.055, 3), (s * 0.012, 0.6, 0, 0.012, 0.09, 3)], 'gold', 8, 14))
    parts.append(lathe('p', [(0.1, -0.18), (0.1, 0.18)], 'satin', 18, at=(0, 1.72, 0), axis='z'))
    parts.append(loft('ra', [(-0.4, 5.35, 0, 0.05, 0.07, 4), (0.4, 5.35, 0, 0.05, 0.07, 4)], 'satin', 6, 12, side=(0, 1, 0)))
    join('needleholder.body', parts)
    # 3/8-circle needle: lies in the YZ plane, held at the origin, its point leading towards −Y
    torus('needleholder.needle', 0.3, 0.016, 'steel', at=(0, 0, 0.3), plane='yz', n=26, k=8, arc=0.42, start=0.55)


# ---------------------------------------------------------------- curved artery clamp (haemostat): closed; each half turns about Z at y = 2.1
def hemostat():
    for s, nm in ((1, 'hemostat.a'), (-1, 'hemostat.b')):
        parts = [loft('j', [(s * 0.022, 0.0, 0.0, 0.02, 0.03, 2.4), (s * 0.035, 0.12, -0.01, 0.035, 0.05, 3), (s * 0.05, 0.7, -0.13, 0.05, 0.075, 3), (s * 0.065, 1.4, -0.16, 0.065, 0.1, 3), (s * 0.05, 1.85, -0.1, 0.1, 0.12, 4),
                            (-s * 0.04, 2.3, 0, 0.1, 0.11, 4), (-s * 0.14, 3.0, 0, 0.08, 0.085), (-s * 0.3, 4.8, 0, 0.075, 0.08), (-s * 0.46, 6.1, 0, 0.075, 0.08)], 'steel', 60, 20)]
        for i in range(14):
            y = 0.1 + i * 0.075
            x = float(np.interp(y, [0, 0.12, 0.7, 1.4], [0.0, 0.004, 0.006, 0.008])); z = float(np.interp(y, [0, 0.12, 0.7, 1.4], [0, -0.01, -0.13, -0.16]))
            parts.append(loft('g', [(s * x, y - 0.014, z, 0.008, 0.045, 4), (s * x, y + 0.014, z, 0.008, 0.045, 4)], 'satin', 4, 8))
        parts.append(torus('r', 0.42, 0.08, 'steel', at=(-s * 0.68, 6.5, 0), n=32, k=12, squash=1.15))
        join(nm, parts)
    pin = lathe('p', [(0.09, -0.15), (0.09, 0.15)], 'satin', 18, at=(0, 2.1, 0), axis='z')
    join('hemostat.joint', [pin])

# ---------------------------------------------------------------- curing light: lens at the origin (looking along −Y), body out along +Z
def curelight():
    lens = lathe('l', [(0.05, 0.0), (0.24, 0.005), (0.25, 0.05)], 'blue', 28)
    lens.name = 'curelight.lens'
    head = lathe('h', [(0.25, 0.02), (0.31, 0.03), (0.34, 0.12), (0.34, 0.42), (0.28, 0.56), (0.1, 0.6)], 'satin', 36)
    neck = loft('n', [(0, 0.3, 0.1, 0.24, 0.2), (0, 0.38, 0.8, 0.22, 0.2), (0, 0.62, 2.0, 0.24, 0.23), (0, 0.78, 3.0, 0.34, 0.34), (0, 0.8, 3.5, 0.42, 0.42)], 'satin', 34, 28)
    body = loft('b', [(0, 0.8, 3.4, 0.43, 0.43), (0, 0.76, 4.2, 0.48, 0.48, 2.4), (0, 0.5, 6.4, 0.46, 0.46, 2.4), (0, 0.36, 7.4, 0.38, 0.38, 2.2), (0, 0.34, 7.55, 0.2, 0.2)], 'plastic', 34, 32)
    btn = loft('t', [(0, 1.2, 4.6, 0.12, 0.05), (0, 1.2, 4.8, 0.2, 0.08), (0, 1.17, 5.1, 0.2, 0.08), (0, 1.13, 5.3, 0.12, 0.05)], 'blue', 12, 20)
    join('curelight.body', [head, neck, body, btn])


# ---------------------------------------------------------------- endodontic file handle (K-file) + silicone stop; origin = base of the handle
def kfile():
    prof = [(0.03, 0), (0.07, 0.01), (0.1, 0.05)]
    for i in range(6):
        y = 0.08 + i * 0.09
        prof += [(0.115, y), (0.115, y + 0.045), (0.092, y + 0.06), (0.092, y + 0.08)]
    prof += [(0.115, 0.63), (0.115, 0.7), (0.09, 0.74), (0.03, 0.75)]
    lathe('kfile.handle', prof, 'plastic', 28, sharp=60)
    lathe('kfile.stop', [(0.02, 0), (0.075, 0.002), (0.08, 0.02), (0.08, 0.045), (0.075, 0.06), (0.02, 0.062)], 'rubber', 24)


# ---------------------------------------------------------------- an interrupted suture: arch over the cut (X across it, Y out of the
# tissue), knot to one side, two short ends
def suture():
    arch = tube('a', [(0.11 * math.cos(q), 0.055 * math.sin(q) - 0.012, 0) for q in np.linspace(0, math.pi, 9)], 0.011, 'thread', 22, 9)
    knot = torus('k', 0.017, 0.011, 'thread', at=(0.055, 0.045, 0), n=14, k=8)
    knot2 = torus('k', 0.015, 0.01, 'thread', at=(0.055, 0.058, 0), plane='yz', n=14, k=8)
    e1 = tube('e', [(0.055, 0.055, 0), (0.09, 0.1, 0.03), (0.15, 0.12, 0.07)], 0.009, 'thread', 10, 7)
    e2 = tube('e', [(0.055, 0.055, 0), (0.08, 0.11, -0.02), (0.1, 0.16, -0.07)], 0.009, 'thread', 10, 7)
    join('suture.stitch', [arch, knot, knot2, e1, e2])


# ---------------------------------------------------------------- dental implant (4.8 x 10 mm), its drills, driver and healing abutment.
# Implant: apex at the origin, platform at y = 1.0. Drills: cutting tip at the origin, dark depth marks at 8, 10 and 12 mm.
def grid(name, ring, n, m, material, sharp=35):
    """A closed tube from ring(i, a) -> (radius, y), i in 0..n, a = angle; both ends capped."""
    v, f = [], []
    for i in range(n + 1):
        for k in range(m):
            a = 2 * math.pi * k / m
            r, y = ring(i / n, a)
            v.append((r * math.cos(a), y, r * math.sin(a)))
    for i in range(n):
        for k in range(m):
            k2 = (k + 1) % m
            f.append((i * m + k, (i + 1) * m + k, (i + 1) * m + k2, i * m + k2))
    f.append(tuple(range(m)))
    f.append(tuple(reversed(range(n * m, (n + 1) * m))))
    return obj(name, v, f, material, sharp)


def implant():
    P = 0.08  # thread pitch (0.8 mm)

    def ring(t, a):
        y = 0.92 * t
        core = 0.205 * (0.62 + 0.38 * min(1, (y / 0.32) ** 0.7)) if y < 0.32 else 0.205
        u = (y / P - a / (2 * math.pi)) % 1
        thread = 0.034 * max(0, 1 - abs(u - 0.5) / 0.32) * min(1, y / 0.12) * min(1, (0.92 - y) / 0.05)
        return core + thread, y
    body = grid('b', ring, 150, 40, 'satin', 28)
    collar = lathe('c', [(0.205, 0.915), (0.236, 0.94), (0.24, 0.96), (0.24, 0.99), (0.232, 1.0), (0.14, 1.0)], 'steel', 40)
    well = lathe('w', [(0.14, 1.0), (0.12, 0.97), (0.115, 0.8), (0.02, 0.78)], 'thread', 6, sharp=20)
    join('implant.body', [body, collar, well])

    for nm, r in (('a', 0.11), ('b', 0.14), ('c', 0.175), ('d', 0.21)):
        L = 1.55

        def flute(t, a, r=r):
            y = L * t
            tip = min(1, 0.08 + y / (r * 0.75))
            w = math.cos(2 * (a - y * 2.4 / (r / 0.14)))
            lobe = 1 - 0.3 * max(0, w) ** 1.6 * (1 if y < L - 0.12 else max(0, (L - y) / 0.12))
            return r * tip * lobe, y
        parts = [grid('f', flute, 70, 32, 'satin', 40)]
        for y in (0.8, 1.0, 1.2):
            parts.append(lathe('m', [(r * 0.9, y - 0.022), (r * 1.006, y - 0.02), (r * 1.006, y + 0.02), (r * 0.9, y + 0.022)], 'thread', 28))
        parts.append(lathe('s', [(r, L - 0.01), (r, L + 0.06), (0.118, L + 0.18), (0.118, 2.75), (0.1, 2.8)], 'steel', 28))
        join('drill.' + nm, parts)

    hexa = lathe('x', [(0.06, 0), (0.1, 0.01), (0.1, 0.24), (0.1, 0.26)], 'satin', 6, sharp=20)
    shaft = lathe('d', [(0.1, 0.24), (0.16, 0.3), (0.16, 0.42), (0.118, 0.5), (0.118, 2.75), (0.1, 2.8)], 'steel', 28)
    join('implantdriver.body', [hexa, shaft])

    cap = lathe('h', [(0.2, 0.0), (0.22, 0.03), (0.29, 0.2), (0.305, 0.26), (0.305, 0.34), (0.28, 0.385), (0.2, 0.405), (0.1, 0.41)], 'steel', 44)
    socket = lathe('k', [(0.1, 0.41), (0.095, 0.4), (0.09, 0.28), (0.02, 0.27)], 'thread', 6, sharp=20)
    join('healingcap.body', [cap, socket])


# ---------------------------------------------------------------- root-end surgery: ultrasonic tip and micro-plugger. Working end (3 mm) along
# +Y from the origin, then bent: the shank leaves the bone window along +Z.
def rootend():
    tip = tube('t', [(0, 0, 0), (0, 0.16, 0), (0, 0.31, 0.01), (0, 0.37, 0.07), (0, 0.38, 0.2), (0, 0.36, 0.7), (0, 0.5, 1.2), (0, 0.8, 1.6), (0, 0.95, 2.0)], [0.022, 0.03, 0.036, 0.04, 0.045, 0.055, 0.07, 0.09, 0.12], 'gold', 90, 16)
    nut = loft('n', [(0, 0.93, 1.95, 0.13, 0.13), (0, 1.0, 2.15, 0.2, 0.2), (0, 1.08, 2.4, 0.2, 0.2), (0, 1.12, 2.5, 0.16, 0.16)], 'steel', 14, 6, sharp=20)
    body = loft('b', [(0, 1.1, 2.45, 0.2, 0.2), (0, 1.2, 2.75, 0.3, 0.3), (0, 1.5, 3.8, 0.36, 0.36), (0, 2.1, 5.8, 0.36, 0.36), (0, 2.7, 7.6, 0.4, 0.4), (0, 2.78, 7.85, 0.28, 0.28)], 'plastic', 40, 28)
    ring = loft('r', [(0, 1.27, 3.0, 0.335, 0.335), (0, 1.33, 3.2, 0.355, 0.355)], 'blue', 4, 28)
    join('ultrasonic.body', [tip, nut, body, ring])
    end = tube('t', [(0, 0, 0), (0, 0.2, 0), (0, 0.32, 0.015), (0, 0.38, 0.08), (0, 0.4, 0.25), (0, 0.42, 0.8), (0, 0.6, 1.4), (0, 0.85, 2.1), (0, 1.0, 2.6)], [0.036, 0.036, 0.036, 0.038, 0.042, 0.05, 0.065, 0.09, 0.12], 'steel', 90, 16)
    d = np.array((0, 0.28, 0.96)); d /= np.linalg.norm(d); a = np.array((0, 0.98, 2.52))
    handle = loft('h', [(*(a + d * t), r, r) for t, r in ((0, 0.12), (0.12, 0.2), (0.3, 0.23), (1.2, 0.2), (3.2, 0.2), (4.4, 0.23), (4.6, 0.16), (4.7, 0.06))], 'satin', 60, 24)
    join('microplugger.body', [end, handle])


for fn in (syringe, scalpel, elevator, forceps, handpieces, molt, curette, suction, retractor, needleholder, hemostat, curelight, kfile, suture, implant, rootend):
    fn()

tot = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        n = len(o.data.loop_triangles)
        tot += n
        d = o.dimensions
        print(f'{o.name:24s} {n:6d} tris  {d.x:.2f} × {d.y:.2f} × {d.z:.2f} cm')
print('total', tot)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=False, export_apply=True, export_texcoords=False, export_animations=False,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=13, export_draco_normal_quantization=10)

if PREVIEW:
    from mathutils import Vector
    sc = bpy.context.scene
    groups = {}
    for o in list(bpy.data.objects):
        groups.setdefault(o.name.split('.')[0], []).append(o)
    groups['highspeed'].append(bpy.data.objects['bur.round'])
    groups['straight'].append(bpy.data.objects['bur.fissure'])
    del groups['bur']
    root = bpy.data.objects.new('root', None)
    bpy.context.collection.objects.link(root)
    root.rotation_euler = (math.pi / 2, 0, 0)  # app +Y up → Blender +Z up
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.parent = root
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.1, 0.16, 0.18, 1)
    lights = []
    for loc, e, s2 in (((-9, -10, 14), 1500, 5), ((12, -6, 6), 700, 3), ((0, 10, 12), 1400, 7), ((-3, -14, 2), 300, 3)):
        li = bpy.data.lights.new('a', 'AREA'); li.energy = e; li.size = s2
        lo = bpy.data.objects.new('a', li); bpy.context.collection.objects.link(lo); lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 3)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 70
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 420, 620
    bpy.context.view_layer.update()
    for g, obs in groups.items():
        for o in bpy.data.objects:
            if o.type == 'MESH':
                o.hide_render = o not in obs
        c = [o.matrix_world @ Vector(v) for o in obs for v in o.bound_box]
        lo, hi = [Vector([f(v[i] for v in c) for i in range(3)]) for f in (min, max)]
        mid, R = (lo + hi) / 2, (hi - lo).length / 2
        d = Vector((1.0, -1.25, 0.55)).normalized()
        cam.location = mid + d * R * 4.6
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{PREVIEW}/i-{g}.png'
        bpy.ops.render.render(write_still=True)
