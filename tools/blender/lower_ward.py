"""The lower ward: houses, towers and walls stepping down the crag below the castle. Not in the photographs; added on request.
   Same kit and units as castle_parts.py. Everything here keeps its own materials instead of the projected photo."""
import math, random
import numpy as np
from kit import Part, P, F, CX, HY, D0, MATS
import castle_parts as cp
R = random.Random(12); parts, windows, lamps, zones, glows = [], [], [], [], []
def td(x, y, e=.012): return cp.terrain_d(x, y) - e
def new(n): p = Part('Ward_' + n); parts.append(p); return p
def lit(x0, x1, eave, base, rows=None, w=4.6, h=7.5, step=11):
    H = base - eave; rows = rows or max(1, int(H / 19)); n = max(1, int((x1 - x0 - 6) / step))
    for r in range(rows):
        for i in range(n):
            if R.random() < .84: windows.append(((x0 + x1) / 2 + (i - (n - 1) / 2) * step, eave + 8 + r * (H - 9) / rows, w, h, 1, R.random() < .24))
def house(name, x0, x1, base, eave, ridge, gable='side', e=.016, chim=1, depth=.05, turn=.0):
    t = new(name); m = (x0 + x1) / 2; d = td(m, base, e); L, Rr = d + max(0, turn), d + max(0, -turn); z = lambda q: q
    t.loft([(eave, [(x0, L), (x1, Rr), (x1, Rr + depth), (x0, L + depth)]), (base + 34, [(x0, L), (x1, Rr), (x1, Rr + depth), (x0, L + depth)])], 'stone', cap=False)
    t.loft([(base - 3, [(x0 - 1, L - .0022), (x1 + 1, Rr - .0022), (x1 + 1, Rr + depth), (x0 - 1, L + depth)]), (base + 34, [(x0 - 1, L - .0022), (x1 + 1, Rr - .0022), (x1 + 1, Rr + depth), (x0 - 1, L + depth)])], 'trim')
    A, B = P(x0, eave, L), P(x1, eave, Rr); B[2] = A[2]; back = np.array([0, D0 * depth, 0]); u = (B - A) / np.linalg.norm(B - A); rz = P(m, ridge, d + depth * (.5 if gable == 'side' else 0))[2]; over = u * .28
    if gable == 'side':
        r0, r1 = A + back / 2, B + back / 2; r0[2] = r1[2] = rz; f = np.array([0, -.35, -.35 * (rz - A[2]) / (back[1] / 2)])
        t.add([A, B, r1, r0, A + back, B + back], [[0, 3, 4], [1, 5, 2]], 'stone'); q = [A - over + f, B + over + f, r1 + over, r0 - over, A + back - over, B + back + over]; th = np.array([0, 0, -.16]); t.add(q + [p + th for p in q], [[0, 1, 2, 3], [3, 2, 5, 4], [6, 9, 8, 7], [0, 6, 7, 1], [0, 3, 9, 6], [1, 7, 8, 2]], 'roof')
        if x1 - x0 > 44:
            for k in range(int((x1 - x0) / 30)):       # dormers
                c = x0 + (k + .5) * (x1 - x0) / int((x1 - x0) / 30); y = eave - (eave - ridge) * .42; t.slab([(c - 4, y + 7), (c - 4, y), (c, y - 5), (c + 4, y), (c + 4, y + 7)], d + depth * .12, 2.2); t.slab([(c - 5, y + 1), (c, y - 6.5), (c + 5, y + 1), (c, y - 4.2)], d + depth * .11, 2.6, 'roof'); windows.append((c, y + 2.6, 3.6, 5, 1, False))
    else:
        g = (A + B) / 2; g[2] = rz; t.add([A, B, g, A + back, B + back, g + back], [[0, 1, 2], [5, 4, 3]], 'stone'); f = np.array([0, -.35, 0]); dn = (A - g) * .07; dm = (B - g) * .07; q = [A + dn + f, g + f, B + dm + f, A + dn + back, g + back, B + dm + back]; th = np.array([0, 0, -.17]); t.add(q + [p + th for p in q], [[0, 1, 4, 3], [1, 2, 5, 4], [0, 6, 7, 1], [1, 7, 8, 2], [6, 9, 10, 7], [7, 10, 11, 8]], 'roof'); windows.append((m, eave - 2, 4, 6.5, 1, False))
    for k in range(chim): c = x0 + (x1 - x0) * (.22 if k == 0 else .8); t.slab([(c - 2, ridge + 9), (c - 2, ridge - 6), (c + 2, ridge - 6), (c + 2, ridge + 9)], d + depth * .42, 1.0); t.slab([(c - 2.7, ridge - 4.5), (c - 2.7, ridge - 6.6), (c + 2.7, ridge - 6.6), (c + 2.7, ridge - 4.5)], d + depth * .41, 1.3, 'trim')
    for y in (eave + .5,): t.beam(A - [0, .06, .1], B - [0, .06, .1], .3, .22)
    lit(x0, x1, eave, base); zones.append((x0 - 4, ridge - 4, x1 + 4, base + 8)); glows.append((m, base - 3, d, .5 + (x1 - x0) / 90)); return d
