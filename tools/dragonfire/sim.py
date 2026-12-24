#!/usr/bin/env python3
"""tools/dragonfire/sim.py — THE DRAGON'S FIRE IS A FLUID (CLAUDE.md, THE DRAGON'S BREATH).

A small two-dimensional fire solver (numpy alone): velocity, heat and soot carried on a grid, the flow kept
incompressible by an FFT projection, hot gas rising, small eddies fed back (vorticity confinement). The ground is a
mirror: every field is simulated with its own reflection below the floor, so nothing passes through it and a jet that
strikes it has to split and roll along it. Each scene is baked to one picture of frames side by side in rows.

  python3 tools/dragonfire/sim.py layer breath|wall SEED OUT.npz ; then bake (bake.sh does the lot)
"""
import sys, subprocess, numpy as np
rng = np.random.default_rng(7)      # reseeded a layer (main)

class Fluid:
    def __init__(s, w, h, dt=1/60):
        s.lift = 0; s.D = np.zeros((2*h, w), np.float32); s.w, s.h, s.H, s.dt = w, h, 2*h, dt            # rows 0..h-1 the world (0 = top), h..2h-1 its reflection
        s.u = np.zeros((s.H, w), np.float32); s.v = np.zeros_like(s.u)
        s.T = np.zeros_like(s.u); s.S = np.zeros_like(s.u)
        ky = np.fft.fftfreq(s.H)[:, None]*2*np.pi; kx = np.fft.rfftfreq(w)[None]*2*np.pi
        s.kx, s.ky = kx, ky; k2 = kx*kx+ky*ky; k2[0, 0] = 1; s.k2 = k2
        s.Y, s.X = np.mgrid[0:s.H, 0:w].astype(np.float32)
    def mirror(s, a, sign=1):
        a[s.h:] = sign*a[:s.h][::-1]; return a
    def sample(s, a, x, y):
        x = x % s.w; y = y % s.H
        x0 = x.astype(np.int32); y0 = y.astype(np.int32); fx = x-x0; fy = y-y0
        x0 %= s.w; y0 %= s.H; x1 = (x0+1) % s.w; y1 = (y0+1) % s.H
        return (a[y0, x0]*(1-fx)+a[y0, x1]*fx)*(1-fy)+(a[y1, x0]*(1-fx)+a[y1, x1]*fx)*fy
    def advect(s, fields):
        dt = s.dt; up = np.where(s.Y < s.h, -1, 1)*s.lift*np.minimum(1, s.T+0.3*s.S)   # flame climbs through its own air
        bx = s.X-s.u*dt; by = s.Y-(s.v+up)*dt; fx = s.X+s.u*dt; fy = s.Y+(s.v+up)*dt
        out = []
        for a in fields:                              # MacCormack, limited: keeps the detail a plain step blurs away
            f = s.sample(a, bx, by); b = s.sample(f, fx, fy); c = f+0.5*(a-b)
            lo = np.minimum(f*0.86, f*1.14); hi = np.maximum(f*0.86, f*1.14)
            out.append(np.clip(c, lo-0.02*np.abs(f), hi+0.02*np.abs(f)))
        return out
    def project(s):
        U = np.fft.rfft2(s.u); V = np.fft.rfft2(s.v)
        d = (s.kx*U+s.ky*V+1j*np.fft.rfft2(s.mirror(s.D)))/s.k2    # …but for the gas that burning makes (s.D): fire swells
        s.u = np.fft.irfft2(U-s.kx*d, s=(s.H, s.w)).astype(np.float32); s.v = np.fft.irfft2(V-s.ky*d, s=(s.H, s.w)).astype(np.float32)
    def curl(s, eps):
        w = np.gradient(s.v, axis=1)-np.gradient(s.u, axis=0); m = np.abs(w)
        gy, gx = np.gradient(m); l = np.sqrt(gx*gx+gy*gy)+1e-4
        s.u += s.dt*eps*(gy/l)*w; s.v -= s.dt*eps*(gx/l)*w
    def step(s, buoy=900, eps=9, cool=1.1, coolk=1.5, soot=0.8, wind=0, drag=0.4):
        s.u, s.v, s.T, s.S = s.advect([s.u, s.v, s.T, s.S])
        burnt = cool*np.power(np.maximum(s.T, 0), coolk)*s.dt+0.12*s.dt; burnt = np.minimum(burnt, s.T)
        s.T = np.maximum(0, s.T-burnt); s.S = np.maximum(0, (s.S+soot*burnt*(s.T < 0.75))*(1-0.55*s.dt))
        up = np.where(s.Y < s.h, -1, 1)
        s.v += up*buoy*(s.T+0.12*s.S)*s.dt; s.u += wind*s.dt*(s.T+s.S > 0.05)
        s.curl(eps); s.u *= 1-drag*s.dt; s.v *= 1-drag*s.dt
        # the top of the tank swallows what reaches it
        fade = np.clip(np.minimum(s.Y, s.H-1-s.Y)/(s.h*0.16), 0, 1); s.T *= fade; s.S *= fade; s.v *= 0.5+0.5*fade
        for a in (s.u, s.T, s.S): s.mirror(a)
        s.mirror(s.v, -1); s.project()

