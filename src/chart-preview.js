(() => {
"use strict";

// ---------- basic constants ----------
const W = 1920, H = 1078, CX = 960, CY = 539;
const R = 445, MAIN = 4.8, SCALE = R / MAIN;
let SPEED = 12, APPEAR_RATE = 0.265, INNER = 1.225;
let TOUCH_WHOLE, TOUCH_DISPLAY, TOUCH_MOVE;
const TOUCH_FAN_START = 0.30, TOUCH_FADE_RATIO = 0.30 / 0.4;
function setNoteSpeed(v) {
  SPEED = clamp(Number(v) || 12, 1, 12);
  TOUCH_WHOLE = 3.209385682 * Math.pow(SPEED, -0.9549621752);
  TOUCH_DISPLAY = 0.2 * TOUCH_WHOLE;
  TOUCH_MOVE = 0.8 * TOUCH_WHOLE;
}
setNoteSpeed(12);
const CENTER_R = MAIN * Math.cos(Math.PI * 3 / 8);
const PPQQ_R = MAIN * Math.cos(Math.PI / 8) / 2;
const GROUP_B_R = CENTER_R / Math.cos(Math.PI / 8);
const EPS = 0.002;
const FPS = 60;
const INTRO_DURATION = 7.0;
const TAP_SIZE = 1.22 * SCALE, TAP_EX_SIZE = 1.28 * SCALE;
const STAR_W = 1.26 * 1.2 * SCALE, STAR_H = 1.22 * 1.2 * SCALE;
// Slide_Wifi.prefab: local position and sprite size (world units), order maps wifi_0..wifi_10
const WIFI_PIECES = [
  [1.578, 3.894, 1.11, 0.68], [1.389, 3.392, 1.60, 0.90], [1.156, 2.811, 2.04, 1.10],
  [0.911, 2.204, 2.53, 1.36], [0.641, 1.597, 2.98, 1.54], [0.329, 0.841, 3.53, 1.79],
  [0.017, 0.113, 4.10, 2.05], [-0.280, -0.610, 4.64, 2.26], [-0.577, -1.321, 5.19, 2.51],
  [-0.864, -2.050, 5.71, 2.71], [-1.225, -2.868, 6.53, 3.13]
];
const DIFF_NAMES = {1: "Basic", 2: "Basic", 3: "Advanced", 4: "Expert", 5: "Master"};

const $ = (id) => document.getElementById(id);
const canvas = $("stage");
const ctx = canvas.getContext("2d");
const statusEl = $("status"), metaEl = $("meta");

function clamp(x, a = 0, b = 1) { return Math.max(a, Math.min(b, x)); }
function wrap(n) { return ((n - 1) % 8 + 8) % 8 + 1; }
function cwDist(a, b) { return ((b - a) % 8 + 8) % 8; }
function isUpper(k) { return [7, 8, 1, 2].includes(k); }
function angleOf(i) { return Math.PI * (5 / 8 - i / 4); }
function A(i) { const a = angleOf(i); return [MAIN * Math.cos(a), MAIN * Math.sin(a)]; }
function B(i) { const a = angleOf(i); return [GROUP_B_R * Math.cos(a), GROUP_B_R * Math.sin(a)]; }
function circle(idx) {
  if (idx === 0) return [[0, 0], CENTER_R];
  if (idx === 9) return [[0, 0], MAIN];
  const a = Math.PI * (3 / 4 - idx / 4);
  return [[PPQQ_R * Math.cos(a), PPQQ_R * Math.sin(a)], PPQQ_R];
}
function toScreen(p) { return [CX + p[0] * SCALE, CY - p[1] * SCALE]; }
function toScreenPx(a, radiusPx) { return [CX + radiusPx * Math.cos(a), CY - radiusPx * Math.sin(a)]; }
function touchPos(area, idx) {
  let dist, ang;
  if (area === "A") { dist = 4.0; ang = Math.PI * 5 / 8 - idx * Math.PI / 4; }
  else if (area === "B") { dist = 2.2; ang = Math.PI * 5 / 8 - idx * Math.PI / 4; }
  else if (area === "C") { dist = 0; ang = 0; }
  else if (area === "D") { dist = 4.1; ang = Math.PI * 6 / 8 - idx * Math.PI / 4; }
  else { dist = 3.1; ang = Math.PI * 6 / 8 - idx * Math.PI / 4; }
  return toScreenPx(ang, dist * SCALE);
}
const TOUCH_C_R = 1.75;
const TOUCH_ZONES = (() => {
  const zones = [];
  for (let i = 1; i <= 8; i++) {
    const bAng = Math.PI * 5 / 8 - (i - 1) * Math.PI / 4;
    zones.push({
      name: `B${i}`, a0: bAng - Math.PI / 8, a1: bAng + Math.PI / 8,
      r0: TOUCH_C_R, r1: 2.65, label: touchPos("B", i)
    });
    const eAng = Math.PI * 6 / 8 - (i - 1) * Math.PI / 4;
    zones.push({
      name: `E${i}`, a0: eAng - Math.PI / 8, a1: eAng + Math.PI / 8,
      r0: 2.65, r1: 3.55, label: touchPos("E", i)
    });
  }
  for (let j = 0; j < 16; j++) {
    const ang = Math.PI / 2 - j * Math.PI / 8;
    const isD = j % 2 === 0;
    const idx = isD ? j / 2 + 1 : (j + 1) / 2;
    const area = isD ? "D" : "A";
    zones.push({
      name: `${area}${idx}`, a0: ang - Math.PI / 16, a1: ang + Math.PI / 16,
      r0: 3.55, r1: 4.8, label: touchPos(area, idx)
    });
  }
  zones.push({ name: "C1", a0: Math.PI / 2, a1: Math.PI * 3 / 2, r0: 0, r1: TOUCH_C_R, label: [CX - 0.5 * SCALE, CY] });
  zones.push({ name: "C2", a0: -Math.PI / 2, a1: Math.PI / 2, r0: 0, r1: TOUCH_C_R, label: [CX + 0.5 * SCALE, CY] });
  return zones;
})();
function touchZonesAt(pos) {
  const dx = pos[0] - CX, dy = CY - pos[1];
  const rr = Math.hypot(dx, dy) / SCALE;
  const a = Math.atan2(dy, dx);
  if (rr < TOUCH_C_R) return ["C1", "C2"];
  if (rr < 2.65) {
    const k = Math.round((Math.PI * 5 / 8 - a) / (Math.PI / 4));
    const idx = ((k % 8) + 8) % 8 + 1;
    return [`B${idx}`];
  }
  if (rr < 3.55) {
    const k = Math.round((Math.PI / 2 - a) / (Math.PI / 4));
    const idx = ((k % 8) + 8) % 8 + 1;
    return [`E${idx}`];
  }
  if (rr <= 4.8) {
    const j = ((Math.round((Math.PI / 2 - a) / (Math.PI / 8)) % 16) + 16) % 16;
    return [j % 2 === 0 ? `D${j / 2 + 1}` : `A${(j + 1) / 2}`];
  }
  return [];
}
function ieeeR(x, y) { return x - y * Math.floor(x / y + 0.5); }
function calcTan(point, circ, isCcw) {
  const [c, r] = circ;
  const hx = point[0] - c[0], hy = point[1] - c[1];
  const hyp = Math.hypot(hx, hy);
  const delta = Math.acos(clamp(r / hyp, -1, 1));
  return ieeeR(Math.atan2(hy, hx) + (isCcw ? delta : -delta), 2 * Math.PI);
}

// ---------- slide path builder (port of MajdataPlay + slide-answers) ----------
class PB {
  constructor(start) { this.cur = start; this.segs = []; }
  lineTo(pt) {
    if (Math.hypot(pt[0] - this.cur[0], pt[1] - this.cur[1]) < 1e-6) return;
    this.segs.push(["line", this.cur, pt]); this.cur = pt;
  }
  tangentToCircle(circ, isCcw) {
    const [c, r] = circ; const a = calcTan(this.cur, circ, isCcw);
    this.lineTo([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  arcToAngle(center, endRad, isCcw, skipIfZero) {
    const dx = this.cur[0] - center[0], dy = this.cur[1] - center[1];
    const r = Math.hypot(dx, dy);
    let start = Math.atan2(dy, dx);
    if (Math.abs(ieeeR(endRad - start, 2 * Math.PI)) < EPS) {
      if (skipIfZero) return;
      endRad = start + (isCcw ? 2 * Math.PI : -2 * Math.PI);
    } else if (isCcw) { if (start > endRad) start -= 2 * Math.PI; }
    else { if (start < endRad) start += 2 * Math.PI; }
    this.segs.push(["arc", center, r, start, endRad]);
    this.cur = [center[0] + r * Math.cos(endRad), center[1] + r * Math.sin(endRad)];
  }
  arcToTangent(target, center, isCcw) {
    const r = Math.hypot(this.cur[0] - center[0], this.cur[1] - center[1]);
    const endRad = calcTan(target, [center, r], !isCcw);
    this.arcToAngle(center, endRad, isCcw, false);
  }
  nodeToOrbit(circ, isCcw) {
    const c = circ[0], r = circ[1];
    const d = Math.hypot(this.cur[0] - c[0], this.cur[1] - c[1]);
    if (Math.abs(d - r) < 0.1) return;
    this.tangentToCircle(circ, isCcw);
  }
  orbitToNode(target, center, isCcw) {
    const r = Math.hypot(this.cur[0] - center[0], this.cur[1] - center[1]);
    const d = Math.hypot(target[0] - center[0], target[1] - center[1]);
    if (Math.abs(d - r) < 0.1) {
      this.arcToAngle(center, Math.atan2(target[1] - center[1], target[0] - center[0]), isCcw, false); return;
    }
    this.arcToTangent(target, center, isCcw); this.lineTo(target);
  }
  fullCircle(center, isCcw) {
    const r = Math.hypot(this.cur[0] - center[0], this.cur[1] - center[1]);
    const a0 = Math.atan2(this.cur[1] - center[1], this.cur[0] - center[0]);
    const a1 = a0 + (isCcw ? 2 * Math.PI : -2 * Math.PI);
    this.segs.push(["arc", center, r, a0, a1]);
  }
}
function buildSlide(shape, s, e, via) {
  const pb = new PB(A(s));
  if (shape === "-") pb.lineTo(A(e));
  else if (shape === ">" || shape === "<" || shape === "^") {
    let isCw;
    if (shape === ">") isCw = isUpper(s);
    else if (shape === "<") isCw = !isUpper(s);
    else isCw = cwDist(s, e) < 4;
    const ccw = !isCw, c9 = circle(9);
    pb.nodeToOrbit(c9, ccw); pb.orbitToNode(A(e), c9[0], ccw);
  } else if (shape === "v") { pb.lineTo([0, 0]); pb.lineTo(A(e)); }
  else if (shape === "V") { pb.lineTo(A(via)); pb.lineTo(A(e)); }
  else if (shape === "p" || shape === "q") {
    const ccw = shape === "p", c0 = circle(0);
    pb.nodeToOrbit(c0, ccw); pb.orbitToNode(A(e), c0[0], ccw);
  } else if (shape === "pp" || shape === "qq") {
    const ccw = shape === "pp";
    const idx = shape === "pp" ? wrap(s + 2) : wrap(s - 1);
    const c = circle(idx);
    const travel = shape === "pp" ? cwDist(s, e) : cwDist(e, s);
    pb.nodeToOrbit(c, ccw);
    if (travel === 3 || travel === 4) pb.fullCircle(c[0], ccw);
    pb.orbitToNode(A(e), c[0], ccw);
  } else if (shape === "s" || shape === "z") {
    let f = wrap(s - 2), sec = wrap(s + 2);
    if (shape === "z") [f, sec] = [sec, f];
    pb.lineTo(B(f)); pb.lineTo(B(sec)); pb.lineTo(A(e));
  } else if (shape === "w") {
    for (const en of [wrap(e - 1), e, wrap(e + 1)]) pb.lineTo(A(en));
  }
  return pb.segs;
}
function segPoints(seg) {
  const pts = [];
  if (seg[0] === "line") {
    const sa = toScreen(seg[1]), sb = toScreen(seg[2]);
    const d = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]), n = Math.max(1, Math.floor(d / 6));
    for (let k = 0; k <= n; k++) { const t = k / n; pts.push([sa[0] + (sb[0] - sa[0]) * t, sa[1] + (sb[1] - sa[1]) * t]); }
  } else {
    const [, c, r, a0, a1] = seg;
    const sweep = Math.abs(a1 - a0), n = Math.max(2, Math.floor(r * sweep * SCALE / 6));
    for (let k = 0; k <= n; k++) {
      const a = a0 + (a1 - a0) * k / n;
      pts.push(toScreen([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]));
    }
  }
  return pts;
}
function buildPoly(segs) {
  const pts = [];
  for (const seg of segs) {
    let sp = segPoints(seg);
    if (pts.length && Math.hypot(pts[pts.length - 1][0] - sp[0][0], pts[pts.length - 1][1] - sp[0][1]) < 1e-3) sp = sp.slice(1);
    pts.push(...sp);
  }
  return pts;
}
function polyCum(pts) {
  const cum = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[cum.length - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  return cum;
}
function polyAt(pts, cum, d) {
  if (d <= 0) return pts[0];
  if (d >= cum[cum.length - 1]) return pts[pts.length - 1];
  let lo = 0, hi = cum.length - 1;
  while (lo + 1 < hi) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
  const f = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f];
}

// ---------- maidata parsing ----------
function parseMaidata(text) {
  const lines = text.split(/\r?\n/);
  const charts = {}, levels = {}, designers = {};
  let title = "", artist = "", first = 0, curN = null, buf = [];
  const flush = () => {
    if (curN !== null) { charts[curN] = { body: buf.join("\n"), lv: levels[curN] ?? "", des: designers[curN] ?? "" }; curN = null; buf = []; }
  };
  for (const line of lines) {
    const inote = line.match(/^&inote_(\d+)=(.*)$/);
    if (inote) { flush(); curN = parseInt(inote[1], 10); buf = [inote[2]]; continue; }
    if (curN !== null) {
      if (line.trim() === "E" || /^E\s*,/.test(line.trim())) { flush(); continue; }
      if (!line.trim().startsWith("&")) { buf.push(line); continue; }
      flush();
    }
    const mm = line.match(/^&([A-Za-z0-9_]+)=(.*)$/);
    if (mm) {
      const k = mm[1], v = mm[2].trim();
      if (k === "title") title = v;
      else if (k === "artist") artist = v;
      else if (k === "first") first = parseFloat(v) || 0;
      else if (k.startsWith("lv_")) levels[parseInt(k.slice(3), 10)] = v;
      else if (k.startsWith("des_")) designers[parseInt(k.slice(4), 10)] = v;
    }
  }
  flush();
  return { title, artist, first, charts };
}

function parseDur(dur, bpm) {
  if (dur.startsWith("#")) return parseFloat(dur.slice(1));
  if (dur.includes("#")) {
    const [bp, rest] = dur.split("#"); const [d, c] = rest.split(":"); return (60 / parseFloat(bp)) * (4 / parseFloat(d)) * parseFloat(c);
  }
  const [d, c] = dur.split(":"); return (60 / bpm) * (4 / parseFloat(d)) * parseFloat(c);
}
function handOfMarker(m) {
  if (!m) return 0;
  const hasL = m.includes("L"), hasR = m.includes("R");
  return hasL && hasR ? 3 : hasL ? 1 : hasR ? 2 : 0;
}
function handListForMark(mark) { return mark === 3 ? [1, 2] : mark === 1 ? [1] : mark === 2 ? [2] : []; }
function markIncludesHand(mark, hand) { return mark === 3 || mark === hand; }
function parseSlideGroup(part, cur, bpm) {
  const paths = part.split("*"); const out = [];
  let firstStart = null, firstFlags = "", firstHand = 0;
  for (let idx = 0; idx < paths.length; idx++) {
    const path = paths[idx].trim();
    // trailing letters after "]" are slide-path flags (e.g. 1-4[8:3]b); L/R after flags is the track hand mark.
    const md = path.match(/^(.*)\[([^\]]+)\]([a-z@$!?]*)([LR]{1,2})?$/);
    if (!md) continue;
    const bodypart = md[1], dur = md[2], pathFlags = md[3] || "", trackMarker = md[4];
    let start, flags, shapePart;
    if (idx === 0) {
      const ms = bodypart.match(/^([1-8])([bhmx$@!?]*)([LR]{1,2})?(.*)$/);
      if (!ms) continue;
      start = parseInt(ms[1], 10);
      firstHand = handOfMarker(ms[3]);
      flags = ms[2];
      shapePart = ms[4];
    } else {
      start = firstStart;
      const rest = bodypart;
      let k = 0;
      while (k < rest.length && "bxhm$@!?".includes(rest[k])) k++;
      flags = rest.slice(0, k);
      shapePart = rest.slice(k);
    }
    const msh = shapePart.match(/^(pp|qq|V|[<>^vpqszw-])(.*)$/);
    if (!msh) continue;
    const shape = msh[1], tail = msh[2];
    if (!tail || !/[0-9]/.test(tail[0])) continue;
    if (idx === 0) { firstStart = start; firstFlags = flags; }
    let via = null, end;
    if (shape === "V") {
      if (tail.length < 2 || !/[0-9]/.test(tail[1])) continue;
      via = parseInt(tail[0], 10); end = parseInt(tail[1], 10);
    } else end = parseInt(tail[0], 10);
    // head flags (before the shape) and path flags (after "]") are independent.
    const headBrk = flags.includes("b") || firstFlags.includes("b");
    const headEx = flags.includes("x") || firstFlags.includes("x");
    out.push({ kind: "slide", t: cur, s: start, e: end, via, shape,
      break: headBrk, ex: headEx,
      slideBreak: pathFlags.includes("b"), slideEx: pathFlags.includes("x"),
      move: parseDur(dur, bpm), wait: 60 / bpm, quarter: 60 / bpm,
      hand: firstHand,
      trackHand: handOfMarker(trackMarker) });
  }
  return out;
}
function parseNotes(body) {
  let bpm = 120, n = 4, slot = 4 * 60 / bpm / n;
  let cur = 0; const notes = []; let i = 0;
  reviewParts = [];
  while (i < body.length) {
    const ch = body[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "(") { const j = body.indexOf(")", i); bpm = parseFloat(body.slice(i + 1, j)); slot = 4 * 60 / bpm / n; i = j + 1; continue; }
    if (ch === "{") {
      const j = body.indexOf("}", i), inner = body.slice(i + 1, j);
      if (inner.startsWith("#")) slot = parseFloat(inner.slice(1));
      else { n = parseFloat(inner); slot = 4 * 60 / bpm / n; }
      i = j + 1; continue;
    }
    if (ch === ",") { cur += slot; i++; continue; }
    let j = body.indexOf(",", i); if (j < 0) j = body.length;
    const tokStart = i;
    const rawTok = body.slice(tokStart, j);
    const tok = rawTok.trim(); i = j;
    if (!tok) continue;
    if (tok === "E") break;
    let partPos = 0;
    for (const rawPart of rawTok.split("/")) {
      const lead = rawPart.length - rawPart.trimStart().length;
      const part = rawPart.trim();
      const partStart = tokStart + partPos + lead;
      const partEnd = partStart + part.length;
      partPos += rawPart.length + 1;
      if (!part) continue;
      const mm = part.match(/^([1-8])([bhmx$@!?]*)([LR]{1,2})?(?:\[([^\]]*)\])?$/);
      if (mm) {
        const flags = mm[2], dur = mm[4], btn = parseInt(mm[1], 10);
        const hand = handOfMarker(mm[3]);
        if (flags.includes("h")) {
          const nt = { kind: "hold", t: cur, button: btn, dur: dur ? parseDur(dur, bpm) : (60 / bpm) * (4 / 1280), break: flags.includes("b"), ex: flags.includes("x"), hand, quarter: 60 / bpm };
          notes.push(nt);
          reviewParts.push({ start: partStart, end: partEnd, raw: part, type: "hold", notes: [nt] });
        } else {
          const nt = { kind: "tap", t: cur, button: btn, break: flags.includes("b"), ex: flags.includes("x"), hand, quarter: 60 / bpm };
          notes.push(nt);
          reviewParts.push({ start: partStart, end: partEnd, raw: part, type: "tap", notes: [nt] });
        }
        continue;
      }
      const tm = part.match(/^([A-E])([1-8]?)([a-z]*)([LR]{1,2})?(?:\[([^\]]*)\])?$/);
      if (tm) {
        const tFlags = tm[3];
        const nt = {
          kind: "touch", t: cur, area: tm[1], idx: tm[2] ? parseInt(tm[2], 10) : 1,
          break: tFlags.includes("b"), ex: tFlags.includes("x"),
          firework: tFlags.includes("f"), touchHold: tFlags.includes("h"),
          dur: tm[5] ? parseDur(tm[5], bpm) : ((60 / bpm) * (4 / 1280)),
          hand: handOfMarker(tm[4]), quarter: 60 / bpm
        };
        notes.push(nt);
        reviewParts.push({ start: partStart, end: partEnd, raw: part, type: "touch", notes: [nt] });
        continue;
      }
      const group = parseSlideGroup(part, cur, bpm);
      if (group.length) {
        for (const nt of group) { nt._headGroup = group; notes.push(nt); }
        reviewParts.push({ start: partStart, end: partEnd, raw: part, type: "slide", notes: group });
      }
    }
  }
  const byTime = new Map();
  for (const nt of notes) { const key = nt.t.toFixed(3); if (!byTime.has(key)) byTime.set(key, []); byTime.get(key).push(nt); }
  for (const g of byTime.values()) {
    // A slide head counts as a Tap head; a slide path only counts against other slide paths.
    const headEach = g.length > 1;
    const slideCount = g.filter(nt => nt.kind === "slide").length;
    for (const nt of g) {
      nt.each = headEach;
      if (nt.kind === "slide") nt.slideEach = slideCount > 1;
    }
  }
  return notes;
}

