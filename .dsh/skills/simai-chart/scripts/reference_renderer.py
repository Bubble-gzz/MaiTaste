import re, math, os, subprocess, time, random, bisect
from PIL import Image, ImageDraw, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
SKIN = os.path.join(ROOT, "assets", "skin")
CHAR = os.path.join(ROOT, "reference", "charts", "帮你熟悉simai格式的样例", "[DX] Alcyone")
FFMPEG = os.path.join(ROOT, "reference", "tools", "ffmpeg", "bin", "ffmpeg.exe")
W, H = 1920, 1078
CX, CY = 960, 539
R = 445.0
MAIN = 4.8
SCALE = R / MAIN
FPS = 60
SPEED = 7.0
APPEAR_RATE = 0.265
INNER = 1.225
DUR = float(os.environ.get("SIMAI_TEST_SEC", "154.058604"))
NFRAMES = int(round(FPS * DUR))
TOUCH_WHOLE = 3.209385682 * (SPEED ** -0.9549621752)
TOUCH_DISPLAY = 0.2 * TOUCH_WHOLE
TOUCH_MOVE = 0.8 * TOUCH_WHOLE
TOUCH_FAN_START = 0.30
TOUCH_FADE_RATIO = TOUCH_FAN_START / 0.4

CENTER_R = MAIN * math.cos(math.pi * 3 / 8)
PPQQ_R = MAIN * math.cos(math.pi / 8) / 2
GROUP_B_R = CENTER_R / math.cos(math.pi / 8)
EPS_RAD = 0.002

def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))
def load(name): return Image.open(os.path.join(SKIN, name)).convert("RGBA")
def wrap(n): return ((n - 1) % 8 + 8) % 8 + 1
def cw_dist(a, b): return ((b - a) % 8 + 8) % 8
def is_upper(k): return k in (7, 8, 1, 2)

def angle_of(i): return math.pi * (5.0 / 8.0 - i / 4.0)
def A(i):
    a = angle_of(i); return (MAIN * math.cos(a), MAIN * math.sin(a))
def B(i):
    a = angle_of(i); return (GROUP_B_R * math.cos(a), GROUP_B_R * math.sin(a))
def circle(idx):
    if idx == 0: return ((0.0, 0.0), CENTER_R)
    if idx == 9: return ((0.0, 0.0), MAIN)
    a = math.pi * (3 / 4 - idx / 4)
    return ((PPQQ_R * math.cos(a), PPQQ_R * math.sin(a)), PPQQ_R)
def polar_src(a, r): return (r * math.cos(a), r * math.sin(a))
def to_screen(p): return (CX + p[0] * SCALE, CY - p[1] * SCALE)
def to_screen_px(a, radius_px): return (CX + radius_px * math.cos(a), CY - radius_px * math.sin(a))

def ieee_r(x, y): return x - y * math.floor(x / y + 0.5)
def calc_tan(point, circ, is_ccw):
    c, r = circ
    hx, hy = point[0] - c[0], point[1] - c[1]
    hyp = math.hypot(hx, hy)
    delta = math.acos(clamp(r / hyp, -1, 1))
    return ieee_r(math.atan2(hy, hx) + (delta if is_ccw else -delta), 2 * math.pi)

