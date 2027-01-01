"""Reference-space modelling kit.

Everything is authored in *Reference 1 pixel coordinates* plus a depth multiplier, then un-projected
through the solved camera. That is what lets the silhouette land on the photo instead of near it.

Solved camera: level view (verticals don't converge), vertical lens shift,
               focal 1800 px, principal x = 836, horizon y = 660, castle distance 180 units.
World axes: Blender Z-up, camera at the origin looking down +Y.
"""
import math, random
import numpy as np

F, CX, HY, D0 = 1800.0, 836.0, 660.0, 180.0
MATS = ['stone', 'roof', 'trim', 'dark', 'glass', 'rock', 'metal', 'wood', 'ward_stone', 'ward_roof', 'ward_trim', 'ward_glass']


def P(px, py, d=1.0):
    D = D0 * d
    return np.array([(px - CX) / F * D, D, (HY - py) / F * D])


def zat(py, d):
    return (HY - py) / F * D0 * d


class Part:
    """Accumulates one named architectural component."""
    def __init__(self, name):
        self.name, self.v, self.f, self.uv, self.m, self.s, self.c = name, [], [], [], [], [], []

    def add(self, verts, faces, mat='stone', uvs=None, smooth=False, color=(1, 1, 1)):
        o = len(self.v)
        self.v += [tuple(map(float, p)) for p in verts]
        mi = MATS.index(mat)
        for k, f in enumerate(faces):
            self.f.append([i + o for i in f])
            if uvs is None:
                p = np.array([verts[i] for i in f], float)
                n = np.cross(p[1] - p[0], p[2] - p[0]); n /= (np.linalg.norm(n) + 1e-9)
                if abs(n[2]) > .8: u = [(q[0], q[1]) for q in p]
                else:
                    t = np.array([-n[1], n[0], 0]); t /= np.linalg.norm(t) + 1e-9
                    u = [(float(q @ t), float(q[2])) for q in p]
            else: u = uvs[k]
            self.uv.append([(a / 8, b / 8) for a, b in u])
            self.m.append(mi); self.s.append(smooth); self.c.append(color)
        return self

    # ---- primitives --------------------------------------------------------------------------
    def lathe(self, d, prof, mat='stone', sides=36, rot=None, smooth=True, cap=True):
        """Tower/roof from a list of (py, left px, right px) silhouette readings, top to bottom."""
        rot = math.pi / sides if rot is None else rot
        k = 1 / math.cos(math.pi / sides) if sides < 14 else 1
        V, F_, U = [], [], []
        for py, xl, xr in prof:
            c = P((xl + xr) / 2, py, d); r = (xr - xl) / 2 / F * D0 * d * k
            V += [c + [r * math.sin(rot + 2 * math.pi * i / sides), -r * math.cos(rot + 2 * math.pi * i / sides), 0] for i in range(sides)]
        Rm = max((p[2] - p[1]) for p in prof) / 2 / F * D0 * d
        run = 0
        for j in range(len(prof) - 1):
            a, b = j * sides, (j + 1) * sides
            L = float(np.linalg.norm(np.array(V[a]) - V[b]))
            for i in range(sides):
                n = (i + 1) % sides
                F_.append([a + i, b + i, b + n, a + n])
                c = 2 * math.pi * Rm / sides
                U.append([(i * c, -run), (i * c, -run - L), ((i + 1) * c, -run - L), ((i + 1) * c, -run)])
            run += L
        if cap and prof[0][2] - prof[0][1] > 2.5:
            F_.append(list(range(sides))); U.append([(V[i][0], V[i][1]) for i in range(sides)])
        return self.add(V, F_, mat, U, smooth)

    def ring_boxes(self, d, py0, py1, xl, xr, n, duty=.55, thick=.45, out=.0, mat='stone', a0=0, front=True):
        """Merlons / corbels / lamps round a tower. py0 = top, py1 = bottom."""
        c0, c1 = P((xl + xr) / 2, py1, d), P((xl + xr) / 2, py0, d)
        R = (xr - xl) / 2 / F * D0 * d + out
        for i in range(n):
            a = a0 + 2 * math.pi * (i + .5) / n
            if front and math.cos(a) < -.35: continue
            w = math.pi * R / n * duty * 2 / 2
            t = np.array([math.cos(a), math.sin(a), 0]); o = np.array([math.sin(a), -math.cos(a), 0])
            self.obox(c0 + o * (R - thick / 2), t * w, o * thick / 2, c1[2] - c0[2], mat)

    def obox(self, base, ax, ay, h, mat='stone', taper=1.0):
        base = np.array(base, float); up = np.array([0, 0, h]); ay = np.array(ay, float)
        if ax[0] * ay[1] - ax[1] * ay[0] < 0: ay = -ay
        q = [-ax - ay, ax - ay, ax + ay, -ax + ay]
        V = [base + p for p in q] + [base + up + p * taper for p in q]
        self.add(V, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]], mat)

    def loft(self, levels, mat='stone', cap=True, closed=True):
        """Levels of plan outlines [(px, d)...]; each level's py is read at its first corner."""
        V, F_ = [], []
        n = len(levels[0][1])
        for py, pts in levels:
            z = zat(py, pts[0][1])
            for px, d in pts:
                D = D0 * d; V.append(np.array([(px - CX) / F * D, D, z]))
        for j in range(len(levels) - 1):
            for i in range(n if closed else n - 1):
                k = (i + 1) % n
                F_.append([j * n + i, (j + 1) * n + i, (j + 1) * n + k, j * n + k])
        if cap: F_.append(list(range(n)))
        return self.add(V, F_, mat)

    def slab(self, pts, d, thick=3.0, mat='stone', dfun=None):
        """Extrude a pixel-space outline (concave allowed) away from camera."""
        from mathutils.geometry import tessellate_polygon
        from mathutils import Vector
        dd = [dfun(x, y) if dfun else (p[2] if len(p) > 2 else d) for p in pts for x, y in [p[:2]]]
        A = [P(p[0], p[1], q) for p, q in zip(pts, dd)]
        B = [a + [0, thick, 0] for a in A]; n = len(A)
        tri = tessellate_polygon([[Vector((p[0], p[1], 0)) for p in pts]])
        fs = []
        for t in tri:
            a, b, c = [pts[i][:2] for i in t]
            cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            fs.append(list(t) if cr < 0 else list(t)[::-1])   # image y is down: cr<0 => faces camera
        area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
        for i in range(n):
            k = (i + 1) % n
            fs.append([i, k, n + k, n + i] if area < 0 else [k, i, n + i, n + k])
        return self.add(A + B, fs, mat)

    def wall_merlons(self, a, b, h, n, duty=.55, thick=.5, mat='stone'):
        """Merlons along a world-space segment a->b."""
        a, b = np.array(a), np.array(b); t = (b - a) / n
        u = t / np.linalg.norm(t[:2]); o = np.array([u[1], -u[0], 0])
        for i in range(n):
            self.obox(a + t * (i + .5), t * duty / 2 * [1, 1, 0], o * thick / 2, h * random.uniform(.9, 1.05), mat)

    def beam(self, a, b, w, h, mat='trim'):
        """Horizontal-ish moulding between two world points."""
        a, b = np.array(a, float), np.array(b, float); u = b - a; u2 = u / (np.linalg.norm(u) + 1e-9)
        o = np.array([u2[1], -u2[0], 0]); o /= np.linalg.norm(o) + 1e-9
        up = np.array([0, 0, h / 2]); s = o * w / 2
        V = [a - s - up, a + s - up, a + s + up, a - s + up, b - s - up, b + s - up, b + s + up, b - s + up]
        self.add(V, [[0, 1, 2, 3], [7, 6, 5, 4], [1, 5, 6, 2], [3, 2, 6, 7], [0, 4, 5, 1], [4, 0, 3, 7]], mat)

    def window(self, hit, nrm, w, h, bright=(1, .62, .2), arch=True, lights=1, mat='glass', frame=.16):
        """Recessed-look window: proud moulding, glowing glass, mullions + transom."""
        n = np.array([nrm[0], nrm[1], 0.0]); L = np.linalg.norm(n)
        if L < .2: return
        n /= L; t = np.array([-n[1], n[0], 0]); up = np.array([0, 0, 1.0]); hit = np.array(hit)
        def outline(w, h):
            if not arch: return [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)]
            s = h / 2 - min(w * .75, h * .45); r = h / 2 - s
            pts = [(-w/2, -h/2), (w/2, -h/2), (w/2, s)]
            for k in (.33, .66): pts.append((w/2 * math.cos(k * math.pi/2) ** .9, s + r * math.sin(k * math.pi/2) * .96))
            pts.append((0, h/2)); pts += [(-x, y) for x, y in pts[-2:-5:-1]]
            return pts
        I, O = outline(w, h), outline(w + frame * 2, h + frame * 2); m = len(I)
        W = lambda q, o: hit + t * q[0] + up * q[1] + n * o
        self.add([W(q, .07) for q in I], [list(range(m))], mat, [[(q[0]/w*8+4, q[1]/h*8+4) for q in I]], color=bright)
        V = [W(q, .22) for q in I] + [W(q, .22) for q in O] + [W(q, -.05) for q in O] + [W(q, .05) for q in I]
        fs = []
        for i in range(m):
            k = (i + 1) % m
            fs += [[m+i, m+k, k, i], [2*m+i, 2*m+k, m+k, m+i], [i, k, 3*m+k, 3*m+i]]
        self.add(V, fs, 'trim')
        bar = min(.07, w * .09)
        for i in range(1, lights):
            x = -w/2 + w * i / lights
            self.obox(hit + t * x - up * h / 2 + n * .12, t * bar, n * .06, h * (.86 if arch else 1), 'trim')
        if h > 1.6:
            self.obox(hit + n * .12 + up * h * .08, t * w / 2, n * .05, bar * 1.6, 'trim')