// ---------- assets ----------
const IMG = {};
const SKIN_FILES = {
  tap: "tap.png", tap_each: "tap_each.png", tap_break: "tap_break.png", tap_ex: "tap_ex.png",
  hold: "hold.png", hold_each: "hold_each.png", hold_break: "hold_break.png", hold_ex: "hold_ex.png",
  star: "star.png", star_each: "star_each.png", star_break: "star_break.png", star_ex: "star_ex.png",
  slide: "slide.png", slide_each: "slide_each.png", slide_break: "slide_break.png",
  touch: "touch.png", touch_each: "touch_each.png",
  touch_point: "touch_point.png", touch_point_each: "touch_point_each.png",
  glove_left: "glove-left.png", glove_right: "glove-right.png"
};
const ASSET_START = new URL("../assets/skin/", document.baseURI).href;
const SFX_START = new URL("../assets/sfx/", document.baseURI).href;
const SFX_NAMES = ["answer.wav", "break.wav", "judge_break.wav", "judge_ex.wav", "slide.wav", "break_slide_start.wav", "break_slide.wav", "judge_break_slide.wav", "touch.wav", "hanabi.wav", "touchHold_riser.wav"];
const SFX_POOLS = new Map();
const SFX_VOLUME = 0.8;
function preloadSfx() {
  for (const name of SFX_NAMES) {
    if (SFX_POOLS.has(name)) continue;
    const pool = [];
    for (let i = 0; i < 4; i++) {
      const a = new Audio(SFX_START + name);
      a.preload = "auto"; a.volume = SFX_VOLUME;
      pool.push(a);
    }
    SFX_POOLS.set(name, pool);
  }
}
function playSfx(name) {
  if (!name) return;
  if (!SFX_POOLS.has(name)) preloadSfx();
  const pool = SFX_POOLS.get(name);
  const a = pool.find(x => x.paused || x.ended) || pool[0];
  try { a.currentTime = 0; a.volume = SFX_VOLUME; a.play().catch(() => {}); } catch (e) {}
}
function stopSfx(name) {
  const pool = SFX_POOLS.get(name);
  if (!pool) return;
  for (const a of pool) {
    try { a.pause(); a.currentTime = 0; } catch (e) {}
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error("load failed: " + src));
    im.src = src;
  });
}
function tintImage(img, cssColor) {
  let byColor = TINT_CACHE.get(img);
  if (!byColor) { byColor = new Map(); TINT_CACHE.set(img, byColor); }
  if (byColor.has(cssColor)) return byColor.get(cssColor);
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-in"; g.fillStyle = cssColor; g.fillRect(0, 0, c.width, c.height);
  byColor.set(cssColor, c);
  return c;
}
const EDGE_MASK_CACHE = new WeakMap();
const EDGE_TINT_CACHE = new WeakMap();
function edgeMaskFor(img) {
  if (EDGE_MASK_CACHE.has(img)) return EDGE_MASK_CACHE.get(img);
  const w = img.width, h = img.height;
  const src = document.createElement("canvas"); src.width = w; src.height = h;
  const sg = src.getContext("2d"); sg.drawImage(img, 0, 0);
  const data = sg.getImageData(0, 0, w, h).data;
  const mask = new ImageData(w, h);
  const r = Math.max(2, Math.round(Math.min(w, h) * 0.045));
  const offsets = [[-r, 0], [r, 0], [0, -r], [0, r], [-r, -r], [r, -r], [-r, r], [r, r]];
  const alphaAt = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : data[(y * w + x) * 4 + 3];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      if (a <= 10) continue;
      let edge = false;
      for (const [dx, dy] of offsets) {
        if (alphaAt(x + dx, y + dy) <= 10) { edge = true; break; }
      }
      if (edge) {
        mask.data[i] = 255; mask.data[i + 1] = 255; mask.data[i + 2] = 255;
        mask.data[i + 3] = a;
      }
    }
  }
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  c.getContext("2d").putImageData(mask, 0, 0);
  EDGE_MASK_CACHE.set(img, c);
  return c;
}
function edgeTintImage(img, cssColor) {
  let byColor = EDGE_TINT_CACHE.get(img);
  if (!byColor) { byColor = new Map(); EDGE_TINT_CACHE.set(img, byColor); }
  if (byColor.has(cssColor)) return byColor.get(cssColor);
  const mask = edgeMaskFor(img);
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d");
  g.fillStyle = cssColor; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(mask, 0, 0);
  byColor.set(cssColor, c);
  return c;
}
function handTintImage(img, cssColor) {
  return sequenceMarkStyle === "edge" ? edgeTintImage(img, cssColor) : tintImage(img, cssColor);
}
async function loadAssets() {
  for (const [key, file] of Object.entries(SKIN_FILES)) IMG[key] = await loadImage(ASSET_START + file);
  IMG.tap_ex_pink = tintImage(IMG.tap_ex, "#fface1");
  IMG.tap_ex_yellow = tintImage(IMG.tap_ex, "#fffe77");
  IMG.hold_ex_pink = tintImage(IMG.hold_ex, "#fface1");
  IMG.hold_ex_yellow = tintImage(IMG.hold_ex, "#fffe77");
  IMG.star_ex_white = tintImage(IMG.star_ex, "#ffffff");
  IMG.star_ex_yellow = tintImage(IMG.star_ex, "#fffe77");
  IMG.touch_break = tintImage(IMG.touch, "#ff9a2a");
  IMG.touch_point_break = tintImage(IMG.touch_point, "#ff9a2a");
  IMG.wifi = []; IMG.wifi_each = []; IMG.wifi_break = [];
  for (let i = 0; i < 11; i++) {
    IMG.wifi.push(await loadImage(ASSET_START + `wifi_${i}.png`));
    IMG.wifi_each.push(await loadImage(ASSET_START + `wifi_each_${i}.png`));
    IMG.wifi_break.push(await loadImage(ASSET_START + `wifi_break_${i}.png`));
  }
  try { IMG.fx_sheet = await loadImage(new URL("../assets/fx/star_sheet.png", document.baseURI).href); } catch (e) { IMG.fx_sheet = null; }
  try { IMG.fx_star = await loadImage(new URL("../assets/fx/star.png", document.baseURI).href); } catch (e) { IMG.fx_star = null; }
  try { IMG.intro_card = await loadImage(new URL("../assets/intro/intro_card.png", document.baseURI).href); } catch (e) { IMG.intro_card = null; }
  try { IMG.intro_sheet = await loadImage(new URL("../assets/intro/intro_clean_sheet.webp", document.baseURI).href); } catch (e) { IMG.intro_sheet = null; }
}

// ---------- runtime data ----------
let chartText = "", chartInfo = null, chartNotes = [], slides = [], wifiNotes = [], noteDrawOrder = [], events = [], eventTimes = [], comboTimes = [], sfxEvents = [], sfxTimes = [], reviewParts = [], projectDir = null, lastDirHandle = null;
let firstSec = 0, maxT = 1, chartTime = 0, playing = false, lastNow = 0, lastSfxTime = 0;
let audioDelayMs = 85, audioActive = false, handMode = true;
const HAND_COLORS = { 1: "#1fff75", 2: "#f92fa5" };
let handMoveLead = 0.3;
let showSequenceMarks = false;
let sequenceMarkStyle = "solid";
let showHandMovement = true;
let showJudgementAreas = true;
let handTrailLength = 0.2;
let handTrailWidth = 0.4;
let handTrailStyle = "neon";
let handDisplay = "main";
let wheelForward = "up";
let handIconSizePct = 150;
let handIconTint = false;
let starStartOffsetMs = 44;
let slideArrowStep = 0.5;
const HAND_BOUNCE_DEFAULTS = {
  liftPct: 100, hoverPct: 40, riseMs: 110, floatMs: 80, strikeMs: 130, windowMs: 450
};
const HAND_BOUNCE_FIELDS = {
  liftPct: { id: "handBounceLiftPct", min: 0, max: 250, step: 1 },
  hoverPct: { id: "handBounceHoverPct", min: 0, max: 250, step: 1 },
  riseMs: { id: "handBounceRiseMs", min: 10, max: 600, step: 5 },
  floatMs: { id: "handBounceFloatMs", min: 10, max: 600, step: 5 },
  strikeMs: { id: "handBounceStrikeMs", min: 10, max: 600, step: 5 },
  windowMs: { id: "handBounceWindowMs", min: 100, max: 1500, step: 10 }
};
let handBounce = { ...HAND_BOUNCE_DEFAULTS };
const handIcons = {
  1: { img: null, url: null, file: null, fileName: "" },
  2: { img: null, url: null, file: null, fileName: "" }
};
let loadedConfig = {};
let configSaveTimer = null;
let applyingConfig = false, projectLoading = false;
const SECTION_KEYS = { settingsBody: "settingsOpen", markBody: "markOpen", seqMarksDetails: "seqMarksOpen", handTrailDetails: "handTrailOpen" };
const sectionOpen = { settingsOpen: true, markOpen: true, seqMarksOpen: false, handTrailOpen: false };
const HAND_HOME = { 1: [CX - 140, CY + 320], 2: [CX + 140, CY + 320] };
const HAND_REST = { 1: [CX - R - 140, CY + R + 20], 2: [CX + R + 140, CY + R + 20] };
const HAND_REST_MS = 1500;
const HAND_LIFT = 1.0 * SCALE;
const HAND_TRAIL_DIAG = 2 * R;
const HAND_TRAIL_MIN_SPEED = HAND_TRAIL_DIAG / 1.0;
const HAND_TRAIL_MAX_SPEED = HAND_TRAIL_DIAG / 0.05;
// Simplified arm direction: separate fixed shoulders in the screen plane.
const HAND_SHOULDERS_2D = {
  1: [CX - 320, CY + 540],
  2: [CX + 320, CY + 540]
};
function handIconAngle(hand, px, py) {
  const shoulder = HAND_SHOULDERS_2D[hand === 1 ? 1 : 2];
  const dx = px - shoulder[0];
  const dy = py - shoulder[1];
  if (Math.hypot(dx, dy) < 1e-6) return 0;
  return Math.atan2(dx, -dy);
}
let handTimelines = { 1: [], 2: [] };
let handBounceOverlays = { 1: [], 2: [] };
let handTargetsDebug = { 1: [], 2: [] };
const TINT_CACHE = new WeakMap();
let audio = null, audioReady = false, audioUrl = null;
let bgImg = null, bgUrl = null;
let baseCanvas = null;
const fxTint = new Map(), fxStarTint = new Map();
const XFADE = 0.5;

function chooseBase(note, kind) {
  if (note.break) return kind + "_break";
  if (note.each) return kind + "_each";
  return kind;
}
function chooseStar(note) {
  if (note.break) return IMG.star_break;
  if (note.each) return IMG.star_each;
  return IMG.star;
}
function chooseStarEx(note) {
  return note.break || note.each ? IMG.star_ex_yellow : IMG.star_ex_white;
}
function chooseSlideStar(note) {
  if (note.slideBreak) return IMG.star_break;
  if (note.slideEach) return IMG.star_each;
  return IMG.star;
}
function chooseSlideStarEx(note) {
  return note.slideBreak || note.slideEach ? IMG.star_ex_yellow : IMG.star_ex_white;
}
function chooseArrow(note) {
  if (note.slideBreak) return IMG.slide_break;
  if (note.slideEach) return IMG.slide_each;
  return IMG.slide;
}
function pickTapEx(note) { return note.break || note.each ? IMG.tap_ex_yellow : IMG.tap_ex_pink; }
function pickHoldEx(note) { return note.break || note.each ? IMG.hold_ex_yellow : IMG.hold_ex_pink; }

