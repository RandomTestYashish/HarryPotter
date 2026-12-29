"""Take the misty far bank of Reference 2, with its boats painted out, for the scrolled view.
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
ys, xs = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); u, v = (xs - OX) / K - ox, (ys - OY) / K
out = cv2.remap(wide, u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
cv2.imwrite(f'{OUT}/lake.webp', np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
print({n: os.path.getsize(f'{OUT}/{n}.webp') // 1024 for n in ('lake',)}); cv2.imwrite(f'{ROOT}/qa/work/lake.png', np.clip(out, 0, 255).astype(np.uint8))
