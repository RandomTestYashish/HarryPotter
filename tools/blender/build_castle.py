"""Stage 1 - model everything, save the .blend and the scene data.
   python tools/blender/build_castle.py            (needs `pip install bpy opencv-python-headless scipy`)"""
import sys, os, json, math, random, time
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(f'{HERE}/../..'); sys.path.insert(0, HERE)
import numpy as np, cv2, bpy
from scipy import ndimage as ndi
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
random.seed(7); rng = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
import kit
from kit import Part, P, F, CX, HY, D0, finish
import castle_parts as cp, lower_ward as ward, windows as W
ref = cv2.imread(f'{ROOT}/assets/references/reference-1-architecture.jpg')
rgb = ref[..., ::-1].astype(np.float32) / 255; lin = rgb ** 2.2
H_, W_ = rgb.shape[:2]
parts = cp.parts + ward.parts; T0 = time.time()

# ---- crag / terrain: a relief whose upper edge is the photographed ridge line -----------------------------------
RIDGE = [(-900, 760), (-500, 700), (-200, 660), (0, 641), (24, 642), (62, 650), (104, 640), (112, 600), (130, 562), (150, 530), (172, 512), (200, 494), (240, 474), (290, 460), (345, 452), (420, 446), (452, 462),
         (520, 498), (590, 512), (640, 508), (700, 508), (760, 522), (820, 538), (870, 575), (950, 612), (1000, 632), (1050, 622), (1085, 618), (1110, 612), (1150, 596), (1220, 585), (1290, 582), (1330, 582), (1380, 574),
         (1420, 590), (1480, 604), (1520, 590), (1560, 572), (1590, 590), (1602, 628), (1630, 636), (1672, 640), (1900, 660), (2300, 700), (2700, 760)]
rx, ry = np.array(RIDGE, float).T
xs = np.concatenate([np.arange(-900, -40, 22), np.arange(-40, 1712, 4.6), np.arange(1712, 2700, 22)]); NV = 150
def rock(x, y, d):
    D = d * D0; p = Vector(((x - CX) / F * D * .16, y * .012, (HY - y) / F * D * .16))
    r = noise.fractal(p * 1.3, .9, 2.1, 5) * .55 + noise.ridged_multi_fractal(Vector((p.x * 2.2 + p.z * 1.2, p.y, p.z * 2.6)), .9, 2.2, 5, 1, 2) * .28
    # fractured strata: tilted, stepped blocks
    q = Vector((p.x * 1.5 + p.z * .8, p.y * .5, p.z * 3.1 - p.x * .9)); c = noise.voronoi(q * 1.15)[0]; r += .55 * min(1, (c[1] - c[0]) * 2.2) + .22 * min(1, (lambda e: (e[1] - e[0]) * 2.5)(noise.voronoi(q * 2.9)[0]))
    return r
terr = Part('Crag'); V = []; 
for v in range(NV + 2):
    for x in xs:
        top = float(np.interp(x, rx, ry))
        if v == 0: V.append(P(x, top, cp.terrain_d(x, top)) * [1.12, 1.12, 1.0]); continue
        t = (v - 1) / (NV - 1); y = top + (1112 - top) * t
        d = cp.terrain_d(x, y); amp = min(1, t * 8) * (1 if y < 1000 else max(0, (1080 - y) / 80))
        V.append(P(x, y, d - .0155 * amp * (rock(x, y, d) - .7)))
