"""Derive the runtime textures: camera-projection plate, light mask, clean sky, and tileable PBR stone/slate/rock."""
import cv2, numpy as np, os, math
from scipy import ndimage as ndi
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); OUT = f'{ROOT}/public/textures'; os.makedirs(OUT, exist_ok=True)
ref = cv2.imread(f'{ROOT}/assets/references/reference-1-architecture.jpg'); sky = cv2.imread(f'{ROOT}/assets/references/reference-1-sky-mask.png', 0) > 127
H, W = sky.shape; rng = np.random.default_rng(3)
def save(n, im, q=92): cv2.imwrite(f'{OUT}/{n}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, q])

# 1. projection plate: sky removed, building/terrain colours grown outwards, so no blue ever lands on geometry
solid = ndi.binary_erosion(~sky, iterations=1); idx = ndi.distance_transform_edt(~solid, return_indices=True)[1]
near = ndi.distance_transform_edt(~solid) < 40
plate = np.where(near[..., None], ref[idx[0], idx[1]], 12).astype(np.uint8); plate[solid] = ref[solid]; 
sharp = cv2.imread(f'{ROOT}/assets/references/reference-1-sharp-2x.jpg')          # same picture, sharpened (upscale_reference.py)
if sharp is not None:
    so2 = cv2.resize(solid.astype(np.uint8), (W * 2, H * 2), interpolation=cv2.INTER_NEAREST) > 0; d2, i2 = ndi.distance_transform_edt(~so2, return_indices=True); low = lambda q: cv2.GaussianBlur(q.astype(np.float32), (0, 0), 9)
    sharp = np.clip(sharp.astype(np.float32) * ((low(cv2.resize(ref, (W * 2, H * 2), interpolation=cv2.INTER_CUBIC)) + 1) / (low(sharp) + 1)), 0, 255); plate = np.where((d2 < 80)[..., None], sharp[i2[0], i2[1]], 12).astype(np.uint8)
save('plate', plate, 93)

# 2. light mask: R = how much a pixel is a light source, G = random phase shared by one window
f = ref.astype(np.float32) / 255; lum = f.max(-1); warm = np.clip((f[..., 2] - f[..., 0]) * 2, 0, 1)
m = np.clip((lum - .62) / .3, 0, 1) * warm; m[sky] = 0; lab, n = ndi.label(m > .12); ph = rng.uniform(0, 1, n + 1)
near = ndi.distance_transform_edt(lab == 0, return_indices=True)[1]; phase = ph[lab[near[0], near[1]]]
save('lightmask', (np.dstack([np.zeros_like(m), phase, cv2.GaussianBlur(m, (0, 0), 1)]) * 255).astype(np.uint8), 90)

# 3. clean sky, castle removed, extended beyond the frame (x -800..2472, y -760..960)
X0, Y0, X1, Y1 = -800, -760, 2472, 960; h, w = Y1 - Y0, X1 - X0
img = np.zeros((h, w, 3), np.float32); a = np.zeros((h, w), np.float32); ok = ndi.binary_erosion(sky, iterations=5, border_value=1)
img[-Y0:-Y0 + H, -X0:-X0 + W] = ref; a[-Y0:-Y0 + H, -X0:-X0 + W] = ok; hole = a < .5
def pushpull(c, a, lv=0):
    if min(a.shape) < 4: return np.where(a[..., None] > 0, c / np.maximum(a[..., None], 1e-6), 0) if a.max() > 0 else c
    s = (max(1, a.shape[1] // 2), max(1, a.shape[0] // 2)); a2 = cv2.resize(a, s, interpolation=cv2.INTER_AREA); c2 = cv2.resize(c, s, interpolation=cv2.INTER_AREA)
    lo = pushpull(c2, np.minimum(a2, 1), lv + 1); up = cv2.resize(lo, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_CUBIC)
    k = np.clip(a, 0, 1)[..., None]; return c / np.maximum(a[..., None], 1e-6) * k + up * (1 - k)
fill = np.clip(pushpull(img * a[..., None], a), 0, 255)
inner = fill[-Y0:-Y0 + H, -X0:-X0 + W].copy(); inner = np.where(hole[-Y0:-Y0 + H, -X0:-X0 + W][..., None], cv2.GaussianBlur(inner, (0, 0), 14), inner)
rep = cv2.copyMakeBorder(inner, -Y0, Y1 - H, -X0, X1 - W, cv2.BORDER_REPLICATE); r1, r2 = cv2.GaussianBlur(rep, (0, 0), 30), cv2.GaussianBlur(rep, (0, 0), 90)
gy, gx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); far = np.maximum(np.maximum(np.maximum(-gx, gx - W), np.maximum(-gy, gy - H)), 0)[..., None]
outer = rep * (1 - np.clip(far / 60, 0, 1)) + np.clip(far / 60, 0, 1) * (r1 * (1 - np.clip(far / 300, 0, 1)) + r2 * np.clip(far / 300, 0, 1)); fill = np.where(far > 0, outer, fill); hole &= far[..., 0] == 0
soft = cv2.GaussianBlur(fill, (0, 0), 14); blend = np.clip(cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 5) * 2, 0, 1)[..., None]
fill = np.where(hole[..., None], soft, fill * (1 - blend * hole[..., None]) + soft * blend * hole[..., None])
def fbm(h, w, base, o=5):
    r = np.zeros((h, w), np.float32); amp = 1
    for i in range(o): r += amp * cv2.resize(rng.normal(size=(max(2, int(h / base * 2 ** i)) + 2, max(2, int(w / base * 2 ** i / 2.2)) + 2)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); amp *= .5
    return r / r.std()
yy, xx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); out = np.clip(np.maximum(np.maximum(-xx, xx - W), -yy) / 260, 0, 1)
c = fbm(h, w, 520); shade = 1 + out * (.22 * c); top = 1 - .35 * np.clip(-yy / 900, 0, 1)
fill = fill * (shade * top)[..., None]
for i in range(750):                                      # stars, only outside the photographed sky
    x, y = int(rng.uniform(2, w - 2)), int(rng.uniform(2, h * .72)); k = out[y, x] * np.clip(1.1 - .5 * c[y, x], 0, 1)
    if k > .1: cv2.circle(fill, (x * 8, y * 8), int(rng.choice([5, 6, 8, 11], p=[.5, .3, .15, .05])), tuple(float(q) for q in fill[y, x] + np.array([150, 135, 115]) * k * rng.uniform(.3, 1)), -1, cv2.LINE_AA, 3)
save('sky', np.clip(fill + rng.normal(0, .8, fill.shape), 0, 255).astype(np.uint8), 90)

# 4. tileable PBR sets
N = 1024
def tfbm(base, o=6, p=.55):
    r = np.zeros((N, N), np.float32); amp = 1
    for i in range(o):
        k = min(N, base * 2 ** i); g = rng.normal(size=(k, k)).astype(np.float32); g = np.pad(g, 2, mode='wrap'); s = N // k
        g = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)[2 * s:2 * s + N, 2 * s:2 * s + N]; r += g * amp; amp *= p
    return (r - r.mean()) / r.std()