const SLIDE_BAR_STEP = 0.32 * SCALE;
function slideStarSpin(totalPx, moveSeconds, bars = null) {
  // Port of MajdataPlay NoteLoader.UpdateStarRotateSpeed / CreateStar star spin.
  const slideLength = bars ?? (Math.max(1, Math.round(totalPx / SLIDE_BAR_STEP)) + 1);
  const speed = (slideLength * 0.47) / (Math.max(1e-6, moveSeconds) * 1000);
  const ratio = speed / 0.0034803742562305;
  const degPerSec = Math.max(-68.54838709677419 * ratio, -1080);
  // Unity negative Z is clockwise; Canvas positive rotation is clockwise.
  return -degPerSec * Math.PI / 180;
}
function buildSlideObjects() {
  slides = []; wifiNotes = [];
  for (const nt of chartNotes) {
    if (nt.kind !== "slide") continue;
    if (nt.shape === "w") { nt.starSpin = slideStarSpin(0, nt.move, 20); wifiNotes.push(nt); continue; }
    let segs; try { segs = buildSlide(nt.shape, nt.s, nt.e, nt.via); } catch (e) { console.error("slide build failed", nt, e); continue; }
    const pts = buildPoly(segs); if (pts.length < 2) { console.warn("slide path empty", nt); continue; }
    const cum = polyCum(pts), total = cum[cum.length - 1];
    const step = slideArrowStep * SCALE, cnt = Math.max(1, Math.floor(total / step));
    const arrows = [];
    for (let k = 0; k < cnt; k++) {
      const dpos = (k + 0.5) / cnt * total;
      const p = polyAt(pts, cum, dpos);
      let q = polyAt(pts, cum, Math.min(total, dpos + 1.5));
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.01) q = polyAt(pts, cum, Math.max(0, dpos - 1.5));
      let dx = q[0] - p[0], dy = q[1] - p[1];
      if (Math.hypot(dx, dy) < 1e-6) { dx = 1; dy = 0; }
      arrows.push({ dpos, x: p[0], y: p[1], rot: Math.atan2(-dy, -dx) });
    }
    slides.push({
      note: nt, t: nt.t, wait: nt.wait, move: nt.move, pts, cum, total, arrows,
      spin: slideStarSpin(total, nt.move),
      starImg: chooseSlideStar(nt), starExImg: nt.slideEx ? chooseSlideStarEx(nt) : null, arrowImg: chooseArrow(nt), th0: angleOf(nt.s)
    });
  }
  buildNoteDrawOrder();
}
function buildNoteDrawOrder() {
  const items = [];
  let order = 0;
  for (const nt of chartNotes) {
    if (nt.kind === "hold" || nt.kind === "tap" || nt.kind === "touch") {
      items.push({ kind: nt.kind, note: nt, t: nt.t, order: order++ });
    }
  }
  for (const sl of slides) items.push({ kind: "slide", slide: sl, t: sl.t, order: order++ });
  for (const nt of wifiNotes) items.push({ kind: "wifi", note: nt, t: nt.t, order: order++ });
  items.sort((a, b) => a.t - b.t || a.order - b.order);
  noteDrawOrder = items;
}

const COLORS = { pink: "#ff6fb5", yellow: "#ffe85a", orange: "#ff9a2a", cyan: "#28ddff", white: "#ffffff" };
function addHitEvent(t, x, y, colorName, big, seed) {
  const rng = (() => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const parts = [];
  const count = big ? 10 : 7;
  for (let k = 0; k < count; k++) {
    parts.push({ ang: rng() * Math.PI * 2, speed: (big ? 85 : 55) + rng() * (big ? 130 : 90), life: 0.24 + rng() * 0.24, size: 12 + rng() * 12 });
  }
  events.push({ t, x, y, color: COLORS[colorName], big: !!big, parts });
}
function buildEvents() {
  events = []; let eid = 1;
  for (const nt of chartNotes) {
    eid++;
    if (nt.kind === "tap") {
      const [x, y] = toScreen(A(nt.button)); const c = nt.break ? "orange" : (nt.each ? "yellow" : "pink");
      addHitEvent(nt.t, x, y, c, nt.break || nt.ex, eid);
    } else if (nt.kind === "hold") {
      const [x, y] = toScreen(A(nt.button)); const c = nt.break ? "orange" : (nt.each ? "yellow" : "pink");
      addHitEvent(nt.t, x, y, c, nt.break || nt.ex, eid);
      addHitEvent(nt.t + nt.dur, x, y, c, nt.break || nt.ex, eid + 100000);
    } else if (nt.kind === "slide") {
      const [x0, y0] = toScreen(A(nt.s)), [x1, y1] = toScreen(A(nt.e));
      const cHead = nt.break ? "orange" : (nt.each ? "yellow" : "cyan");
      const cBody = nt.slideBreak ? "orange" : (nt.slideEach ? "yellow" : "cyan");
      addHitEvent(nt.t, x0, y0, cHead, nt.break || nt.ex, eid);
      addHitEvent(nt.t + nt.wait + nt.move, x1, y1, cBody, nt.slideBreak || nt.slideEx, eid + 100000);
    } else if (nt.kind === "touch") {
      const [x, y] = touchPos(nt.area, nt.idx); const c = nt.break ? "orange" : (nt.each ? "yellow" : "cyan");
      addHitEvent(nt.t, x, y, c, false, eid);
    }
  }
  events.sort((a, b) => a.t - b.t);
  eventTimes = events.map(e => e.t);
}
function addSfx(t, name, stop = false) { if (name && Number.isFinite(t)) sfxEvents.push({ t, name, stop }); }
function addTapSfx(t, isBreak, isEx) {
  if (isBreak) {
    // assets/sfx: break note sound + break judge sound together
    addSfx(t, "break.wav");
    addSfx(t, "judge_break.wav");
  } else {
    addSfx(t, "answer.wav");
    if (isEx) addSfx(t, "judge_ex.wav");
  }
}
function buildSfxEvents() {
  sfxEvents = [];
  for (const nt of chartNotes) {
    if (nt.kind === "tap") addTapSfx(nt.t, nt.break, nt.ex);
    else if (nt.kind === "hold") {
      addTapSfx(nt.t, nt.break, nt.ex);
      addTapSfx(nt.t + nt.dur, nt.break, nt.ex);
    } else if (nt.kind === "slide") {
      // star head sound uses head flags
      addTapSfx(nt.t, nt.break, nt.ex);
      // slide body sound starts after the 1-beat wait and uses slide-path flags
      const slideStart = nt.t + nt.wait;
      if (nt.slideBreak) addSfx(slideStart, "break_slide_start.wav");
      else addSfx(slideStart, "slide.wav");
      if (nt.slideBreak) {
        addSfx(nt.t + nt.wait + nt.move, "break_slide.wav");
        addSfx(nt.t + nt.wait + nt.move, "judge_break_slide.wav");
      }
    } else if (nt.kind === "touch") {
      if (nt.touchHold) {
        addTapSfx(nt.t, nt.break, nt.ex);
        if (nt.dur > 0.15) {
          addSfx(nt.t, "touchHold_riser.wav");
          addSfx(nt.t + nt.dur, "touchHold_riser.wav", true);
        }
        addTapSfx(nt.t + nt.dur, nt.break, nt.ex);
      } else if (nt.break) {
        addTapSfx(nt.t, true, nt.ex);
      } else {
        addSfx(nt.t, "touch.wav");
        if (nt.ex) addSfx(nt.t, "judge_ex.wav");
      }
      if (nt.firework) addSfx(nt.t, "hanabi.wav");
    }
  }
  sfxEvents.sort((a, b) => a.t - b.t);
  sfxTimes = sfxEvents.map(e => e.t);
}
function triggerSfx(from, to) {
  if (to <= from || !sfxEvents.length) return;
  let lo = upperBound(sfxTimes, from), hi = upperBound(sfxTimes, to);
  for (let i = lo; i < hi; i++) {
    const ev = sfxEvents[i];
    if (ev.stop) stopSfx(ev.name);
    else playSfx(ev.name);
  }
}
function lowerBound(arr, v) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }
function upperBound(arr, v) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] <= v) lo = m + 1; else hi = m; } return lo; }
function getFxTint(color) {
  if (!IMG.fx_sheet) return null;
  if (!fxTint.has(color)) fxTint.set(color, tintImage(IMG.fx_sheet, color));
  return fxTint.get(color);
}
function getFxStarTint(color) {
  if (!IMG.fx_star) return null;
  if (!fxStarTint.has(color)) fxStarTint.set(color, tintImage(IMG.fx_star, color));
  return fxStarTint.get(color);
}

// ---------- background / base ----------
function buildBase() {
  baseCanvas = document.createElement("canvas"); baseCanvas.width = W; baseCanvas.height = H;
  const g = baseCanvas.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = "#07090f"; g.fillRect(CX - R, CY - R, R * 2, R * 2);
  if (bgImg) g.drawImage(bgImg, CX - R, CY - R, R * 2, R * 2);
  g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(CX - R, CY - R, R * 2, R * 2);
  g.restore();
  g.strokeStyle = "#fff"; g.lineWidth = 5; g.beginPath(); g.arc(CX, CY, R, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#fff";
  for (let k = 1; k <= 8; k++) { const [x, y] = toScreenPx(angleOf(k), R); g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); }
}
function setBgImage(img) { bgImg = img; buildBase(); draw(); }