n = len(xs); Fc = [[r * n + i, (r + 1) * n + i, (r + 1) * n + i + 1, r * n + i + 1] for r in range(NV + 1) for i in range(n - 1)]
terr.add(V, Fc, 'rock', smooth=True); parts.append(terr)
hill = Part('Hill_Far')       # wooded hill right of the castle + tree line on the far left
hp = [(1560, 560), (1600, 520), (1612, 508), (1630, 500), (1650, 494), (1672, 488), (1760, 470), (1900, 452), (2300, 470), (2700, 540)]
hill.slab([(x, y) for x, y in hp] + [(2700, 760), (1560, 760)], 1.6, 4, 'rock')
hill.slab([(-900, 600), (-300, 630), (-60, 640), (0, 641), (18, 642), (30, 650), (60, 680), (60, 760), (-900, 800)], 1.1, 4, 'rock')
hill.slab([(1370, 570), (1395, 552), (1420, 545), (1470, 545), (1560, 548), (1610, 560), (1610, 700), (1370, 700)], 1.12, 3, 'rock'); parts.append(hill)
print('modelled', len(parts), 'parts', round(time.time() - T0, 1), 's')

# ---- ray casting helper: photo pixel -> point on the model -------------------------------------------------------
def bvh(ps):
    vs, fs = [], []
    for p in ps: o = len(vs); vs += p.v; fs += [[i + o for i in f] for f in p.f]
    return BVHTree.FromPolygons([Vector(v) for v in vs], fs)
def cast(b, x, y):
    h, nrm, *_ = b.ray_cast(Vector((0, 0, 0)), Vector(((x - CX) / F, 1, (HY - y) / F)).normalized())
    if h is None: return None, None
    nrm = np.array(nrm); h = np.array(h)
    return h, (-nrm if nrm @ h > 0 else nrm)
tree = bvh(parts); nbuilt = sum(len(p.f) for p in parts if p.name not in ('Crag', 'Hill_Far'))
def on_castle(x, y): i = tree.ray_cast(Vector((0, 0, 0)), Vector(((x - CX) / F, 1, (HY - y) / F)).normalized())[2]; return i is not None and i < nbuilt

# ---- windows: placed by casting every measured photo position onto the model -------------------------------------
win, frames = Part('Windows'), Part('WindowFrames'); parts += [win, frames]; boxes = np.zeros((H_, W_), bool); taken = []; dropped = []
face_part, face_mat = [], []
for i, p in enumerate(parts[:-2]): face_part += [i] * len(p.f); face_mat += [kit.MATS[m] for m in p.m]
def probe(x, y):
    h, nrm, i, _ = tree.ray_cast(Vector((0, 0, 0)), Vector(((x - CX) / F, 1, (HY - y) / F)).normalized())
    if h is None: return None
    h, nrm = np.array(h), np.array(nrm); return h, (-nrm if nrm @ h > 0 else nrm), face_part[i], face_mat[i]
def wall_at(x, y, w, h):
    """Is (x, y, w, h) clear, continuous stone? Returns (hit, normal) or None."""
    c = probe(x, y)
    if c is None or c[3] != 'stone' or abs(c[1][2]) > .35: return None
    n = np.array([c[1][0], c[1][1], 0]); n /= np.linalg.norm(n); m = 1.3
    for u in (-1, -.5, 0, .5, 1):
        for v in (-1, -.5, 0, .5, 1):
            q = probe(x + u * (w / 2 + m), y + v * (h / 2 + m))
            if q is None or q[2] != c[2] or q[3] != 'stone' or abs((q[0] - c[0]) @ n) > .20 + .30 * abs(u) * (w > 5): return None
    return c[0], n
NUDGE = sorted(((dx, dy) for dx in np.arange(-6, 6.1, 1) for dy in np.arange(-7, 7.1, 1)), key=lambda q: q[0] ** 2 * 1.3 + q[1] ** 2)
def glass(x, y, w, h, dim):
    q = lin[max(0, int(y - h / 2)):int(y + h / 2) + 1, max(0, int(x - w / 2)):int(x + w / 2) + 1].reshape(-1, 3); b = float(np.clip(np.percentile(q.max(1), 75), .55, 1)) * (.10 if dim else 1)
    return (b * 1.15, b * .53, b * .115)