def noise(w, n, oct_=4):                               # periodic smooth noise along x, a row a time step
    r = np.zeros((n, w), np.float32)
    for o in range(oct_):
        cw, cn = 6*2**o, max(3, 5*2**o); g = rng.random((cn, cw))
        t = np.linspace(0, cn, n, endpoint=False); x = np.linspace(0, cw, w, endpoint=False)
        t0 = t.astype(int); x0 = x.astype(int); ft = (t-t0)[:, None]; fx = (x-x0)[None]; ft = ft*ft*(3-2*ft); fx = fx*fx*(3-2*fx)
        a = g[t0 % cn][:, x0 % cw]; b = g[t0 % cn][:, (x0+1) % cw]; c = g[(t0+1) % cn][:, x0 % cw]; d = g[(t0+1) % cn][:, (x0+1) % cw]
        r += ((a*(1-fx)+b*fx)*(1-ft)+(c*(1-fx)+d*fx)*ft)/2**o
    return r/r.max()

# heat -> colour: a coal-dark red edge, never a thin yellow one (thin gold over a meadow reads olive), white at the heart
STOPS = [(0.00, 24, 14, 14), (0.10, 46, 14, 10), (0.20, 112, 22, 8), (0.32, 188, 48, 8), (0.46, 236, 92, 14), (0.60, 255, 146, 32), (0.74, 255, 200, 84), (0.87, 255, 238, 176), (1.0, 255, 253, 240)]
def shade(T, S, gain=1.0):
    t = np.clip(T*gain, 0, 1); xs = [a[0] for a in STOPS]
    rgb = np.stack([np.interp(t, xs, [a[i] for a in STOPS]) for i in (1, 2, 3)], -1)
    fire = np.clip((t-0.045)*7.5, 0, 1); smoke = np.clip((S-0.05)*1.15, 0, 0.8)
    a = fire+(1-fire)*smoke; dark = np.array([30, 25, 25]); 
    col = (rgb*fire[..., None]+dark*((1-fire)*smoke)[..., None])/np.maximum(a, 1e-4)[..., None]
    return np.dstack([col, a*255]).clip(0, 255).astype(np.uint8)
def save(a, p):
    subprocess.run(['convert', '-size', f'{a.shape[1]}x{a.shape[0]}', '-depth', '8', 'rgba:-', 'PNG32:'+p], input=a.tobytes(), check=True)
def loop(fr, n, cross):                                # the last `cross` frames melt into the ones before the first
    out = []
    for i in range(n):
        k = i+cross
        if i >= n-cross: q = (i-(n-cross)+1)/(cross+1); out.append(tuple(a*(1-q)+b*q for a, b in zip(fr[k], fr[i-(n-cross)])))
        else: out.append(fr[k])
    return out