class PB:
    def __init__(self, start):
        self.cur = start; self.segs = []
    def line_to(self, pt):
        if math.hypot(pt[0] - self.cur[0], pt[1] - self.cur[1]) < 1e-6: return
        self.segs.append(('line', self.cur, pt)); self.cur = pt
    def tangent_to_circle(self, circ, is_ccw):
        c, r = circ; ang = calc_tan(self.cur, circ, is_ccw)
        self.line_to((c[0] + r * math.cos(ang), c[1] + r * math.sin(ang)))
    def arc_to_angle(self, center, end_rad, is_ccw, skip_if_zero):
        dx, dy = self.cur[0] - center[0], self.cur[1] - center[1]
        r = math.hypot(dx, dy); start = math.atan2(dy, dx)
        if abs(ieee_r(end_rad - start, 2 * math.pi)) < EPS_RAD:
            if skip_if_zero: return
            end_rad = start + (2 * math.pi if is_ccw else -2 * math.pi)
        elif is_ccw:
            if start > end_rad: start -= 2 * math.pi
        else:
            if start < end_rad: start += 2 * math.pi
        self.segs.append(('arc', center, r, start, end_rad))
        self.cur = (center[0] + r * math.cos(end_rad), center[1] + r * math.sin(end_rad))
    def arc_to_tangent(self, target, center, is_ccw):
        r = math.hypot(self.cur[0] - center[0], self.cur[1] - center[1])
        end_rad = calc_tan(target, (center, r), not is_ccw)
        self.arc_to_angle(center, end_rad, is_ccw, False)
    def node_to_orbit(self, circ, is_ccw):
        c, r = circ; d = math.hypot(self.cur[0] - c[0], self.cur[1] - c[1])
        if abs(d - r) < 0.1: return
        self.tangent_to_circle(circ, is_ccw)
    def orbit_to_node(self, target, center, is_ccw):
        r = math.hypot(self.cur[0] - center[0], self.cur[1] - center[1])
        d = math.hypot(target[0] - center[0], target[1] - center[1])
        if abs(d - r) < 0.1:
            self.arc_to_angle(center, math.atan2(target[1] - center[1], target[0] - center[0]), is_ccw, False); return
        self.arc_to_tangent(target, center, is_ccw); self.line_to(target)
    def full_circle(self, center, is_ccw):
        r = math.hypot(self.cur[0] - center[0], self.cur[1] - center[1])
        a0 = math.atan2(self.cur[1] - center[1], self.cur[0] - center[0])
        a1 = a0 + (2 * math.pi if is_ccw else -2 * math.pi)
        self.segs.append(('arc', center, r, a0, a1))

def build_slide(shape, s, e, via=None):
    pb = PB(A(s))
    if shape == '-':
        pb.line_to(A(e))
    elif shape in ('>', '<', '^'):
        if shape == '>': is_cw = is_upper(s)
        elif shape == '<': is_cw = not is_upper(s)
        else:
            rel = cw_dist(s, e); is_cw = rel < 4
        ccw = not is_cw; c9 = circle(9)
        pb.node_to_orbit(c9, ccw); pb.orbit_to_node(A(e), c9[0], ccw)
    elif shape == 'v':
        pb.line_to((0.0, 0.0)); pb.line_to(A(e))
    elif shape == 'V':
        pb.line_to(A(via)); pb.line_to(A(e))
    elif shape in ('p', 'q'):
        ccw = (shape == 'p'); c0 = circle(0)
        pb.node_to_orbit(c0, ccw); pb.orbit_to_node(A(e), c0[0], ccw)
    elif shape in ('pp', 'qq'):
        ccw = (shape == 'pp'); idx = wrap(s + 2) if shape == 'pp' else wrap(s - 1)
        c = circle(idx); travel = cw_dist(s, e) if shape == 'pp' else cw_dist(e, s)
        pb.node_to_orbit(c, ccw)
        if travel in (3, 4): pb.full_circle(c[0], ccw)
        pb.orbit_to_node(A(e), c[0], ccw)
    elif shape in ('s', 'z'):
        f, sec = wrap(s - 2), wrap(s + 2)
        if shape == 'z': f, sec = sec, f
        pb.line_to(B(f)); pb.line_to(B(sec)); pb.line_to(A(e))
    elif shape == 'w':
        for en in (wrap(e - 1), e, wrap(e + 1)):
            pb.line_to(A(en))
    return pb.segs

def seg_points(seg):
    pts = []
    if seg[0] == 'line':
        a, b = seg[1], seg[2]
        sa, sb = to_screen(a), to_screen(b)
        d = math.hypot(sb[0] - sa[0], sb[1] - sa[1]); n = max(1, int(d / 6))
        for k in range(n + 1):
            t = k / n; pts.append((sa[0] + (sb[0] - sa[0]) * t, sa[1] + (sb[1] - sa[1]) * t))
    else:
        _, c, r, a0, a1 = seg
        sweep = abs(a1 - a0); n = max(2, int(r * sweep * SCALE / 6))
        for k in range(n + 1):
            a = a0 + (a1 - a0) * k / n
            pts.append(to_screen((c[0] + r * math.cos(a), c[1] + r * math.sin(a))))
    return pts

def build_poly(segs):
    pts = []
    for seg in segs:
        sp = seg_points(seg)
        if pts and math.hypot(pts[-1][0] - sp[0][0], pts[-1][1] - sp[0][1]) < 1e-3: sp = sp[1:]
        pts.extend(sp)
    return pts