def build(x, y, w, h, l, hit, nrm, ww, wh, dim, arch=True, own=False, bright=None):
    k = len(win.f); win.window(hit, nrm, ww, wh, bright or glass(x, y, w, h, dim), arch, l, 'ward_glass' if own else 'glass', frame=.16 if w > 6 else .11)
    # stone surrounds belong to the building, so they are baked with it instead of rendering black
    keep = [i for i in range(k, len(win.f)) if not kit.MATS[win.m[i]].endswith('glass')]
    for i in keep: frames.add([win.v[j] for j in win.f[i]], [list(range(len(win.f[i])))], 'ward_trim' if own else 'trim')
    for i in reversed(keep): [q.pop(i) for q in (win.f, win.uv, win.m, win.s, win.c)]
    boxes[max(0, int(y - h / 2 - 2)):int(y + h / 2 + 3), max(0, int(x - w / 2 - 2)):int(x + w / 2 + 3)] = True; taken.append((x, y, w, h))
def put(x, y, w, h, l, dim=False, arch=True, own=False, bright=None):
    for k in (1, .85, .7):
        for dx, dy in NUDGE:
            X, Y, w1, h1 = x + dx, y + dy, w * k, h * k
            if any(abs(X - a) < (w1 + c) / 2 + 1.6 and abs(Y - b) < (h1 + d) / 2 + 2 for a, b, c, d in taken): continue
            r = wall_at(X, Y, w1, h1)
            if r is None: continue
            hit, n = r; s_ = hit[1] / F; return build(X, Y, w1, h1, l, hit, n, w1 * s_ / max(.45, abs(n[1])) * .92, h1 * s_ * .95, dim, arch, own, bright)
    dropped.append((x, y))
ordered = sorted(W.ALL, key=lambda q: -q[2] * q[3])      # large windows claim their wall first
for q in ordered: put(*q, (q[0], q[1]) in W.DIM, q not in W.EAST)
g0, g1 = P(440, 0, cp.gx(440))[:2], P(360, 0, cp.gx(360))[:2]        # the gable wall is straight in plan: intersect it exactly
def gable_d(x):
    r, e = np.array([(x - CX) / F, 1.0]), g1 - g0; return (g0[0] * e[1] - g0[1] * e[0]) / (r[0] * e[1] - r[1] * e[0]) / D0
for x, y, w, h, l in W.GABLE:
    A_, B_ = P(x - w / 2, y, gable_d(x - w / 2) - .0006), P(x + w / 2, y, gable_d(x + w / 2) - .0006); t_ = B_ - A_; n = np.array([t_[1], -t_[0], 0]); n /= np.linalg.norm(n)
    build(x, y, w, h, l, (A_ + B_) / 2, n if n[1] < 0 else -n, np.linalg.norm(t_[:2]) * .9, h * A_[1] / F, False)
nmain = len(taken)
for x, y, w, h, l, dim in ward.windows: b = random.uniform(.55, .95) * (.10 if dim else 1); put(x, y, w, h, l, dim, True, True, (b * 1.12, b * .52, b * .115))
print('ward windows', len(taken) - nmain, 'of', len(ward.windows)); lamps = list(W.LAMPS) + ward.lamps; wardlamp = set(ward.lamps)
lampW = []; R, G, B = np.moveaxis(rgb, -1, 0); lum = rgb.max(-1)
for x, y in lamps:
    hit, nrm = cast(tree, x, y)
    if hit is None: hit = P(x, y, 1.0); nrm = np.array([0, -1, 0])
    c = hit + nrm * .12; lampW.append([*c, x, y])
    win.lathe(c[1] / D0, [((HY - (c[2] + dz) / c[1] * F), c[0] / c[1] * F + CX - rr / c[1] * F, c[0] / c[1] * F + CX + rr / c[1] * F) for dz, rr in ((.24, .02), (.12, .13), (-.08, .15), (-.2, .05))], 'ward_glass' if (x, y) in wardlamp else 'glass', 8)
    win.c[-24:] = [(1.0, .58, .20)] * 24
print('windows', len(taken), 'of', len(W.ALL) + len(W.GABLE), 'dropped', dropped)

