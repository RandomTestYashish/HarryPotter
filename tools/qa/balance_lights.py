"""Closed loop: compare a ?look=model screenshot with Reference 1 around every uplight and nudge its energy."""
import cv2, json, numpy as np, os, sys
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); gf = f'{ROOT}/tools/blender/light_gain.json'
L = lambda p: cv2.GaussianBlur((cv2.imread(p).astype(np.float32) / 255) ** 2.2, (0, 0), 9)[..., 2]
a, b = L(f'{ROOT}/assets/references/reference-1-architecture.jpg'), L(sys.argv[1]); old = json.load(open(gf)) if os.path.exists(gf) else {}
new, err = {}, []
for i, (*_, px, py) in enumerate(json.load(open(f'{ROOT}/public/models/scene.json'))['uplightPixels']):
    k = f'Uplight_{i:02d}'
    if px < 0: new[k] = old.get(k, 1); continue       # lower ward: no photo to compare with
    r = (a[py, px] + .004) / (b[py, px] + .004); err.append(abs(np.log2(r))); new[k] = round(float(np.clip(old.get(k, 1) * np.clip(r, .3, 3) ** .8, .03, 12)), 3)
json.dump(new, open(gf, 'w'), indent=0); print('mean |stops| error', round(float(np.mean(err)), 3))
