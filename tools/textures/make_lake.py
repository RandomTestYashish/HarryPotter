"""Cut the lake, the far bank and the lantern boats out of Reference 2 for the scrolled view.
   Photo-space mapping (Reference 1 pixels): x = 1.591 * x2 + 7.7,  y = 1.591 * y2 - 880"""
import cv2, numpy as np, os
from scipy import ndimage as ndi
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); OUT = f'{ROOT}/public/textures'
ref = cv2.imread(f'{ROOT}/assets/references/reference-2-environment.jpg').astype(np.float32); H, W = ref.shape[:2]; rng = np.random.default_rng(5)
K, OX, OY = 1.591, 7.7, -880.0; X0, Y0, X1, Y1 = -900, 850, 2600, 1800
BOATS = dict(
    a=[(-3, 1268), (-3, 1206), (12, 1199), (34, 1197), (42, 1212), (50, 1217), (64, 1216), (66, 1238), (50, 1246), (42, 1262)],
    b=[(127, 1246), (127, 1222), (136, 1212), (146, 1222), (149, 1216), (163, 1205), (165, 1186), (175, 1179), (187, 1185), (192, 1193), (205, 1203), (212, 1220), (214, 1244), (212, 1262), (180, 1265), (146, 1262), (142, 1250)],
    c=[(210, 1258), (211, 1238), (229, 1222), (232, 1198), (238, 1186), (257, 1186), (264, 1204), (274, 1200), (276, 1187), (294, 1187), (308, 1193), (316, 1208), (324, 1208), (340, 1203), (351, 1220), (351, 1242), (341, 1248), (335, 1270), (230, 1270), (214, 1264)],
    d=[(555, 1228), (555, 1198), (568, 1176), (581, 1177), (595, 1204), (601, 1194), (606, 1174), (624, 1171), (646, 1198), (650, 1186), (660, 1164), (667, 1145), (685, 1135), (701, 1147), (705, 1166), (715, 1168), (718, 1145), (735, 1135), (753, 1144), (762, 1164), (776, 1178), (779, 1162), (800, 1157), (815, 1174), (823, 1194), (834, 1191), (849, 1213), (850, 1231), (874, 1233), (881, 1250), (870, 1260), (864, 1280), (700, 1281), (598, 1268), (586, 1236)])
mask = np.zeros((H, W), np.uint8)
for p in BOATS.values(): cv2.fillPoly(mask, [np.array(p, np.int32)], 255, cv2.LINE_AA)
# boats: cut from the 4x upscale (reference-2-boats-4x.png, rows 1110..1310), packed one above the other
big = cv2.imread(f'{ROOT}/assets/references/reference-2-boats-4x.png').astype(np.float32)
CUT = dict(   # outlines in 4x pixels: offset, then hull with passengers, then loose lanterns
    d=((2180, 60), [[(168, 395), (180, 360), (232, 330), (245, 265), (262, 240), (262, 210), (290, 204), (370, 285), (430, 360), (430, 290), (440, 220), (480, 180), (500, 150), (500, 85), (530, 62), (575, 60), (604, 90), (602, 150), (640, 175), (662, 215), (690, 205), (700, 190), (688, 165), (690, 145), (712, 140), (715, 90), (745, 62), (790, 62), (818, 90), (828, 140), (852, 170), (850, 185), (890, 215), (915, 265), (935, 240), (945, 180), (980, 155), (1008, 135), (1058, 165), (1066, 235), (1090, 265), (1115, 330), (1128, 340), (1135, 305), (1150, 290), (1170, 320), (1175, 375), (1195, 400), (1198, 440), (1295, 450), (1312, 490), (1290, 505), (1262, 595), (900, 600), (600, 600), (590, 572), (430, 560), (330, 585), (250, 575), (215, 530), (192, 440), (168, 405)],
                    [(70, 395), (68, 330), (95, 275), (108, 240), (112, 215), (125, 228), (150, 265), (180, 320), (198, 350), (180, 365), (150, 330), (148, 390), (120, 398)]]),
    c=((460, -400), [[(396, 920), (415, 895), (440, 875), (468, 870), (468, 820), (490, 770), (486, 740), (500, 720), (540, 716), (562, 735), (560, 780), (600, 810), (650, 780), (648, 745), (668, 718), (700, 716), (722, 740), (740, 740), (770, 750), (782, 790), (805, 825), (812, 860), (815, 905), (910, 905), (912, 925), (890, 1005), (886, 1025), (470, 1025), (410, 1005), (400, 940)],
                     [(812, 907), (808, 870), (830, 835), (835, 812), (842, 838), (862, 868), (857, 907)], [(878, 907), (874, 872), (896, 840), (900, 795), (908, 840), (930, 870), (930, 902), (915, 907)]]),
    b=((460, -400), [[(105, 935), (110, 905), (130, 895), (135, 850), (165, 785), (205, 755), (212, 715), (245, 698), (280, 715), (285, 740), (310, 738), (320, 760), (352, 775), (358, 820), (378, 850), (410, 890), (412, 905), (395, 915), (400, 960), (398, 998), (130, 998), (115, 980)], [(68, 916), (66, 885), (78, 865), (80, 830), (86, 865), (102, 888), (112, 905), (112, 916)]]))