def half(a): h, w = a.shape; return a[:h//2*2, :w//2*2].reshape(h//2, 2, w//2, 2).mean((1, 3))
def sheet(fr, cols):
    h, w = fr[0].shape[:2]; rows = -(-len(fr)//cols); o = np.zeros((rows*h, cols*w, 4), np.uint8)
    for i, f in enumerate(fr): o[i//cols*h:(i//cols+1)*h, i % cols*w:(i % cols+1)*w] = f
    return o
def bg(a): c = np.array([74, 122, 52]); k = a[..., 3:]/255; return np.dstack([(a[..., :3]*k+c*(1-k)), np.full(a.shape[:2], 255)]).astype(np.uint8)

def wall():
    # a front of ground fire, seamless along x: many roots, each breathing on its own (the ground fires are cut from it: cut)
    W, H = 384, 288; f = Fluid(W, H); f.lift = 150; n = 24; cross = 7; every = 3; warm = 90; N = noise(W, 400, 5); fr = []
    for i in range(warm+(n+cross)*every):
        q = N[i % 400]; src = np.clip((q-0.36)*3, 0, 1); d = f.h-1-f.Y[:f.h]; band = np.clip(1-d/(8+30*src[None]), 0, 1)**0.7
        f.T[:f.h] = np.maximum(f.T[:f.h], band*(0.5+0.75*src[None])); f.D[:] = 0; f.D[:f.h] = band*src[None]*5
        f.step(buoy=950, eps=30, cool=1.6, soot=0.7, drag=3.0)
        if i >= warm and (i-warm) % every == 0: fr.append((half(f.T[:f.h]), half(f.S[:f.h])))
    return loop(fr, n, cross), 6

def breath():
    # the jaws at (JX, JY), the ground struck at (GX, floor): the geometry R.drawDragonBreath lays it on
    W, H = 640, 352; f = Fluid(W, H); f.lift = 60; n = 20; cross = 6; every = 2; warm = 80; fr = []
    JX, JY, GX = 150, 110, 330; L = np.hypot(GX-JX, H-JY); dx, dy = (GX-JX)/L, (H-JY)/L; N = noise(64, 400, 4)
    X, Y = f.X[:f.h]-JX, f.Y[:f.h]-JY; al = X*dx+Y*dy; ac = -X*dy+Y*dx
    for i in range(warm+(n+cross)*every):
        q = N[i % 400]; wob = 9*(q[5]-0.5); wd = 11+6*q[20]
        m = np.clip(1-np.abs(ac-wob)/wd, 0, 1)**0.4*((al > 0) & (al < 60)); sp = 1500*(0.85+0.3*q[40])
        f.u[:f.h] = f.u[:f.h]*(1-m)+m*(dx*sp-dy*300*(q[9]-0.5)); f.v[:f.h] = f.v[:f.h]*(1-m)+m*(dy*sp+dx*300*(q[9]-0.5))
        f.T[:f.h] = np.maximum(f.T[:f.h], 1.9*m)
        # the ground it strikes goes up too: a hot bed either side of the blow, longest the way the jet runs
        gd = (f.X[:f.h]-GX)/np.where(f.X[:f.h] > GX, 150, 95); bed = np.clip(1-gd*gd, 0, 1)*np.clip(1-(f.h-1-f.Y[:f.h])/16, 0, 1)
        f.T[:f.h] = np.maximum(f.T[:f.h], 1.35*bed*(0.45+0.9*N[(i*3) % 400][(np.arange(W)//8) % 64])[None])
        # what is still white burns on and swells: the jet opens like a cone and slams flat along the ground
        f.D[:] = 0; f.D[:f.h] = np.clip(f.T[:f.h]-0.95, 0, 1)*3.4*(0.5+N[(i*2) % 400][(np.arange(W)//10) % 64])[None]
        side = np.clip(np.minimum(f.X, W-1-f.X)/60, 0, 1); f.T *= side; f.S *= side; f.u *= 0.3+0.7*side
        f.step(buoy=850, eps=34, cool=2.9, coolk=1.15, soot=0.55, drag=2.6)
        if i >= warm and (i-warm) % every == 0: fr.append((half(f.T[:f.h]), half(f.S[:f.h])))
    return loop(fr, n, cross), 5

def stack(files, shift):
    """layers of one fire at different depths, melted into one body: heat adds where they cross, as it does through a real wall of flame"""
    L = [np.load(p) for p in files]; T = 0; S = 0
    for k, d in enumerate(L):
        t, s = d['T'], d['S']; n = len(t); sh = int(round(shift*[0, -1, 1, 0.5][k % 4]*t.shape[2]))
        t = np.roll(np.roll(t, sh, 2), k*7 % n if shift else 0, 0); s = np.roll(np.roll(s, sh, 2), k*7 % n if shift else 0, 0)
        if k % 2 and shift: t, s = t[:, :, ::-1], s[:, :, ::-1]
        T = np.maximum(T, t*0.9)+0.34*np.minimum(T, t); S = S+s*0.5
    return T, S
def tile(h, w, cy, cx, seed, oct_=4, ridge=False):     # noise that repeats both ways; `ridge` gives threads instead of lumps
    r = np.random.default_rng(seed); o = np.zeros((h, w)); amp = 1; tot = 0; y, x = np.mgrid[0:h, 0:w].astype(float)
    for k in range(oct_):
        ny, nx = cy << k, cx << k; L = r.random((ny, nx)); v = y*ny/h; u = x*nx/w; a = v.astype(int); b = u.astype(int); fv = v-a; fu = u-b; fv = fv*fv*(3-2*fv); fu = fu*fu*(3-2*fu)
        n = (L[a % ny, b % nx]*(1-fu)+L[a % ny, (b+1) % nx]*fu)*(1-fv)+(L[(a+1) % ny, b % nx]*(1-fu)+L[(a+1) % ny, (b+1) % nx]*fu)*fv
        o += amp*(1-abs(2*n-1) if ridge else n); tot += amp; amp *= 0.55
    return o/tot
def lick(T):
    """tongues and threads: the simulated heat is one smooth body at its root, so it is carved by streaks that climb with it
    (a whole number of turns over the loop), drawn out upward and bent by the same draught"""
    n, h, w = T.shape; P = 144; Y, X = np.mgrid[0:h, 0:w].astype(float); up = (h-1-Y)/h; f1 = tile(P, w, 3, 10, 5, 5); f2 = tile(P, w, 2, 5, 9); r1 = tile(P, w, 3, 8, 21, 4, True); out = []
    def at(F, y, x):
        a, b = np.floor(y).astype(int), np.floor(x).astype(int); fy, fx = y-a, x-b
        return (F[a % P, b % w]*(1-fx)+F[a % P, (b+1) % w]*fx)*(1-fy)+(F[(a+1) % P, b % w]*(1-fx)+F[(a+1) % P, (b+1) % w]*fx)*fy
    for i in range(n):
        s = i/n*P; wx = (at(f2, Y+s, X)-0.5)*46*(0.25+up); wy = (at(f2, Y+s+50, X+70)-0.5)*30
        d = np.clip((at(f1, Y+s*2+wy, X+wx)-0.28)/0.44, 0, 1); r = np.clip((at(r1, Y+s+wy, X+wx+40)-0.35)/0.5, 0, 1)
        out.append(np.clip(np.clip(T[i], 0, 1.15)*1.02-(1-d)*(0.24+0.36*up)-(1-r)*0.18+0.10*np.clip(T[i]*4, 0, 1), 0, 1))
    return np.array(out)
def foot(a, lo=2, hi=9):                                           # a root's own foot is ragged, never a ruled line: the lowest rows fade unevenly
    h, w = a.shape[:2]; n = noise(w, 8, 4)[0]; y = h-1-np.arange(h)[:, None]; a = a.copy()
    a[..., 3] = (a[..., 3]*np.clip((y+1-lo*n[None])/(lo+hi*n[None]**2), 0, 1)).astype(np.uint8); return a

if __name__ == '__main__':
    a = sys.argv
    if a[1] == 'layer':                                # sim.py layer SCENE SEED OUT.npz
        rng = np.random.default_rng(int(a[3])); fr, cols = {'wall': wall, 'breath': breath}[a[2]]()
        np.savez(a[4], T=np.array([x[0] for x in fr], np.float32), S=np.array([x[1] for x in fr], np.float32))
    else:                                              # sim.py bake OUT.png COLS GAIN SHIFT LAYER... [--preview]
        fl = [x for x in a[6:] if not x.startswith('--')]; T, S = stack(fl, float(a[5])); g = float(a[4])
        if '--heat' in a:                              # the wall is baked as heat (red) and soot (green), never as colour: the game mixes its rows, cools
            q = lambda x: (np.clip(x, 0, 1)*255).astype(np.uint8)      # their edges and only then lights them (js/dragonfire.js, sea)
            fr = [np.dstack([q(t), q(s2), np.zeros(t.shape, np.uint8), np.full(t.shape, 255, np.uint8)]) for t, s2 in zip(lick(T*g), S)]
        elif '--blow' in a:                            # where the jet strikes there is no ruled floor: it digs, deepest under the blow
            # …and past the blow the floor itself carries none of it: the game's own ground fire does (a flat red rule lay there)
            h, w = T.shape[1:]; y, x = np.mgrid[0:h, 0:w]; e = np.hypot((x-172)/62, (y-(h-34))/34); k = np.where(y > h-34, np.clip((1.12-e)/0.3, 0, 1), 1)
            # …nor does the roll of flame past the blow tower over the field: it is spent within a few strides of it
            far = np.clip((np.hypot(np.maximum(x-150, 0), (y-(h-8))*1.05)-66)/62, 0, 1)*(x > 150)
            fr = [foot(shade(np.maximum(t*k-far*1.5, 0), s2*k*(1-far), g), 3, 30) for t, s2 in zip(T, S)]
        else: fr = [foot(shade(t, s2, g)) for t, s2 in zip(T, S)]
        o = sheet(fr, int(a[3])); save(bg(o) if '--preview' in a else o, a[2]); print(a[2], T.shape); sys.exit()