function drawImageRot(img, x, y, w, h, rot, alpha) {
  if (alpha <= 0.001) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore();
}
function drawHoldSlice(img, x, y, w, h, rot, alpha) {
  if (alpha <= 0.001) return;
  // MajdataPlay CustomSkin uses border (0, 58, 0, 58) on the 122x200 hold image,
  // i.e. 58 px caps.  At PPU 100 this is a fixed 0.58 world-unit cap.
  const capSrc = img.height * (58 / 200);
  const capH = Math.min(0.58 * SCALE * (w / (1.22 * SCALE)), h / 2);
  const midSrc = Math.max(1, img.height - capSrc * 2);
  const midDest = Math.max(0, h - capH * 2);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); if (rot) ctx.rotate(rot);
  ctx.drawImage(img, 0, 0, img.width, capSrc, -w / 2, -h / 2, w, capH);
  if (midDest > 0.01) ctx.drawImage(img, 0, capSrc, img.width, midSrc, -w / 2, -h / 2 + capH, w, midDest);
  ctx.drawImage(img, 0, img.height - capSrc, img.width, capSrc, -w / 2, h / 2 - capH, w, capH);
  ctx.restore();
}
function drawHandOverlay(img, x, y, w, h, rot, alpha, state) {
  if (!handMode || !showSequenceMarks || !state) return;
  const states = state === 3 ? [1, 2] : [state];
  for (const s of states) {
    const color = HAND_COLORS[s];
    if (!color) continue;
    drawImageRot(handTintImage(img, color), x, y, w, h, rot || 0, alpha * 0.5);
  }
}
function drawStarSlide(sl, x, y, sc, alpha, rot) {
  const sw = STAR_W * sc, sh = STAR_H * sc;
  const r = rot || 0;
  drawImageRot(sl.starImg, x, y, sw, sh, r, alpha);
  if (sl.starExImg) drawImageRot(sl.starExImg, x, y, sw, sh, r, alpha);
  drawHandOverlay(sl.starImg, x, y, sw, sh, r, alpha, sl.note.trackHand);
  if (sl.starExImg) drawHandOverlay(sl.starExImg, x, y, sw, sh, r, alpha, sl.note.trackHand);
}
function drawSlideHead(sl, x, y, sc, alpha, rot) {
  const sw = STAR_W * sc, sh = STAR_H * sc;
  drawImageRot(chooseStar(sl.note), x, y, sw, sh, rot || 0, alpha);
  if (sl.note.ex) drawImageRot(chooseStarEx(sl.note), x, y, sw, sh, rot || 0, alpha);
  drawHandOverlay(chooseStar(sl.note), x, y, sw, sh, rot || 0, alpha, sl.note.hand);
  if (sl.note.ex) drawHandOverlay(chooseStarEx(sl.note), x, y, sw, sh, rot || 0, alpha, sl.note.hand);
}
function polyTangentAngle(pts, cum, d) {
  const total = cum[cum.length - 1];
  const a = polyAt(pts, cum, Math.max(0, d - 0.75));
  const b = polyAt(pts, cum, Math.min(total, d + 0.75));
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// ---------- drawing ----------
function drawEffects(t) {
  const lo = lowerBound(eventTimes, t - 0.6), hi = upperBound(eventTimes, t);
  for (let i = lo; i < hi; i++) {
    const ev = events[i], age = t - ev.t;
    if (age < 0) continue;
    if (IMG.fx_sheet) {
      const f = Math.floor((age / XFADE) * 8);
      if (f >= 0 && f < 8) {
        const sheet = getFxTint(ev.color), size = ev.big ? 176 : 136;
        ctx.save(); ctx.globalAlpha = 0.95 * (1 - age / XFADE); ctx.drawImage(sheet, f * 128, 0, 128, 128, ev.x - size / 2, ev.y - size / 2, size, size); ctx.restore();
      }
    }
    const star = getFxStarTint(ev.color);
    if (star) {
      for (const p of ev.parts) {
        if (age > p.life) continue;
        const rad = p.speed * age * (1 - 0.35 * age / p.life);
        const x = ev.x + rad * Math.cos(p.ang), y = ev.y + rad * Math.sin(p.ang);
        ctx.save(); ctx.globalAlpha = (1 - age / p.life) * 0.8; ctx.drawImage(star, x - p.size / 2, y - p.size / 2, p.size, p.size); ctx.restore();
      }
    }
  }
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function fitCanvasText(g, text, maxWidth, baseSize, weight = "bold") {
  let size = baseSize;
  while (size > 12) {
    g.font = `${weight} ${size}px system-ui, 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    if (g.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}
function drawCoverInto(g, img, x, y, w, h) {
  if (!img) { g.fillStyle = "#22324f"; g.fillRect(x, y, w, h); return; }
  const side = Math.min(img.width, img.height);
  const ox = (img.width - side) / 2, oy = (img.height - side) / 2;
  g.drawImage(img, ox, oy, side, side, x, y, w, h);
}
function drawIntroCard(t) {
  const p = clamp((t + INTRO_DURATION) / INTRO_DURATION, 0, 1);
  const diffN = parseInt($("diff").value, 10) || 5;
  const ch = chartData && chartData.charts ? chartData.charts[diffN] : null;
  const diffName = DIFF_NAMES[diffN] || "";
  const level = ch ? ch.lv : "";
  const title = (chartData && chartData.title) || "Simai Preview";
  const artist = (chartData && chartData.artist) || "";
  const meta = window.INTRO_SHEET_META;
  const useSheet = !!(IMG.intro_sheet && meta && meta.frameCount);
  ctx.save();
  if (useSheet) {
    const idx = Math.max(0, Math.min(meta.frameCount - 1, Math.floor((t + INTRO_DURATION) * meta.fps)));
    const sx = (idx % meta.cols) * meta.frameWidth;
    const sy = Math.floor(idx / meta.cols) * meta.frameHeight;
    ctx.drawImage(IMG.intro_sheet, sx, sy, meta.frameWidth, meta.frameHeight, 0, 0, W, H);
    const isTitle = meta.titleFrames ? !!meta.titleFrames[idx] : (meta.titleRanges || []).some(r => idx >= r[0] && idx <= r[1]);
    if (!isTitle) { ctx.restore(); return; }
  } else {
    ctx.drawImage(IMG.intro_card, 0, 0, W, H);
  }

  // Top white pill (reference TRACK pill) — replaced with chart title from maidata.
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  roundRectPath(ctx, 752, 88, 416, 64, 32); ctx.fill();
  ctx.fillStyle = "#141936"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  fitCanvasText(ctx, title, 380, 34);
  ctx.fillText(title, CX, 121, 374);
  ctx.restore();

  // Cover artwork: bg.png from the selected song, replacing the video's original cover.
  ctx.save();
  ctx.beginPath(); ctx.rect(797, 251, 322, 336); ctx.clip();
  drawCoverInto(ctx, bgImg, 797, 251, 322, 336);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.lineWidth = 3; ctx.strokeRect(797, 251, 322, 336);

  // Difficulty / level bar.
  ctx.save();
  const dg = ctx.createLinearGradient(765, 0, 1145, 0);
  dg.addColorStop(0, "#a45cff"); dg.addColorStop(1, "#7a3bd6");
  ctx.fillStyle = dg; ctx.fillRect(763, 586, 384, 64);
  ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  ctx.textAlign = "left"; ctx.font = "bold 34px system-ui, 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.fillText(diffName.toUpperCase(), 795, 618);
  ctx.textAlign = "right"; ctx.font = "bold 38px system-ui, 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.fillText(`Lv${level}`, 1120, 618);
  ctx.restore();

  // Title / artist band.
  ctx.save();
  const tg = ctx.createLinearGradient(0, 650, 0, 752);
  tg.addColorStop(0, "#24457f"); tg.addColorStop(1, "#1b3262");
  ctx.fillStyle = tg; ctx.fillRect(763, 650, 384, 102);
  ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.textBaseline = "middle";
  fitCanvasText(ctx, title, 350, 30);
  ctx.fillText(title, 955, 683, 350);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  fitCanvasText(ctx, artist, 350, 22, "400");
  ctx.fillText(artist, 955, 724, 350);
  ctx.restore();

  // Fade in / fade out only for the static fallback; the spritesheet timeline is exact.
  if (!useSheet) {
    const alpha = Math.min(clamp(p / 0.06), clamp((1 - p) / 0.06));
    if (alpha < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - alpha})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.restore();
}
function drawIntro(t) {
  if (IMG.intro_card || IMG.intro_sheet) { drawIntroCard(t); return; }
  const p = clamp((t + INTRO_DURATION) / INTRO_DURATION, 0, 1);
  ctx.save();
  // Light blue striped title-card background (reference intro style)
  ctx.fillStyle = "#d8f3ff";
  ctx.fillRect(0, 0, W, H);
  const sw = 96;
  const off = (p * 70) % (sw * 2);
  for (let x = -sw * 2 - off; x < W + sw * 2; x += sw * 2) {
    ctx.fillStyle = "rgba(133, 207, 255, 0.55)";
    ctx.fillRect(x, 0, sw, H);
  }
  const g = ctx.createLinearGradient(0, H * 0.72, 0, H);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.45, "rgba(170,120,255,0.55)");
  g.addColorStop(1, "rgba(80,180,255,0.75)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.62, W, H * 0.38);

  const alpha = Math.min(clamp(p / 0.08), clamp((1 - p) / 0.06));
  const diffN = parseInt($("diff").value, 10) || 5;
  const ch = chartData && chartData.charts ? chartData.charts[diffN] : null;
  const diffName = DIFF_NAMES[diffN] || "";
  const level = ch ? ch.lv : "";
  const title = (chartData && chartData.title) || "Simai Preview";
  const artist = (chartData && chartData.artist) || "";

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // decorative stars
  const stars = [[230, 310, 42, 150], [1710, 300, 48, 160], [1650, 650, 34, 160], [270, 630, 30, 160]];
  for (const [sx, sy, sr, a] of stars) {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate((p * 40 + a) * Math.PI / 180);
    ctx.fillStyle = "rgba(255,232,90,0.9)"; ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 === 0 ? sr : sr * 0.42, aa = -Math.PI / 2 + k * Math.PI / 5;
      const px = Math.cos(aa) * rr, py = Math.sin(aa) * rr;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // cover circle
  const cx = CX, cy = 430, r = 292;
  const coverScale = 0.9 + 0.1 * clamp(p / 0.2);
  ctx.save();
  ctx.shadowColor = "rgba(20,20,60,0.35)"; ctx.shadowBlur = 36; ctx.shadowOffsetY = 14;
  ctx.beginPath(); ctx.arc(cx, cy, r * coverScale, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
  ctx.restore();
  if (bgImg) {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * coverScale - 14, 0, Math.PI * 2); ctx.clip();
    const side = Math.min(bgImg.width, bgImg.height);
    const ox = (bgImg.width - side) / 2, oy = (bgImg.height - side) / 2;
    const cr = r * coverScale - 14;
    ctx.drawImage(bgImg, ox, oy, side, side, cx - cr, cy - cr, cr * 2, cr * 2);
    ctx.restore();
  } else {
    ctx.save(); ctx.fillStyle = "#3b4a6b"; ctx.beginPath(); ctx.arc(cx, cy, r * coverScale - 14, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.arc(cx, cy, r * coverScale, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(140,205,255,0.9)"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, r * coverScale + 12, 0, Math.PI * 2); ctx.stroke();

  // difficulty pill
  const pill = `${diffName} ${level}`.trim();
  ctx.font = "bold 38px system-ui, 'Segoe UI', 'Microsoft YaHei', sans-serif";
  const pillW = Math.max(300, ctx.measureText(pill).width + 100), pillH = 66;
  const pillY = 770;
  ctx.fillStyle = "#7c4bd8";
  roundRectPath(ctx, CX - pillW / 2, pillY, pillW, pillH, 18); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(pill, CX, pillY + pillH / 2 + 1);

  // song title / artist from maidata
  ctx.fillStyle = "#171a28";
  ctx.font = "bold 68px system-ui, 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.fillText(title, CX, 888, W - 180);
  ctx.fillStyle = "#3d4358";
  ctx.font = "30px system-ui, 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.fillText(artist, CX, 950, W - 240);
  ctx.restore();

  // fade out into gameplay
  if (p > 0.94) {
    ctx.fillStyle = `rgba(0,0,0,${clamp((p - 0.94) / 0.06)})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
function touchSectorPath(g, z) {
  const steps = Math.max(8, Math.ceil(Math.abs(z.a1 - z.a0) / (Math.PI / 36)));
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = z.a0 + (z.a1 - z.a0) * i / steps;
    const r = z.r1 * SCALE;
    const x = CX + Math.cos(a) * r, y = CY - Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const a = z.a0 + (z.a1 - z.a0) * i / steps;
    const r = z.r0 * SCALE;
    g.lineTo(CX + Math.cos(a) * r, CY - Math.sin(a) * r);
  }
  g.closePath();
}
function drawJudgementAreas(t) {
  if (!showJudgementAreas) return;
  const touched = new Map();
  if (handMode && showHandMovement) {
    for (const hand of [1, 2]) {
      const p = handPosAt(hand, t);
      for (const name of touchZonesAt(p)) {
        if (!touched.has(name)) touched.set(name, new Set());
        touched.get(name).add(hand);
      }
    }
  }
  for (const z of TOUCH_ZONES) {
    const hands = touched.get(z.name);
    let fill = "rgba(90,150,255,0.045)";
    let stroke = "rgba(150,205,255,0.22)";
    let labelColor = "rgba(190,220,255,0.52)";
    let glow = null;
    let lw = 1;
    if (hands && hands.size) {
      const both = hands.has(1) && hands.has(2);
      glow = both ? "#ffe66b" : (hands.has(1) ? HAND_COLORS[1] : HAND_COLORS[2]);
      fill = hexToRgba(glow, 0.28);
      stroke = hexToRgba(glow, 0.95);
      labelColor = "#ffffff";
      lw = 2.2;
    }
    ctx.save();
    touchSectorPath(ctx, z);
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 18; }
    ctx.fillStyle = fill; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
    ctx.font = "600 12px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = labelColor;
    ctx.fillText(z.name, z.label[0], z.label[1]);
    ctx.restore();
  }
}
function draw(t) {
  if (t === undefined) t = chartTime;
  if (t < 0) { drawIntro(t); updateTimeLabel(t); $("handMini").style.display = "none"; return; }
  if (!baseCanvas) buildBase();
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(baseCanvas, 0, 0);
  drawJudgementAreas(t);
  drawNotes(t);
  drawEffects(t);
  if (handDisplay === "mini") drawHandMini(t);
  else { $("handMini").style.display = "none"; drawHandsMain(t); }
  updateTimeLabel(t);
}
function drawHoldNote(t, nt) {
  const hit = nt.t, dur = nt.dur;
  if (t > hit + dur) return;
  const timing = t - hit, distance = timing * SPEED + 4.8;
  const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
  if (es < 0) return;
  const ang = angleOf(nt.button);
  let radiusPx, wpx, hpx, sc = 1;
  if (distance < INNER) {
    radiusPx = INNER * SCALE; sc = es; wpx = 1.22 * SCALE * sc; hpx = 1.4 * SCALE * sc;
  } else {
    let d0 = distance, hd = (timing - dur) * SPEED + 4.8;
    if (hd < INNER && d0 >= 4.8) { hd = INNER; d0 = 4.8; }
    else if (hd < INNER && d0 < 4.8) hd = INNER;
    else if (hd >= INNER && d0 >= 4.8) d0 = 4.8;
    const dis = (d0 - hd) / 2 + hd, sizeVal = d0 - hd + 1.4;
    radiusPx = dis * SCALE; wpx = 1.22 * SCALE; hpx = sizeVal * SCALE;
  }
  const [x, y] = toScreenPx(ang, radiusPx);
  const rotAngle = Math.PI / 2 - ang;
  const holdImgs = [IMG[chooseBase(nt, "hold")]];
  drawHoldSlice(holdImgs[0], x, y, wpx, hpx, rotAngle, 1);
  if (nt.ex) { const exImg = pickHoldEx(nt); holdImgs.push(exImg); drawHoldSlice(exImg, x, y, wpx, hpx, rotAngle, 1); }
  if (handMode && showSequenceMarks && nt.hand) {
    const states = nt.hand === 3 ? [1, 2] : [nt.hand];
    for (const s of states) {
      const color = HAND_COLORS[s];
      if (!color) continue;
      for (const im of holdImgs) drawHoldSlice(handTintImage(im, color), x, y, wpx, hpx, rotAngle, 0.5);
    }
  }
}
function drawTapNote(t, nt) {
  if (t >= nt.t) return;
  const timing = t - nt.t, distance = timing * SPEED + 4.8;
  const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
  if (es < 0) return;
  const radius = (distance < INNER ? INNER : distance) * SCALE, sc = distance < INNER ? es : 1;
  const [x, y] = toScreenPx(angleOf(nt.button), radius), sz = TAP_SIZE * sc;
  const tapImg = IMG[chooseBase(nt, "tap")];
  drawImageRot(tapImg, x, y, sz, sz, 0, 1);
  if (nt.ex) drawImageRot(pickTapEx(nt), x, y, TAP_EX_SIZE * sc, TAP_EX_SIZE * sc, 0, 1);
  drawHandOverlay(tapImg, x, y, sz, sz, 0, 1, nt.hand);
  if (nt.ex) drawHandOverlay(pickTapEx(nt), x, y, TAP_EX_SIZE * sc, TAP_EX_SIZE * sc, 0, 1, nt.hand);
}
function drawTouchNote(t, nt) {
  const lead = nt.t - t;
  if (lead < 0 || lead > TOUCH_WHOLE) return;
  const alpha = clamp((TOUCH_WHOLE - lead) / TOUCH_DISPLAY);
  let fanDist;
  if (lead > TOUCH_MOVE) fanDist = TOUCH_FAN_START;
  else {
    const timing = -lead;
    const power = -Math.exp(8 * (timing * 0.43 / TOUCH_MOVE) - 0.85) + 0.42;
    fanDist = clamp(power * TOUCH_FADE_RATIO, 0, TOUCH_FAN_START);
  }
  const fanImg = nt.break ? IMG.touch_break : (nt.each ? IMG.touch_each : IMG.touch);
  const pointImg = nt.break ? IMG.touch_point_break : (nt.each ? IMG.touch_point_each : IMG.touch_point);
  const [cx, cy] = touchPos(nt.area, nt.idx);
  const off = (0.226 + fanDist) * SCALE;
  const fanW = 1.12 * SCALE, fanH = 0.82 * SCALE;
  // all four triangle tips point inward (see reference layout)
  const fanRot = [180, 90, 0, -90];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const fx = cx + off * Math.sin(a), fy = cy - off * Math.cos(a);
    const fr = -fanRot[i] * Math.PI / 180;
    drawImageRot(fanImg, fx, fy, fanW, fanH, fr, alpha);
    drawHandOverlay(fanImg, fx, fy, fanW, fanH, fr, alpha, nt.hand);
  }
  const ps = 0.32 * SCALE; drawImageRot(pointImg, cx, cy, ps, ps, 0, alpha);
  drawHandOverlay(pointImg, cx, cy, ps, ps, 0, alpha, nt.hand);
}
function drawSlideNote(t, sl) {
  const t0 = sl.t, moveStart = Math.max(t0, t0 + sl.wait - starStartOffsetMs / 1000), moveEnd = moveStart + sl.move;
  if (t < t0) {
    const timing = t - t0, distance = timing * SPEED + 4.8;
    const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
    if (es >= 0) {
      const radius = (distance < INNER ? INNER : distance) * SCALE, sc = distance < INNER ? es : 1;
      const [x, y] = toScreenPx(sl.th0, radius);
      drawSlideHead(sl, x, y, sc, 1, 0);
    }
  }
  if (t <= moveEnd) {
    const fs = t0 - 3.926913 / SPEED, fe = t0 - 0.05;
    const fd = clamp(fe - fs, 0, 0.2), fc = fs + fd;
    let a = 0;
    if (t < fs) a = 0;
    else if (t < fc) a = (fd > 0 ? (t - fs) / fd : 0) * 0.5;
    else if (t <= fe) a = 0.5;
    else a = 1;
    if (a > 0) {
      const passed = t < moveStart ? 0 : clamp((t - moveStart) / sl.move) * sl.total;
      for (const ar of sl.arrows) {
        if (ar.dpos < passed) continue;
        const w = 0.70 * SCALE, h = 0.94 * SCALE;
        drawImageRot(sl.arrowImg, ar.x, ar.y, w, h, ar.rot, a);
        drawHandOverlay(sl.arrowImg, ar.x, ar.y, w, h, ar.rot, a, sl.note.trackHand);
      }
    }
  }
  if (t >= t0 && t <= moveEnd + 0.15) {
    let p, a, sc;
    if (t < moveStart) { p = 0; a = (moveStart > t0) ? (t - t0) / (moveStart - t0) : 1; sc = 0.5 + 0.5 * a; }
    else if (t <= moveEnd) { p = (t - moveStart) / sl.move; a = 1; sc = 1; }
    else { p = 1; a = 1; sc = 1; }
    const dist = sl.cum[sl.cum.length - 1] * clamp(p);
    const [x, y] = polyAt(sl.pts, sl.cum, dist);
    const rot = polyTangentAngle(sl.pts, sl.cum, dist) + Math.PI / 2;
    drawStarSlide(sl, x, y, sc, a, rot);
  }
}
function drawNotes(t) {
  for (const item of noteDrawOrder) {
    if (item.kind === "hold") drawHoldNote(t, item.note);
    else if (item.kind === "tap") drawTapNote(t, item.note);
    else if (item.kind === "touch") drawTouchNote(t, item.note);
    else if (item.kind === "slide") drawSlideNote(t, item.slide);
    else if (item.kind === "wifi") drawWifiNote(t, item.note);
  }
}

function drawWifiNote(t, nt) {
  const t0 = nt.t, moveStart = t0 + nt.wait, moveEnd = moveStart + nt.move;
  // Wifi fan (11 prefab pieces), same fade-in timing as SlideBase but max alpha 1.
  if (t <= moveEnd + 0.15) {
    const fs = t0 - 3.926913 / SPEED, fe = t0 - 0.05;
    const fd = clamp(fe - fs, 0, 0.2), fc = fs + fd;
    let fa = 0;
    if (t < fs) fa = 0;
    else if (t < fc) fa = fd > 0 ? (t - fs) / fd : 1;
    else fa = 1;
    if (fa > 0) {
      const rootU = -45 * (nt.s - 1) * Math.PI / 180;
      const cr = Math.cos(rootU), sr = Math.sin(rootU);
      const imgs = nt.slideBreak ? IMG.wifi_break : (nt.slideEach ? IMG.wifi_each : IMG.wifi);
      for (let i = 0; i < 11; i++) {
        const [lx, ly, w, h] = WIFI_PIECES[i];
        const wx = lx * cr - ly * sr, wy = lx * sr + ly * cr;
        const sx = CX + wx * SCALE, sy = CY - wy * SCALE;
        ctx.save();
        ctx.globalAlpha *= fa;
        ctx.translate(sx, sy);
        ctx.rotate(-rootU);
        ctx.scale(-1, 1);
        ctx.drawImage(imgs[i], -w * SCALE / 2, -h * SCALE / 2, w * SCALE, h * SCALE);
        if (handMode && showSequenceMarks && nt.trackHand) {
          ctx.globalAlpha *= 0.5;
          const states = nt.trackHand === 3 ? [1, 2] : [nt.trackHand];
          for (const s of states) {
            const color = HAND_COLORS[s];
            if (color) ctx.drawImage(handTintImage(imgs[i], color), -w * SCALE / 2, -h * SCALE / 2, w * SCALE, h * SCALE);
          }
        }
        ctx.restore();
      }
    }
  }
  // Incoming star head.
  if (t < t0) {
    const timing = t - t0, distance = timing * SPEED + 4.8;
    const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
    if (es >= 0) {
      const radius = (distance < INNER ? INNER : distance) * SCALE, sc = distance < INNER ? es : 1;
      const [x, y] = toScreenPx(angleOf(nt.s), radius);
      const sw = STAR_W * sc, sh = STAR_H * sc;
      drawImageRot(chooseStar(nt), x, y, sw, sh, 0, 1);
      if (nt.ex) drawImageRot(chooseStarEx(nt), x, y, sw, sh, 0, 1);
      drawHandOverlay(chooseStar(nt), x, y, sw, sh, 0, 1, nt.hand);
      if (nt.ex) drawHandOverlay(chooseStarEx(nt), x, y, sw, sh, 0, 1, nt.hand);
    }
  }
  // Three Wifi stars: right/center/left → EndPos-1 / EndPos / EndPos+1.
  if (t >= t0 && t <= moveEnd + 0.15) {
    let p, a, sc;
    if (t < moveStart) { p = 0; a = (moveStart > t0) ? (t - t0) / (moveStart - t0) : 1; sc = 0.5 + 0.5 * a; }
    else if (t <= moveEnd) { p = (t - moveStart) / nt.move; a = 1; sc = 1; }
    else { p = 1; a = 1; sc = 1; }
    const start = A(nt.s);
    const ends = [A(wrap(nt.e - 1)), A(nt.e), A(wrap(nt.e + 1))];
    const sw = STAR_W * sc, sh = STAR_H * sc;
    for (let i = 0; i < 3; i++) {
      const sxBuf = start[0] + (ends[i][0] - start[0]) * p;
      const syBuf = start[1] + (ends[i][1] - start[1]) * p;
      const [x, y] = toScreen([sxBuf, syBuf]);
      // Unity Z = -22.5 * (8 + i + 2*(StartPos-1)); canvas visual rotation is its inverse.
      const rot = 22.5 * (8 + i + 2 * (nt.s - 1)) * Math.PI / 180;
      drawImageRot(chooseSlideStar(nt), x, y, sw, sh, rot, a);
      if (nt.slideEx) drawImageRot(chooseSlideStarEx(nt), x, y, sw, sh, rot, a);
      drawHandOverlay(chooseSlideStar(nt), x, y, sw, sh, rot, a, nt.trackHand);
      if (nt.slideEx) drawHandOverlay(chooseSlideStarEx(nt), x, y, sw, sh, rot, a, nt.trackHand);
    }
  }
}

// ---------- hand-position timeline ----------
function areAdjacentButtons(a, b) {
  const d = Math.abs(a - b);
  return d === 1 || d === 7;
}
function radialUnit(pos) {
  const dx = pos[0] - CX, dy = pos[1] - CY, len = Math.hypot(dx, dy);
  return len > 1e-6 ? [dx / len, dy / len] : [0, -1];
}
function handArcControl(from, to) {
  const mx = (from[0] + to[0]) / 2 - CX, my = (from[1] + to[1]) / 2 - CY;
  const len = Math.hypot(mx, my) || 1;
  const rad = (Math.hypot(from[0] - CX, from[1] - CY) + Math.hypot(to[0] - CX, to[1] - CY)) / 2;
  const rr = rad * 1.3;
  return [CX + mx / len * rr, CY + my / len * rr];
}
function buildHandTimelines() {
  handBounceOverlays[1].length = 0;
  handBounceOverlays[2].length = 0;
  const targets = { 1: [], 2: [] };
  const push = (hand, target) => targets[hand === 1 ? 1 : 2].push(target);
  for (const nt of chartNotes) {
    if (nt.kind === "slide") {
      for (const headHand of handListForMark(nt.hand)) {
        const bounceTime = nt.t + nt.wait;
        const slideStart = Math.max(nt.t, nt.t + nt.wait - starStartOffsetMs / 1000);
        const starterHit = chartNotes.find(tp => {
          if (Math.abs(tp.t - bounceTime) >= 1e-4) return false;
          if (!markIncludesHand(tp.hand, headHand)) return false;
          const button = tp.kind === "slide" ? tp.s : tp.button;
          return button === nt.s;
        });
        const earlyTrackBounce = starStartOffsetMs > 0 && slideStart < bounceTime - 1e-4 &&
          markIncludesHand(nt.trackHand, headHand);
        push(headHand, {
          arrival: nt.t, pos: toScreenPx(angleOf(nt.s), R), button: nt.s, quarter: nt.quarter,
          slideHead: true, isSlide: true, markedRight: nt.hand === 2,
          postBounce: !!starterHit, bounceTimes: [bounceTime], earlyTrackBounce
        });
      }
    }
    else if (nt.kind === "hold" || nt.kind === "tap") {
      const actionEnd = nt.kind === "hold" ? nt.t + nt.dur : nt.t;
      for (const hand of handListForMark(nt.hand)) push(hand, { arrival: nt.t, actionEnd, pos: toScreenPx(angleOf(nt.button), R), button: nt.button, quarter: nt.quarter, markedRight: nt.hand === 2, isTap: nt.kind === "tap" });
    }
    else if (nt.kind === "touch") {
      const actionEnd = nt.touchHold ? nt.t + nt.dur : nt.t;
      for (const hand of handListForMark(nt.hand)) push(hand, { arrival: nt.t, actionEnd, pos: touchPos(nt.area, nt.idx), quarter: nt.quarter, markedRight: nt.hand === 2 });
    }
  }
  for (const sl of slides) {
    const nt = sl.note;
    const t0 = Math.max(sl.t, sl.t + sl.wait - starStartOffsetMs / 1000), t1 = t0 + sl.move;
    // sl.pts are already in screen coordinates (same coordinates used to draw the slide star).
    const start = sl.pts[0], end = sl.pts[sl.pts.length - 1];
    const total = sl.cum[sl.cum.length - 1];
    for (const hand of handListForMark(nt.trackHand)) {
      targets[hand].push({
        arrival: t0, pos: start, endTime: t1, endPos: end, button: nt.s, quarter: nt.quarter,
        markedRight: nt.trackHand === 2, isTrack: true, isSlide: true,
        path: time => {
          const p = clamp((time - t0) / Math.max(1e-6, sl.move));
          return polyAt(sl.pts, sl.cum, total * p);
        }
      });
    }
  }
  for (const nt of wifiNotes) {
    const t0 = nt.t + nt.wait, t1 = t0 + nt.move;
    const start = toScreen(A(nt.s));
    // Start from the two side paths, then tilt both inward toward the center by ~20°.
    const sideOffset = Math.PI / 4 - 20 * Math.PI / 180;
    const sideA = toScreenPx(angleOf(nt.e) + sideOffset, R);
    const sideB = toScreenPx(angleOf(nt.e) - sideOffset, R);
    // WiFi is a two-hand slide: left hand follows the screen-left inner side line,
    // right hand follows the screen-right inner side line; both end at the same time.
    const leftEnd = sideA[0] <= sideB[0] ? sideA : sideB;
    const rightEnd = sideA[0] <= sideB[0] ? sideB : sideA;
    for (const [hand, end] of [[1, leftEnd], [2, rightEnd]]) {
      targets[hand].push({
        arrival: t0, pos: start, endTime: t1, endPos: end, button: nt.s, quarter: nt.quarter,
        markedRight: hand === 2 && nt.trackHand === 2, isTrack: true, isSlide: true,
        path: time => {
          const p = clamp((time - t0) / Math.max(1e-6, nt.move));
          return [start[0] + (end[0] - start[0]) * p, start[1] + (end[1] - start[1]) * p];
        }
      });
    }
  }
  for (const hand of [1, 2]) {
    const list = targets[hand].sort((a, b) => {
      const da = a.arrival - b.arrival;
      if (Math.abs(da) > 1e-4) return da;
      // Same moment: slide > explicitly marked right-hand note > unmarked note.
      const sl = Number(!!b.isSlide) - Number(!!a.isSlide);
      if (sl) return sl;
      const tr = Number(!!b.isTrack) - Number(!!a.isTrack);
      if (tr) return tr;
      return Number(b.markedRight || false) - Number(a.markedRight || false);
    });
    handTargetsDebug[hand] = list;
    // Multiple simultaneous point targets for one hand: use their average position.
    // Slide-track targets keep their path priority instead of being averaged.
    const grouped = [];
    for (let i = 0; i < list.length;) {
      let j = i + 1;
      while (j < list.length && Math.abs(list[j].arrival - list[i].arrival) < 1e-4) j++;
      const group = list.slice(i, j);
      if (group.some(t => t.path)) {
        grouped.push(...group);
      } else {
        let sx = 0, sy = 0;
        for (const t of group) { sx += t.pos[0]; sy += t.pos[1]; }
        const first = group[0];
        const sameButton = group.every(t => t.button === first.button) ? first.button : null;
        grouped.push({
          ...first,
          pos: [sx / group.length, sy / group.length],
          button: sameButton,
          postBounce: group.some(t => t.postBounce),
          earlyTrackBounce: group.some(t => t.earlyTrackBounce),
          actionEnd: Math.max(...group.map(t => t.actionEnd ?? t.arrival))
        });
      }
      i = j;
    }
    // Idle auto-reset is temporarily disabled.
    const sequence = grouped;
    const segs = [];
    let prevTime = -Infinity, prevPos = HAND_HOME[hand], prevButton = null, prevTarget = null;
    for (const target of sequence) {
      // Extra simultaneous path targets for the same hand are ignored; selection is arbitrary.
      if (target.arrival <= prevTime + 1e-4) continue;
      if (target.slideHead && target.postBounce && target.earlyTrackBounce) {
        // If the star/hand starts before the original starter tap time, the slide
        // track target arrives before the starter tap. Keep the bounce anchored to
        // the original starter tap time as an overlay so the hand can still follow
        // the star and pop at the starter tap.
        const bounceTime = target.bounceTimes[0];
        const lead = Math.min(handBounce.windowMs / 1000, Math.max(0, bounceTime - target.arrival));
        const start = Math.max(target.arrival, bounceTime - lead);
        if (bounceTime > start + 1e-4) {
          handBounceOverlays[hand].push({
            start, end: bounceTime, dir: radialUnit(target.pos)
          });
        }
      }
      const samePos = Number.isFinite(prevTime) && Math.hypot(target.pos[0] - prevPos[0], target.pos[1] - prevPos[1]) < 1.5;
      const interval = target.arrival - prevTime;
      // Default lead is the configured value; if the available gap is shorter,
      // compress the lead (down to 0s) instead of starting before the previous target.
      let lead = target.lead != null ? target.lead : handMoveLead;
      if (Number.isFinite(prevTime)) lead = Math.min(lead, Math.max(0, interval));
      let moveStart = target.arrival - lead;
      if (Number.isFinite(prevTime) && moveStart < prevTime) moveStart = prevTime;
      const adjacent = prevButton != null && target.button != null && areAdjacentButtons(prevButton, target.button);
      const pendingBounce = !!(prevTarget && prevTarget.postBounce &&
        prevTarget.bounceTimes.some(bt => Math.abs(target.arrival - bt) < 1e-4) &&
        target.button != null && target.button === prevTarget.button &&
        (target.isTap || target.isTrack));
      const lastActionEnd = prevTarget
        ? (prevTarget.path ? prevTarget.endTime : Math.max(prevTarget.arrival, prevTarget.actionEnd ?? prevTarget.arrival))
        : prevTime;
      const bounceStart = Math.max(Number.isFinite(lastActionEnd) ? lastActionEnd + 0.02 : moveStart, target.arrival - handBounce.windowMs / 1000);
      if (target.arrival > moveStart + 1e-4) {
        if (pendingBounce) {
          // Slide head + same-key, same-hand starter tap: start lifting just after
          // the head, hover, then strike down at the starter tap.
          if (target.arrival > bounceStart + 1e-4) {
            segs.push({ type: "bump", start: bounceStart, end: target.arrival, center: prevPos, dir: radialUnit(prevPos) });
          }
        } else if (!target.path && samePos) {
          // Consecutive same-key hit: rebound lightly, hover, then accelerate down.
          if (target.arrival > bounceStart + 1e-4) {
            segs.push({ type: "bump", start: bounceStart, end: target.arrival, center: prevPos, dir: radialUnit(prevPos) });
          }
        } else if (!target.path && adjacent) {
          // Adjacent buttons: travel along the outer judgment ring.
          const a1 = angleOf(prevButton);
          const a2 = angleOf(target.button);
          let delta = a2 - a1;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          segs.push({ type: "arc", start: moveStart, end: target.arrival, startAngle: a1, delta, radius: R });
        } else {
          segs.push({ type: "move", start: moveStart, end: target.arrival, from: prevPos, to: target.pos });
        }
      } else {
        segs.push({ type: "move", start: target.arrival, end: target.arrival, from: prevPos, to: target.pos });
      }
      prevTime = target.arrival; prevPos = target.pos;
      prevButton = target.button != null ? target.button : null;
      if (target.path) {
        segs.push({ type: "slide", start: target.arrival, end: target.endTime, fn: target.path });
        prevTime = target.endTime; prevPos = target.endPos; prevButton = null;
      }
      prevTarget = target;
    }
    handTimelines[hand] = segs;
  }
}
function handBasePosAt(hand, time) {
  const segs = handTimelines[hand] || [];
  let pos = HAND_HOME[hand];
  for (const seg of segs) {
    if (time < seg.start) return pos;
    if (seg.type === "move") {
      if (time <= seg.end) {
        if (seg.end - seg.start < 1e-6) return seg.to.slice();
        const p = clamp((time - seg.start) / (seg.end - seg.start));
        const e = 1 - Math.pow(1 - p, 3);
        if (seg.ctrl) {
          const a = 1 - e;
          return [
            a * a * seg.from[0] + 2 * a * e * seg.ctrl[0] + e * e * seg.to[0],
            a * a * seg.from[1] + 2 * a * e * seg.ctrl[1] + e * e * seg.to[1]
          ];
        }
        return [seg.from[0] + (seg.to[0] - seg.from[0]) * e, seg.from[1] + (seg.to[1] - seg.from[1]) * e];
      }
      pos = seg.to;
    } else if (seg.type === "arc") {
      if (time <= seg.end) {
        if (seg.end - seg.start < 1e-6) {
          const a = seg.startAngle + seg.delta;
          return [CX + seg.radius * Math.cos(a), CY - seg.radius * Math.sin(a)];
        }
        const p = clamp((time - seg.start) / (seg.end - seg.start));
        const e = 1 - Math.pow(1 - p, 3);
        const a = seg.startAngle + seg.delta * e;
        return [CX + seg.radius * Math.cos(a), CY - seg.radius * Math.sin(a)];
      }
      const a = seg.startAngle + seg.delta;
      pos = [CX + seg.radius * Math.cos(a), CY - seg.radius * Math.sin(a)];
    } else if (seg.type === "bump") {
      if (time <= seg.end) {
        const off = handBumpOffsetAt(time - seg.start, seg.end - seg.start);
        return [seg.center[0] + seg.dir[0] * off, seg.center[1] + seg.dir[1] * off];
      }
      pos = seg.center;
    } else {
      if (time <= seg.end) return seg.fn(time);
      pos = seg.fn(seg.end);
    }
  }
  return pos;
}
function handBumpOffsetAt(q, dur) {
  if (q <= 0 || q >= dur) return 0;
  let rise = handBounce.riseMs / 1000;
  let float = handBounce.floatMs / 1000;
  let strike = handBounce.strikeMs / 1000;
  const total = rise + float + strike;
  if (total > dur * 0.9) {
    const scale = dur * 0.9 / total;
    rise *= scale; float *= scale; strike *= scale;
  }
  const peak = HAND_LIFT * (handBounce.liftPct / 100);
  const hover = HAND_LIFT * (handBounce.hoverPct / 100);
  if (q <= rise) {
    const u = q / rise;
    return peak * (1 - Math.pow(1 - u, 3));
  }
  if (q <= rise + float) {
    const u = (q - rise) / float;
    const s = 0.5 - 0.5 * Math.cos(Math.PI * u);
    return peak + (hover - peak) * s;
  }
  const strikeStart = dur - strike;
  if (q <= strikeStart) return hover;
  const u = (q - strikeStart) / strike;
  return hover * (1 - Math.pow(u, 3));
}
function handPosAt(hand, time) {
  let pos = handBasePosAt(hand, time);
  for (const b of handBounceOverlays[hand] || []) {
    if (time < b.start || time > b.end) continue;
    const off = handBumpOffsetAt(time - b.start, b.end - b.start);
    pos = [pos[0] + b.dir[0] * off, pos[1] + b.dir[1] * off];
  }
  return pos;
}
function drawHandLayer(g, t, sx, sy, ps) {
  if (!chartData) return;
  const TRAIL = handTrailLength, SAMPLES = 32;
  for (const hand of [1, 2]) {
    const color = HAND_COLORS[hand];
    const samples = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const age = TRAIL * (1 - i / SAMPLES);
      const p = handPosAt(hand, t - age);
      samples.push({ x: p[0], y: p[1], age });
    }
    const dt = TRAIL / SAMPLES;
    let maxSpeed = 0, first = -1, last = -1;
    for (let i = 1; i <= SAMPLES; i++) {
      const d = Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y);
      if (d > 0.15) {
        if (first < 0) first = i - 1;
        last = i;
        maxSpeed = Math.max(maxSpeed, d / dt);
      }
    }
    if (first < 0 || last <= first) continue;
    const fade = clamp(1 - samples[last].age / TRAIL);
    if (fade <= 0.01) continue;
    const spd = clamp((maxSpeed - HAND_TRAIL_MIN_SPEED) / (HAND_TRAIL_MAX_SPEED - HAND_TRAIL_MIN_SPEED));
    const brightness = 0.2 + 0.8 * spd;

    const pts = samples.slice(first, last + 1);
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cum.push(total);
    }
    if (total < 1.5) continue;

    // Continuous tapered ribbon polygon; straight segments, no overlapping joints.
    const style = handTrailStyle;
    const widthScale = style === "line" ? 0.35 : style === "neon" ? 1.1 : 1;
    const glow = style === "line" ? 4 : style === "neon" ? 34 : style === "echo" ? 10 : 18;
    const alphaScale = style === "neon" ? 0.9 : 1;
    const baseWidth = TAP_SIZE * handTrailWidth * widthScale;
    const left = [], right = [];
    for (let i = 0; i < pts.length; i++) {
      let dx, dy;
      if (i === 0) { dx = pts[1].x - pts[0].x; dy = pts[1].y - pts[0].y; }
      else if (i === pts.length - 1) { dx = pts[i].x - pts[i - 1].x; dy = pts[i].y - pts[i - 1].y; }
      else { dx = pts[i + 1].x - pts[i - 1].x; dy = pts[i + 1].y - pts[i - 1].y; }
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      let half = baseWidth * (cum[i] / total) / 2;
      if (style === "pulse") half *= 0.78 + 0.22 * Math.sin(cum[i] * 0.045);
      left.push({ x: pts[i].x + nx * half, y: pts[i].y + ny * half });
      right.push({ x: pts[i].x - nx * half, y: pts[i].y - ny * half });
    }
    const fillRange = (i0, i1, alphaMul) => {
      if (i1 <= i0) return;
      g.save();
      g.globalAlpha = clamp(brightness * fade * alphaScale * alphaMul);
      g.fillStyle = color;
      g.shadowColor = color;
      g.shadowBlur = glow * ps;
      g.beginPath();
      g.moveTo(left[i0].x * sx, left[i0].y * sy);
      for (let i = i0 + 1; i <= i1; i++) g.lineTo(left[i].x * sx, left[i].y * sy);
      for (let i = i1; i >= i0; i--) g.lineTo(right[i].x * sx, right[i].y * sy);
      g.closePath();
      g.fill();
      g.restore();
    };
    if (style === "echo") {
      const chunks = Math.max(1, Math.floor(pts.length / 8));
      for (let c = 0; c < chunks; c++) {
        const a = Math.floor(c * pts.length / chunks);
        const b = Math.min(pts.length - 1, Math.floor((c + 1) * pts.length / chunks) - 2);
        const alphaMul = 0.45 + 0.45 * (chunks > 1 ? c / (chunks - 1) : 1);
        fillRange(a, b, alphaMul);
      }
    } else {
      fillRange(0, pts.length - 1, 1);
    }
  }
  for (const hand of [1, 2]) {
    const p = handPosAt(hand, t);
    const x = p[0] * sx, y = p[1] * sy;
    const color = HAND_COLORS[hand];
    const size = TAP_SIZE * (handIconSizePct / 100) * ps;
    const icon = handIcons[hand];
    const angle = handIconAngle(hand, p[0], p[1]);
    g.save();
    g.shadowColor = color;
    g.shadowBlur = 26 * ps;
    g.translate(x, y);
    g.rotate(angle);
    if (icon.img) {
      g.globalAlpha = 0.88;
      const img = handIconTint ? tintImage(icon.img, color) : icon.img;
      g.drawImage(img, -size / 2, -size / 2, size, size);
    } else {
      g.globalAlpha = 0.55;
      g.fillStyle = color;
      g.beginPath(); g.arc(0, 0, size / 2, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = "rgba(255,255,255,0.4)";
      g.lineWidth = Math.max(0.5, 3 * ps);
      g.stroke();
    }
    g.restore();
  }
}
function drawHandsMain(t) {
  if (!handMode || !showHandMovement || !chartData || handDisplay === "mini") return;
  drawHandLayer(ctx, t, 1, 1, 1);
}
function drawHandMini(t) {
  const mini = $("handMini");
  if (!handMode || !showHandMovement || !chartData || t < 0 || handDisplay !== "mini") {
    mini.style.display = "none";
    return;
  }
  mini.style.display = "block";
  const g = mini.getContext("2d");
  g.clearRect(0, 0, mini.width, mini.height);
  g.fillStyle = "#080b12";
  g.fillRect(0, 0, mini.width, mini.height);
  const sx = mini.width / W, sy = mini.height / H;
  const cx = CX * sx, cy = CY * sy, rr = R * Math.min(sx, sy);
  // Only the judgment area, no notes or song background.
  g.save();
  g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2);
  g.fillStyle = "rgba(255,255,255,0.035)"; g.fill();
  g.strokeStyle = "rgba(255,255,255,0.65)";
  g.lineWidth = 2;
  g.stroke();
  for (let i = 1; i <= 8; i++) {
    const p = toScreenPx(angleOf(i), R);
    g.beginPath(); g.arc(p[0] * sx, p[1] * sy, 3.2, 0, Math.PI * 2);
    g.fillStyle = "rgba(255,255,255,0.72)"; g.fill();
  }
  g.restore();
  drawHandLayer(g, t, sx, sy, Math.min(sx, sy));
}

