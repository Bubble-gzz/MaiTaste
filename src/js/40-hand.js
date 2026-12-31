"use strict";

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
