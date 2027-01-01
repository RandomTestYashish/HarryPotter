"""Rowing boats of Reference 2 as real models: clinker planking, cloaked passengers, iron-framed lanterns.
   Lantern light is baked with Cycles (shadows and bounce) into a colour attribute.  python tools/blender/build_boats.py [samples] [preview.png]"""
import bpy, math, os, sys, numpy as np
from mathutils import noise, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from passengers import traveller
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); SPP = int(sys.argv[1]) if len(sys.argv) > 1 else 64
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
WOOD, DARK, IRON, GLASS, CLOTH, SKIN, HAIR = range(7)      # material id travels in the alpha of the albedo colour
class M:
    def __init__(s): s.v, s.f, s.c = [], [], []
    def add(s, v, f, col, mid):
        o = len(s.v); s.v += [tuple(map(float, p)) for p in v]; s.f += [tuple(i + o for i in q) for q in f]; s.c += [(*col, (mid + .5) / 8)] * len(f)
    def grid(s, P, col, mid, wrap=False, var=.0):
        n, m = len(P), len(P[0]); v = [p for r in P for p in r]; f = []
        for i in range(n - 1):
            for j in range(m if wrap else m - 1): k = (j + 1) % m; f.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j))
        s.add(v, f, col, mid)
    def tube(s, pts, r, col, mid, seg=6):
        pts = [np.array(p, float) for p in pts]; R = []
        for i, p in enumerate(pts):
            t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; t /= np.linalg.norm(t) + 1e-9; a = np.cross(t, [0, .3, 1] if abs(t[2]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(t, a)
            q = r[i] if hasattr(r, '__len__') else r; R.append([p + q * (a * math.cos(2 * math.pi * k / seg) + b * math.sin(2 * math.pi * k / seg)) for k in range(seg)])
        s.grid(R, col, mid, True)
    def box(s, c, d, col, mid, yaw=0):
        c, d = np.array(c, float), np.array(d) / 2; q = [np.array([x, y, z]) * d for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; cs, sn = math.cos(yaw), math.sin(yaw)
        s.add([c + [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs, p[2]] for p in q], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)], col, mid)
def hull(m, L, beam, seg):
    """Bow at +x. Six overlapping strakes a side, inner skin, ribs, thwarts, rubbing strakes, stem and transom."""
    X = np.linspace(-1, 1, seg)
    def half(t): return beam / 2 * (1 - max(0, t) ** 2.6) ** .75 * (1 - .20 * max(0, -t) ** 2.2) + .012
    def sheer(t): return .50 + .16 * max(0, t) ** 2 + .05 * t * t
    def keel(t): return -.13 + .30 * max(0, t) ** 4 + .05 * max(0, -t) ** 3
    def pt(t, u, off=0):      # u: 0 keel .. 1 sheer
        a = u * math.pi / 2 * .96; h, k, g = half(t), keel(t), sheer(t); return np.array([t * L / 2 + (.10 * u * max(0, t) ** 3), (h * math.sin(a) ** .72) + off, k + (g - k) * (1 - math.cos(a) ** .9) if False else k + (g - k) * u ** 1.45])
    rng = np.random.default_rng(4)
    for side in (1, -1):
        for k in range(6):
            u0, u1 = k / 6, (k + 1) / 6 + .012; tone = rng.uniform(.82, 1.12); col = np.array([.235, .140, .076]) * tone if k > 1 else np.array([.13, .078, .045]) * tone
            rows = [[pt(t, u, o) * [1, side, 1] for t in X] for u, o in ((u0, .030), (u0 + .004, .034), ((u0 + u1) / 2, .024), (u1, .012))]; m.grid(rows, col, WOOD)
        m.grid([[pt(t, u, -.022) * [1, side, 1] for t in X] for u in np.linspace(.05, .99, 7)], (.20, .105, .05), WOOD)
        for off, r, col in ((.036, .030, (.32, .20, .11)), (-.03, .022, (.33, .18, .085))): m.tube([pt(t, 1, off) * [1, side, 1] + [0, 0, .012] for t in X], r, col, WOOD, 6)
        for t in np.linspace(-.82, .74, 9): m.tube([pt(t, u, -.034) * [1, side, 1] for u in np.linspace(.08, .98, 6)], .016, (.24, .125, .06), WOOD, 5)
    m.tube([(L / 2 * .985, 0, keel(1) - .02), (L / 2 + .05, 0, .32), (L / 2 + .13, 0, sheer(1) + .10)], (.035, .04, .03), (.28, .15, .07), WOOD, 8)
    m.grid([[(-L / 2 - .01, y * half(-1) * math.sin(max(.02, u) * math.pi / 2 * .96) ** .72, keel(-1) + (sheer(-1) - keel(-1)) * u ** 1.45) for y in np.linspace(-1, 1, 9)] for u in np.linspace(0.02, 1, 7)], (.27, .14, .065), WOOD)
    for y in np.linspace(-.42, .42, 5): m.box((-.15, y * beam * .62, .085), (L * .60, beam * .10, .018), (.19, .10, .05), WOOD)
    for t in (-.66, -.22, .20, .58): m.box((t * L / 2, 0, .30), (.24, 2 * half(t) * .93, .035), (.33, .18, .085), WOOD)
    return half, sheer
PEOPLE = {}
TONE = dict(cloak=[(.060, .062, .074), (.074, .060, .050), (.050, .062, .072), (.080, .070, .056)], scarf=[(.17, .030, .022), (.15, .105, .028), (.030, .085, .055), (.045, .070, .150)], hair=dict(dark=(.040, .027, .018), fair=(.46, .35, .20), red=(.21, .070, .024), hood=(0, 0, 0)), skin=(.42, .245, .165))
def person(m, x, y, z, yaw, size, kind, seed, lod=1.0):
    """Places one simulated traveller; each is draped once and reused."""
    if (kind, seed % 2, lod) not in PEOPLE: PEOPLE[kind, seed % 2, lod] = traveller(kind, seed % 2 * 5 + len(kind), lod)
    cs, sn = math.cos(yaw), math.sin(yaw); tone = TONE['cloak'][seed % 4]
    for v, f, part in PEOPLE[kind, seed % 2, lod]:
        col = {'cloak': tone, 'hood': tone, 'scarf': TONE['scarf'][(seed * 3 + len(kind)) % 4] if kind != 'hood' else tone, 'skin': TONE['skin'], 'hair': TONE['hair'][kind]}[part]
        m.add([(x + size * (p[0] * cs - p[1] * sn), y + size * (p[0] * sn + p[1] * cs), z + size * p[2]) for p in v], f, col, {'cloak': CLOTH, 'hood': CLOTH, 'scarf': CLOTH, 'skin': SKIN, 'hair': HAIR}[part])
def lantern(m, p, s, glow):
    p = np.array(p, float); ring = lambda r, z, n=6: [p + [r * s * math.cos(2 * math.pi * i / n), r * s * math.sin(2 * math.pi * i / n), z * s] for i in range(n)]
    m.grid([ring(.060, -.09), ring(.068, -.03), ring(.070, .02), ring(.064, .085)], (1, .60, .22), GLASS, True)
    m.grid([ring(.004, -.118), ring(.088, -.118), ring(.088, -.095), ring(.004, -.092)], (.035, .028, .022), IRON, True)
    m.grid([ring(.086, .086), ring(.086, .098), ring(.050, .135), ring(.030, .170), ring(.034, .178), ring(.003, .200)], (.045, .034, .025), IRON, True)
    for i in range(6): a = 2 * math.pi * i / 6; m.tube([p + [.074 * s * math.cos(a), .074 * s * math.sin(a), z * s] for z in (-.1, 0, .09)], .006 * s, (.035, .028, .022), IRON, 4)
    m.tube([p + [.032 * s * math.cos(a), 0, (.205 + .032 * math.sin(a)) * s] for a in np.linspace(0, 2 * math.pi, 9)], .005 * s, (.035, .028, .022), IRON, 4); glow.append(p)
BOATS = {}
def boat(name, L, beam, crew, lamps, seg=34, lod=1.0):
    m, glow = M(), []; half, sheer = hull(m, L, beam, seg)
    for i, (x, y, yaw, size, kind) in enumerate(crew): person(m, x, y, .10, yaw, size * 1.30, kind, i + len(name), lod)
    for x, y, h, out, s in lamps:          # iron crook from the gunwale, lantern hanging from its tip
        b = np.array([x, y, .50]); tip = np.array([x + out, y * (1.75 if abs(y) > .3 else 1.0), h + .26 * s])
        m.tube([b, b + [out * .12, 0, (tip[2] - .5) * .6], b + [out * .45, 0, (tip[2] - .5) * 1.0], tip + [-.03 * np.sign(out), 0, .035], tip], (.013, .012, .010, .008, .006), (.05, .036, .025), IRON, 5); lantern(m, tip - [0, 0, .235 * s], s, glow)
    me = bpy.data.meshes.new(name); me.from_pydata(m.v, [], m.f); me.validate(); a = me.color_attributes.new('Albedo', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.array([c for f, c in zip(m.f, m.c) for _ in f], np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(42)); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); BOATS[name] = (ob, glow); return ob
E1 = [(-1.28, .0, .10, 1.02, 'dark'), (-.42, .04, -.14, 1.10, 'fair'), (.52, -.03, .08, .98, 'hood')]
boat('Boat_Large', 5.2, 1.36, E1, [(2.32, .14, .86, .52, 1.5), (1.72, -.44, .92, .34, 1.6), (-2.05, -.50, .84, -.26, 1.45)])
boat('Boat_Small', 4.1, 1.26, [(-.95, .16, .2, 1.0, 'hood'), (-.30, -.17, -.2, .96, 'dark'), (.55, .05, .05, .90, 'red')], [(1.80, .14, .86, .44, 1.5), (1.30, -.44, .92, .30, 1.5)])
boat('Boat_Far', 4.1, 1.26, [(-.95, .12, .2, 1.0, 'hood'), (-.10, -.12, -.2, .96, 'dark'), (.62, .05, .05, .90, 'hood')], [(1.80, .14, .86, .44, 1.6), (-1.62, -.46, .86, -.24, 1.5)], seg=14, lod=.30)
mat = bpy.data.materials.new('boat'); mat.use_nodes = True; nt = mat.node_tree; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Albedo'; nt.links.new(at.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color']); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8
gm = bpy.data.materials.new('lampglass'); gm.use_nodes = True; gb = gm.node_tree.nodes['Principled BSDF']; gb.inputs['Emission Color'].default_value = (1, .55, .18, 1); gb.inputs['Emission Strength'].default_value = 9
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.max_bounces = 4; w = bpy.data.worlds.new('n'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.03, .06, .12, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .10; sc.world = w
for i, (name, (ob, glow)) in enumerate(BOATS.items()):
    me = ob.data; me.materials.append(mat); me.materials.append(gm); alb = np.empty(len(me.loops) * 4, np.float32); me.color_attributes['Albedo'].data.foreach_get('color', alb); alb = alb.reshape(-1, 4); st = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', st)
    me.polygons.foreach_set('material_index', (np.abs(alb[st, 3] - (GLASS + .5) / 8) < .01).astype(np.int32)); ob.location = (0, i * 60, 0)
    for p in glow:
        l = bpy.data.lights.new('lamp', 'POINT'); l.color = (1, .50, .15); l.energy = 30; l.shadow_soft_size = .07; o = bpy.data.objects.new('lamp', l); o.location = Vector(p) + Vector((0, i * 60, .0)); sc.collection.objects.link(o); l.use_shadow = True
    for p in glow:
        l = bpy.data.lights.new('water_bounce', 'AREA'); l.color = (1, .46, .13); l.energy = 9; l.size = 1.1; o = bpy.data.objects.new('water_bounce', l); sd = np.sign(p[1]) or 1; o.location = (p[0] * .8, i * 60 + sd * 1.5, -.25); o.rotation_euler = Vector((0, -sd * 1.5, .55)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    ob.visible_shadow = True; at2 = me.color_attributes.new('Light', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = at2
    # glass must not shut the lamp in
bpy.context.view_layer.update()
for m_ in (gm,):       # transparent to shadow rays
    nt = m_.node_tree; out = nt.nodes['Material Output']; tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader'); lp = nt.nodes.new('ShaderNodeLightPath'); nt.links.new(lp.outputs['Is Shadow Ray'], mx.inputs[0]); nt.links.new(gb.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
if len(sys.argv) > 2:
    cam = bpy.data.cameras.new('c'); cam.lens = 60; co = bpy.data.objects.new('c', cam); co.location = (-.2, -9.5, 2.6); co.rotation_euler = (math.radians(78), 0, 0); sc.collection.objects.link(co); sc.camera = co; sc.render.resolution_x, sc.render.resolution_y = 1100, 520; sc.cycles.samples = 24; sc.view_settings.view_transform = 'Standard'; BOATS['Boat_Large'][0].rotation_euler[2] = math.pi + .12
    sc.render.filepath = sys.argv[2]; bpy.ops.render.render(write_still=True); BOATS['Boat_Large'][0].rotation_euler[2] = 0; sc.cycles.samples = SPP
    if len(sys.argv) > 3: sys.exit()
sc.render.bake.target = 'VERTEX_COLORS'; sc.render.bake.use_pass_color = False
for name, (ob, glow) in BOATS.items():
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS'); d = ob.data.color_attributes['Light']; a = np.empty(len(d.data) * 4, np.float32); d.data.foreach_get('color', a); print(name, len(ob.data.polygons), 'faces; light p50/p99', np.percentile(a.reshape(-1, 4)[:, 0], [50, 99]))
bpy.ops.wm.save_as_mainfile(filepath=f'{ROOT}/assets/models/boats.blend', compress=True)
# runtime file: plain little-endian buffers, no loader extensions needed
import json; meta, blob = {}, b''
for name, (ob, glow) in BOATS.items():
    me = ob.data; me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', T); LV = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', LV); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    nr = np.array([c.vector[:] for c in me.corner_normals], np.float32); al = np.empty(len(me.loops) * 4, np.float32); me.color_attributes['Albedo'].data.foreach_get('color', al); al = al.reshape(-1, 4); li = np.empty(len(me.vertices) * 4, np.float32); me.color_attributes['Light'].data.foreach_get('color', li); li = li.reshape(-1, 4)[:, :3]
    pack = np.concatenate([co[LV], nr], 1); key = np.concatenate([LV[:, None], np.round(nr * 60).astype(np.int32), np.round(al * 255).astype(np.int32)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    p, nn = pack[first, :3], pack[first, 3:]; sw = lambda q: np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1); e = lambda q: np.round(np.clip(q, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    A = np.concatenate([e(al[first, :3]), np.round(al[first, 3:] * 255).astype(np.uint8)], 1); B = np.concatenate([e(li[LV[first]] / 12), np.full((len(first), 1), 255, np.uint8)], 1); idx = inv[T].astype(np.uint32)
    part = {}
    for k_, arr in dict(position=sw(p).astype('<f4'), normal=np.round(np.concatenate([sw(nn), np.zeros((len(nn), 1))], 1) * 127).astype(np.int8), albedo=A, light=B, index=idx.astype('<u4')).items(): part[k_] = [len(blob), int(arr.size)]; blob += arr.tobytes(); blob += b'\0' * (-len(blob) % 4)
    part['lamps'] = [[round(float(q[0]), 3), round(float(q[2]), 3), round(float(-q[1]), 3)] for q in glow]; meta[name] = part; print(name, len(first), 'verts', len(idx) // 3, 'tris')
open(f'{ROOT}/public/models/boats.bin', 'wb').write(blob); json.dump(meta, open(f'{ROOT}/public/models/boats.json', 'w')); print('boats.bin', len(blob) // 1024, 'KB')