def poly_cum(pts):
    cum = [0.0]
    for k in range(1, len(pts)):
        cum.append(cum[-1] + math.hypot(pts[k][0] - pts[k-1][0], pts[k][1] - pts[k-1][1]))
    return cum

def poly_at(pts, cum, d):
    if d <= 0: return pts[0]
    if d >= cum[-1]: return pts[-1]
    lo, hi = 0, len(cum) - 1
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if cum[mid] <= d: lo = mid
        else: hi = mid
    f = (d - cum[lo]) / ((cum[hi] - cum[lo]) or 1.0)
    return (pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f)

# ---------- parse full inote_5 ----------
txt = open(os.path.join(CHAR, "maidata.txt"), encoding="utf-8").read()
fm = re.search(r"&first=([^\r\n]+)", txt)
FIRST = float(fm.group(1)) if fm else 0.0
m = re.search(r"&inote_5=(.*?)(?=\n\s*E\s*(?:\n|$))", txt, re.S)
body = m.group(1)
bpm, n = 120.0, 4.0; slot = 4 * 60 / bpm / n; cur = 0.0
notes = []; i, L = 0, len(body)

def parse_dur(dur):
    if dur.startswith('#'): return float(dur[1:])
    if '#' in dur:
        bp, rest = dur.split('#', 1); d, c = rest.split(':'); return (60.0 / float(bp)) * (4.0 / float(d)) * float(c)
    d, c = dur.split(':'); return (60.0 / bpm) * (4.0 / float(d)) * float(c)

def parse_slide_group(part, cur):
    paths = part.split('*'); out = []
    first_start = None; first_flags = ''
    for idx, path in enumerate(paths):
        path = path.strip()
        mm = re.match(r'^(.*)\[([^\]]+)\]$', path)
        if not mm: print("SLIDE NO DUR", path, cur); continue
        bodypart, dur = mm.group(1), mm.group(2)
        if idx == 0:
            if not bodypart or not bodypart[0].isdigit():
                print("SLIDE NO START", path, cur); continue
            start = int(bodypart[0]); rest = bodypart[1:]
        else:
            start = first_start; rest = bodypart
        k = 0
        while k < len(rest) and rest[k] in 'bxhm$@!?':
            k += 1
        flags = rest[:k]; shape_part = rest[k:]
        sm = re.match(r'^(pp|qq|V|[<>^vpqszw-])(.*)$', shape_part)
        if not sm: print("SLIDE SHAPE??", path, 'rest=', rest, cur); continue
        shape = sm.group(1); tail = sm.group(2)
        if not tail or not tail[0].isdigit():
            print("SLIDE NO END", path, cur); continue
        if idx == 0:
            first_start = start; first_flags = flags
        if shape == 'V':
            if len(tail) < 2 or not tail[1].isdigit():
                print("V BAD", path, cur); continue
            via = int(tail[0]); end = int(tail[1])
        else:
            via = None; end = int(tail[0])
        brk = ('b' in flags) or ('b' in first_flags) or (idx > 0 and 'b' in first_flags)
        ex = ('x' in flags) or ('x' in first_flags)
        move = parse_dur(dur)
        out.append({'kind': 'slide', 't': cur, 's': start, 'e': end, 'via': via, 'shape': shape,
                    'break': brk, 'ex': ex, 'move': move, 'wait': 60.0 / bpm})
    return out