# ---- foliage: leaf clusters over every vegetated region ----------------------------------------------------------
VEG = [ # polygon, clusters per 1000 px², size px, bulge
    ([(105, 640), (118, 590), (140, 548), (170, 512), (210, 488), (262, 470), (320, 458), (352, 470), (360, 520), (330, 560), (300, 585), (260, 610), (215, 650), (165, 650), (120, 700)], 13, 13, .02),
    ([(395, 470), (410, 442), (432, 432), (452, 450), (470, 480), (520, 500), (505, 520), (400, 512), (350, 512), (355, 480)], 14, 12, .02),
    ([(578, 500), (610, 512), (650, 480), (690, 505), (740, 512), (790, 505), (860, 520), (895, 545), (850, 565), (815, 600), (740, 600), (700, 660), (650, 640), (640, 580), (560, 560)], 13, 13, .03),
    ([(668, 440), (690, 450), (700, 510), (650, 520), (655, 470)], 12, 9, .1),
    ([(800, 600), (880, 590), (960, 600), (1010, 560), (1048, 560), (1042, 670), (830, 672)], 12, 12, .035),
    ([(1046, 600), (1062, 640), (1100, 652), (1140, 610), (1210, 590), (1290, 586), (1390, 575), (1410, 600), (1440, 640), (1470, 632), (1515, 600), (1545, 570), (1585, 592), (1600, 640), (1672, 650), (1800, 660), (1800, 800), (1100, 800), (1130, 740), (1040, 670)], 12, 15, .035),
    ([(0, 640), (24, 648), (28, 760), (100, 765), (120, 700), (150, 690), (150, 780), (60, 800), (-60, 830), (-60, 640)], 12, 13, .02),
    ([(-60, 890), (120, 890), (205, 840), (200, 790), (260, 720), (340, 650), (480, 640), (520, 700), (600, 740), (670, 800), (760, 815), (900, 790), (1000, 780), (1100, 760), (1800, 760), (1800, 945), (-60, 945)], 12, 16, .03),
    ([(-60, 935), (1740, 935), (1740, 1075), (-60, 1090)], 11, 21, .02),
    ([(-700, 700), (-50, 660), (-50, 1070), (-700, 1070)], 3.2, 30, .02), ([(1720, 660), (2400, 720), (2400, 1070), (1720, 1070)], 3.2, 30, .02)]
blur = cv2.GaussianBlur(lin, (0, 0), 7)
def tint(x, y):
    if 0 <= x < W_ and 0 <= y < H_: return blur[int(y), int(x)]
    return blur[int(np.clip(y, 700, 925)), int(np.clip(x, 8, W_ - 8))] * .8
base = bvh(parts); inst = []
for poly, dens, size, bulge in VEG:
    c = np.array(poly, np.float32); x0, y0 = c.min(0); x1, y1 = c.max(0); N_ = int((x1 - x0) * (y1 - y0) * dens / 1000)
    for x, y in zip(rng.uniform(x0, x1, N_), rng.uniform(y0, y1, N_)):
        if cv2.pointPolygonTest(c, (float(x), float(y)), False) < 0: continue
        if 0 <= x < W_ and 0 <= y < H_:     # keep clear of lit stonework and bare rock seen in the photo
            r_, g_, b_ = blur[int(y), int(x)]
            if r_ > .16 and g_ < r_ * .52: continue
        if any(a < x < c and b < y < d_ for a, b, c, d_ in ward.zones): continue
        bump = .5 + .5 * math.sin(x * .031 + 2 * math.sin(y * .017)) * math.sin(y * .043 + 1.7 * math.sin(x * .021))
        td = cp.terrain_d(x, y); d = td - .012 - bulge * bump * rng.uniform(.55, 1)
        c0 = P(x, y, d); s = size * rng.uniform(.7, 1.3) / F * D0 * d
        inst.append([*c0, s, rng.uniform(0, 6.283), *tint(x, y)])