// ---------- hand-mark hit testing ----------
function hitTestHand(cx, cy, t) {
  if (t < 0 || !handMode) return null;
  const cands = [];
  const addCircle = (nt, part, px, py, r, pri = 0) => {
    if (r <= 0) return;
    const dx = cx - px, dy = cy - py, d = (dx * dx + dy * dy) / (r * r);
    if (d <= 1) cands.push({ nt, part, score: d + pri });
  };
  const addRect = (nt, part, px, py, w, h, rot, pri = 0, scaleX = 1) => {
    if (w <= 0 || h <= 0) return;
    const dx = cx - px, dy = cy - py;
    const c = Math.cos(rot), s = Math.sin(rot);
    // inverse of translate -> rotate(rot) -> scale(scaleX, 1)
    let lx = dx * c + dy * s, ly = -dx * s + dy * c;
    lx *= scaleX;
    if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) {
      cands.push({ nt, part, score: (lx / (w / 2)) ** 2 + (ly / (h / 2)) ** 2 + pri });
    }
  };
  for (const nt of chartNotes) {
    if (nt.kind === "hold") {
      const hit = nt.t, dur = nt.dur;
      if (t > hit + dur) continue;
      const timing = t - hit, distance = timing * SPEED + 4.8;
      const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
      if (es < 0) continue;
      const ang = angleOf(nt.button);
      let radiusPx, wpx, hpx, sc = 1;
      if (distance < INNER) {
        radiusPx = INNER * SCALE; sc = es; wpx = 1.22 * SCALE * sc; hpx = 1.4 * SCALE * sc;
      } else {
        let d0 = distance, hd = (timing - dur) * SPEED + 4.8;
        if (hd < INNER && d0 >= 4.8) { hd = INNER; d0 = 4.8; }
        else if (hd < INNER && d0 < 4.8) hd = INNER;
        else if (hd >= INNER && d0 >= 4.8) d0 = 4.8;
        const dis = (d0 - hd) / 2 + hd, sizeVal = d0 - hd + 1.4;
        radiusPx = dis * SCALE; wpx = 1.22 * SCALE; hpx = sizeVal * SCALE;
      }
      const [x, y] = toScreenPx(ang, radiusPx);
      addRect(nt, "note", x, y, wpx, hpx, Math.PI / 2 - ang);
    } else if (nt.kind === "tap") {
      if (t >= nt.t) continue;
      const timing = t - nt.t, distance = timing * SPEED + 4.8;
      const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
      if (es < 0) continue;
      const radius = (distance < INNER ? INNER : distance) * SCALE, sc = distance < INNER ? es : 1;
      const [x, y] = toScreenPx(angleOf(nt.button), radius);
      addCircle(nt, "note", x, y, TAP_SIZE * sc * 0.55);
    } else if (nt.kind === "touch") {
      const lead = nt.t - t;
      if (lead < 0 || lead > TOUCH_WHOLE) continue;
      const [x, y] = touchPos(nt.area, nt.idx);
      addCircle(nt, "note", x, y, 0.72 * SCALE);
    }
  }
  for (const sl of slides) {
    const nt = sl.note, t0 = sl.t, moveStart = t0 + sl.wait, moveEnd = moveStart + sl.move;
    if (t < t0) {
      const timing = t - t0, distance = timing * SPEED + 4.8;
      const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
      if (es >= 0) {
        const radius = (distance < INNER ? INNER : distance) * SCALE, sc = distance < INNER ? es : 1;
        const [x, y] = toScreenPx(sl.th0, radius);
        addCircle(nt, "head", x, y, Math.max(STAR_W, STAR_H) * sc * 0.5, -0.35);
      }
    }
    if (t <= moveEnd + 0.15) {
      const fs = t0 - 3.926913 / SPEED, fe = t0 - 0.05;
      if (t >= fs) {
        const passed = t < moveStart ? 0 : clamp((t - moveStart) / sl.move) * sl.total;
        for (const ar of sl.arrows) {
          if (ar.dpos < passed) continue;
          addCircle(nt, "track", ar.x, ar.y, 0.40 * SCALE, 0.08);
        }
      }
    }
    if (t >= t0 && t <= moveEnd + 0.15) {
      let p, sc;
      if (t < moveStart) { p = 0; const a = (moveStart > t0) ? (t - t0) / (moveStart - t0) : 1; sc = 0.5 + 0.5 * a; }
      else if (t <= moveEnd) { p = (t - moveStart) / sl.move; sc = 1; }
      else { p = 1; sc = 1; }
      const dist = sl.cum[sl.cum.length - 1] * clamp(p);
      const [x, y] = polyAt(sl.pts, sl.cum, dist);
      addCircle(nt, "track", x, y, Math.max(STAR_W, STAR_H) * sc * 0.48, 0.04);
    }
  }
  for (const nt of wifiNotes) {
    const t0 = nt.t, moveStart = t0 + nt.wait, moveEnd = moveStart + nt.move;
    if (t < t0) {
      const timing = t - t0, distance = timing * SPEED + 4.8;
      const es = distance * APPEAR_RATE + (1 - APPEAR_RATE * INNER);
      if (es >= 0) {
        const radius = (distance < INNER ? INNER : distance) * SCALE, sc = distance < INNER ? es : 1;
        const [x, y] = toScreenPx(angleOf(nt.s), radius);
        addCircle(nt, "head", x, y, Math.max(STAR_W, STAR_H) * sc * 0.5, -0.35);
      }
    }
    if (t <= moveEnd + 0.15) {
      const fs = t0 - 3.926913 / SPEED, fe = t0 - 0.05;
      const fd = clamp(fe - fs, 0, 0.2), fc = fs + fd;
      let fa = 0;
      if (t < fs) fa = 0;
      else if (t < fc) fa = fd > 0 ? (t - fs) / fd : 1;
      else fa = 1;
      if (fa > 0) {
        const rootU = -45 * (nt.s - 1) * Math.PI / 180;
        const cr = Math.cos(rootU), sr = Math.sin(rootU);
        for (let i = 0; i < 11; i++) {
          const [lx, ly, w, h] = WIFI_PIECES[i];
          const wx = lx * cr - ly * sr, wy = lx * sr + ly * cr;
          const sx = CX + wx * SCALE, sy = CY - wy * SCALE;
          addRect(nt, "track", sx, sy, w * SCALE, h * SCALE, -rootU, 0.12, -1);
        }
      }
    }
    if (t >= t0 && t <= moveEnd + 0.15) {
      let p, sc;
      if (t < moveStart) { p = 0; const a = (moveStart > t0) ? (t - t0) / (moveStart - t0) : 1; sc = 0.5 + 0.5 * a; }
      else if (t <= moveEnd) { p = (t - moveStart) / nt.move; sc = 1; }
      else { p = 1; sc = 1; }
      const start = A(nt.s), ends = [A(wrap(nt.e - 1)), A(nt.e), A(wrap(nt.e + 1))];
      for (let i = 0; i < 3; i++) {
        const sxBuf = start[0] + (ends[i][0] - start[0]) * p;
        const syBuf = start[1] + (ends[i][1] - start[1]) * p;
        const [x, y] = toScreen([sxBuf, syBuf]);
        addCircle(nt, "track", x, y, Math.max(STAR_W, STAR_H) * sc * 0.48, 0.04);
      }
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => a.score - b.score);
  return cands[0];
}
function setHandState(hit, side) {
  const nt = hit.nt;
  if (!nt) return;
  const group = Array.isArray(nt._headGroup) ? nt._headGroup : [nt];
  const nextState = (current, target) => target === 3
    ? (current === 3 ? 0 : 3)
    : (current === target ? 0 : target);
  if (hit.part === "track") {
    const headState = nt.hand || 0;
    const trackState = nt.trackHand || 0;
    if (headState === 0 && trackState === 0) {
      // Both the slide head and this track are unmarked: marking either marks both.
      for (const n of group) n.hand = side;
      nt.trackHand = side;
    } else {
      nt.trackHand = nextState(trackState, side);
    }
  } else {
    const next = nextState(nt.hand || 0, side);
    for (const n of group) {
      n.hand = next;
      // Marking a slide head always makes its slide track(s) use the same mark.
      if (n.kind === "slide") n.trackHand = next;
    }
  }
  buildHandTimelines();
  markReviewedDirty();
}