while i < L:
    ch = body[i]
    if ch.isspace(): i += 1; continue
    if ch == '(':
        j = body.index(')', i); bpm = float(body[i+1:j]); slot = 4 * 60 / bpm / n; i = j + 1; continue
    if ch == '{':
        j = body.index('}', i); inner = body[i+1:j]
        if inner.startswith('#'): slot = float(inner[1:])
        else: n = float(inner); slot = 4 * 60 / bpm / n
        i = j + 1; continue
    if ch == ',': cur += slot; i += 1; continue
    j = body.find(',', i)
    if j == -1: j = L
    tok = body[i:j].strip(); i = j
    if not tok: continue
    if tok == 'E': break
    for part in tok.split('/'):
        part = part.strip()
        if not part: continue
        mm = re.match(r'^([1-8])([bhmx$@!?]*)(?:\[([^\]]*)\])?$', part)
        if mm:
            flags, dur = mm.group(2), mm.group(3)
            if 'h' in flags:
                notes.append({'kind': 'hold', 't': cur, 'button': int(mm.group(1)), 'dur': parse_dur(dur) if dur else (60.0/bpm)*(4.0/1280.0),
                              'break': 'b' in flags, 'ex': 'x' in flags})
            else:
                notes.append({'kind': 'tap', 't': cur, 'button': int(mm.group(1)), 'break': 'b' in flags, 'ex': 'x' in flags})
            continue
        tm = re.match(r'^([A-E])([1-8]?)([a-z]*)(?:\[([^\]]*)\])?$', part)
        if tm:
            notes.append({'kind': 'touch', 't': cur, 'area': tm.group(1), 'idx': int(tm.group(2)) if tm.group(2) else 1,
                          'break': 'b' in tm.group(3), 'ex': 'x' in tm.group(3)})
            continue
        notes.extend(parse_slide_group(part, cur))
print("parsed notes", len(notes), "last t", max([x['t'] for x in notes], default=0))

# EACH: every note sharing a timestamp (including repeated slide paths) is yellow.
_by_time = {}
for _n in notes:
    _by_time.setdefault(round(_n['t'], 3), []).append(_n)
for _g in _by_time.values():
    _is_each = len(_g) > 1
    for _n in _g:
        _n['each'] = _is_each

# ---------- assets ----------
def tint_img(im, rgb):
    out = Image.new("RGBA", im.size, (rgb[0], rgb[1], rgb[2], 0))
    out.putalpha(im.getchannel("A"))
    return out

tap_src = load("tap.png"); tap_each_src = load("tap_each.png"); tap_break_src = load("tap_break.png"); tap_ex_src = load("tap_ex.png")
touch_src = load("touch.png"); touch_each_src = load("touch_each.png"); touch_point_src = load("touch_point.png"); touch_point_each_src = load("touch_point_each.png")
touch_just_src = load("touch_just.png")
star_src = load("star.png"); star_each_src = load("star_each.png"); star_break_src = load("star_break.png"); star_ex_src = load("star_ex.png")
slide_src = load("slide.png"); slide_each_src = load("slide_each.png"); slide_break_src = load("slide_break.png")
hold_src = load("hold.png"); hold_each_src = load("hold_each.png"); hold_break_src = load("hold_break.png"); hold_ex_src = load("hold_ex.png")
tap_size = int(0.95 * SCALE); tar_s = int(0.72 * SCALE)
slide_sz = (int(0.70 * SCALE), int(0.94 * SCALE))
tap_base = tap_src.resize((tap_size, tap_size), Image.LANCZOS)
tap_each_base = tap_each_src.resize((tap_size, tap_size), Image.LANCZOS)
tap_break_base = tap_break_src.resize((tap_size, tap_size), Image.LANCZOS)
tap_ex_base = tap_ex_src.resize((tap_size, tap_size), Image.LANCZOS)
EX_PINK = (255, 172, 225); EX_YELLOW = (255, 254, 119); EX_WHITE = (255, 255, 255)
tap_ex_pink = tint_img(tap_ex_base, EX_PINK); tap_ex_yellow = tint_img(tap_ex_base, EX_YELLOW)
star_base = star_src.resize((tar_s, tar_s), Image.LANCZOS)
star_each_base = star_each_src.resize((tar_s, tar_s), Image.LANCZOS)
star_break_base = star_break_src.resize((tar_s, tar_s), Image.LANCZOS)
star_ex_base = star_ex_src.resize((tar_s, tar_s), Image.LANCZOS)
star_ex_white = tint_img(star_ex_base, EX_WHITE); star_ex_yellow = tint_img(star_ex_base, EX_YELLOW)
arrow_base = slide_src.resize(slide_sz, Image.LANCZOS)
arrow_each_base = slide_each_src.resize(slide_sz, Image.LANCZOS)
arrow_break_base = slide_break_src.resize(slide_sz, Image.LANCZOS)
# Touch fan: maimai's shutter is four hexagonal blades around a center point
def _hex_fan(rgb, size):
    ss = 4; s = size * ss
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0)); dr = ImageDraw.Draw(img, "RGBA")
    cx = cy = s / 2
    r = s * 0.43
    pts = []
    for k in range(6):
        a = math.pi / 2 + k * math.pi / 3
        pts.append((cx + r * math.cos(a), cy - r * math.sin(a)))
    pts.append(pts[0])
    for width_mul, alpha in ((3.2, 45), (2.0, 95), (1.0, 255)):
        w = max(1, int(s * 0.075 * width_mul))
        dr.line(pts, fill=(rgb[0], rgb[1], rgb[2], alpha), width=w, joint="curve")
    return img.resize((size, size), Image.LANCZOS)