inst = np.array(inst, np.float32); rng.shuffle(inst); print('foliage clusters', len(inst))

# ---- trees: whole trees on the slopes, sized so their crowns keep to the photographed canopy ----------------------
def inside(c, x, y): return cv2.pointPolygonTest(c, (float(x), float(y)), False) >= 0
KIND = ['oak', 'ash', 'elm', 'fir', 'shrub']; grove = []; busy = []
GROVES = [(VEG[i][0], *q) for i, q in {0: (46, 88, 24), 1: (40, 74, 22), 2: (44, 82, 24), 4: (38, 70, 24), 5: (70, 128, 34), 6: (48, 84, 30), 7: (78, 132, 36), 8: (90, 140, 52)}.items()] + [([(-900, 655), (-20, 645), (-20, 1085), (-900, 1085)], 62, 120, 33), ([(1690, 655), (2700, 700), (2700, 1085), (1690, 1085)], 62, 120, 33)]
def clash(x, y, h): return any(a < x + h * .22 and x - h * .22 < c and y - h < d and b < y + 3 for a, b, c, d in ward.zones)
for poly, hmin, hmax, gap in GROVES:
    c = np.array(poly, np.float32); x0, y0 = c.min(0); x1, y1 = c.max(0)
    for _ in range(int((x1 - x0) * (y1 - y0) / gap ** 2 * 5)):
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1); near = np.clip((y - 560) / 480, 0, 1); g_ = gap * (.8 + .6 * near)
        if not inside(c, x, y) or any(abs(x - a) < g_ and abs(y - b) < g_ * .55 for a, b in busy): continue
        kind = int(rng.choice([0, 1, 2, 3], p=[.34, .25, .25, .16])); h = rng.uniform(hmin, hmax) * (.85 + .5 * near)
        while h > hmin * .45 and not (inside(c, x, y - h * .90) or y - h * .9 > 700) : h *= .88
        if clash(x, y, h) or h <= hmin * .45:
            if clash(x, y, 14): continue
            kind, h = 4, rng.uniform(13, 22)
        d = cp.terrain_d(x, y) - .006; busy.append((x, y)); grove.append([*P(x, y + 2, d), h / F * D0 * d, rng.uniform(0, 6.283), *tint(x, y - h * .5), kind, 1. if x < -12 or x > W_ + 12 else 0.])
    for _ in range(int((x1 - x0) * (y1 - y0) / 1500)):       # undergrowth between them
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if inside(c, x, y) and not clash(x, y, 12): d = cp.terrain_d(x, y) - .004; grove.append([*P(x, y + 2, d), rng.uniform(12, 26) * (.8 + .5 * np.clip((y - 560) / 480, 0, 1)) / F * D0 * d, rng.uniform(0, 6.283), *tint(x, y), 4, 1. if x < -12 or x > W_ + 12 else 0.])
grove = np.array(grove, np.float32); print('trees', {k: int((grove[:, 8] == i).sum()) for i, k in enumerate(KIND)})

# ---- fireflies: the tiny yellow-green lights in the trees --------------------------------------------------------
ff = (lum > .42) & (lum - cv2.GaussianBlur(lum, (0, 0), 5) > .25) & (R > B * 1.3); ff[:560] = False; ff[560:640, 480:1000] = False; ff &= ~boxes
lab, k = ndi.label(ff); flies = []
for i, (cy, cx_) in enumerate(ndi.center_of_mass(ff, lab, range(1, k + 1))):
    if 2 <= (lab == i + 1).sum() <= 26:
        p = P(cx_, cy, cp.terrain_d(cx_, cy) - .06); flies.append([*map(float, p), cx_, cy])
print('fireflies', len(flies))

