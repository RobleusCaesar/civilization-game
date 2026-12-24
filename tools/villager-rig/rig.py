#!/usr/bin/env python3
"""tools/villager-rig/rig.py: the villagers at work (ART_PLAN "THE VILLAGERS' WORK IS RIGGED"; CLAUDE.md "A HAND ON THE HAFT").

One set of motions in three dimensions, drawn on six bodies from eight sides. A body is the standing villager with the arms
taken off (assets/masters/villager/bare-*.png); the arms, the hands and the tool are drawn here, frame by frame, so a hand is
always on the haft, a tool keeps its shape and its size through the whole swing, and every facing shows the same stroke.

  python3 rig.py                 every strip into assets/units/
  python3 rig.py sheet OUT.png l1-m gather,mine      a contact sheet, eight facings down, frames across
"""
import numpy as np, subprocess, sys, os, json
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); MAST = os.path.join(ROOT, 'assets/masters/villager')
DIRS = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw']
F = {'s': (0, 1), 'se': (.7071, .7071), 'e': (1, 0), 'ne': (.7071, -.7071), 'n': (0, -1), 'nw': (-.7071, -.7071), 'w': (-1, 0), 'sw': (-.7071, .7071)}
SZ, CX, FOOT = 96, 48, 93          # a frame, the column his feet stand on, the last row of them (the 64 px frame's 61, bottom-centred)
KU, KY = 0.93, 0.42                # the house camera: how tall a height is drawn, how far down the screen a step toward it comes
INK = (15, 14, 18)

def read(p, w, h):
    d = subprocess.run(['convert', p, '-depth', '8', 'rgba:-'], capture_output=True, check=True).stdout; return np.frombuffer(d, np.uint8).reshape(h, w, 4).copy()
def write(p, a):
    h, w = a.shape[:2]; subprocess.run(['convert', '-size', f'{w}x{h}', '-depth', '8', 'rgba:-', '-strip', '-define', 'png:compression-level=9', p if p.endswith('raw.png') else 'PNG:'+p], input=a.tobytes(), check=True)

V = lambda *a: np.array(a, float)
def unit(v): return v/np.linalg.norm(v)
def sm(q): q = min(1, max(0, q)); return q*q*(3-2*q)

# ---------------------------------------------------------------- the people
WHO = {  # half the shoulders' width, the shoulder's height, arm's thickness, sleeve (share of the arm covered)
    'l1-m': dict(w=9.0, z=33, arm=2.25, sleeve=0), 'l1-f': dict(w=7.0, z=32, arm=1.85, sleeve=0),
    'l2-m': dict(w=9.0, z=33, arm=2.25, sleeve=.42), 'l2-f': dict(w=8.0, z=32, arm=2.4, sleeve=.86),
    'l3-m': dict(w=9.0, z=35, arm=2.25, sleeve=.40), 'l3-f': dict(w=7.6, z=34, arm=1.9, sleeve=0),
}
SKIN = [(206, 148, 100), (184, 122, 78), (126, 82, 56)]
BLUE = [(64, 110, 156), (64, 110, 156), (40, 74, 110)]     # measured off the body itself (body()): the tunic's two key blues
METAL = {1: [(196, 193, 178), (146, 143, 130), (92, 90, 84)], 2: [(236, 190, 110), (184, 128, 58), (120, 78, 36)], 3: [(222, 230, 236), (154, 168, 180), (92, 104, 118)]}
HORN = [(236, 226, 200), (200, 184, 146), (138, 120, 88)]
WOOD = [(158, 108, 62), (122, 78, 44), (78, 50, 30)]
WICK = [(204, 158, 92), (160, 114, 60), (100, 68, 38)]

def body(who, d):
    """the armless figure: feet on (32, 61) of a 64 frame"""
    a = read(f'{MAST}/body-{who}.png', 512, 64)[:, DIRS.index(d)*64:DIRS.index(d)*64+64]
    return a