touch_fan_sz = int(1.10 * SCALE)
touch_point_sz = int(0.32 * SCALE)
touch_just_sz = int(1.28 * SCALE)
touch_fan_base = _hex_fan((0, 220, 255), touch_fan_sz)
touch_fan_each_base = _hex_fan((235, 235, 80), touch_fan_sz)
touch_fan_break_base = _hex_fan((255, 160, 30), touch_fan_sz)
touch_point_base = tint_img(touch_point_src.resize((touch_point_sz, touch_point_sz), Image.LANCZOS), (255, 255, 255))
touch_point_each_base = tint_img(touch_point_each_src.resize((touch_point_sz, touch_point_sz), Image.LANCZOS), (255, 255, 255))
touch_just_base = touch_just_src.resize((touch_just_sz, touch_just_sz), Image.LANCZOS)
hold_ex_pink_src = tint_img(hold_ex_src, EX_PINK)
hold_ex_yellow_src = tint_img(hold_ex_src, EX_YELLOW)

# base frame
bg = Image.open(os.path.join(CHAR, "bg.png")).convert("RGB")
bsz = int(2 * R)
bg = ImageOps.fit(bg, (bsz, bsz), Image.LANCZOS)
bg = Image.blend(bg, Image.new("RGB", bg.size, (0, 0, 0)), 0.55)
mask = Image.new("L", (bsz, bsz), 0); ImageDraw.Draw(mask).ellipse((0, 0, bsz - 1, bsz - 1), fill=255)
base = Image.new("RGBA", (W, H), (0, 0, 0, 255)); base.paste(bg, (int(CX - R), int(CY - R)), mask)
d = ImageDraw.Draw(base); d.ellipse((CX - R, CY - R, CX + R, CY + R), outline=(255, 255, 255, 255), width=5)
for k in range(1, 9):
    x, y = to_screen_px(angle_of(k), R)
    d.ellipse((x - 8, y - 8, x + 8, y + 8), fill=(255, 255, 255, 255))

def touch_pos(area, idx):
    if area in ('A', 'B'):
        dist = 4.0 if area == 'A' else 2.2; ang = math.pi * 5 / 8 - idx * math.pi / 4
    elif area == 'C': dist, ang = 0.0, 0.0
    elif area == 'D': dist, ang = 4.1, math.pi * 6 / 8 - idx * math.pi / 4
    else: dist, ang = 3.1, math.pi * 6 / 8 - idx * math.pi / 4
    return to_screen_px(ang, dist * SCALE)

def arrow_rot(dx, dy):
    return math.degrees(math.atan2(-dy, dx) - math.pi)

# ---------- build slide trails + paths ----------
slides = []
for nt in notes:
    if nt['kind'] != 'slide': continue
    try:
        segs = build_slide(nt['shape'], nt['s'], nt['e'], nt['via'])
    except Exception as ex:
        print("SLIDE ERROR", nt, ex); continue
    pts = build_poly(segs)
    if len(pts) < 2: continue
    cum = poly_cum(pts); total = cum[-1]
    if nt['break']:
        arrow_base_img = arrow_break_base
    elif nt.get('each'):
        arrow_base_img = arrow_each_base
    else:
        arrow_base_img = arrow_base
    step = 0.62 * SCALE
    cnt = max(1, int(total / step))
    arrows = []
    for k in range(cnt):
        dpos = (k + 0.5) / cnt * total
        p = poly_at(pts, cum, dpos)
        q = poly_at(pts, cum, min(total, dpos + 1.5))
        if math.hypot(q[0]-p[0], q[1]-p[1]) < 0.01:
            q = poly_at(pts, cum, max(0, dpos - 1.5))
        dx, dy = q[0]-p[0], q[1]-p[1]
        if math.hypot(dx, dy) < 1e-6: dx, dy = 1.0, 0.0
        rot = arrow_base_img.rotate(arrow_rot(dx, dy), expand=True, resample=Image.BICUBIC)
        arrows.append((dpos, p[0], p[1], rot))
    if nt['break']:
        star_img = star_break_base
    elif nt.get('each'):
        star_img = star_each_base
    else:
        star_img = star_base
    star_ex_img = None
    if nt['ex']:
        star_ex_img = star_ex_yellow if (nt['break'] or nt.get('each')) else star_ex_white
    slides.append({'t': nt['t'], 'move': nt['move'], 'wait': nt['wait'], 'arrows': arrows, 'total': total,
                   'pts': pts, 'cum': cum, 'star': star_img, 'star_ex': star_ex_img, 'th0': angle_of(nt['s'])})

