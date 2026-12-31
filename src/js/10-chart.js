"use strict";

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
  let title = "", artist = "", first = 0, curN = null, buf = [], segmentData = null;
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
      else if (k === "segments") {
        try { const arr = JSON.parse(v); if (Array.isArray(arr)) segmentData = arr; } catch (e) { /* 忽略非法分段数据 */ }
      }
      else if (k.startsWith("lv_")) levels[parseInt(k.slice(3), 10)] = v;
      else if (k.startsWith("des_")) designers[parseInt(k.slice(4), 10)] = v;
    }
  }
  flush();
  return { title, artist, first, charts, segments: segmentData };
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