# ---------------------------------------------------------------- the motions, each a list of keys over its loop
# butt: where the haft's end is (forward, right, up); d: the way it points; hands: how far along it each hand holds; lean:
# how far his shoulders come forward; drop: how far he sinks; twist: his right shoulder forward
def K(t, butt, d, hr, hl, lean=0, drop=0, twist=0, **k): return dict(t=t, butt=V(*butt), d=unit(V(*d)), hr=hr, hl=hl, lean=lean, drop=drop, twist=twist, **k)
# eased in, held, struck fast: `e` of a key is how the way INTO it goes (1 even, 2 gathering speed, 0.5 settling)
MOVES = {
    # a felling stroke: back over the right shoulder, held, down and across into the trunk, the axe left in the cut a moment
    'gather': dict(n=12, tool='axe', keys=[
        K(0, (8, 1, 25), (.72, .30, .62), 11, 1, 1, 0, .1), K(.34, (6, 0, 34), (-.52, .36, .77), 13, 1, -2, 0, -.4, e=.7), K(.46, (5, 0, 35), (-.74, .34, .58), 13, 1, -2.8, 0, -.5),
        K(.60, (11, 0, 25), (.96, .20, -.05), 8, 1, 4, 1.5, .5, e=2.2), K(.67, (11, 0, 25), (.95, .19, .02), 8, 1, 3.8, 2, .5), K(.80, (11, 0, 25), (.96, .20, -.05), 8, 1, 3.8, 2, .5), K(1, (8, 1, 25), (.72, .30, .62), 11, 1, 1, 0, .1)]),
    # the pick goes straight up over the head and straight down into the rock
    'mine': dict(n=12, tool='pick', keys=[
        K(0, (11, -1, 24), (.86, .12, .22), 12, 1, 2, 1, 0), K(.34, (9, -1, 38), (-.35, .16, .93), 14, 1, -1.5, 0, -.2, e=.7), K(.46, (8, -1, 39), (-.60, .16, .78), 14, 1, -2.5, 0, -.25),
        K(.60, (13, -1, 21), (.88, .04, -.44), 9, 1, 6, 4, .15, e=2.2), K(.68, (13, -1, 21.6), (.89, .04, -.40), 9, 1, 5.5, 4, .15), K(.80, (13, -1, 21), (.88, .04, -.44), 9, 1, 5.5, 4, .15), K(1, (11, -1, 24), (.86, .12, .22), 12, 1, 2, 1, 0)]),
    # a hoe is short work: lifted to the waist, dropped into the earth a stride ahead, and drawn home through it
    'farm': dict(n=12, tool='hoe', keys=[
        K(0, (5, -2, 27), (.80, .10, -.40), 12, 3, 3, 1, 0), K(.26, (4, -2, 31), (.93, .12, .22), 13, 3, 0, 0, -.1, e=.8), K(.34, (4, -2, 31.5), (.92, .12, .27), 13, 3, -.5, 0, -.1),
        K(.46, (9, -2, 25), (.80, .06, -.60), 11, 3, 6, 3, .1, e=2), K(.54, (9, -2, 25), (.80, .06, -.60), 11, 3, 6, 3, .1), K(.86, (1, -2, 26), (.76, .08, -.65), 12, 3, 3, 2, 0), K(1, (5, -2, 27), (.80, .10, -.40), 12, 3, 3, 1, 0)]),
    # the left hand holds the peg, the right drives it: two blows a loop
    'build': dict(n=12, tool='hammer', keys=[
        K(0, (9, 6, 35), (.45, -.05, .89), 1.5, None, 0, 0, -.1), K(.10, (7, 7, 38), (-.10, .05, .99), 1.5, None, -.8, 0, -.2), K(.20, (9, 5, 28.5), (.90, -.38, 0), 1.5, None, 3, 1.5, .3, e=2.2), K(.30, (9, 5, 29.4), (.88, -.38, .12), 1.5, None, 2.8, 1.5, .3),
        K(.50, (9, 6, 35), (.45, -.05, .89), 1.5, None, 0, 0, -.1), K(.60, (7, 7, 38), (-.10, .05, .99), 1.5, None, -.8, 0, -.2), K(.70, (9, 5, 28.5), (.90, -.38, 0), 1.5, None, 3, 1.5, .3, e=2.2), K(.80, (9, 5, 29.4), (.88, -.38, .12), 1.5, None, 2.8, 1.5, .3), K(1, (9, 6, 35), (.45, -.05, .89), 1.5, None, 0, 0, -.1)],
        peg=(20.5, 0, 24)),
    # down on his haunches at the bush: a hand goes in, tugs, and comes home to the basket at his knee
    'pick': dict(n=16, tool=None, basket=(9, -9, 7), keys=[
        K(0, (9, -4, 17), (1, 0, 0), 0, None, 4, 11, 0), K(.16, (23, 3, 14), (1, 0, 0), 0, None, 9, 11, .3, e=.8), K(.22, (23.5, 3, 14), (1, 0, 0), 0, None, 9, 11, .3), K(.27, (20, 3, 16), (1, 0, 0), 0, None, 7, 11, .2, e=2, held=1), K(.42, (10, -7, 15), (1, 0, 0), 0, None, 4, 11, 0, held=1), K(.48, (10, -8, 12), (1, 0, 0), 0, None, 4, 11.5, 0, held=1), K(.5, (10, -8, 12), (1, 0, 0), 0, None, 4, 11.5, 0),
        K(.66, (22, 8, 20), (1, 0, 0), 0, None, 8, 10.5, .3, e=.8), K(.72, (22.5, 8, 20), (1, 0, 0), 0, None, 8, 10.5, .3), K(.77, (18, 7, 20), (1, 0, 0), 0, None, 6, 11, .2, e=2, held=1), K(.92, (10, -7, 15), (1, 0, 0), 0, None, 4, 11, 0, held=1), K(.97, (10, -8, 12), (1, 0, 0), 0, None, 4, 11.5, 0, held=1), K(1, (9, -4, 17), (1, 0, 0), 0, None, 4, 11, 0)]),
    # up on his toes for the bough: reach, twist it off, and down to the basket on his arm
    'reach': dict(n=16, tool=None, basket=(8, -8, 20), carried=1, keys=[
        K(0, (9, -3, 29), (1, 0, 0), 0, None, 0, 0, 0), K(.16, (11, 4, 50), (1, 0, 0), 0, None, 1, -1, .3, e=.8), K(.22, (11, 4, 51), (1, 0, 0), 0, None, 1, -1.5, .3), K(.28, (9, 4, 46), (1, 0, 0), 0, None, 0, 0, .2, e=2, held=1), K(.42, (10, -5, 30), (1, 0, 0), 0, None, .5, 0, 0, held=1), K(.47, (9, -7, 25), (1, 0, 0), 0, None, 1, .5, 0, held=1), K(.5, (9, -7, 25), (1, 0, 0), 0, None, 1, .5, 0),
        K(.66, (14, 9, 46), (1, 0, 0), 0, None, 2, -1, .4, e=.8), K(.72, (14, 9, 47), (1, 0, 0), 0, None, 2, -1.5, .4), K(.78, (12, 8, 42), (1, 0, 0), 0, None, .5, 0, .2, e=2, held=1), K(.92, (10, -5, 30), (1, 0, 0), 0, None, .5, 0, 0, held=1), K(.97, (9, -7, 25), (1, 0, 0), 0, None, 1, .5, 0, held=1), K(1, (9, -3, 29), (1, 0, 0), 0, None, 0, 0, 0)]),
    # standing off a wolf: the same tool, short and quick
    'guard': dict(n=10, tool='pick', keys=[
        K(0, (9, -1, 27), (.72, .30, .60), 11, 1, 1, 1, .1), K(.26, (7, 0, 33), (-.35, .45, .82), 12, 1, -1, 1, -.4, e=.8), K(.36, (7, 0, 33.5), (-.45, .45, .77), 12, 1, -1.5, 1, -.45),
        K(.52, (13, -1, 26), (.97, .04, -.02), 8, 1, 6, 2, .5, e=2.2), K(.66, (13, -1, 25.6), (.97, .02, -.06), 8, 1, 5.5, 2, .5), K(1, (9, -1, 27), (.72, .30, .60), 11, 1, 1, 1, .1)]),
    # a hazel rod, held out and waited on; twice the tip is pulled, and the second time he strikes
    'fish': dict(n=24, tool='rod', keys=[
        K(0, (6, 3, 23), (.80, -.06, .60), 3, 11, 1, 0, 0), K(.25, (6, 3, 23.6), (.80, -.06, .61), 3, 11, 1, 0, 0), K(.40, (6, 3, 23), (.80, -.06, .60), 3, 11, 1, 0, 0), K(.44, (6, 3, 22.6), (.84, -.06, .54), 3, 11, 1.5, 0, 0, bend=3), K(.50, (6, 3, 23), (.80, -.06, .60), 3, 11, 1, 0, 0),
        K(.62, (6, 3, 23), (.80, -.06, .60), 3, 11, 1, 0, 0), K(.66, (6.5, 3, 22.4), (.86, -.06, .50), 3, 11, 2, .5, 0, bend=4), K(.72, (4, 3, 27), (.52, -.06, .85), 3, 11, -2.5, 0, 0, e=1.6, bend=5), K(.80, (4, 3, 27), (.55, -.06, .83), 3, 11, -2, 0, 0, bend=2), K(1, (6, 3, 23), (.80, -.06, .60), 3, 11, 1, 0, 0)]),
}
HAFT = {'axe': 28, 'pick': 28, 'hoe': 29, 'hammer': 13, 'rod': 40}

