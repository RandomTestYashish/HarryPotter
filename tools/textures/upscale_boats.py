"""Sharpen the boats of Reference 2 four times over with Real-ESRGAN x4plus (BSD-3), on the CPU through ncnn.
   python upscale_boats.py <folder holding realesrgan-x4plus.param/.bin>      (the models ship inside the realesrgan-ncnn-py wheel)"""
import cv2, ncnn, numpy as np, os, sys
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); m = f'{sys.argv[1]}/realesrgan-x4plus'
net = ncnn.Net(); net.opt.use_fp16_packed = net.opt.use_fp16_storage = net.opt.use_fp16_arithmetic = False; net.load_param(m + '.param'); net.load_model(m + '.bin')
im = cv2.imread(f'{ROOT}/assets/references/reference-2-environment.jpg')[1110:1310]; W = im.shape[1]; out = np.zeros((800, W * 4, 3), np.float32); step, pad = 160, 12
for x in range(0, W, step):
    a, b = max(0, x - pad), min(W, x + step + pad); arr = np.ascontiguousarray(im[:, a:b, ::-1].transpose(2, 0, 1).astype(np.float32) / 255); mat = ncnn.Mat(arr).clone()
    e = net.create_extractor(); e.input('data', mat); r = np.array(e.extract('output')[1], copy=True).transpose(1, 2, 0)[..., ::-1]; w = min(step, W - x); out[:, x * 4:(x + w) * 4] = r[:, (x - a) * 4:(x - a + w) * 4]
cv2.imwrite(f'{ROOT}/assets/references/reference-2-boats-4x.png', np.clip(out * 255, 0, 255).astype(np.uint8))