def normal(hh, s):
    dx = (np.roll(hh, -1, 1) - np.roll(hh, 1, 1)) * s; dy = (np.roll(hh, -1, 0) - np.roll(hh, 1, 0)) * s
    v = np.dstack([-dx, dy, np.ones_like(hh)]); v /= np.linalg.norm(v, axis=-1, keepdims=True); return ((v[..., ::-1] * .5 + .5) * 255).astype(np.uint8)
def bricks(rows, jitter, joint, dome=.0, stagger=True):
    hgt = np.zeros((N, N), np.float32); tone = np.zeros((N, N), np.float32); rh = N // rows
    for r in range(rows):
        x = int(rng.uniform(0, rh)) if stagger else (r % 2) * rh // 2; start = x; ws = []
        while sum(ws) < N: ws.append(int(rh * rng.uniform(1.1 - jitter, 1.5 + jitter)))
        ws[-1] -= sum(ws) - N
        if ws[-1] < rh * .5: ws[-2] += ws.pop()
        for q in ws:
            yy_, xx_ = np.mgrid[0:rh, 0:q].astype(np.float32); e = np.minimum(np.minimum(xx_, q - 1 - xx_), np.minimum(yy_, rh - 1 - yy_))
            b = np.clip((e - joint) / 5, 0, 1); cols = (np.arange(q) + x) % N
            hgt[r * rh:(r + 1) * rh, cols] = b * rng.uniform(.72, 1); tone[r * rh:(r + 1) * rh, cols] = rng.normal(); x += q
    return hgt, tone