// ---------- UI / loading ----------
let chartData = null;
function populateDifficulties() {
  const sel = $("diff"); sel.innerHTML = "";
  const nums = Object.keys(chartData.charts).map(Number).sort((a, b) => a - b);
  for (const n of nums) {
    const ch = chartData.charts[n];
    const op = document.createElement("option");
    op.value = n; op.textContent = `${DIFF_NAMES[n] || ""} ${ch.lv !== "" ? ch.lv : ""}`.trim();
    sel.appendChild(op);
  }
  if (chartData.charts[5]) sel.value = "5";
  else if (nums.length) sel.value = String(nums[nums.length - 1]);
}
function loadChartFromText(text, name) {
  chartText = text.replace(/\r\n?/g, "\n");
  chartData = parseMaidata(chartText);
  firstSec = chartData.first || 0;
  populateDifficulties();
  metaEl.textContent = `${chartData.title || name || "chart"}\n${chartData.artist || ""}\n&first = ${chartData.first}`;
  applyDifficulty();
  chartTime = -INTRO_DURATION;
  setTime(chartTime);
  if (!bgImg) loadDefaultBg();
}
function applyDifficulty() {
  if (!chartData) return;
  const n = parseInt($("diff").value, 10);
  const ch = chartData.charts[n]; if (!ch) return;
  chartNotes = parseNotes(ch.body);
  comboTimes = chartNotes.map(nt => nt.t).sort((a, b) => a - b);
  buildSlideObjects(); buildEvents(); buildSfxEvents(); buildHandTimelines();
  markReviewedDirty();
  const last = chartNotes.reduce((m, nt) => Math.max(m, nt.t + (nt.kind === "hold" ? nt.dur : nt.kind === "slide" ? nt.wait + nt.move : 0)), 0);
  const audioEnd = audioReady && Number.isFinite(audio.duration) ? audio.duration - firstSec : 0;
  maxT = Math.max(last + 2, audioEnd);
  chartTime = Math.min(chartTime, maxT);
  const seek = $("seek"); seek.min = String(-INTRO_DURATION); seek.max = String(maxT); seek.value = String(chartTime);
  statusEl.textContent = `${chartNotes.length} notes · ${last.toFixed(2)}s · first ${firstSec.toFixed(3)}s`;
  updateTimeLabel(chartTime);
  draw(chartTime);
}
function loadDefaultBg() {
  const im = new Image();
  im.onload = () => { if (!bgImg) setBgImage(im); };
  im.src = new URL("../assets/default-bg.png", document.baseURI).href;
}
function updateTimeLabel(t) {
  $("time").textContent = `${t.toFixed(3)} / ${maxT.toFixed(3)}`;
  const combo = upperBound(comboTimes, t + 1e-6);
  $("combo").textContent = `COMBO ${combo}`;
  if (!playing) $("seek").value = String(t);
}
function audioDelaySec() { return audioDelayMs / 1000; }
function audioTargetTime() { return firstSec + chartTime - audioDelaySec(); }
function syncAudioStart() {
  if (!audioReady || !audio) return false;
  if (chartTime < 0) { audioActive = false; return false; }
  const target = audioTargetTime();
  if (target < 0) { audioActive = false; return false; }
  const t = Math.min(target, Number.isFinite(audio.duration) ? audio.duration : target);
  if (Math.abs(audio.currentTime - t) > 0.06) audio.currentTime = t;
  audioActive = true;
  audio.play().catch(err => { statusEl.textContent = "音频播放失败：" + err.message; });
  return true;
}
function setTime(t, seekAudio = true) {
  chartTime = clamp(t, -INTRO_DURATION, maxT);
  lastSfxTime = chartTime;
  audioActive = false;
  if (audioReady && seekAudio) {
    const target = firstSec + chartTime - audioDelaySec();
    audio.currentTime = Math.max(0, Math.min(target, Number.isFinite(audio.duration) ? audio.duration : target));
  }
  $("seek").value = String(chartTime);
  updateTimeLabel(chartTime);
  draw(chartTime);
}
function setPlaying(p) {
  playing = p;
  $("play").textContent = playing ? "暂停" : "播放";
  if (playing) {
    lastNow = performance.now();
    lastSfxTime = chartTime - 1e-4;
    audioActive = false;
    if (audioReady) syncAudioStart();
  } else {
    audioActive = false;
    if (audioReady) audio.pause();
  }
}
function tick(now) {
  if (playing) {
    if (audioReady && audio && audioActive) {
      // positive delay means the track is behind the chart: chart = audio - first + delay
      chartTime = clamp(audio.currentTime - firstSec + audioDelaySec(), 0, maxT);
      if (audio.ended) setPlaying(false);
    } else if (audioReady && audio && !audioActive) {
      chartTime += (now - lastNow) / 1000;
      if (audioTargetTime() >= 0) syncAudioStart();
      if (chartTime >= maxT) { chartTime = maxT; setPlaying(false); }
    } else {
      chartTime += (now - lastNow) / 1000;
      if (chartTime >= maxT) { chartTime = maxT; setPlaying(false); }
    }
    lastNow = now;
    if (chartTime >= lastSfxTime) {
      triggerSfx(lastSfxTime, chartTime);
      lastSfxTime = chartTime;
    } else {
      lastSfxTime = chartTime;
    }
    $("seek").value = String(chartTime);
    updateTimeLabel(chartTime);
  }
  draw(chartTime);
  requestAnimationFrame(tick);
}