# ---------- rendering helpers ----------
def paste_img(dst, img, cx, cy, alpha=1.0):
    if alpha <= 0.001: return
    if alpha < 0.999:
        img = img.copy(); img.putalpha(img.getchannel('A').point(lambda v: int(v * alpha)))
    dst.alpha_composite(img, (int(round(cx - img.width / 2)), int(round(cy - img.height / 2))))

def hold_bar_images(wpx, hpx, ang, nt):
    if nt['break']:
        src = hold_break_src
    elif nt.get('each'):
        src = hold_each_src
    else:
        src = hold_src
    sources = [src]
    if nt['ex']:
        sources.append(hold_ex_yellow_src if (nt['break'] or nt.get('each')) else hold_ex_pink_src)
    bx, by = CX + R * math.cos(ang), CY - R * math.sin(ang)
    dx, dy = CX - bx, CY - by
    ln = math.hypot(dx, dy); ux, uy = dx / ln, dy / ln
    deg = math.degrees(math.atan2(-uy, ux) - math.pi / 2)
    out = []
    for s in sources:
        im = s.resize((max(2, int(round(wpx))), max(2, int(round(hpx)))), Image.LANCZOS)
        out.append(im.rotate(deg, expand=True, resample=Image.BICUBIC))
    return out

def star_scaled(base_img, scale):
    if abs(scale - 1.0) <= 0.001: return base_img
    n = max(1, int(round(base_img.width * scale)))
    return base_img.resize((n, n), Image.BILINEAR)

# ---------- hit particles / ring bursts ----------
C_PINK = (255, 80, 170); C_YELLOW = (255, 230, 40); C_ORANGE = (255, 150, 20); C_CYAN = (0, 220, 255); C_WHITE = (255, 255, 255)
_particle_cache = {}
_ring_cache = {}

def particle_img(color, size):
    key = (color, size)
    if key not in _particle_cache:
        _particle_cache[key] = tint_img(star_src.resize((size, size), Image.LANCZOS), color)
    return _particle_cache[key]

def ring_img(color):
    if color not in _ring_cache:
        _ring_cache[color] = tint_img(tap_src.resize((96, 96), Image.LANCZOS), color)
    return _ring_cache[color]

events = []
def add_event(ev_t, ev_x, ev_y, color, count, seed, big=False):
    rng = random.Random(seed)
    parts = []
    for k in range(count):
        ang = rng.random() * math.tau
        speed = rng.uniform(70, 190) if big else rng.uniform(45, 130)
        life = rng.uniform(0.28, 0.55) if big else rng.uniform(0.22, 0.42)
        size = rng.choice((9, 11, 13, 15)) if big else rng.choice((7, 9, 11))
        parts.append((ang, speed, life, size))
    events.append({'t': ev_t, 'x': ev_x, 'y': ev_y, 'color': color, 'parts': parts, 'big': big})