atlas = np.zeros((1200, 1280, 4), np.float32); y = 0; info = {}
for n, ((ox, oy), polys) in CUT.items():
    a = np.zeros(big.shape[:2], np.uint8)
    for p in polys: cv2.fillPoly(a, [np.array([(px + ox, py + oy) for px, py in p], np.int32)], 255, cv2.LINE_AA)
    a = np.clip((cv2.GaussianBlur(a, (0, 0), 2.6).astype(np.float32) - 40) * 1.22, 0, 255); ys, xs = np.where(a > 0); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    atlas[y:y + y1 - y0, :x1 - x0] = np.dstack([big, a])[y0:y1, x0:x1]; info[n] = dict(at=[0, int(y)], size=[int(x1 - x0), int(y1 - y0)], x=x0 / 4, y=y0 / 4 + 1110); y += y1 - y0 + 8
cv2.imwrite(f'{OUT}/boats.webp', np.clip(atlas, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 93])
# water and bank with the boats painted out (row by row, so ripples and mist keep their horizontal grain)
hole = cv2.dilate(mask, np.ones((9, 9))) > 60; clean = ref.copy()
for y in range(1125, 1290):
    h = hole[y]
    if not h.any(): continue
    ok = np.where(~h)[0]; low = cv2.GaussianBlur(ref[y:y + 1][:, ok], (0, 0), 7)[0]
    cap = np.median(ref[y, 395:548], 0) * 1.25 + 3 if y > 1238 else np.full(3, 255.)      # never smear a lantern streak under a hull
    for c in range(3): clean[y, h, c] = np.minimum(np.interp(np.where(h)[0], ok, low[:, c]), cap[c])
