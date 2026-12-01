# python3 tools/preview.py <dir> : writes <dir>/map.png (hillshade + road) and <dir>/profile.png
import json, sys, numpy as np
from PIL import Image, ImageDraw
d = sys.argv[1]
m = json.load(open(f'{d}/meta.json')); n = m['n']
h = np.fromfile(f'{d}/field.f32', dtype=np.float32).reshape(n, n)
gz, gx = np.gradient(h, m['cell'])
az, alt = np.radians(315), np.radians(40)
slope = np.arctan(np.hypot(gx, gz) * 1.8); aspect = np.arctan2(-gx, gz)
sh = np.cos(alt) * np.cos(slope) + np.sin(alt) * np.sin(slope) * np.cos(az - aspect)
sh = np.clip(sh, 0, 1)
lo, hi = h.min(), h.max(); t = (h - lo) / max(1, hi - lo)
cols = np.array([[40, 90, 50], [110, 130, 70], [150, 130, 100], [200, 195, 190], [255, 255, 255]], float)
idx = t * (len(cols) - 1); i0 = np.clip(idx.astype(int), 0, len(cols) - 2); f = (idx - i0)[..., None]
rgb = cols[i0] * (1 - f) + cols[i0 + 1] * f
rgb = rgb * (0.35 + 0.75 * sh[..., None])
if m['water'] is not None: rgb[h < m['water']] = [40, 90, 150]
S = 2; img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).resize((n, n))
dr = ImageDraw.Draw(img)
def px(x, z): return ((x - m['x0']) / m['cell'], (z - m['z0']) / m['cell'])
colr = {'g': (255, 60, 40), 'b': (255, 230, 0), 't': (0, 255, 255)}
pts = m['pts']
for a, b in zip(pts, pts[1:] + pts[:1]): dr.line([px(a[0], a[1]), px(b[0], b[1])], fill=colr[a[3]], width=2)
for q in m.get('props', []): dr.rectangle([px(q[0] - q[2] / 2, q[1] - q[3] / 2), px(q[0] + q[2] / 2, q[1] + q[3] / 2)], fill=(250, 250, 250))
img.resize((1024, 1024)).save(f'{d}/map.png')
prof = Image.new('RGB', (1200, 260), 'white'); pd = ImageDraw.Draw(prof)
ys = [p[2] for p in pts]; y0, y1 = min(ys), max(ys)
for k in range(len(pts) - 1):
    pd.line([(k * 1200 / len(pts), 250 - 230 * (ys[k] - y0) / max(1, y1 - y0)), ((k + 1) * 1200 / len(pts), 250 - 230 * (ys[k + 1] - y0) / max(1, y1 - y0))], fill=colr[pts[k][3]], width=3)
prof.save(f'{d}/profile.png'); print('range', y0, y1)
