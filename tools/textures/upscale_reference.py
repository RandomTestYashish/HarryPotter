"""Sharpen Reference 1 with Real-ESRGAN x4plus (BSD-3) on the CPU through ncnn; kept at twice the original size.
   python upscale_reference.py <folder with realesrgan-x4plus.param/.bin>   (the models ship inside the realesrgan-ncnn-py wheel)"""
import cv2, ncnn, numpy as np, os, sys
ROOT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../..'); m = f'{sys.argv[1]}/realesrgan-x4plus'
net = ncnn.Net(); net.opt.use_fp16_packed = net.opt.use_fp16_storage = net.opt.use_fp16_arithmetic = False; net.load_param(m + '.param'); net.load_model(m + '.bin')
im = cv2.imread(f'{ROOT}/assets/references/reference-1-architecture.jpg'); H, W = im.shape[:2]; out = np.zeros((H * 4, W * 4, 3), np.uint8); step, pad = 190, 10
for y in range(0, H, step):
    for x in range(0, W, step):
        a, b, c, d = max(0, x - pad), min(W, x + step + pad), max(0, y - pad), min(H, y + step + pad); arr = np.ascontiguousarray(im[c:d, a:b, ::-1].transpose(2, 0, 1).astype(np.float32) / 255); mat = ncnn.Mat(arr).clone()
        e = net.create_extractor(); e.input('data', mat); r = np.array(e.extract('output')[1], copy=True).transpose(1, 2, 0)[..., ::-1]; w, h = min(step, W - x), min(step, H - y)
        out[y * 4:(y + h) * 4, x * 4:(x + w) * 4] = np.clip(r[(y - c) * 4:(y - c + h) * 4, (x - a) * 4:(x - a + w) * 4] * 255, 0, 255)
    print(y, flush=True)
if len(sys.argv) > 2: cv2.imwrite(sys.argv[2], out)
cv2.imwrite(f'{ROOT}/assets/references/reference-1-cliff-4x.jpg', out[690 * 4:800 * 4, 640 * 4:1130 * 4], [cv2.IMWRITE_JPEG_QUALITY, 92])
cv2.imwrite(f'{ROOT}/assets/references/reference-1-sharp-2x.jpg', cv2.resize(out, (W * 2, H * 2), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 95])