def at(move, t):
    ks = move['keys']; i = 0
    while i < len(ks)-2 and ks[i+1]['t'] <= t: i += 1
    a, b = ks[i], ks[i+1]; q = (t-a['t'])/(b['t']-a['t']); e = b.get('e', 1); q = sm(q) if e == 1 else (q**e if e > 1 else 1-(1-q)**(1/e))
    o = {k: (a[k]+(b[k]-a[k])*q if a[k] is not None else None) for k in ('butt', 'hr', 'hl', 'lean', 'drop', 'twist')}
    w = np.arccos(np.clip(a['d'] @ b['d'], -1, 1)); o['d'] = unit(a['d']*(1-q)+b['d']*q) if w < 1e-3 else unit((np.sin((1-q)*w)*a['d']+np.sin(q*w)*b['d'])/np.sin(w))
    o['bend'] = a.get('bend', 0)*(1-q)+b.get('bend', 0)*q; o['held'] = a.get('held', 0) and b.get('held', 0); return o

# ---------------------------------------------------------------- drawing
class Pic:
    def __init__(s): s.a = np.zeros((SZ, SZ, 4), np.uint8)
    def put(s, m, col): s.a[m] = (*col, 255)
YY, XX = np.mgrid[0:SZ, 0:SZ].astype(float)
def edge(m):
    o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; return o & ~m