def tower(name, cx, r, base, top, tip, e=.02, crenel=False):
    t = new(name); d = td(cx, base, e); t.lathe(d, [(top, cx - r, cx + r), (base - 6, cx - r, cx + r), (base + 36, cx - r * 1.12, cx + r * 1.12)], 'stone', 28); t.lathe(d, [(top + 7, cx - r * 1.03, cx + r * 1.03), (top + 2, cx - r * 1.16, cx + r * 1.16), (top - 1, cx - r * 1.16, cx + r * 1.16)][::-1], 'trim', 28); t.ring_boxes(d, top + 3, top + 8, cx - r * 1.1, cx + r * 1.1, 18, .5, .35, 0, 'trim')
    if crenel: t.ring_boxes(d, top - 7, top, cx - r * 1.14, cx + r * 1.14, 11, .6, .45)
    else: t.lathe(d, [(tip, cx - .4, cx + .4), (tip + (top - tip) * .25, cx - r * .22, cx + r * .22), (top - 5, cx - r * .98, cx + r * .98), (top + .5, cx - r * 1.28, cx + r * 1.28)], 'roof', 28)
    for k, y in enumerate(np.arange(top + 15, base - 6, 19)): windows.append((cx + (-3 if k % 2 else 3), float(y), 4, 7.5, 1, k % 3 == 2))
    zones.append((cx - r - 4, tip, cx + r + 4, base + 8)); glows.append((cx, base - 3, d, .5))
def wall(name, pts, h, e=.012, lampstep=34):
    """Crenellated wall; pts = (px, py of the foot)."""
    t = new(name)
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        da, db = td(xa, ya, e), td(xb, yb, e); A, B = P(xa, ya - h, da), P(xb, yb - h, db); dn = np.array([0, 0, -(h + 34) / F * D0 * da]); bk = np.array([0, 1.5, 0]); q = [A, B, B + dn, A + dn, A + bk, B + bk, B + dn + bk, A + dn + bk]; t.add(q, [[3, 2, 1, 0], [0, 1, 5, 4], [0, 4, 7, 3], [1, 2, 6, 5]], 'stone'); n = max(2, int((xb - xa) / 6.5)); t.wall_merlons(A + [0, .25, 0], B + [0, .25, 0], .62, n, .56, .45); t.beam(A - [0, .05, .18], B - [0, .05, .18], .3, .24); zones.append((xa, min(ya, yb) - h - 5, xb, max(ya, yb) + 6))
        for k in range(int((xb - xa) / lampstep)): f = (k + .5) * lampstep / (xb - xa); lamps.append((xa + (xb - xa) * f, ya + (yb - ya) * f - h * .55))
# --- round the chapel and the gate arch
house('Chapel_Nave', 500, 566, 660, 604, 566, 'side', e=.006, chim=0, depth=.045); house('Chapel_Choir', 584, 636, 662, 600, 552, 'front', e=.010, chim=0); tower('Chapel_Belfry', 574, 9.5, 660, 574, 528, e=.022)
wall('Gate_WallWest', [(640, 668), (718, 672)], 34); tower('Gate_TowerWest', 727, 13, 674, 606, 566); tower('Gate_TowerEast', 818, 13, 676, 606, 566); wall('Gate_WallEast', [(831, 676), (905, 674), (985, 664)], 30)
house('Gate_Lodge', 744, 800, 612, 590, 568, 'side', e=.030, chim=2, depth=.035)
# --- terrace above
house('Terrace_A', 645, 690, 628, 594, 566, 'side'); house('Terrace_B', 693, 722, 622, 584, 552, 'front'); house('Terrace_C', 600, 640, 574, 548, 528, 'side', e=.008); house('Terrace_D', 838, 884, 636, 604, 578, 'side', chim=2); house('Terrace_E', 888, 918, 640, 600, 568, 'front'); tower('Terrace_Tower', 932, 12, 648, 584, 544); house('Terrace_F', 840, 872, 594, 570, 552, 'side', e=.022); house('Terrace_G', 1092, 1142, 640, 612, 590, 'side')
# --- western slope
wall('West_Wall', [(300, 700), (372, 684), (440, 676), (497, 668)], 26); tower('West_TowerA', 300, 14, 706, 640, 598); tower('West_TowerB', 440, 12, 680, 616, 578)
house('West_A', 318, 362, 672, 640, 616, 'side', chim=2); house('West_B', 366, 394, 666, 628, 598, 'front'); house('West_C', 398, 430, 652, 622, 600, 'side'); house('West_D', 322, 352, 622, 594, 570, 'front'); house('West_E', 356, 404, 614, 586, 564, 'side'); house('West_F', 408, 436, 606, 574, 548, 'front'); house('West_G', 446, 492, 636, 606, 584, 'side'); house('West_H', 444, 474, 586, 558, 536, 'side', e=.01); house('West_I', 262, 292, 660, 630, 606, 'front')
# --- below the clock tower
house('East_A', 1128, 1172, 668, 640, 618, 'side'); tower('East_Tower', 1188, 11, 672, 614, 576); house('East_B', 1204, 1252, 660, 632, 610, 'side', chim=2)
def own(p):   # these parts never take the photo
    p.m = [MATS.index('ward_' + MATS[m]) if 'ward_' + MATS[m] in MATS else m for m in p.m]; return p
