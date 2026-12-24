#!/usr/bin/env python3
"""tools/villager-rig/bodies.py: cut the armless masters into one strip a villager, every one of them standing with his feet
in the same place (the standing art had them anywhere within six pixels, so a man hopped sideways as he turned)."""
import numpy as np; from rig import read, write, DIRS, MAST
def cell(sheet, n, i): a = read(f'{MAST}/{sheet}.png', n*64, n*64); return a[i//n*64:(i//n+1)*64, i % n*64:(i % n+1)*64]
def stood(a):
    a = a.copy(); a[a[..., 3] < 120] = 0; a[a[..., 3] > 0, 3] = 255; m = a[..., 3] > 0
    # specks left over from an arm go
    seen = np.zeros(m.shape, int); k = 0; sizes = {}
    for y, x in zip(*np.nonzero(m)):
        if seen[y, x]: continue
        k += 1; st = [(y, x)]; seen[y, x] = k; c = 0
        while st:
            q, w = st.pop(); c += 1
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                j, i = q+dy, w+dx
                if 0 <= j < 64 and 0 <= i < 64 and m[j, i] and not seen[j, i]: seen[j, i] = k; st.append((j, i))
        sizes[k] = c
    for i, c in sizes.items():
        if c < 40: a[seen == i] = 0
    # pale flecks the edit left on the outline are the outline's
    lum = a[..., :3].astype(int).sum(-1); m = a[..., 3] > 0; e = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)); a[e & (lum > 560)] = (15, 14, 18, 255)
    ys, _ = np.nonzero(m); b = ys.max(); f = np.nonzero(m[b-5:b+1])[1]; cx = (f.min()+f.max())/2
    o = np.zeros_like(a); dy, dx = 61-b, int(round(32-cx)); src = np.pad(a, ((16, 16), (16, 16), (0, 0))); return src[16-dy:80-dy, 16-dx:80-dx]
SRC = {**{('l1-m', d): ('bare-l1', 4, i) for i, d in enumerate(DIRS)}, **{('l1-m', d): ('bare-e', 2, i) for i, d in enumerate(['n', 'nw', 'w', 'sw'])},
       **{('l1-f', d): ('bare-a' if i < 4 else 'bare-b', 2, i % 4) for i, d in enumerate(DIRS)}, **{('l2-m', d): ('bare-l2', 4, i) for i, d in enumerate(DIRS)},
       **{('l2-f', d): ('bare-c' if i < 4 else 'bare-d', 2, i % 4) for i, d in enumerate(DIRS)}, **{('l3-m', d): ('bare-l3', 4, i) for i, d in enumerate(DIRS)}, **{('l3-f', d): ('bare-l3', 4, 8+i) for i, d in enumerate(DIRS)}}
if __name__ == '__main__':
    for w in ('l1-m', 'l1-f', 'l2-m', 'l2-f', 'l3-m', 'l3-f'): write(f'{MAST}/body-{w}.png', np.concatenate([stood(cell(*SRC[(w, d)])) for d in DIRS], 1))

def level():
    """the standing and the walking strips onto the same feet: standing, each frame's soles on row 61 and frame 0's feet in the
    middle; walking, the strip's head over the standing man's. Idempotent: a levelled strip is left as it is"""
    import subprocess; from rig import ROOT, WHO
    for w in WHO:
        for d in DIRS:
            hx = None
            for p in ('idle', 'walk'):
                f = f'{ROOT}/assets/units/unit-villager-{w}-{d}-{p}.png'; W = int(subprocess.run(['identify', '-format', '%w', f], capture_output=True, text=True).stdout); a = read(f, W, 64); n = W//64; o = np.zeros_like(a)
                fr = [a[:, i*64:i*64+64] for i in range(n)]; st = []
                for q in fr: m = q[..., 3] > 100; ys, _ = np.nonzero(m); h = np.nonzero(m[ys.min():ys.min()+12])[1]; ft = np.nonzero(m[ys.max()-5:ys.max()+1])[1]; st.append((ys.min(), ys.max(), (h.min()+h.max())/2, (ft.min()+ft.max())/2))
                if p == 'idle': dx = int(round(32-st[0][3])); hx = np.mean([s[2] for s in st])+dx; dys = [61-s[1] for s in st]
                else: dx = int(round(hx-np.mean([s[2] for s in st]))); dys = [62-max(s[1] for s in st)]*n
                for i, q in enumerate(fr): s = np.pad(q, ((16, 16), (16, 16), (0, 0))); o[:, i*64:i*64+64] = s[16-dys[i]:80-dys[i], 16-dx:80-dx]
                if (o != a).any(): write(f, o)
if __name__ == '__main__': level()