hh, tone = bricks(16, .5, 1.2); g1, g2 = tfbm(8), tfbm(64, 4, .7)
alb = np.array([.62, .55, .46]) * (np.clip(.62 + .12 * tone + .10 * g1 + .10 * g2, .15, 1.2) * (.45 + .55 * hh))[..., None]
stain = np.clip(tfbm(4) * .5, 0, 1)[..., None]; alb = alb * (1 - .16 * stain) + np.array([.30, .30, .24]) * .10 * stain
sv = lambda n, q: save(n, (np.clip(q[..., ::-1], 0, 1) ** (1 / 2.2) * 255).astype(np.uint8), 86)
sv('stone_albedo', alb * .62); save('stone_normal', normal(hh * .9 + g2 * .10 + g1 * .08, 2.4), 88)
yy, xx = np.mgrid[:N, :N]; rh = N // 24; row = yy // rh; sx = (xx + (row % 2) * rh // 2) % rh; t = (yy % rh) / rh; sl = (1 - t) * .0 + t * .8 * np.clip(np.minimum(sx, rh - sx) / 3, 0, 1)
idt = rng.normal(size=(25, 25))[row % 24, ((xx + (row % 2) * rh // 2) // rh) % 24]
sv('slate_albedo', np.array([.23, .30, .34]) * np.clip(.42 + .1 * idt + .08 * g2 + .08 * g1, .1, 1)[..., None]); save('slate_normal', normal(sl + g2 * .05, 2.2), 88)
print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in sorted(os.listdir(OUT))})

# 5. rock from the photographed cliff itself: sharpened 4x, light flattened, quilted into a seamless tile
big = f'{ROOT}/assets/references/reference-1-cliff-4x.jpg'
if os.path.exists(big):
    src = cv2.imread(big).astype(np.float32); L = cv2.cvtColor(src, cv2.COLOR_BGR2GRAY); low = cv2.GaussianBlur(src, (0, 0), 42); src = src / (low + 5) ; src = src / src.mean((0, 1)); gray = src.mean(-1, keepdims=True); src = np.clip(gray + (src - gray) * .22, 0, None) ** 1.15; g = np.clip(src, .12, 2.6); hs, ws = g.shape[:2]; r5 = np.random.default_rng(4); ok = cv2.boxFilter((L > 7).astype(np.float32), -1, (200, 200), anchor=(0, 0))
    N, pz, ov = 1024, 232, 64; st = pz - ov; n_ = -(-N // st) ; big_ = np.zeros((n_ * st + ov, n_ * st + ov, 3), np.float32); M = big_.shape[0]; prof = np.minimum(1, (np.arange(pz) + .5) / ov); 
    for i in range(n_):
        for j in range(n_):
            y, x = i * st, j * st; best, bc = None, 1e18
            for _ in range(70):
                a, b = int(r5.integers(0, hs - pz)), int(r5.integers(0, ws - pz))
                if ok[a, b] < .72 and _ < 60: continue
                q = g[a:a + pz, b:b + pz]; c = (0 if j == 0 else ((q[:, :ov] - big_[y:y + pz, x:x + ov]) ** 2).mean()) + (0 if i == 0 else ((q[:ov] - big_[y:y + ov, x:x + pz]) ** 2).mean())
                if c < bc: best, bc = q, c
            w = np.ones((pz, pz)); w *= prof[None] if j else 1; w = w * (prof[:, None] if i else 1); w = w[..., None]; big_[y:y + pz, x:x + pz] = big_[y:y + pz, x:x + pz] * (1 - w) + best * w
    t = big_[:N + ov, :N + ov]; k = (np.arange(ov) / ov)[None, :, None]; t[:, :ov] = t[:, :ov] * k + t[:, N:N + ov] * (1 - k); t = t[:, :N]; k = k.transpose(1, 0, 2); t[:ov] = t[:ov] * k + t[N:N + ov] * (1 - k); t = t[:N]
    save('crag_albedo', np.clip((t * np.array([.155, .185, .215])) ** (1 / 2.2) * 255, 0, 255).astype(np.uint8), 88); print('crag tile done')
