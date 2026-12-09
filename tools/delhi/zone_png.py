# Builds assets/delhi/zones.png (25 m/px land-use raster) from the tile zone grids for the in-game map.
import json, struct, sys, numpy as np
from PIL import Image
d = sys.argv[1] if len(sys.argv) > 1 else 'assets/delhi'
M = json.load(open(f'{d}/meta.json'))
n = M['ts'] // M['zr']; W = M['ni'] * n; H = M['nj'] * n
Z = np.zeros((H, W), np.uint8)
for i, j, nb in M['tiles']:
    b = open(f'{d}/t/{i}_{j}.bin', 'rb').read()
    Z[j * n:(j + 1) * n, i * n:(i + 1) * n] = np.frombuffer(b[16:16 + n * n], np.uint8).reshape(n, n)
PAL = {0: (52, 56, 66), 1: (78, 80, 92), 2: (84, 84, 100), 3: (96, 86, 92), 4: (102, 84, 80), 5: (74, 92, 72), 6: (88, 78, 70), 7: (90, 92, 70),
       8: (76, 76, 84), 9: (82, 86, 100), 10: (64, 112, 64), 11: (52, 92, 56), 12: (96, 104, 66), 13: (38, 96, 150), 14: (92, 92, 104), 15: (70, 80, 62), 16: (80, 72, 68)}
img = np.zeros((H, W, 3), np.uint8)
for k, c in PAL.items(): img[Z == k] = c
Image.fromarray(img).save(f'{d}/zones.png', optimize=True)
print(W, H)
