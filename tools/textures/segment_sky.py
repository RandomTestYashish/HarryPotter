"""Segment the reference photo into sky / not-sky, using image evidence only (never the 3D model).

Output: assets/references/reference-1-sky-mask.png (255 = sky)
"""
import cv2, numpy as np, os
from scipy import ndimage as ndi
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
im = cv2.imread(f'{ROOT}/assets/references/reference-1-architecture.jpg')
f = cv2.GaussianBlur(im, (3, 3), 0).astype(np.float32)
b, g, r = f[..., 0], f[..., 1], f[..., 2]
gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
detail = np.sqrt(np.maximum(cv2.GaussianBlur(gray**2, (0, 0), 1.6) - cv2.GaussianBlur(gray, (0, 0), 1.6)**2, 0))
# sky is blue-dominant, almost red-free and smooth
sure = (b > r * 2.2 + 6) & (b > g * 1.25) & (b > 26) & (detail < 3.2)
sure[660:] = False
lab, n = ndi.label(sure)
keep = np.isin(lab, [l for l in np.unique(lab[:100]) if l])
# sky seen through the bridge gap, belfry arch and between the right-hand turrets
for x, y in [(978, 400), (1337, 380), (1337, 395)]:
    if lab[y, x]: keep |= lab == lab[y, x]
near = ndi.binary_dilation(keep, iterations=5)
gc = np.where(keep, cv2.GC_FGD, np.where(near, cv2.GC_PR_FGD, cv2.GC_BGD)).astype(np.uint8)
gc[near & ~keep & ((r > 70) | (r > b))] = cv2.GC_BGD
bgm, fgm = np.zeros((1, 65)), np.zeros((1, 65))
cv2.grabCut(im, gc, None, bgm, fgm, 3, cv2.GC_INIT_WITH_MASK)
m = np.isin(gc, [cv2.GC_FGD, cv2.GC_PR_FGD])
m |= ndi.binary_dilation(keep, iterations=1)      # certain sky always wins (bridge gap, belfry)
lab, n = ndi.label(~m); sz = ndi.sum(~m, lab, range(1, n + 1))
for i, s in enumerate(sz):
    if s < 60: m[lab == i + 1] = True
cv2.imwrite(f'{ROOT}/assets/references/reference-1-sky-mask.png', m.astype(np.uint8) * 255)
print('sky fraction', m.mean())
