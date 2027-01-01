"""Trees with trunks, limbs and leaf sprays. Three species plus a shrub, and the leaf atlas they share.
   python tools/blender/build_trees.py   -> public/models/trees.bin/json, public/textures/leaves.webp, assets/models/trees.blend"""
import cv2, json, math, os, numpy as np
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); rng = np.random.default_rng(21); Q = 1024
def leaf(im, al, x, y, ang, L, W, tone, notch=0):
    t = np.linspace(0, 1, 15); w = W * np.sin(np.pi * t ** .8) ** .9 * (1 + notch * np.sin(t * 26)); c, s = math.cos(ang), math.sin(ang); up = np.stack([x + c * L * t - s * w, y + s * L * t + c * w], 1); dn = np.stack([x + c * L * t + s * w, y + s * L * t - c * w], 1); poly = np.concatenate([up, dn[::-1]])
    for k, (off, mul) in enumerate(((5, .30), (0, 1))):
        q = np.round((poly + [off, off]) * 16).astype(np.int32); cv2.fillPoly(im, [q], tuple(float(v * mul) for v in tone), cv2.LINE_AA, 4)
        if k == 0: continue
        half = np.round(np.concatenate([up, np.stack([x + c * L * t, y + s * L * t], 1)[::-1]]) * 16).astype(np.int32); cv2.fillPoly(im, [half], tuple(float(v * .78) for v in tone), cv2.LINE_AA, 4); cv2.line(im, (int(x * 16), int(y * 16)), (int((x + c * L * .92) * 16), int((y + s * L * .92) * 16)), tuple(float(v * 1.35) for v in tone), 2, cv2.LINE_AA, 4)
    cv2.fillPoly(al, [np.round(poly * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
def spray(kind):
    im, al = np.zeros((Q, Q, 3), np.float32), np.zeros((Q, Q), np.uint8); base = np.array([.30, .62, .40]) * 255     # BGR, tinted at run time
    def twig(x, y, a, L, r, depth):
        n = 9; px = [(x, y)]
        for i in range(n): a += rng.normal() * .10; x += math.cos(a) * L / n; y += math.sin(a) * L / n; px.append((x, y))
        for i in range(n): cv2.line(im, tuple(int(v) for v in px[i]), tuple(int(v) for v in px[i + 1]), (34, 48, 62), max(1, int(r * (1 - i / n) + 1)), cv2.LINE_AA); cv2.line(al, tuple(int(v) for v in px[i]), tuple(int(v) for v in px[i + 1]), 255, max(1, int(r * (1 - i / n) + 1)), cv2.LINE_AA)
        if depth:
            for i in range(1, n): twig(*px[i], a + (1 if i % 2 else -1) * rng.uniform(.55, 1.0), L * (.62 - .32 * i / n), r * .55, depth - 1)
        if not depth or kind != 'fir':
            for i in range(1, n + 1):
                for sd in (-1, 1): leaf(im, al, *px[i], a + sd * rng.uniform(.35, 1.1), rng.uniform(62, 104) * (1 if kind == 'oak' else .78), rng.uniform(15, 25) * (1 if kind == 'oak' else .62), base * rng.uniform(.55, 1.25) * [1, 1, rng.uniform(.75, 1.25)], .18 if kind == 'oak' else 0)
    if kind == 'fir':
        cv2.line(im, (Q // 2, Q - 8), (Q // 2, 30), (30, 44, 58), 9, cv2.LINE_AA); cv2.line(al, (Q // 2, Q - 8), (Q // 2, 30), 255, 9, cv2.LINE_AA)
        for y in range(Q - 30, 30, -26):
            t = 1 - y / Q; L = 470 * (1 - t) ** .75 + 30
            for sd in (-1, 1):
                ex, ey = Q / 2 + sd * L * .93, y - L * .42; cv2.line(im, (Q // 2, y), (int(ex), int(ey)), (32, 46, 58), 4, cv2.LINE_AA); cv2.line(al, (Q // 2, y), (int(ex), int(ey)), 255, 4, cv2.LINE_AA)
                for k in np.arange(.06, 1, 9 / L):
                    x0, y0 = Q / 2 + (ex - Q / 2) * k, y + (ey - y) * k; ln = 34 * (1 - .5 * k)
                    for a in (-.95, -2.5): aa = (a if sd > 0 else a) + rng.normal() * .12; tone = tuple(float(v) for v in base * rng.uniform(.5, 1.15) * [.95, .85, .7]); p1 = (int(x0), int(y0)); p2 = (int(x0 + math.cos(aa) * ln), int(y0 + math.sin(aa) * ln)); cv2.line(im, p1, p2, tone, 4, cv2.LINE_AA); cv2.line(al, p1, p2, 255, 4, cv2.LINE_AA)
    else:
        for a in (-math.pi / 2, -math.pi / 2 - .62, -math.pi / 2 + .62): twig(Q / 2, Q - 12, a, Q * (.80 if a == -math.pi / 2 else .62), 11, 1)
    idx = cv2.distanceTransform((al < 40).astype(np.uint8), cv2.DIST_L2, 5); blur = cv2.GaussianBlur(im, (0, 0), 14) / np.maximum(cv2.GaussianBlur((al > 40).astype(np.float32), (0, 0), 14), .05)[..., None]; im = np.where((al > 20)[..., None], im, blur); return np.dstack([im, al])
bark = np.zeros((Q, Q, 4), np.float32); g = cv2.resize(rng.normal(size=(40, 190)).astype(np.float32), (Q, Q), interpolation=cv2.INTER_CUBIC) + .6 * cv2.resize(rng.normal(size=(130, 420)).astype(np.float32), (Q, Q), interpolation=cv2.INTER_CUBIC); bark[..., :3] = np.array([64, 84, 104]) * np.clip(.62 + .30 * g, .12, 1.3)[..., None]; bark[..., 3] = 255
atlas = np.vstack([np.hstack([spray('oak'), spray('ash')]), np.hstack([spray('fir'), bark])]); atlas = np.clip(atlas, 0, 255).astype(np.uint8); cv2.imwrite(f'{ROOT}/public/textures/leaves.webp', cv2.resize(atlas, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 88])
CELL = dict(oak=(0, 0), ash=(1, 0), fir=(0, 1), bark=(1, 1))
class T:
    def __init__(s): s.p, s.n, s.u, s.a, s.i = [], [], [], [], []
    def vert(s, p, n, c, u, v, ao): cx, cy = CELL[c]; e = .012; s.p.append(p); s.n.append(n); s.u.append(((cx + e + (1 - 2 * e) * u) / 2, (cy + e + (1 - 2 * e) * v) / 2)); s.a.append(ao); return len(s.p) - 1
    def limb(s, pts, r, seg):
        ring = []
        for i, p in enumerate(pts):
            t = pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]; t = t / (np.linalg.norm(t) + 1e-9); a = np.cross(t, [.31, .2, .93]); a /= np.linalg.norm(a) + 1e-9; b = np.cross(t, a); ring.append([s.vert(p + r[i] * (a * math.cos(q) + b * math.sin(q)), a * math.cos(q) + b * math.sin(q), 'bark', (k / seg), (i * .37) % 1, .55 + .3 * min(1, p[1])) for k in range(seg + 1) for q in [2 * math.pi * k / seg]])
        for A, B in zip(ring, ring[1:]):
            for k in range(seg): s.i += [A[k], B[k], A[k + 1], A[k + 1], B[k], B[k + 1]]
    def card(s, p, d, size, cell, c0, rad):
        d = d / (np.linalg.norm(d) + 1e-9); side = np.cross(d, rng.normal(size=3)); side /= np.linalg.norm(side) + 1e-9; nn = np.cross(side, d); w = size * .5; V = []
        for u, v, q in ((0, 1, p - side * w), (1, 1, p + side * w), (1, 0, p + side * w + d * size + nn * size * .16), (0, 0, p - side * w + d * size + nn * size * .16)):
            o = (q - c0) / rad; m = np.linalg.norm(o); V.append(s.vert(q, o / (m + 1e-6) * .8 + nn * .25, cell, u, v, float(np.clip(.22 + .80 * m ** 1.5 + .12 * o[1], .15, 1))))
        s.i += [V[0], V[1], V[2], V[0], V[2], V[3]]
def broad(cell, spread, clear, cards, size, seed):
    global rng; rng = np.random.default_rng(seed); t = T(); tips = []
    def grow(p, d, L, r, lv):
        n = 5 if lv else 7; pts, rad = [p], [r]; d = d / np.linalg.norm(d)
        for i in range(n): d = d + rng.normal(size=3) * (.10 if lv == 0 else .17) + np.array([0, .05 if lv else .02, 0]); d /= np.linalg.norm(d); pts.append(pts[-1] + d * L / n); rad.append(r * (1 - (i + 1) / n * .55))
        if lv < 2: t.limb(pts, rad, 6 if lv == 0 else 3)
        if lv >= 2: tips.extend([(pts[k], d) for k in range(2, n + 1)])
        if lv < 3:
            for k in range({0: 9, 1: 5, 2: 3}[lv]):
                f = clear + (1 - clear) * (k + .6) / {0: 9, 1: 5, 2: 3}[lv] if lv == 0 else .30 + .7 * (k + .5) / {1: 5, 2: 3}[lv]; j = min(n - 1, int(f * n)); q = pts[j] + (pts[j + 1] - pts[j]) * (f * n - j); a = k * 2.4 + rng.uniform(-.4, .4); out = np.array([math.cos(a), 0, math.sin(a)]); nd = d * .45 + out * spread + np.array([0, .30, 0]) if lv == 0 else d * .75 + rng.normal(size=3) * .62
                grow(q, nd, L * ({0: .58, 1: .58, 2: .55}[lv]) * (1.05 - .45 * (f if lv == 0 else 0)), rad[j] * .58, lv + 1)
    grow(np.array([0., -.04, 0.]), np.array([.03, 1., .02]), .66, .030, 0); P_ = np.array([q for q, _ in tips]); c0 = P_.mean(0); R = np.percentile(np.linalg.norm(P_ - c0, axis=1), 92)
    for k in rng.choice(len(tips), min(cards, len(tips)), replace=False): q, d = tips[k]; o = q - c0; t.card(q - d * size * .2, d * .5 + o / R * .7 + rng.normal(size=3) * .45, size * rng.uniform(.75, 1.25), cell, c0, R)
    return t
def fir(seed):
    global rng; rng = np.random.default_rng(seed); t = T(); H = np.array([0, 1., 0]); t.limb([H * y - [0, .04, 0] for y in np.linspace(0, 1, 8)], list(np.linspace(.020, .002, 8)), 6)
    for i in range(30):
        y = .07 + .89 * (i / 29) ** .95; L = .27 * (1 - y) ** .82 + .025; m = 8 if y < .6 else 6
        for k in range(m):
            a = 2 * math.pi * k / m + i * 1.3 + rng.uniform(-.2, .2); out = np.array([math.cos(a), 0, math.sin(a)]); d = out + H * (-.34 + .55 * y) + rng.normal(size=3) * .06; p = H * y; d /= np.linalg.norm(d); side = np.cross(d, H); side /= np.linalg.norm(side); w = L * .44; V = []
            for u, v, q, o in ((0, 1, p - side * w, 0), (1, 1, p + side * w, 0), (1, 0, p + side * w + d * L, 1), (0, 0, p - side * w + d * L - H * L * .04, 1)): V.append(t.vert(q, out * .7 + H * .65, 'fir', u, v, .22 + .78 * o))
            t.i += [V[0], V[1], V[2], V[0], V[2], V[3]]; up = np.cross(side, d); V = []          # a second blade on edge gives the bough thickness
            for u, v, q, o in ((0, 1, p - up * w * .55, 0), (1, 1, p + up * w * .55, 0), (1, 0, p + up * w * .45 + d * L, 1), (0, 0, p - up * w * .75 + d * L, 1)): V.append(t.vert(q, out * .8 + H * .4, 'fir', u, v, .18 + .74 * o))
            t.i += [V[0], V[1], V[2], V[0], V[2], V[3]]
    return t
def shrub(seed):
    global rng; rng = np.random.default_rng(seed); t = T()
    for i in range(34): a = rng.uniform(0, 6.283); e = rng.uniform(.15, 1.3); d = np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)]); t.card(d * rng.uniform(.0, .32), d + rng.normal(size=3) * .25, rng.uniform(.34, .52), 'ash' if i % 2 else 'oak', np.array([0, .1, 0]), .62)
    return t
KINDS = dict(oak=broad('oak', .95, .34, 230, .215, 5), ash=broad('ash', .62, .30, 230, .195, 9), elm=broad('oak', .78, .26, 220, .200, 14), fir=fir(3), shrub=shrub(8)); meta, blob = {}, b''
for name, t in KINDS.items():
    p = np.array(t.p); top = p[:, 1].max(); p = p / top; n = np.array(t.n); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; part = {}
    for k, arr in dict(position=p.astype('<f4'), normal=np.round(np.c_[n, np.zeros(len(n))] * 127).astype(np.int8), uv=np.round(np.array(t.u) * 65535).astype('<u2'), ao=np.round(np.c_[np.array(t.a), np.zeros((len(p), 3))] * 255).clip(0, 255).astype(np.uint8), index=np.array(t.i, '<u2' if len(p) < 65536 else '<u4')).items(): part[k] = [len(blob), int(arr.size)]; blob += arr.tobytes(); blob += b'\0' * (-len(blob) % 4)
    meta[name] = part; print(name, len(p), 'verts', len(t.i) // 3, 'tris')
open(f'{ROOT}/public/models/trees.bin', 'wb').write(blob); json.dump(meta, open(f'{ROOT}/public/models/trees.json', 'w')); print(len(blob) // 1024, 'KB')
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True); img = bpy.data.images.load(f'{ROOT}/public/textures/leaves.webp'); img.pack(); M = bpy.data.materials.new('leaves'); M.use_nodes = True; nt = M.node_tree; tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img; b = nt.nodes['Principled BSDF']; nt.links.new(tx.outputs[0], b.inputs['Base Color']); nt.links.new(tx.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .8
for i, (name, t) in enumerate(KINDS.items()):
    p = np.array(t.p); p = p / p[:, 1].max(); me = bpy.data.meshes.new(name); me.from_pydata([(float(x + i * 1.05), float(-z), float(y)) for x, y, z in p], [], [tuple(t.i[k:k + 3]) for k in range(0, len(t.i), 3)]); uv = me.uv_layers.new(); uv.data.foreach_set('uv', np.array([(t.u[l.vertex_index][0], 1 - t.u[l.vertex_index][1]) for l in me.loops], np.float32).ravel()); me.materials.append(M); bpy.context.scene.collection.objects.link(bpy.data.objects.new(name, me))
bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/assets/models/trees.blend', compress=True)
import sys
if len(sys.argv) > 1:
    sc = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.location = (2.1, -6.2, .75); cam.rotation_euler = (math.radians(88), 0, 0); cam.data.lens = 40; sc.collection.objects.link(cam); sc.camera = cam; w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.25, .33, .45, 1); sc.world = w
    l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 3; l.rotation_euler = (.7, .3, .4); sc.collection.objects.link(l); sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.transparent_max_bounces = 24; sc.render.resolution_x, sc.render.resolution_y = 1400, 400; sc.render.filepath = sys.argv[1]; bpy.ops.render.render(write_still=True)