# ---- architectural uplights recovered from the brightest pools of light on the stone -------------------------------
warm = np.clip(lin[..., 0] - lin[..., 2] * 1.1, 0, None); warm[boxes] = 0; warm = cv2.GaussianBlur(warm, (0, 0), 7); lights = []
g = warm.copy(); yy, xx = np.mgrid[:H_, :W_]; g[700:] *= .5
while len(lights) < 90:
    y, x = np.unravel_index(g.argmax(), g.shape); e = g[y, x]
    if e < .035: break
    hit, nrm = cast(tree, x, y); g[(xx - x) ** 2 + (yy - y) ** 2 < 22 ** 2] = 0
    if hit is None or hit[1] > 230: continue
    q = hit + nrm * 3.0 + np.array([0, -.8, -.8]); lights.append([*map(float, q), float(e), int(x), int(y)])
for x, y in [(368, 436), (386, 438), (404, 436), (424, 436), (404, 350), (664, 372), (682, 384), (697, 392), (672, 345), (870, 250), (905, 250)]:   # faces the photo lights from below-left, clear of their buttresses
    hit, nrm = cast(tree, x, y); q = hit + np.array([-4.2, -5.5, -1.0]); lights.append([*map(float, q), .22, x, y - 14])
nphoto = len(lights)
for x, y, d, e in ward.glows:       # street lamps of the lower ward: fixed, the photo knows nothing of them
    q = P(x + random.uniform(-6, 6), y - 4, d - .012); lights.append([*map(float, q), .030 * e, -1, -1])
print('uplights', len(lights), 'of which ward', len(lights) - nphoto)
for p in parts:
    if p.name.startswith(('Ward_', 'Ruins_Chapel', 'Ruins_GateArch')): ward.own(p)

# ---- Blender scene ---------------------------------------------------------------------------------------------------
obs, mats = finish(parts); sc = bpy.context.scene
cam = bpy.data.cameras.new('Camera_Reference1'); cam.lens = 36 * F / W_; cam.shift_y = (HY - H_ / 2) / W_; cam.clip_end = 3000
co = bpy.data.objects.new('Camera_Reference1', cam); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x, sc.render.resolution_y = W_, H_
lc = bpy.data.collections.new('Uplights'); sc.collection.children.link(lc)
for i, (x, y, z, e, px, py) in enumerate(lights):
    l = bpy.data.lights.new(f'Uplight_{i:02d}', 'POINT'); l.color = (1, .43, .095); l.energy = 2600 * e ** .8; l.shadow_soft_size = .3
    o = bpy.data.objects.new(l.name, l); o.location = (x, y, z); lc.objects.link(o)
moon = bpy.data.lights.new('Moon', 'SUN'); moon.color = (.45, .62, 1); moon.energy = .06; moon.angle = .1
mo = bpy.data.objects.new('Moon', moon); mo.rotation_euler = (math.radians(50), 0, math.radians(-35)); sc.collection.objects.link(mo)
wd = bpy.data.worlds.new('Night'); wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.02, .07, .16, 1); bg.inputs[1].default_value = .35; sc.world = wd
# leaf cluster + vertex-instanced foliage so the .blend holds the full scene
lv, lf = [], []
for i in range(16):
    u = rng.normal(size=3); u /= np.linalg.norm(u); c = u * rng.uniform(.25, .95); a = np.cross(u, rng.normal(size=3)); a /= np.linalg.norm(a); b = np.cross(u, a) * .5 + u * .25
    s = rng.uniform(.26, .42); o = len(lv); lv += [c - a * s, c + b * s * .8, c + a * s, c - b * s * .8]; lf.append([o, o + 1, o + 2, o + 3])
me = bpy.data.meshes.new('LeafCluster'); me.from_pydata([tuple(map(float, q)) for q in lv], [], lf); me.materials.append(bpy.data.materials.new('leaf'))
leaf = bpy.data.objects.new('LeafCluster', me); pm = bpy.data.meshes.new('Foliage'); pm.from_pydata([tuple(map(float, q[:3])) for q in inst], [], [])
fo = bpy.data.objects.new('Foliage', pm); fo.instance_type = 'VERTS'; vc = bpy.data.collections.new('Vegetation'); sc.collection.children.link(vc); vc.objects.link(fo); vc.objects.link(leaf); leaf.parent = fo; leaf.scale = (1.2,) * 3
os.makedirs(f'{ROOT}/assets/models', exist_ok=True)
sc['stage'] = 1; bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/assets/models/castle.blend', compress=True)