def finish(parts):
    """Create Blender meshes from parts."""
    import bpy
    mats = {}
    look = dict(stone=(.20, .17, .14, .9), roof=(.045, .055, .065, .7), trim=(.27, .23, .18, .85), dark=(.01, .01, .012, 1),
                glass=(1, .6, .2, .4), rock=(.12, .12, .11, .95), metal=(.05, .05, .05, .4), wood=(.12, .06, .03, .7))
    for m in MATS: look.setdefault(m, look.get(m.replace('ward_', '')))
    for m in MATS:
        M = bpy.data.materials.new(m); M.use_nodes = True; b = M.node_tree.nodes['Principled BSDF']
        r, g, bl, ro = look[m]
        b.inputs['Base Color'].default_value = (r, g, bl, 1); b.inputs['Roughness'].default_value = ro
        if m.endswith('glass'):
            nt = M.node_tree; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
            nt.links.new(a.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 3
        mats[m] = M
    coll = bpy.data.collections.new('Castle'); bpy.context.scene.collection.children.link(coll)
    obs = []
    for p in parts:
        if not p.f: continue
        me = bpy.data.meshes.new(p.name); me.from_pydata(p.v, [], p.f)
        uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([c for f in p.uv for q in f for c in q], np.float32))
        used = sorted(set(p.m)); rm = {m: i for i, m in enumerate(used)}
        for m in used: me.materials.append(mats[MATS[m]])
        me.polygons.foreach_set('material_index', [rm[m] for m in p.m])
        me.polygons.foreach_set('use_smooth', p.s)
        col = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
        col.data.foreach_set('color', np.array([[*c, 1] for f, c in zip(p.f, p.c) for _ in f], np.float32).ravel())
        me.validate(); me.set_sharp_from_angle(angle=math.radians(38)); me.polygons.foreach_set('use_smooth', p.s)      # flat parts stay flat
        ob = bpy.data.objects.new(p.name, me); coll.objects.link(ob); obs.append(ob)
    return obs, mats