_eid = 0
for _n in notes:
    _eid += 1
    if _n['kind'] == 'tap':
        _x, _y = to_screen(A(_n['button']))
        _col = C_ORANGE if _n['break'] else (C_YELLOW if _n.get('each') else C_PINK)
        _cnt = 18 if _n['break'] else (12 if _n['ex'] else 9)
        add_event(_n['t'], _x, _y, _col, _cnt, _eid, _n['break'] or _n['ex'])
    elif _n['kind'] == 'hold':
        _x, _y = to_screen(A(_n['button']))
        _col = C_ORANGE if _n['break'] else (C_YELLOW if _n.get('each') else C_PINK)
        _cnt = 16 if _n['break'] else (11 if _n['ex'] else 9)
        add_event(_n['t'], _x, _y, _col, _cnt, _eid, _n['break'] or _n['ex'])
        add_event(_n['t'] + _n['dur'], _x, _y, _col, _cnt, _eid + 100000, _n['break'] or _n['ex'])
    elif _n['kind'] == 'slide':
        _x0, _y0 = to_screen(A(_n['s'])); _x1, _y1 = to_screen(A(_n['e']))
        _col = C_ORANGE if _n['break'] else (C_YELLOW if _n.get('each') else C_CYAN)
        _cnt = 16 if _n['break'] else (12 if _n['ex'] else 10)
        add_event(_n['t'], _x0, _y0, _col, _cnt, _eid, _n['break'] or _n['ex'])
        add_event(_n['t'] + _n['wait'] + _n['move'], _x1, _y1, _col, _cnt, _eid + 100000, _n['break'] or _n['ex'])
    elif _n['kind'] == 'touch':
        _x, _y = touch_pos(_n['area'], _n['idx'])
        _col = C_ORANGE if _n['break'] else (C_YELLOW if _n.get('each') else C_CYAN)
        add_event(_n['t'], _x, _y, _col, 10, _eid, False)
events.sort(key=lambda e: e['t'])
event_times = [e['t'] for e in events]

def draw_effects(t, frame):
    lo = bisect.bisect_left(event_times, t - 0.6)
    hi = bisect.bisect_right(event_times, t)
    for ei in range(lo, hi):
        ev = events[ei]; age = t - ev['t']
        if age < 0: continue
        rf = age / 0.38
        if rf < 1.0:
            rsize = int(22 + 86 * rf)
            rim = ring_img(ev['color']).resize((rsize, rsize), Image.BILINEAR)
            paste_img(frame, rim, ev['x'], ev['y'], (1.0 - rf) * 0.85)
        for ang, speed, life, size in ev['parts']:
            if age > life: continue
            rad = speed * age * (1.0 - 0.35 * age / life)
            px = ev['x'] + rad * math.cos(ang); py = ev['y'] + rad * math.sin(ang)
            paste_img(frame, particle_img(ev['color'], size), px, py, 1.0 - age / life)

def draw_star_slide(frame, sl, x, y, sc, alpha):
    if alpha <= 0.001: return
    paste_img(frame, star_scaled(sl['star'], sc), x, y, alpha)
    if sl.get('star_ex') is not None:
        paste_img(frame, star_scaled(sl['star_ex'], sc), x, y, alpha)