async function loadAudioFile(file) {
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = URL.createObjectURL(file);
  audio = new Audio(audioUrl); audio.preload = "auto";
  audioReady = false;
  let ok = true;
  await new Promise((resolve, reject) => {
    audio.onloadedmetadata = () => resolve();
    audio.onerror = () => reject(new Error("audio decode failed"));
  }).catch(err => { ok = false; statusEl.textContent = file.name + "：" + err.message; });
  audioReady = ok;
  if (chartData) { applyDifficulty(); setTime(chartTime); }
}
function loadBgFile(file) {
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  bgUrl = URL.createObjectURL(file);
  return new Promise(resolve => {
    const im = new Image();
    im.onload = () => { setBgImage(im); resolve(); };
    im.onerror = () => resolve();
    im.src = bgUrl;
  });
}
async function readFileText(file) { return await file.text(); }
function handMark(state) { return state === 3 ? "LR" : state === 1 ? "L" : state === 2 ? "R" : ""; }
function renderReviewPart(rec) {
  if (rec.type === "slide") {
    const paths = rec.raw.split("*");
    return paths.map((rawPath, idx) => {
      const path = rawPath.trim();
      const md = path.match(/^(.*)\[([^\]]+)\]([a-z@$!?]*)([LR]{1,2})?$/);
      if (!md) return rawPath;
      let head = md[1], dur = md[2], flags = md[3] || "";
      if (idx === 0) {
        const hm = head.match(/^([1-8])([bhmx$@!?]*)([LR]{1,2})?(.*)$/);
        if (hm) head = hm[1] + hm[2] + handMark(rec.notes[0] ? rec.notes[0].hand : 0) + hm[4];
      }
      const nt = rec.notes[idx];
      const rendered = `${head}[${dur}]${flags}${handMark(nt ? nt.trackHand : 0)}`;
      if (rendered === path) return rawPath;
      const start = rawPath.indexOf(path);
      return rawPath.slice(0, start) + rendered + rawPath.slice(start + path.length);
    }).join("*");
  }
  const nt = rec.notes[0]; const mark = handMark(nt ? nt.hand : 0);
  if (rec.type === "touch") {
    const m = rec.raw.match(/^([A-E])([1-8]?)([a-z]*)([LR]{1,2})?(\[[^\]]*\])?$/);
    if (!m) return rec.raw;
    return m[1] + m[2] + m[3] + mark + (m[5] || "");
  }
  const m = rec.raw.match(/^([1-8])([bhmx$@!?]*)([LR]{1,2})?(\[[^\]]*\])?$/);
  if (!m) return rec.raw;
  return m[1] + m[2] + mark + (m[4] || "");
}
function buildReviewedBody() {
  const n = parseInt($("diff").value, 10);
  const ch = chartData && chartData.charts ? chartData.charts[n] : null;
  if (!ch) return "";
  const body = ch.body;
  let out = "", pos = 0;
  const parts = reviewParts.slice().sort((a, b) => a.start - b.start);
  for (const rec of parts) {
    if (rec.start < pos) continue;
    out += body.slice(pos, rec.start) + renderReviewPart(rec);
    pos = rec.end;
  }
  out += body.slice(pos);
  return out;
}
function buildReviewedText() {
  const n = parseInt($("diff").value, 10);
  const ch = chartData && chartData.charts ? chartData.charts[n] : null;
  if (!ch || !chartText) return chartText || "";
  const newBody = buildReviewedBody();
  const header = `&inote_${n}=`;
  const headerPos = chartText.indexOf(header);
  if (headerPos >= 0) {
    const bodyStart = headerPos + header.length;
    if (chartText.slice(bodyStart, bodyStart + ch.body.length) === ch.body) {
      return chartText.slice(0, bodyStart) + newBody + chartText.slice(bodyStart + ch.body.length);
    }
  }
  const p = chartText.indexOf(ch.body);
  if (p >= 0) return chartText.slice(0, p) + newBody + chartText.slice(p + ch.body.length);
  return chartText;
}
function showError(title, message) {
  $("errorTitle").textContent = title;
  $("errorMessage").textContent = message;
  const dlg = $("errorDialog");
  if (dlg.open) dlg.close();
  if (typeof dlg.showModal === "function") dlg.showModal();
  else alert(title + "\n\n" + message);
}
let toastTimer = null;
function showToast(text) {
  const toast = $("toast");
  $("toastText").textContent = text;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}
function markReviewedDirty() {
  const btn = $("exportReviewed");
  if (btn) btn.disabled = false;
}
async function exportReviewed() {
  if (!chartData || !chartText) { showError("无法保存", "尚未加载谱面。"); return; }
  if (!projectDir) { showError("无法保存", "请先通过“打开谱面项目文件夹”选择谱面目录。"); return; }
  try {
    let permission = "granted";
    if (projectDir.queryPermission) permission = await projectDir.queryPermission({ mode: "readwrite" });
    if (permission !== "granted" && projectDir.requestPermission) permission = await projectDir.requestPermission({ mode: "readwrite" });
    if (permission !== "granted") throw new Error("没有获得谱面目录的写入权限");
    const handle = await projectDir.getFileHandle("maidata(reviewed).txt", { create: true });
    const writable = await handle.createWritable();
    await writable.write(buildReviewedText());
    await writable.close();
    $("exportReviewed").disabled = true;
    showToast("保存成功");
  } catch (e) {
    showError("保存评阅版失败", e.message || String(e));
  }
}
function applyNoteSpeed(v) {
  const n = clamp(Number(v) || 12, 1, 12);
  setNoteSpeed(n);
  $("speed").value = String(n);
  $("speedNum").value = String(n);
  $("speedVal").textContent = n.toFixed(2);
  draw();
  scheduleConfigSave();
}
function applyAudioDelay(v) {
  const n = clamp(Number(v) || 0, -1000, 1000);
  audioDelayMs = n;
  $("audioDelay").value = String(n);
  $("audioDelayNum").value = String(n);
  $("audioDelayVal").textContent = String(n);
  if (audioReady && audio) {
    const wasPlaying = playing;
    if (wasPlaying) setPlaying(false);
    if (wasPlaying) setPlaying(true); else setTime(chartTime);
  }
  scheduleConfigSave();
}
function applyStarStartOffset(ms) {
  const n = clamp(Number(ms) || 0, -300, 300);
  starStartOffsetMs = n;
  $("starOffset").value = String(n);
  $("starOffsetNum").value = String(n);
  $("starOffsetVal").textContent = String(n);
  draw(chartTime);
  scheduleConfigSave();
}
function applySlideArrowStep(v) {
  const n = clamp(Number(v) || 0.5, 0.2, 1);
  slideArrowStep = n;
  $("slideArrowStep").value = String(n);
  $("slideArrowStepNum").value = String(n);
  $("slideArrowStepVal").textContent = n.toFixed(2);
  buildSlideObjects();
  buildHandTimelines();
  draw(chartTime);
  scheduleConfigSave();
}
function setHandBounceValue(key, value, rebuild = true) {
  const meta = HAND_BOUNCE_FIELDS[key];
  if (!meta) return;
  const num = Number(value);
  const n = clamp(Number.isFinite(num) ? num : HAND_BOUNCE_DEFAULTS[key], meta.min, meta.max);
  handBounce[key] = n;
  const el = $(meta.id);
  if (el) el.value = String(n);
  if (rebuild) {
    buildHandTimelines();
    draw(chartTime);
    scheduleConfigSave();
  }
}
function applyHandLead(ms) {
  const n = clamp(Number(ms) || 0, 0, 2000);
  handMoveLead = n / 1000;
  $("handLeadNum").value = String(n);
  buildHandTimelines();
  draw(chartTime);
  scheduleConfigSave();
}
function applyTrailLength(ms) {
  const n = clamp(Number(ms) || 500, 50, 2000);
  handTrailLength = n / 1000;
  $("trailLengthNum").value = String(n);
  draw(chartTime);
  scheduleConfigSave();
}
function applyTrailWidth(pct) {
  const n = clamp(Number(pct) || 50, 1, 200);
  handTrailWidth = n / 100;
  $("trailWidthNum").value = String(n);
  draw(chartTime);
  scheduleConfigSave();
}
function applyHandDisplay(mode) {
  handDisplay = mode === "mini" ? "mini" : "main";
  $("handDisplay").value = handDisplay;
  draw(chartTime);
  scheduleConfigSave();
}
function applyWheelForward(dir) {
  wheelForward = dir === "up" ? "up" : "down";
  $("wheelForward").value = wheelForward;
  scheduleConfigSave();
}
function applyTrailStyle(style) {
  const allowed = ["blade", "line", "neon", "echo", "pulse"];
  handTrailStyle = allowed.includes(style) ? style : "blade";
  $("trailStyle").value = handTrailStyle;
  draw(chartTime);
  scheduleConfigSave();
}
function applyHandColor(hand, color) {
  if (!/^#[0-9a-fA-F]{6}$/.test(String(color))) return;
  HAND_COLORS[hand] = color;
  const el = hand === 1 ? $("leftColor") : $("rightColor");
  if (el) el.value = color;
  drawHandIconPreview(1); drawHandIconPreview(2);
  draw(chartTime);
  scheduleConfigSave();
}
function applyShowSequenceMarks(v) {
  showSequenceMarks = !!v;
  $("showSequenceMarks").checked = showSequenceMarks;
  if (!showSequenceMarks) setSectionOpen("seqMarksDetails", "seqMarksToggle", false);
  draw(chartTime);
  scheduleConfigSave();
}
function applySequenceMarkStyle(style) {
  sequenceMarkStyle = style === "edge" ? "edge" : "solid";
  $("sequenceMarkStyle").value = sequenceMarkStyle;
  draw(chartTime);
  scheduleConfigSave();
}
function applyShowHandMovement(v) {
  showHandMovement = !!v;
  $("showHandMovement").checked = showHandMovement;
  if (!showHandMovement) setSectionOpen("handTrailDetails", "handMoveToggle", false);
  draw(chartTime);
  scheduleConfigSave();
}
function applyShowJudgementAreas(v) {
  showJudgementAreas = !!v;
  $("showJudgementAreas").checked = showJudgementAreas;
  draw(chartTime);
  scheduleConfigSave();
}
function applyHandIconSize(pct) {
  const n = clamp(Number(pct) || 88, 20, 300);
  handIconSizePct = n;
  $("handIconSizeNum").value = String(n);
  draw(chartTime);
  scheduleConfigSave();
}
function drawHandIconPreview(hand) {
  const canvas = hand === 1 ? $("leftHandIconPreview") : $("rightHandIconPreview");
  if (!canvas) return;
  const g = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  const icon = handIcons[hand];
  const color = HAND_COLORS[hand];
  if (icon.img) {
    const img = handIconTint ? tintImage(icon.img, color) : icon.img;
    const side = Math.min(w, h) - 8;
    g.drawImage(img, (w - side) / 2, (h - side) / 2, side, side);
  } else {
    g.save();
    g.globalAlpha = 0.55;
    g.fillStyle = color;
    g.beginPath(); g.arc(w / 2, h / 2, 13, 0, Math.PI * 2); g.fill();
    g.restore();
  }
}
function applyHandIconTint(v) {
  handIconTint = !!v;
  $("handIconTint").checked = handIconTint;
  drawHandIconPreview(1); drawHandIconPreview(2);
  draw(chartTime);
  scheduleConfigSave();
}
function disposeHandIcon(hand) {
  const icon = handIcons[hand];
  if (!icon) return;
  if (icon.url) { URL.revokeObjectURL(icon.url); icon.url = null; }
  icon.img = null;
  icon.file = null;
}
function clearHandIcon(hand, save = true) {
  disposeHandIcon(hand);
  const icon = handIcons[hand];
  icon.img = hand === 1 ? (IMG.glove_left || null) : (IMG.glove_right || null);
  icon.fileName = "";
  const input = hand === 1 ? $("leftHandIconFile") : $("rightHandIconFile");
  if (input) input.value = "";
  drawHandIconPreview(hand);
  draw(chartTime);
  if (save) scheduleConfigSave();
}
async function loadHandIconFromFile(hand, file, storedName = "") {
  disposeHandIcon(hand);
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = url;
  });
  const icon = handIcons[hand];
  icon.img = img;
  icon.url = url;
  icon.file = file;
  icon.fileName = storedName;
  drawHandIconPreview(hand);
  draw(chartTime);
}
async function uploadHandIcon(hand, file) {
  let storedName = "";
  if (projectDir) {
    const m = file.name.match(/\.[a-z0-9]+$/i);
    const ext = m ? m[0].toLowerCase() : ".png";
    storedName = (hand === 1 ? "hand_icon_left" : "hand_icon_right") + ext;
    try {
      const handle = await projectDir.getFileHandle(storedName, { create: true });
      const writable = await handle.createWritable();
      await writable.write(file);
      await writable.close();
    } catch (e) {
      storedName = "";
      showError("手图标保存失败", e.message || String(e));
    }
  }
  try {
    await loadHandIconFromFile(hand, file, storedName);
  } catch (e) {
    clearHandIcon(hand, false);
    showError("手图标读取失败", e.message || String(e));
    return;
  }
  scheduleConfigSave();
}
function collectConfig() {
  const cfg = { ...loadedConfig };
  cfg.noteSpeed = Number(SPEED.toFixed(2));
  cfg.audioDelayMs = audioDelayMs;
  cfg.starStartOffsetMs = starStartOffsetMs;
  cfg.slideArrowStep = slideArrowStep;
  cfg.showMarks = handMode;
  cfg.showSequenceMarks = showSequenceMarks;
  cfg.sequenceMarkStyle = sequenceMarkStyle;
  cfg.leftColor = HAND_COLORS[1];
  cfg.rightColor = HAND_COLORS[2];
  cfg.showHandMovement = showHandMovement;
  cfg.showJudgementAreas = showJudgementAreas;
  for (const [key, meta] of Object.entries(HAND_BOUNCE_FIELDS)) cfg[meta.id] = handBounce[key];
  cfg.trailLengthMs = Math.round(handTrailLength * 1000);
  cfg.trailWidthPct = Math.round(handTrailWidth * 100);
  cfg.trailStyle = handTrailStyle;
  cfg.handDisplay = handDisplay;
  cfg.handMoveLeadMs = Math.round(handMoveLead * 1000);
  cfg.wheelForward = wheelForward;
  cfg.handIconSizePct = handIconSizePct;
  cfg.handIconTint = handIconTint;
  for (const k of Object.values(SECTION_KEYS)) cfg[k] = !!sectionOpen[k];
  if (handIcons[1].fileName) cfg.leftHandIconFile = handIcons[1].fileName;
  else delete cfg.leftHandIconFile;
  if (handIcons[2].fileName) cfg.rightHandIconFile = handIcons[2].fileName;
  else delete cfg.rightHandIconFile;
  delete cfg.handIconFile;
  return cfg;
}
async function saveConfig() {
  if (!projectDir || applyingConfig || projectLoading) return;
  try {
    const cfg = collectConfig();
    const handle = await projectDir.getFileHandle("config.json", { create: true });
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(cfg, null, 2) + "\n");
    await writable.close();
    loadedConfig = cfg;
  } catch (e) {
    // 目录权限不可用时不影响当前预览
  }
}
function scheduleConfigSave() {
  if (!projectDir || applyingConfig || projectLoading) return;
  clearTimeout(configSaveTimer);
  configSaveTimer = setTimeout(saveConfig, 300);
}
function setSectionOpen(bodyId, toggleId, open, persist = true) {
  const body = $(bodyId), btn = $(toggleId);
  if (!body || !btn) return;
  body.classList.toggle("collapsed", !open);
  btn.textContent = open ? "▾" : "▸";
  const key = SECTION_KEYS[bodyId];
  if (key) {
    sectionOpen[key] = !!open;
    if (persist && !applyingConfig && !projectLoading) scheduleConfigSave();
  }
}
function configNumber(cfg, keys) {
  for (const k of keys) {
    if (cfg[k] === undefined || cfg[k] === null || cfg[k] === "") continue;
    const n = Number(cfg[k]);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}
function applyConfig(cfg) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) throw new Error("配置必须是 JSON 对象");
  applyingConfig = true;
  try {
  const speed = configNumber(cfg, ["noteSpeed", "speed", "note_speed"]);
  if (speed !== undefined) applyNoteSpeed(speed);
  const delay = configNumber(cfg, ["audioDelayMs", "audioDelay", "audio_delay_ms"]);
  if (delay !== undefined) applyAudioDelay(delay);
  const lead = configNumber(cfg, ["handMoveLeadMs", "handLeadMs"]);
  if (lead !== undefined) applyHandLead(lead);
  const starOffset = configNumber(cfg, ["starStartOffsetMs"]);
  if (starOffset !== undefined) applyStarStartOffset(starOffset);
  const arrowStep = configNumber(cfg, ["slideArrowStep"]);
  if (arrowStep !== undefined) applySlideArrowStep(arrowStep);
  const showMarks = typeof cfg.showMarks === "boolean" ? cfg.showMarks : (typeof cfg.handMode === "boolean" ? cfg.handMode : undefined);
  if (showMarks !== undefined) {
    $("handMode").checked = showMarks;
    handMode = showMarks;
    $("stage").style.cursor = handMode ? "pointer" : "default";
    if (!handMode) setSectionOpen("markBody", "markToggle", false);
    draw();
  }
  const showSeq = typeof cfg.showSequenceMarks === "boolean" ? cfg.showSequenceMarks : (typeof cfg.showSeqMarks === "boolean" ? cfg.showSeqMarks : undefined);
  if (showSeq !== undefined) applyShowSequenceMarks(showSeq);
  if (typeof cfg.sequenceMarkStyle === "string") applySequenceMarkStyle(cfg.sequenceMarkStyle);
  const showMovement = typeof cfg.showHandMovement === "boolean" ? cfg.showHandMovement
    : (typeof cfg.showTrails === "boolean" ? cfg.showTrails
    : (typeof cfg.showHandTrail === "boolean" ? cfg.showHandTrail : undefined));
  if (showMovement !== undefined) applyShowHandMovement(showMovement);
  if (typeof cfg.showJudgementAreas === "boolean") applyShowJudgementAreas(cfg.showJudgementAreas);
  if (typeof cfg.leftColor === "string") applyHandColor(1, cfg.leftColor);
  if (typeof cfg.rightColor === "string") applyHandColor(2, cfg.rightColor);
  if (cfg.handDisplay === "main" || cfg.handDisplay === "mini") applyHandDisplay(cfg.handDisplay);
  if (cfg.wheelForward === "up" || cfg.wheelForward === "down") applyWheelForward(cfg.wheelForward);
  const trailLength = configNumber(cfg, ["trailLengthMs", "trailLength"]);
  if (trailLength !== undefined) applyTrailLength(trailLength);
  const trailWidth = configNumber(cfg, ["trailWidthPct", "trailWidth"]);
  if (trailWidth !== undefined) applyTrailWidth(trailWidth);
  if (typeof cfg.trailStyle === "string") applyTrailStyle(cfg.trailStyle);
  const iconSize = configNumber(cfg, ["handIconSizePct", "handIconSize"]);
  if (iconSize !== undefined) applyHandIconSize(iconSize);
  if (typeof cfg.handIconTint === "boolean") applyHandIconTint(cfg.handIconTint);
  let bounceChanged = false;
  for (const [key, meta] of Object.entries(HAND_BOUNCE_FIELDS)) {
    const value = configNumber(cfg, [meta.id]);
    if (value !== undefined) {
      setHandBounceValue(key, value, false);
      bounceChanged = true;
    }
  }
  if (bounceChanged) {
    buildHandTimelines();
    draw(chartTime);
  }
  for (const k of Object.values(SECTION_KEYS)) {
    if (typeof cfg[k] === "boolean") sectionOpen[k] = cfg[k];
  }
  setSectionOpen("settingsBody", "settingsToggle", sectionOpen.settingsOpen, false);
  setSectionOpen("markBody", "markToggle", handMode && sectionOpen.markOpen, false);
  setSectionOpen("seqMarksDetails", "seqMarksToggle", showSequenceMarks && sectionOpen.seqMarksOpen, false);
  setSectionOpen("handTrailDetails", "handMoveToggle", showHandMovement && sectionOpen.handTrailOpen, false);
  } finally {
    applyingConfig = false;
  }
}
async function loadConfigFile(file) {
  try {
    const cfg = JSON.parse(await file.text());
    loadedConfig = cfg;
    applyConfig(cfg);
    statusEl.textContent = "配置已加载：" + file.name;
  } catch (e) {
    statusEl.textContent = "配置读取失败：" + e.message;
  }
}

