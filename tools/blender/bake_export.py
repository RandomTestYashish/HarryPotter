"""Stage 2 - bake the uplighting with Cycles into a lightmap and export the web GLB.
   python tools/blender/bake_export.py [resolution] [samples]"""
import bpy, os, sys, time, math, numpy as np
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..')
RES = int(sys.argv[1]) if len(sys.argv) > 1 else 2048; SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 8
bpy.ops.wm.open_mainfile(filepath=f'{ROOT}/assets/models/castle.blend'); sc = bpy.context.scene; T = time.time()
gf = f'{ROOT}/tools/blender/light_gain.json'          # written by tools/qa/balance_lights.py
if os.path.exists(gf):
    import json
    for k, g in json.load(open(gf)).items():
        if k in bpy.data.lights: bpy.data.lights[k].energy *= g
C = bpy.data.collections['Castle']; bpy.data.collections['Vegetation'].hide_render = True
def join(names, new):
    bpy.ops.object.select_all(action='DESELECT'); cp = []
    for o in names:
        q = o.copy(); q.data = o.data.copy(); sc.collection.objects.link(q); q.select_set(True); cp.append(q)
    bpy.context.view_layer.objects.active = cp[0]
    if len(cp) > 1: bpy.ops.object.join()
    a = bpy.context.view_layer.objects.active; a.name = new; a.data.name = new; return a
src = list(C.objects)
castle = join([o for o in src if o.name not in ('Crag', 'Hill_Far', 'Windows')], 'Castle_Web'); crag = join([o for o in src if o.name in ('Crag',)], 'Crag_Web')
win = join([o for o in src if o.name == 'Windows'], 'Windows_Web'); hill = join([o for o in src if o.name == 'Hill_Far'], 'Hill_Web')
C.hide_render = True
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.max_bounces = 3; cy.diffuse_bounces = 2; cy.use_denoising = False
sc.render.bake.use_pass_direct = sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False; sc.render.bake.margin = 6
def unfold(me, uv, limit=math.cos(math.radians(42))):
    """One flat island per patch of like-facing, connected faces. Unlike Smart UV Project it never folds a patch onto itself."""
    edges = {}; N = [np.array(p.normal[:]) for p in me.polygons]; seen = np.zeros(len(N), bool); order = np.argsort([-p.area for p in me.polygons]); row = 0
    for p in me.polygons:
        for k in p.edge_keys: edges.setdefault(k, []).append(p.index)
    for seed in order:
        if seen[seed]: continue
        n = N[seed]; seen[seed] = True; patch, todo = [seed], [seed]
        while todo:
            for k in me.polygons[todo.pop()].edge_keys:
                for f in edges[k]:
                    if not seen[f] and N[f] @ n > limit: seen[f] = True; patch.append(f); todo.append(f)
        a = np.cross(n, [0, 0, 1]) if abs(n[2]) < .9 else np.array([1., 0, 0]); a /= np.linalg.norm(a) + 1e-9; b = np.cross(a, n); off = (row % 400) * 60., (row // 400) * 60.; row += 1; c0 = np.array(me.polygons[seed].center[:])
        for f in patch:
            for l, v in zip(me.polygons[f].loop_indices, me.polygons[f].vertices): q = np.array(me.vertices[v].co[:]) - c0; uv.data[l].uv = (q @ a + off[0], q @ b + off[1])
    print('lightmap islands', row)
def bake(ob, res, unwrap):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    uv = ob.data.uv_layers.new(name='Lightmap'); ob.data.uv_layers.active = uv
    if unwrap:
        unfold(ob.data, uv); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=True, margin=.0007, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    else:   # relief: planar in photo space
        co = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        li = np.empty(len(ob.data.loops), np.int32); ob.data.loops.foreach_get('vertex_index', li); q = co[li]
        px = q[:, 0] / q[:, 1] * 1800 + 836; py = 660 - q[:, 2] / q[:, 1] * 1800
        uv.data.foreach_set('uv', np.stack([(px + 920) / 3640, 1 - (py - 400) / 730], 1).clip(.001, .999).astype(np.float32).ravel())
    im = bpy.data.images.new(ob.name + '_lm', res, res, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    for m in {s.material for s in ob.material_slots}:
        nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; nt.nodes.active = n
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=6, use_clear=True, uv_layer='Lightmap')
    a = np.empty(res * res * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(res, res, 4)[::-1, :, :3]
    print(ob.name, 'baked', round(time.time() - T, 1), 's  mean', a.mean((0, 1)), 'p99', np.percentile(a, 99)); return a
import cv2
os.makedirs(f'{ROOT}/public/textures', exist_ok=True)
for ob, res, un, fn in ((castle, RES, True, 'lightmap-castle'), (crag, RES, False, 'lightmap-crag')):
    a = bake(ob, res, un); a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 1.0 if SPP > 12 else 1.6)      # a mean filter: a median would lose energy on noisy bakes
    pk = np.maximum(a.max(-1, keepdims=True), 1e-6); a = a * np.where(pk > 1, (1 + (pk - 1) / (1 + (pk - 1) / 1.6)) / pk, 1)                          # shoulder: lamps close to a wall must not burn out
    pk = np.maximum(a.max(-1, keepdims=True), 1e-6); a = a * .6 * pk ** .45                                            # grade: deepen the unlit walls so the windows carry
    e = (np.clip(a / 8, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)              # range 0..8, gamma 2.2
    cv2.imwrite(f'{ROOT}/public/textures/{fn}.webp', e[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 90])
bpy.ops.object.select_all(action='DESELECT')
for o in (castle, crag, win, hill):
    o.select_set(True)
    if o.data.uv_layers.get('UVMap'): o.data.uv_layers['UVMap'].active_render = True
for m in bpy.data.materials:                                                          # no bake targets in the GLB
    if m.node_tree:
        for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
castle.data.color_attributes.remove(castle.data.color_attributes['Col']); crag.data.color_attributes.remove(crag.data.color_attributes['Col'])
bpy.ops.export_scene.gltf(filepath=f'{ROOT}/assets/models/castle.glb', export_format='GLB', use_selection=True, export_apply=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_yup=True, export_animations=False)
print('GLB', os.path.getsize(f'{ROOT}/assets/models/castle.glb') // 1024, 'KB', round(time.time() - T, 1), 's')