def render_frame(t):
    frame = base.copy()
    # holds
    for nt in notes:
        if nt['kind'] != 'hold': continue
        hit, dur = nt['t'], nt['dur']
        if t > hit + dur: continue
        timing = t - hit; distance = timing * SPEED + 4.8
        dest_scale = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER)
        if dest_scale < 0: continue
        ang = angle_of(nt['button'])
        if distance < INNER:
            radius_px = INNER * SCALE; sc = dest_scale
            wpx = 1.22 * SCALE * sc; hpx = 1.4 * SCALE * sc
        else:
            d0 = distance; hd = (timing - dur) * SPEED + 4.8
            if hd < INNER and d0 >= 4.8: hd = INNER; d0 = 4.8
            elif hd < INNER and d0 < 4.8: hd = INNER
            elif hd >= INNER and d0 >= 4.8: d0 = 4.8
            dis = (d0 - hd) / 2 + hd; size_val = d0 - hd + 1.4
            radius_px = dis * SCALE; wpx = 1.22 * SCALE; hpx = size_val * SCALE
        imgs = hold_bar_images(wpx, hpx, ang, nt)
        x, y = to_screen_px(ang, radius_px)
        for img in imgs:
            frame.alpha_composite(img, (int(round(x - img.width / 2)), int(round(y - img.height / 2))))
    # taps
    for nt in notes:
        if nt['kind'] != 'tap': continue
        if t >= nt['t']: continue
        timing = t - nt['t']; distance = timing * SPEED + 4.8
        dest_scale = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER)
        if dest_scale < 0: continue
        radius_px = (INNER if distance < INNER else distance) * SCALE
        sc = dest_scale if distance < INNER else 1.0
        if nt['break']:
            bimg = tap_break_base
        elif nt.get('each'):
            bimg = tap_each_base
        else:
            bimg = tap_base
        x, y = to_screen_px(angle_of(nt['button']), radius_px)
        paste_img(frame, star_scaled(bimg, sc), x, y)
        if nt['ex']:
            eimg = tap_ex_yellow if (nt['break'] or nt.get('each')) else tap_ex_pink
            paste_img(frame, star_scaled(eimg, sc), x, y)
    # touch: four fans form the closing shutter (TouchDrop prefab / SetFansPosition)
    for nt in notes:
        if nt['kind'] != 'touch': continue
        lead = nt['t'] - t
        if lead < 0 or lead > TOUCH_WHOLE: continue
        alpha = clamp((TOUCH_WHOLE - lead) / TOUCH_DISPLAY)
        if lead > TOUCH_MOVE:
            fan_dist = TOUCH_FAN_START
        else:
            timing = -lead
            power = -math.exp(8 * (timing * 0.43 / TOUCH_MOVE) - 0.85) + 0.42
            fan_dist = clamp(power * TOUCH_FADE_RATIO, 0.0, TOUCH_FAN_START)
        if nt['break']:
            fan_img_base = touch_fan_break_base
        elif nt.get('each'):
            fan_img_base = touch_fan_each_base
        else:
            fan_img_base = touch_fan_base
        point_img_base = touch_point_each_base if nt.get('each') else touch_point_base
        cx, cy = touch_pos(nt['area'], nt['idx'])
        offset_px = (0.226 + fan_dist) * SCALE
        fan_rot = (0, 90, 180, -90)
        for i in range(4):
            ang = i * math.pi / 2
            fan_x = cx + offset_px * math.sin(ang)
            fan_y = cy - offset_px * math.cos(ang)
            fan_img = fan_img_base.rotate(fan_rot[i], expand=True, resample=Image.BICUBIC)
            paste_img(frame, fan_img, fan_x, fan_y, alpha)
        paste_img(frame, point_img_base, cx, cy, alpha)
    # slides
    for sl in slides:
        t0 = sl['t']; move_start = t0 + sl['wait']; move_end = move_start + sl['move']
        if t < t0:
            timing = t - t0; distance = timing * SPEED + 4.8
            dest_scale = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER)
            if dest_scale >= 0:
                radius_px = (INNER if distance < INNER else distance) * SCALE
                sc = dest_scale if distance < INNER else 1.0
                x, y = to_screen_px(sl['th0'], radius_px)
                draw_star_slide(frame, sl, x, y, sc, 1.0)
        if t <= move_end:
            fs = t0 - 3.926913 / SPEED; fe = t0 - 0.05
            fd = clamp(fe - fs, 0.0, 0.2); fc = fs + fd
            if t < fs: a = 0.0
            elif t < fc: a = ((t - fs) / fd if fd > 0 else 0.0) * 0.5
            elif t <= fe: a = 0.5
            else: a = 1.0
            if a > 0:
                if t < move_start:
                    passed = 0.0
                else:
                    passed = clamp((t - move_start) / sl['move']) * sl['total']
                for dpos, px, py, arrow_img in sl['arrows']:
                    if dpos < passed:
                        continue
                    paste_img(frame, arrow_img, px, py, a)
        if t0 <= t <= move_end + 0.15:
            if t < move_start:
                p = 0.0; a = (t - t0) / (move_start - t0) if move_start > t0 else 1.0; sc = a + 0.5
            elif t <= move_end:
                p = (t - move_start) / sl['move']; a = 1.0; sc = 1.5
            else:
                p = 1.0; a = 1.0; sc = 1.5
            x, y = poly_at(sl['pts'], sl['cum'], sl['cum'][-1] * clamp(p))
            draw_star_slide(frame, sl, x, y, sc, a)
    draw_effects(t, frame)
    return frame.convert("RGB")

out = os.path.join(ROOT, "work", "gp_full.mp4")
cmd = [FFMPEG, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
       "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
       "-ss", str(FIRST), "-i", os.path.join(CHAR, "track.mp3"), "-t", str(DUR),
       "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "192k", "-shortest", out]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
t_start = time.time()
for f in range(NFRAMES):
    p.stdin.write(render_frame(f / FPS).tobytes())
    if f % 600 == 0:
        print("frame", f, "/", NFRAMES, "elapsed", round(time.time() - t_start, 1), flush=True)
p.stdin.close(); p.wait()
print("rc", p.returncode, out, "total", round(time.time() - t_start, 1))