async function loadProjectDirectory(dir) {
  const files = new Map();
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === "file") files.set(name, handle);
  }
  const names = [...files.keys()];
  const near = (expected) => names.filter(n => n.toLowerCase() === expected.toLowerCase() && n !== expected);
  const errors = [];
  const wrongNote = (list) => list.length ? `（发现名称不符：${[...new Set(list)].join("、")}）` : "";
  if (!files.has("maidata.txt") && !files.has("maidata(reviewed).txt")) {
    errors.push("缺少 maidata.txt 或 maidata(reviewed).txt" + wrongNote([...near("maidata.txt"), ...near("maidata(reviewed).txt")]));
  }
  if (!files.has("track.mp3")) errors.push("缺少 track.mp3" + wrongNote(near("track.mp3")));
  if (!files.has("bg.png") && !files.has("bg.jpg")) {
    errors.push("缺少 bg.png 或 bg.jpg" + wrongNote([...near("bg.png"), ...near("bg.jpg")]));
  }
  if (errors.length) {
    showError("谱面项目文件不完整", errors.join("\n\n") + "\n\n文件名必须严格匹配（区分大小写和扩展名）。");
    return false;
  }
  setPlaying(false);
  projectDir = dir;
  projectLoading = true;
  try {
    loadedConfig = {};
    clearHandIcon(1, false);
    clearHandIcon(2, false);
    sectionOpen.settingsOpen = true;
    sectionOpen.markOpen = true;
    sectionOpen.seqMarksOpen = false;
    sectionOpen.handTrailOpen = false;
    setSectionOpen("settingsBody", "settingsToggle", true, false);
    setSectionOpen("markBody", "markToggle", true, false);
    setSectionOpen("seqMarksDetails", "seqMarksToggle", false, false);
    setSectionOpen("handTrailDetails", "handMoveToggle", false, false);
    const bgName = files.has("bg.png") ? "bg.png" : "bg.jpg";
    await loadBgFile(await files.get(bgName).getFile());
    const chartName = files.has("maidata(reviewed).txt") ? "maidata(reviewed).txt" : "maidata.txt";
    loadChartFromText(await (await files.get(chartName).getFile()).text(), chartName);
    await loadAudioFile(await files.get("track.mp3").getFile());
    if (files.has("config.json")) await loadConfigFile(await files.get("config.json").getFile());
    const legacyIcon = loadedConfig.handIconFile;
    const iconFiles = [
      [1, loadedConfig.leftHandIconFile || legacyIcon || ""],
      [2, loadedConfig.rightHandIconFile || legacyIcon || ""]
    ];
    for (const [hand, name] of iconFiles) {
      if (!name || !files.has(name)) continue;
      try {
        await loadHandIconFromFile(hand, await files.get(name).getFile(), name);
      } catch (e) { clearHandIcon(hand, false); }
    }
    chartTime = -INTRO_DURATION;
    setTime(chartTime);
    lastDirHandle = dir;
    rememberProjectDir(dir);
    return true;
  } finally {
    projectLoading = false;
  }
}
const SETTINGS_DB = "simai-preview-settings";
function openSettingsDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SETTINGS_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("kv")) req.result.createObjectStore("kv");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function loadLastProjectDir() {
  try {
    const db = await openSettingsDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("kv", "readonly");
      const rq = tx.objectStore("kv").get("lastDir");
      rq.onsuccess = () => resolve(rq.result || null);
      rq.onerror = () => reject(rq.error);
    });
  } catch (e) { return null; }
}
async function rememberProjectDir(handle) {
  try {
    const db = await openSettingsDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(handle, "lastDir");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) { /* 目录不可持久化时忽略 */ }
}
async function openProjectFolder() {
  if (typeof window.showDirectoryPicker !== "function") {
    showError("浏览器不支持", "当前浏览器不支持直接读写文件夹。请使用 Chrome 或 Edge 打开本页面。");
    return;
  }
  const baseOptions = { mode: "readwrite" };
  let dir;
  try {
    const options = lastDirHandle ? { ...baseOptions, startIn: lastDirHandle } : baseOptions;
    dir = await window.showDirectoryPicker(options);
  } catch (e) {
    if (e && e.name === "AbortError") return;
    if (lastDirHandle) {
      try {
        dir = await window.showDirectoryPicker(baseOptions);
      } catch (e2) {
        if (e2 && e2.name === "AbortError") return;
        showError("打开文件夹失败", (e2 && e2.message) || String(e2));
        return;
      }
    } else {
      showError("打开文件夹失败", (e && e.message) || String(e));
      return;
    }
  }
  await loadProjectDirectory(dir);
}

window.__simaiPreview = {
  getNotes: () => chartNotes,
  getSlides: () => slides,
  getWifiNotes: () => wifiNotes,
  getSfxEvents: () => sfxEvents,
  getChartData: () => chartData,
  setTime,
  loadChartFromText,
  applyDifficulty,
  buildSlide,
  buildPoly,
  buildReviewedText,
  handPosAt,
  getHandTimelines: () => handTimelines,
  getHandTargets: () => handTargetsDebug
};

async function init() {
  statusEl.textContent = "加载皮肤素材…";
  $("play").disabled = true;
  try { await loadAssets(); } catch (e) { statusEl.textContent = "素材加载失败：" + e.message; console.error(e); return; }
  preloadSfx();
  handIcons[1].img = IMG.glove_left || null;
  handIcons[2].img = IMG.glove_right || null;
  buildBase(); draw(0);
  drawHandIconPreview(1); drawHandIconPreview(2);
  $("stage").style.cursor = handMode ? "pointer" : "default";
  $("play").disabled = false;
  statusEl.textContent = "就绪：打开谱面项目文件夹";
  loadLastProjectDir().then(h => { if (h) lastDirHandle = h; }).catch(() => {});
  $("play").addEventListener("click", () => setPlaying(!playing));
  $("seek").addEventListener("input", e => { if (playing) setPlaying(false); setTime(parseFloat(e.target.value)); });
  $("diff").addEventListener("change", () => { setPlaying(false); chartTime = -INTRO_DURATION; applyDifficulty(); setTime(chartTime); });
  $("handMode").addEventListener("change", e => {
    handMode = e.target.checked;
    $("stage").style.cursor = handMode ? "pointer" : "default";
    if (!handMode) setSectionOpen("markBody", "markToggle", false);
    draw(chartTime);
    scheduleConfigSave();
  });
  $("settingsToggle").addEventListener("click", () => {
    const open = $("settingsBody").classList.contains("collapsed");
    setSectionOpen("settingsBody", "settingsToggle", open);
  });
  $("markToggle").addEventListener("click", () => {
    if (!handMode) { setSectionOpen("markBody", "markToggle", false); return; }
    const open = $("markBody").classList.contains("collapsed");
    setSectionOpen("markBody", "markToggle", open);
  });
  const markHandAt = (e, side) => {
    if (!handMode || chartTime < 0) return;
    const canvas = $("stage"), r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * W / r.width;
    const y = (e.clientY - r.top) * H / r.height;
    const hit = hitTestHand(x, y, chartTime);
    if (!hit) return;
    setHandState(hit, side);
    draw(chartTime);
  };
  $("stage").addEventListener("click", e => markHandAt(e, 1));
  $("stage").addEventListener("contextmenu", e => {
    if (!handMode) return;
    e.preventDefault();
    markHandAt(e, 2);
  });
  $("stage").addEventListener("mousedown", e => {
    if (e.button !== 1) return;
    if (!handMode) return;
    e.preventDefault();
    markHandAt(e, 3);
  });
  $("stage").addEventListener("wheel", e => {
    if (!e.deltaY) return;
    e.preventDefault();
    if (playing) setPlaying(false);
    // 滚轮方向可在“设置”中选择；每格约 0.1 秒
    const forward = wheelForward === "up" ? e.deltaY < 0 : e.deltaY > 0;
    setTime(chartTime + (forward ? 1 : -1) * 0.1);
  }, { passive: false });
  $("speed").addEventListener("input", e => applyNoteSpeed(e.target.value));
  $("speedNum").addEventListener("change", e => applyNoteSpeed(e.target.value));
  $("audioDelay").addEventListener("input", e => applyAudioDelay(e.target.value));
  $("audioDelayNum").addEventListener("change", e => applyAudioDelay(e.target.value));
  $("starOffset").addEventListener("input", e => applyStarStartOffset(e.target.value));
  $("starOffsetNum").addEventListener("change", e => applyStarStartOffset(e.target.value));
  $("slideArrowStep").addEventListener("input", e => applySlideArrowStep(e.target.value));
  $("slideArrowStepNum").addEventListener("change", e => applySlideArrowStep(e.target.value));
  $("handLeadNum").addEventListener("change", e => applyHandLead(e.target.value));
  $("leftColor").addEventListener("input", e => applyHandColor(1, e.target.value));
  $("rightColor").addEventListener("input", e => applyHandColor(2, e.target.value));
  $("seqMarksToggle").addEventListener("click", () => {
    if (!showSequenceMarks) { setSectionOpen("seqMarksDetails", "seqMarksToggle", false); return; }
    const open = $("seqMarksDetails").classList.contains("collapsed");
    setSectionOpen("seqMarksDetails", "seqMarksToggle", open);
  });
  $("handMoveToggle").addEventListener("click", () => {
    if (!showHandMovement) { setSectionOpen("handTrailDetails", "handMoveToggle", false); return; }
    const open = $("handTrailDetails").classList.contains("collapsed");
    setSectionOpen("handTrailDetails", "handMoveToggle", open);
  });
  $("sequenceMarkStyle").addEventListener("change", e => applySequenceMarkStyle(e.target.value));
  $("showSequenceMarks").addEventListener("change", e => applyShowSequenceMarks(e.target.checked));
  $("showHandMovement").addEventListener("change", e => applyShowHandMovement(e.target.checked));
  $("showJudgementAreas").addEventListener("change", e => applyShowJudgementAreas(e.target.checked));
  for (const [key, meta] of Object.entries(HAND_BOUNCE_FIELDS)) {
    $(meta.id).addEventListener("change", e => setHandBounceValue(key, e.target.value));
  }
  $("trailLengthNum").addEventListener("change", e => applyTrailLength(e.target.value));
  $("trailWidthNum").addEventListener("change", e => applyTrailWidth(e.target.value));
  $("trailStyle").addEventListener("change", e => applyTrailStyle(e.target.value));
  $("handDisplay").addEventListener("change", e => applyHandDisplay(e.target.value));
  $("handIconSizeNum").addEventListener("change", e => applyHandIconSize(e.target.value));
  $("handIconTint").addEventListener("change", e => applyHandIconTint(e.target.checked));
  $("leftHandIconFile").addEventListener("change", async e => {
    const f = e.target.files[0];
    if (f) await uploadHandIcon(1, f);
  });
  $("rightHandIconFile").addEventListener("change", async e => {
    const f = e.target.files[0];
    if (f) await uploadHandIcon(2, f);
  });
  $("leftHandIconClear").addEventListener("click", () => clearHandIcon(1));
  $("rightHandIconClear").addEventListener("click", () => clearHandIcon(2));
  $("wheelForward").addEventListener("change", e => applyWheelForward(e.target.value));
  $("openFolder").addEventListener("click", openProjectFolder);
  $("exportReviewed").addEventListener("click", exportReviewed);
  $("errorClose").addEventListener("click", () => $("errorDialog").close());
  window.addEventListener("keydown", e => {
    if (e.code === "Space") { e.preventDefault(); setPlaying(!playing); }
    else if (e.code === "ArrowLeft") { e.preventDefault(); if (playing) setPlaying(false); setTime(chartTime - 1); }
    else if (e.code === "ArrowRight") { e.preventDefault(); if (playing) setPlaying(false); setTime(chartTime + 1); }
  });
  requestAnimationFrame(tick);
}
init();
})();
