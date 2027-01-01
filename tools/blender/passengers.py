"""Seated travellers: a remeshed body with a cloak draped over it by Blender's cloth solver, so every fold is real."""
import bpy, math, numpy as np
from mathutils import noise, Vector
def _obj(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], f); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def _capsule(a, b, ra, rb, sq=(1, 1, 1), n=14):
    a, b = np.array(a, float), np.array(b, float); t = b - a; L = np.linalg.norm(t) + 1e-6; t /= L; u = np.cross(t, [0, 1, .01]); u /= np.linalg.norm(u); w = np.cross(t, u); V = []
    for s, r in [(-ra * math.cos(p), ra * math.sin(p)) for p in np.linspace(.05, math.pi / 2, 6)] + [(L + rb * math.sin(p), rb * math.cos(p)) for p in np.linspace(0, math.pi / 2 - .05, 6)]:
        V += [a + t * s + (u * math.cos(2 * math.pi * k / n) + w * math.sin(2 * math.pi * k / n)) * r * np.array(sq) for k in range(n)]
    m = len(V) // n; F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(m - 1) for k in range(n)] + [tuple(range(n))[::-1], tuple((m - 1) * n + k for k in range(n))]; return V, F
def _join(parts):
    V, F = [], []
    for v, f in parts: o = len(V); V += v; F += [tuple(i + o for i in q) for q in f]
    return V, F
def _apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); v = np.array([p.co[:] for p in me.vertices]); f = [tuple(p.vertices) for p in me.polygons]; return v, f
def _drop(*obs):
    for o in obs: bpy.data.objects.remove(o, do_unlink=True)