def poly(P):
    """the pixels whose middle lies in a convex polygon; a sliver keeps at least its longest line"""
    P = np.array(P); c = P.mean(0); P = P[np.argsort(np.arctan2(P[:, 1]-c[1], P[:, 0]-c[0]))]; m = np.ones((SZ, SZ), bool)
    for i in range(len(P)):
        a, b = P[i], P[(i+1) % len(P)]; m &= (b[0]-a[0])*(YY-a[1])-(b[1]-a[1])*(XX-a[0]) >= -0.35*np.hypot(*(b-a))
    return m
def seg(a, b, ra, rb):
    d = b-a; L = d @ d+1e-9; q = np.clip(((XX-a[0])*d[0]+(YY-a[1])*d[1])/L, 0, 1); x, y = XX-a[0]-q*d[0], YY-a[1]-q*d[1]; return np.hypot(x, y) <= ra+(rb-ra)*q, q, x, y

class Shot:
    """one frame from one side"""
    def __init__(s, who, d, base):
        s.who, s.d, s.W = who, d, WHO[who]; s.tier = int(who[1]); fx, fy = F[d]; s.f, s.r = V(fx, fy), V(-fy, fx); s.base = base; s.layers = []; s.ky = {'s': .22, 'se': .29, 'sw': .29}.get(d, KY)      # (toward the camera a stride ahead would fall below the frame)
    def p(s, v):          # (forward, right, up) to the screen, and how near the camera
        g = s.f*v[0]+s.r*v[1]; y = FOOT-v[2]*KU+g[1]*s.ky; return V(CX+g[0], y if y < 92 else 92+(y-92)*.45), g[1]
    def add(s, depth, paint): s.layers.append((depth, paint))
    def limb(s, sh, hand, side, far):
        """shoulder to hand by an elbow that hangs down and out"""
        U, L = 9.2, 9.4; v = hand-sh; D = np.linalg.norm(v); D2 = min(D, U+L-.05); v = v/max(D, 1e-6); hand = sh+v*D2; h = (U*U-L*L+D2*D2)/(2*D2); k = np.sqrt(max(0, U*U-h*h))
        pole = V(-.35, .75*side, -1); pole = pole-v*(pole @ v); pole = unit(pole); el = sh+v*h+pole*k; A, B, C = (s.p(q) for q in (sh, el, hand)); r = s.W['arm']; sl = s.W['sleeve']
        col = [tuple(int(c*(.80 if far else 1)) for c in q) for q in SKIN]; blue = s.blue
        def paint(g):
            m1, q1, x1, y1 = seg(A[0], B[0], r+.25, r); m2, q2, x2, y2 = seg(B[0], C[0], r, r*.82); m = m1 | m2; along = np.where(m2, .5+q2*.5, q1*.5); lit = np.where(m2, x2+y2, x1+y1)
            g.put(edge(m), INK); g.put(m, col[1]); g.put(m & (lit < -.6), col[0]); g.put(m & (lit > 1.7), col[2])
            if sl:
                c = m & (along < sl); g.put(c, blue[0]); g.put(c & (lit > 1.2), blue[1]); g.put(m & (along >= sl) & (along < sl+.055), blue[1])
        def fist(g):
            m = np.hypot(XX-C[0][0], YY-C[0][1]) <= r*.94; g.put(edge(m) & (g.a[..., 3] == 0), INK); g.put(m, col[1]); g.put(m & (XX+YY < C[0][0]+C[0][1]-.4), col[0]); g.put(m & (XX+YY > C[0][0]+C[0][1]+2), col[2])
        return (A[1]+B[1]*2+C[1]*2)/5, paint, C[1], fist
    def haft(s, a, d, L, w=1.05, bend=0, cols=WOOD, taper=1):
        n = 6; pts = [s.p(a+d*L*i/n-V(0, 0, 1)*bend*(i/n)**2) for i in range(n+1)]; dep = [q[1] for q in pts]
        def bit(front):
            def paint(g):
                m = np.zeros((SZ, SZ), bool); li = np.zeros((SZ, SZ))
                for i in range(n):
                    if ((dep[i]+dep[i+1])/2 > s.cut) != front: continue
                    k0, k1 = 1-(1-taper)*i/n, 1-(1-taper)*(i+1)/n; q, _, x, y = seg(pts[i][0], pts[i+1][0], w*k0, w*k1); m |= q; li = np.where(q, x+y, li)
                g.put(edge(m), INK); g.put(m, cols[1]); g.put(m & (li < -.2), cols[0]); g.put(m & (li > .9), cols[2])
            return paint
        return bit
    def shape(s, a, d, b, P, cols, lit=None, th=1.0):
        """a flat piece in the plane of the haft and `b`, with some thickness; `lit` the part of it that is its edge"""
        n = np.cross(d, b); hull = [s.p(a+d*x+b*y+n*k)[0] for x, y in P for k in (-th, th)]; c = s.p(a+d*np.mean([x for x, _ in P])+b*np.mean([y for _, y in P]))[1]
        def paint(g):
            m = hullmask(hull); g.put(edge(m), INK); g.put(m, cols[1])
            if lit: e = hullmask([s.p(a+d*x+b*y+n*k)[0] for x, y in lit for k in (-th*.5, th*.5)]) & m; g.put(e, cols[0])
            g.put(m & edge(~m) & (YY > np.mean([q[1] for q in hull])+1), cols[2])
        return max(c, 3.2) if c > 0 else max(c, -2.9), paint      # the head is always seen on its haft, not through it