grain = rng.normal(size=(H, W)).astype(np.float32); grain = cv2.GaussianBlur(grain, (0, 0), 1.1); clean[hole] += grain[hole][:, None] * 5
# widen the lake: quiet photographed water from between the boats, mirrored outwards
quiet = clean[:, 395:548]; lowx = cv2.blur(quiet, (61, 1), borderType=cv2.BORDER_REFLECT); calm = np.median(quiet, 1, keepdims=True)
quiet = np.clip(quiet - lowx, -18, 18) * np.where(np.arange(H) < 1244, .35, 1)[:, None, None] + cv2.GaussianBlur(calm, (1, 9), 3)        # keep ripples and leaves, drop lantern glow
q = np.hstack([quiet, quiet[:, ::-1]])
def side(n):
    s = np.hstack([q] * (n // q.shape[1] + 2))[:, :n].copy()
    for i in range(0, n, 97): s[1250:, i:i + 97] = np.roll(s[1250:, i:i + 97], int(rng.integers(-5, 6)), 0)      # break the repeat
    return cv2.GaussianBlur(s, (31, 1), 6) * .35 + s * .65
nl, nr = 640, 720; left, right = side(nl)[:, ::-1], side(nr); left[:, -70:] = clean[:, :70][:, ::-1]
def join(a, b, w):
    t = np.linspace(0, 1, w)[None, :, None]; return np.hstack([a[:, :-w], a[:, -w:] * (1 - t) + b[:, :w] * t, b[:, w:]])
l2 = side(nl)[:, ::-1]; t = np.clip((np.arange(nl) - (nl - 70)) / 30, 0, 1)[None, :, None]; left = l2 * (1 - t) + left * t
wide = join(np.hstack([left, clean]), right, 60); ox = -nl
# the lake itself is quiet everywhere: every lantern streak and glow now belongs to a boat
detail = np.clip(ref[:, 395:548] - cv2.blur(ref[:, 395:548], (41, 1)), -20, 15); detail = detail * .45 + detail.mean(-1, keepdims=True) * [.75, .52, .36]      # ripples only, cooled
tone = cv2.GaussianBlur(np.median(ref[:, 395:548], 1, keepdims=True), (1, 91), 18) * [1, .97, .82]; NW = wide.shape[1]; acc, wt = np.zeros((H, NW, 3), np.float32), np.zeros((H, NW, 1), np.float32)
for row in range(1236, H, 26):                                      # scattered, feathered patches: no visible repeat
    for col in range(-60, NW, 58):
        pw, ph = int(rng.integers(90, 150)), int(rng.integers(46, 74)); c0 = col + int(rng.integers(-24, 24)); r0_ = min(H - ph, max(1236, row + int(rng.integers(-8, 8)))); sr = min(H - ph, max(1244, r0_ + int(rng.integers(-12, 12)))); sc = int(rng.integers(0, 153 - pw + 1))
        t_ = detail[sr:sr + ph, sc:sc + pw][:, ::int(rng.choice([-1, 1]))]; w_ = np.outer(np.hanning(ph + 2)[1:-1], np.hanning(pw + 2)[1:-1])[..., None]; a_, b_ = max(0, c0), min(NW, c0 + pw)
        if b_ > a_: acc[r0_:r0_ + ph, a_:b_] += (t_ * w_)[:, a_ - c0:b_ - c0]; wt[r0_:r0_ + ph, a_:b_] += (w_ ** 2)[:, a_ - c0:b_ - c0]
calmw = np.where(np.arange(H)[:, None, None] < 1240, side(NW), 0); calmw = calmw * 0 + tone + acc / np.sqrt(np.maximum(wt, 1e-3)) * 1.15 + cv2.GaussianBlur(rng.normal(size=(H, NW)).astype(np.float32), (0, 0), 1)[..., None] * 2; k = np.clip((np.arange(H) - 1140) / 70, 0, 1)[:, None, None]; wide = wide * (1 - k) + calmw * k
# lantern reflections as light alone, to be laid under each moving boat (rows 1256..1660)
ROWS = (1256, 1660); base = np.median(ref[ROWS[0]:ROWS[1], 395:548], 1, keepdims=True) * 1.35 + 4; light = np.clip(ref[ROWS[0]:ROWS[1]] - base, 0, 255); light *= np.clip((light[..., 2:3] - 14) / 40, 0, 1)
sheet = np.zeros((ROWS[1] - ROWS[0], 1024, 3), np.float32); refl = {}; cx_ = 0
for n, (a, b) in dict(d=(548, 884), c=(300, 374), b=(122, 232)).items():
    f = np.clip(np.minimum(np.arange(b - a), np.arange(b - a)[::-1]) / 9, 0, 1)[None, :, None]; sheet[:, cx_:cx_ + b - a] = light[:, a:b] * f; refl[n] = [cx_, a, b]; cx_ += b - a + 6
cv2.imwrite(f'{OUT}/reflections.webp', np.clip(sheet[:, :cx_], 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90]); print(info, refl, cx_)
ys, xs = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); u, v = (xs - OX) / K - ox, (ys - OY) / K
out = cv2.remap(wide, u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
cv2.imwrite(f'{OUT}/lake.webp', np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
print({n: os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in ('lake', 'boats', 'reflections')}); cv2.imwrite(f'{ROOT}/qa/work/lake.png', np.clip(out, 0, 255).astype(np.uint8))