def traveller(kind, seed, lod=1.0):
    """Returns [(verts, faces, part)], part in cloak | hood | skin | hair | scarf. Sits at the origin facing +x."""
    r = np.random.default_rng(seed); turn, nod, lean = r.uniform(-.35, .35), r.uniform(-.05, .12), r.uniform(-.02, .06); hx = .05 + lean
    limbs = [((0, 0, .13), (0, 0, .20), .165, .165), ((0, 0, .20), (.01 + lean, 0, .50), .155, .165), ((.01 + lean, -.13, .585), (.01 + lean, .13, .585), .085, .085), ((.02 + lean, 0, .60), (.035 + lean, 0, .76), .062, .052)]
    for s in (-1, 1): limbs += [((.02, s * .09, .13), (.42, s * .12, .15), .088, .070), ((.42, s * .12, .15), (.46, s * .12, -.16), .066, .05), ((.01 + lean, s * .185, .575), (.10 + lean, s * .25, .33), .068, .052), ((.10 + lean, s * .25, .33), (.34, s * .07, .25), .050, .042)]
    body = _obj('body', *_join([_capsule(*l) for l in limbs])); m = body.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .022; bpy.context.view_layer.update(); v, f = _apply(body); _drop(body); body = _obj('body', v, f); sm = body.modifiers.new('s', 'SMOOTH'); sm.iterations = 6
    bench = _obj('bench', *_join([([(x, y, z) for z in (-.02, .035) for x, y in ((-.16, -.6), (.14, -.6), (.14, .6), (-.16, .6))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]), ([(-1, -1, -.20), (1, -1, -.20), (1, 1, -.20), (-1, 1, -.20)], [(0, 1, 2, 3)])]))
    for o in (body, bench): c = o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = .012; o.collision.cloth_friction = 12
    nr, na = int(26 * lod ** .5), int(60 * lod ** .5); V, F = [], []
    for i in range(nr):
        t = i / (nr - 1); R = .085 + .54 * t
        for k in range(na): a = 2 * math.pi * k / na; V.append((hx - .01 + R * math.cos(a) * (.92 if math.cos(a) > 0 else .80), R * math.sin(a) * .95, .745 + .02 * math.sin(a * 5 + seed) * t - .10 * t ** 1.5 + .004 * r.normal()))
    F = [(i * na + k, (i + 1) * na + k, (i + 1) * na + (k + 1) % na, i * na + (k + 1) % na) for i in range(nr - 1) for k in range(na)]; cloak = _obj('cloak', V, F); g = cloak.vertex_groups.new(name='pin'); g.add(list(range(na * 2)), 1, 'ADD')
    c = cloak.modifiers.new('cl', 'CLOTH'); q = c.settings; q.quality = 7; q.mass = .6; q.tension_stiffness = q.compression_stiffness = 18; q.shear_stiffness = 8; q.bending_stiffness = .5; q.air_damping = 2.5; q.vertex_group_mass = 'pin'; c.collision_settings.use_self_collision = True; c.collision_settings.self_distance_min = .006; c.collision_settings.distance_min = .010; c.point_cache.frame_end = 60
    sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, 60
    for fr in range(1, 56): sc.frame_set(fr)
    sm = cloak.modifiers.new('s', 'SMOOTH'); sm.factor = .35; sm.iterations = 2; cv, cf = _apply(cloak); _drop(cloak, body, bench); sc.frame_set(1)
    # head
    cs, sn = math.cos(turn), math.sin(turn); H = np.array([hx + .012, 0, .885]); out = [(cv, cf, 'cloak')]
    def world(p): x, y, z = p; x, z = x * math.cos(nod) + z * math.sin(nod), z * math.cos(nod) - x * math.sin(nod); return H + [x * cs - y * sn, x * sn + y * cs, z]
    def shell(nu, nv, fn): V = [world(fn(u, a)) for u in np.linspace(0, 1, nu) for a in np.linspace(0, 2 * math.pi, nv, endpoint=False)]; return V, [(i * nv + k, (i + 1) * nv + k, (i + 1) * nv + (k + 1) % nv, i * nv + (k + 1) % nv) for i in range(nu - 1) for k in range(nv)]
    def skull(u, a, s=1.0): p = .04 + (math.pi - .08) * u; x, y, z = .098 * math.sin(p) * math.cos(a), .078 * math.sin(p) * math.sin(a), .122 * math.cos(p); jaw = max(0, -z / .122); y *= 1 - .22 * jaw; x *= 1 - .10 * jaw * (math.cos(a) < 0); x += .020 * math.exp(-((z + .012) / .022) ** 2) * max(0, math.cos(a)) ** 14; return x * s, y * s, z * s
    out.append((*shell(16, 22, skull), 'skin')); out.append((*_join([_capsule(world((-.008, 0, -.17)), world((-.004, 0, -.08)), .050, .048)]), 'skin'))
    nz = lambda p, f, s: noise.noise(Vector((p[0] * f + seed, p[1] * f, p[2] * f * s)))
    if kind == 'hood':
        def hood(u, a):      # opening at the face, peak behind, gathers down onto the shoulders
            p = .02 + 2.55 * u; x, y, z = .136 * math.sin(min(p, 1.7)) * math.cos(a), .116 * math.sin(min(p, 1.7)) * math.sin(a), .150 * math.cos(p) if p < 2.2 else .150 * math.cos(2.2) - .10 * (p - 2.2); back = max(0, -math.cos(a)); front = max(0, math.cos(a))
            x -= .050 * back * math.exp(-((p - .95) / .55) ** 2); z += .030 * math.exp(-(p / .5) ** 2); x -= front ** 3 * .085 * math.exp(-((p - 1.5) / .55) ** 2); f = 1 + .035 * math.sin(a * 6 + u * 9 + seed) * u + .05 * nz((x, y, z), 14, .5); return x * f - .004, y * f, z
        out.append((*shell(24, 40, hood), 'hood'))
    else:
        long = {'fair': .30, 'dark': .075, 'red': .11}[kind]
        def cap(u, a): p = .03 + 2.0 * u; face = max(0, math.cos(a)) ** 1.5 * max(0, p - .85); x, y, z = skull(min(.98, p / math.pi * (1 - .34 * min(1, face * 1.6))), a, 1.11); f = 1 + .045 * math.sin(a * 17 + seed) * u + .05 * nz((x, y, z), 22, .6); return x * f - .006, y * f * 1.03, z + .006
        V, F = shell(18, 44, cap); locks = []
        for i in range(int(95 * lod ** .5)):     # separate locks break up the outline
            a = r.uniform(.95, 2 * math.pi - .95); u0 = r.uniform(.15, .62); x, y, z = cap(u0, a); w, L = r.uniform(.010, .020), long * r.uniform(.6, 1.15) + .03; sw = r.uniform(-.02, .02); pts = []
            for j in range(6): t = j / 5; d = 1 + .18 * t * (1 - t) * 4 + (.10 if kind != 'fair' else .03) * t; pts.append((x * d + sw * t * math.sin(a), y * d + sw * t, z - L * t ** 1.1 - .02 * t))
            n_ = np.array([-math.sin(a), math.cos(a), 0]); q = [world(np.array(p) + n_ * w * s_ * (1 - (j / 5) ** 2.2) + np.array([math.cos(a), math.sin(a), 0]) * .004 * (s_ == 0)) for j, p in enumerate(pts) for s_ in (-1, 0, 1)]; locks.append((q, [(j * 3 + k, j * 3 + k + 1, j * 3 + k + 4, j * 3 + k + 3) for j in range(5) for k in range(2)]))
        out.append((*_join([(V, F)] + locks), 'hair'))
    def collar(u, a): w = .5 + .5 * math.sin(a * 3 + seed); q = 2 * math.pi * u; R = .096 + .030 * math.cos(q) * (1 + .25 * w); return R * math.cos(a) * 1.02 - .010, R * math.sin(a) * 1.04, -.150 + .034 * math.sin(q) * (1 + .3 * w) + .012 * math.sin(a * 2 + seed) - .012 * math.cos(a)
    out.append((*shell(9, 34, collar), 'scarf')); return out
if __name__ == '__main__':
    import sys, time; bpy.ops.wm.read_factory_settings(use_empty=True); t = time.time(); col = dict(cloak=(.05, .05, .06), hood=(.05, .05, .06), skin=(.45, .26, .17), hair=(.35, .24, .12), scarf=(.20, .03, .03))
    for i, k in enumerate(('dark', 'fair', 'hood', 'red')):
        for v, f, part in traveller(k, i + 3):
            o = _obj(part, v + np.array([0, i * 1.25, 0]) if isinstance(v, np.ndarray) else np.array(v) + [0, i * 1.25, 0], f); m = bpy.data.materials.new(part); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (*[min(1, c * 2.5) for c in col[part]], 1); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    print('sim', round(time.time() - t, 1)); sc = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.location = (-5.2, 1.0, 1.5); cam.rotation_euler = (math.radians(80), 0, math.radians(-90 + 8)); cam.data.lens = 42; sc.collection.objects.link(cam); sc.camera = cam
    for loc, e, c in (((-3, -3, 3), 260, (1, .75, .5)), ((-2, 5, 2), 120, (.5, .7, 1))): l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.size = 1; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector((0, 1.8, .5)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.render.resolution_x, sc.render.resolution_y = 1200, 460; sc.render.filepath = sys.argv[1]; sc.view_settings.view_transform = 'Standard'; bpy.ops.render.render(write_still=True)
