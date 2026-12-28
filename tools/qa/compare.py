"""Overlays, difference images and numbers for the final screenshots. Usage: compare.py <shots dir> <out dir>"""
import cv2, json, numpy as np, os, sys
from skimage.metrics import structural_similarity as ssim
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); I, O = sys.argv[1], sys.argv[2]; os.makedirs(O, exist_ok=True)
ref = cv2.imread(f'{ROOT}/assets/references/reference-1-architecture.jpg'); sky = cv2.imread(f'{ROOT}/assets/references/reference-1-sky-mask.png', 0) > 127
wr = lambda n, im: cv2.imwrite(f'{O}/{n}.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 90]); R = {}
def label(im, t): im = im.copy(); cv2.putText(im, t, (18, 34), cv2.FONT_HERSHEY_SIMPLEX, .8, (0, 0, 0), 4, cv2.LINE_AA); cv2.putText(im, t, (18, 34), cv2.FONT_HERSHEY_SIMPLEX, .8, (230, 230, 230), 1, cv2.LINE_AA); return im
for n, t in (('plate', 'shipped view'), ('model', 'baked model only, no plate')):
    a = cv2.imread(f'{I}/{n}.png'); d = cv2.absdiff(a, ref); g = [cv2.cvtColor(q, cv2.COLOR_BGR2GRAY) for q in (a, ref)]
    R[n] = dict(mean_abs_diff_pct=round(float(d.mean() / 2.55), 2), ssim=round(float(ssim(*g)), 4), psnr=round(float(cv2.PSNR(a, ref)), 2))
    wr(f'{n}_render', a); wr(f'{n}_difference_x4', np.clip(d.astype(int) * 4, 0, 255).astype(np.uint8)); wr(f'{n}_overlay_50', cv2.addWeighted(a, .5, ref, .5, 0)); wr(f'{n}_side_by_side', np.vstack([label(ref, 'Reference 1'), label(a, t)]))
c = cv2.imread(f'{I}/clay.png'); s0 = c[3, 836].astype(int); m = np.abs(c.astype(int) - s0).max(-1) > 7; m[:, :] = m; z = np.s_[100:660]; b = ~sky
e = lambda q: cv2.Canny(q.astype(np.uint8) * 255, 50, 100) > 0
dt = cv2.distanceTransform((~e(m)).astype(np.uint8), cv2.DIST_L2, 5); edge = dt[z][e(b)[z]]
R['geometry_silhouette'] = dict(iou=round(float((m & b)[z].sum() / (m | b)[z].sum()), 4), median_edge_error_px=round(float(np.median(edge)), 2), p90_edge_error_px=round(float(np.percentile(edge, 90)), 2))
ov = (ref * .55).astype(np.uint8); ov[m & ~b] = (60, 60, 255); ov[b & ~m] = (255, 255, 0); wr('clay_render', c); wr('clay_silhouette_errors', ov)
json.dump(R, open(f'{O}/metrics.json', 'w'), indent=2); print(json.dumps(R, indent=1))