def hullmask(P):
    P = sorted(map(tuple, P)); lo, hi = [], []
    cr = lambda o, a, b: (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    for p in P:
        while len(lo) > 1 and cr(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in P[::-1]:
        while len(hi) > 1 and cr(hi[-2], hi[-1], p) <= 0: hi.pop()
        hi.append(p)
    H = lo[:-1]+hi[:-1]; m = np.ones((SZ, SZ), bool)
    if len(H) < 3: return seg(V(*P[0]), V(*P[-1]), .7, .7)[0]
    for i in range(len(H)):
        a, b = V(*H[i]), V(*H[(i+1) % len(H)]); L = np.hypot(*(b-a)); m &= ((b[0]-a[0])*(YY-a[1])-(b[1]-a[1])*(XX-a[0]))/L >= -.45
    return m

def frame(who, d, pose, t, base, tip=None):
    M = MOVES[pose]; k = at(M, t); s = Shot(who, d, base[0])
    # straight toward the camera, or straight away, a tool is a dot: there he works a little to his right, as anyone posed for it would
    ta = {'s': .85, 'n': .62, 'nw': .22}.get(d, 0); ca, sa = np.cos(ta), np.sin(ta); turn = lambda v: V(v[0]*ca-v[1]*sa, v[1]*ca+v[0]*sa, v[2]); k['butt'], k['d'] = turn(k['butt']), turn(k['d'])
    s.blue = base[1]; s.cut = 0.0; W = s.W; tier = s.tier
    # the body, leaned and sunk: each row of it comes from the row it stood on
    lean, drop = k['lean'], k['drop']; g = Pic(); src = s.base; ox = CX-32
    hip = 19.0
    def row(zz):          # where a point of his height goes: his legs fold, his back comes forward from the hip
        up = max(0, zz-15)/18; return zz-drop*min(1, max(0, zz-4)/(hip-4)), lean*min(up, 1.35)
    out = np.zeros((SZ, SZ, 4), np.uint8); to = []
    for sy in range(64): q = (61-sy)/KU; a, l = row(max(0, q)); a = a if q > 0 else q; to.append((FOOT-a*KU+s.f[1]*KY*l, s.f[0]*l))
    Y = np.round([q[0] for q in to])
    for y in range(max(0, int(Y.min())), min(SZ, int(Y.max())+1)):       # every row of the picture asks which row of him stands there (his head's top row last of all)
        near = np.abs(Y-y); sy = int(np.nonzero(near == near.min())[0][0]); dx = ox+int(round(to[sy][1])); out[y, dx:dx+64] = src[sy]
    # his shoulders go with him, and turn into the stroke
    cz, cl = row(W['z']); tw = k['twist']*4.5; side = base[2]
    def sh(sg): v = V(cl+sg*tw, sg*W['w']*(1-.12*abs(k['twist'])), cz); return v
    SR, SL = sh(1), sh(-1); L = []; hand = lambda q: k['butt']+k['d']*q
    HR = hand(k['hr']); HL = hand(k['hl']) if k['hl'] is not None else None; tool = M['tool']; d3 = k['d']; b = k['butt']
    if tool in ('axe', 'pick', 'hoe', 'hammer'):
        ks = [q['d'] for q in M['keys']]; ax = {'axe': np.cross(V(-.52, .36, .77), V(.96, .2, -.05)), 'pick': np.cross(V(-.35, .16, .93), V(.88, .04, -.44)), 'hoe': np.cross(V(.3, 0, .9), V(.8, 0, -.6)), 'hammer': np.cross(V(-.1, .05, .99), V(.9, -.38, 0))}[tool]
        e = unit(np.cross(unit(turn(ax)), d3)); H = HAFT[tool]; me = METAL[tier]
        if tool == 'axe': L.append(s.shape(b, d3, e, [(H-5.4, 1), (H-7.4, 8), (H+3, 7.6), (H+.4, 1), (H-5, -2.4), (H, -2.4)], me, [(H-7.4, 8), (H+3, 7.6), (H-6.8, 5.8), (H+2.4, 5.6)], 1.1))
        if tool == 'pick':
            c = HORN if tier == 1 else me; L.append(s.shape(b, d3, e, [(H-2.4, 0), (H+.6, 0), (H-1.6, 5), (H+.6, 5), (H-4.6, 9.6)], c, [(H+.6, 0), (H+.6, 5), (H-4.6, 9.6)], .9)); L.append(s.shape(b, d3, e, [(H-2.4, 0), (H+.6, 0), (H-1.6, -4), (H+.4, -4), (H-3.6, -7.4)], c, [(H+.6, 0), (H+.4, -4), (H-3.6, -7.4)], .9))
        if tool == 'hoe': L.append(s.shape(b, d3, e, [(H-1.6, 0), (H+1.2, 0), (H-3.2, 5.8), (H+.2, 6.4)], me if tier > 1 else METAL[1], [(H-3.2, 5.8), (H+.2, 6.4), (H-2.8, 4.4), (H+.4, 4.8)], 2.4))
        if tool == 'hammer': L.append(s.shape(b, d3, e, [(H-3.2, -4.2), (H+2, -4.2), (H-3.2, 3.6), (H+2, 3.6)], WOOD if tier < 3 else me, [(H-3.2, 3.6), (H+2, 3.6), (H-3.2, 2.4), (H+2, 2.4)], 2))
        bit = s.haft(b, d3, H); L.append((-3, bit(False))); L.append((3, bit(True)))
    if tool == 'rod':
        bit = s.haft(b-d3*3, d3, HAFT['rod'], .95, k['bend'], WOOD, .45); L.append((-3, bit(False))); L.append((3, bit(True)))
        if tip is not None: e = s.p(b-d3*3+d3*HAFT['rod']-V(0, 0, 1)*k['bend'])[0]; tip.append((float(e[0]-CX), float(e[1]-FOOT)))
    if 'peg' in M:
        P = turn(V(*M['peg'])); HL = P-V(1.5, 0, 6); q0 = s.haft(P-V(0, 0, 14), V(0, 0, 1), 14, 1.0, 0, WOOD); L.append((-3, q0(False))); L.append((3, q0(True)))
    if 'basket' in M:
        B = V(*M['basket']); B = B+V(cl*.5, 0, 0) if M.get('carried') else B; HL = B+V(0, 0, 8.5); c0, dp = s.p(B)
        def bask(g):
            m = (np.abs(XX-c0[0]) <= 5.2-.22*np.maximum(0, YY-c0[1])) & (YY >= c0[1]-3) & (YY <= c0[1]+3.4); rim = ((XX-c0[0])/5.6)**2+((YY-c0[1]+3)/2.1)**2 <= 1; a = np.abs(((XX-c0[0])/5)**2+((YY-c0[1]+3)/6.4)**2-1) < .24; a &= YY < c0[1]-3; m |= rim
            g.put(edge(m), INK); g.put(a, WICK[2]); g.put(m, WICK[1]); g.put(m & ((XX.astype(int)+YY.astype(int)*2) % 4 == 0), WICK[0]); g.put(m & (YY > c0[1]+1.6), WICK[2]); g.put(rim, WICK[0]); ins = ((XX-c0[0])/4.2)**2+((YY-c0[1]+3)/1.2)**2 <= 1; g.put(ins, FRUIT[pose][1]); g.put(ins & ((XX.astype(int)+YY.astype(int)) % 3 == 0), FRUIT[pose][0])
        L.append((dp, bask))
    arms = [s.limb(SR, HR, 1, s.r[1]*1 < -.3)]
    if HL is None: HL = SL+V(2, -2, -17)
    arms.append(s.limb(SL, HL, -1, -s.r[1] < -.3))
    for dep, ap, hd, fist in arms:
        L.append((dep-.2, ap))
        L.append((max(hd, .01)+3.6 if hd > 0 else min(hd, -.01)+.05-3 if hd < -3 else hd, fist))
    if k['held']:
        c, dp = s.p(HR+V(1.5, 0, -.5))
        def fruit(g): m = np.hypot(XX-c[0], YY-c[1]) <= 1.5; g.put(edge(m), INK); g.put(m, FRUIT[pose][1]); g.put(m & (XX+YY < c[0]+c[1]-.5), FRUIT[pose][0])
        L.append((dp+4 if dp > 0 else dp-2, fruit))
    for dep, paint in sorted([q for q in L if q[0] <= 0], key=lambda q: q[0]): paint(g)
    m = out[..., 3] > 100; g.a[m] = out[m]
    for dep, paint in sorted([q for q in L if q[0] > 0], key=lambda q: q[0]): paint(g)
    return g.a
FRUIT = {'pick': [(236, 92, 104), (176, 34, 60)], 'reach': [(240, 116, 84), (188, 48, 44)]}

def load(who, d):
    a = body(who, d); m = a[..., 3] > 100; c = a[m][:, :3].astype(int); u, n = np.unique(c, axis=0, return_counts=True); bl = [(n[i], tuple(int(v) for v in u[i])) for i in range(len(u)) if u[i][2] > u[i][0]+45]; bl.sort(reverse=True)
    top = sorted((q[1] for q in bl[:2]), key=lambda q: -sum(q)); return a, top if len(top) == 2 else [(64, 110, 156), (40, 74, 110)], 0
def strip(who, d, pose, tips=None):
    b = load(who, d); n = MOVES[pose]['n']; fr = [frame(who, d, pose, i/n, b, tips) for i in range(n)]; return np.concatenate(fr, 1)
def job(a): who, d, pose, out = a; t = []; write(out, strip(who, d, pose, t)); return who, d, pose, t

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'sheet':
        rows = []; poses = sys.argv[4].split(','); n = max(MOVES[p]['n'] for p in poses); step = int(sys.argv[5]) if len(sys.argv) > 5 else 1
        for p in poses:
            for d in (sys.argv[6].split(',') if len(sys.argv) > 6 else DIRS):
                a = strip(sys.argv[3], d, p); a = np.concatenate([a[:, i*SZ:(i+1)*SZ] for i in range(0, MOVES[p]['n'], step)], 1); rows.append(np.pad(a, ((0, 0), (0, max(0, (n+step-1)//step*SZ-a.shape[1])), (0, 0))))
        a = np.concatenate(rows, 0); k = a[..., 3:]/255.; a = np.dstack([(a[..., :3]*k+np.array([95, 138, 58])*(1-k)).astype(np.uint8), np.full(a.shape[:2], 255, np.uint8)]); write(sys.argv[2], a); sys.exit()
    J = [(w, d, p, f'{ROOT}/assets/units/unit-villager-{w}-{d}-{p}.png') for w in WHO for d in DIRS for p in MOVES]
    with ProcessPoolExecutor() as ex: R = list(ex.map(job, J, chunksize=8))
    T = {d: [[round(x, 1) for x in q] for q in next(t for w, dd, p, t in R if w == 'l1-m' and dd == d and p == 'fish')] for d in DIRS}
    # where the rod's tip is in every frame of 'fish', from his feet, in art pixels: the game hangs the line from it (R.drawCastLines)
    open(f'{ROOT}/js/rod-tips.js', 'w').write('// written by tools/villager-rig/rig.py: the rod tip in each frame of the fishing strips, from the feet, in art px\nwindow.ROD_TIPS = '+json.dumps(T, separators=(',', ':'))+';\n'); print(len(J), 'strips')