# ---- runtime data (three.js axes: x, z, -y) --------------------------------------------------------------------------
gr = grove.copy(); gr[:, 1], gr[:, 2] = grove[:, 2], -grove[:, 1]; gr.astype('<f4').tofile(f'{ROOT}/public/models/grove.bin')
sw = lambda p: [round(float(p[0]), 3), round(float(p[2]), 3), round(float(-p[1]), 3)]
fi = inst.copy(); fi[:, 1], fi[:, 2] = inst[:, 2], -inst[:, 1]; fi.astype('<f4').tofile(f'{ROOT}/public/models/foliage.bin')
json.dump(dict(camera=dict(focal=F, cx=CX, horizon=HY, width=W_, height=H_, distance=D0), fireflies=[sw(q) for q in flies], lamps=[sw(q) for q in lampW],
     uplightPixels=[[q[4], q[5]] for q in lights], leaf=dict(position=[round(float(c), 3) for q in lv for c in q], index=[i for f in lf for i in (f[0], f[1], f[2], f[0], f[2], f[3])])), open(f'{ROOT}/public/models/scene.json', 'w'))

# ---- quick clay raster for silhouette checks ---------------------------------------------------------------------------
tris = []; 
pal = dict(stone=(150, 170, 185), roof=(120, 90, 60), trim=(190, 210, 225), dark=(20, 20, 20), glass=(60, 190, 255), rock=(80, 95, 80), metal=(90, 90, 90), wood=(40, 70, 110)); pal.update({'ward_' + k: pal[k] for k in ('stone', 'roof', 'trim', 'glass')})
for p in parts:
    v = np.array(p.v); 
    for f, m in zip(p.f, p.m):
        q = v[f]; 
        if q[:, 1].min() < 5: continue
        nn = np.cross(q[1] - q[0], q[2] - q[0]); L = np.linalg.norm(nn)
        if L < 1e-9: continue
        nn /= L; nn = -nn if nn @ q[0] > 0 else nn
        sh = .45 + .55 * max(0, nn @ np.array([-.55, -.75, .35])); col = tuple(int(c * sh) for c in pal[kit.MATS[m]])
        tris.append((q[:, 1].mean(), np.stack([q[:, 0] / q[:, 1] * F + CX, HY - q[:, 2] / q[:, 1] * F], 1), col))
tris.sort(key=lambda t: -t[0]); S = 2; im = np.zeros((H_ * S, W_ * S, 3), np.uint8); im[:] = (90, 40, 20)
for _, q, c in tris: cv2.fillPoly(im, [np.round(q * S * 16).astype(np.int32)], c, cv2.LINE_8, 4)
os.makedirs(f'{ROOT}/qa/work', exist_ok=True); cv2.imwrite(f'{ROOT}/qa/work/clay_raster.png', im)
clay = cv2.resize(im, (W_, H_), interpolation=cv2.INTER_NEAREST); sky_m = np.all(clay == (90, 40, 20), -1); sky_r = cv2.imread(f'{ROOT}/assets/references/reference-1-sky-mask.png', 0) > 127
a, b = ~sky_m, ~sky_r; z = np.s_[100:660]
ov = (ref * .5).astype(np.uint8); ov[a & ~b] = (60, 60, 255); ov[b & ~a] = (255, 255, 0); cv2.imwrite(f'{ROOT}/qa/work/silhouette.png', ov)
print('faces', len(tris), 'silhouette IoU', round((a & b)[z].sum() / (a | b)[z].sum(), 4), 'extra px', int((a & ~b)[z].sum()), 'missing px', int((b & ~a)[z].sum()), round(time.time() - T0, 1), 's')
