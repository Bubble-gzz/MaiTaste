"use strict";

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
function isSelectedNote(nt) {
  return !!(nt && nt._reviewRec && selectedParts.has(nt._reviewRec));
}
function drawSelectionOverlay(img, x, y, w, h, rot, alpha) {
  if (!img) return;
  drawImageRot(tintImage(img, "#ffffff"), x, y, w, h, rot || 0, alpha * 0.5);
}
function drawSelectionHoldSlice(img, x, y, w, h, rot, alpha) {
  if (!img) return;
  drawHoldSlice(tintImage(img, "#ffffff"), x, y, w, h, rot, alpha * 0.5);
}
function drawStarSlide(sl, x, y, sc, alpha, rot) {
  const sw = STAR_W * sc, sh = STAR_H * sc;
  const r = rot || 0;
  drawImageRot(sl.starImg, x, y, sw, sh, r, alpha);
  if (sl.starExImg) drawImageRot(sl.starExImg, x, y, sw, sh, r, alpha);
  drawHandOverlay(sl.starImg, x, y, sw, sh, r, alpha, sl.note.trackHand);
  if (sl.starExImg) drawHandOverlay(sl.starExImg, x, y, sw, sh, r, alpha, sl.note.trackHand);
  if (isSelectedNote(sl.note)) {
    drawSelectionOverlay(sl.starImg, x, y, sw, sh, r, alpha);
    if (sl.starExImg) drawSelectionOverlay(sl.starExImg, x, y, sw, sh, r, alpha);
  }
}
function drawSlideHead(sl, x, y, sc, alpha, rot) {
  const sw = STAR_W * sc, sh = STAR_H * sc;
  drawImageRot(chooseStar(sl.note), x, y, sw, sh, rot || 0, alpha);
  if (sl.note.ex) drawImageRot(chooseStarEx(sl.note), x, y, sw, sh, rot || 0, alpha);
  drawHandOverlay(chooseStar(sl.note), x, y, sw, sh, rot || 0, alpha, sl.note.hand);
  if (sl.note.ex) drawHandOverlay(chooseStarEx(sl.note), x, y, sw, sh, rot || 0, alpha, sl.note.hand);
  if (isSelectedNote(sl.note)) {
    drawSelectionOverlay(chooseStar(sl.note), x, y, sw, sh, rot || 0, alpha);
    if (sl.note.ex) drawSelectionOverlay(chooseStarEx(sl.note), x, y, sw, sh, rot || 0, alpha);
  }
}
function polyTangentAngle(pts, cum, d) {
  const total = cum[cum.length - 1];
  const a = polyAt(pts, cum, Math.max(0, d - 0.75));
  const b = polyAt(pts, cum, Math.min(total, d + 0.75));
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// ---------- main-stage combo-like popups ----------
function triggerStagePopup(text) {
  stagePopups.push({ text: String(text), born: performance.now() });
}
function applyStagePopupNumber(key, value) {
  const meta = STAGE_POPUP_NUMBER_FIELDS[key];
  if (!meta) return;
  const n = clamp(Number(value), meta.min, meta.max);
  if (!Number.isFinite(n)) return;
  stagePopupCfg[key] = n;
  const input = $(meta.id);
  if (input) input.value = String(n);
  scheduleConfigSave();
}
function applyStagePopupColor(key, value) {
  if (!/^#[0-9a-fA-F]{6}$/.test(String(value))) return;
  stagePopupCfg[key] = String(value);
  const input = $(STAGE_POPUP_COLOR_FIELDS[key]);
  if (input) input.value = String(value);
  scheduleConfigSave();
}
function drawStagePopups() {
  if (!stagePopups.length) return;
  const now = performance.now();
  const dt = Math.min(0.1, Math.max(0, (now - stagePopupLastFrame) / 1000));
  stagePopupLastFrame = now;
  const cfg = stagePopupCfg;
  const DUR = Math.max(100, cfg.durationMs);
  const x = CX + cfg.offsetX;
  const baseY = CY + cfg.offsetY;
  const spacing = cfg.spacingPx;
  const k = 1 - Math.exp(-dt * 16);
  let order = 0;
  for (let i = stagePopups.length - 1; i >= 0; i--) {
    const p = stagePopups[i];
    const age = now - p.born;
    if (age >= DUR) { stagePopups.splice(i, 1); continue; }
    const targetY = baseY - order * spacing;
    if (p.y === undefined) p.y = targetY;
    p.y += (targetY - p.y) * k;
    if (Math.abs(targetY - p.y) < 0.05) p.y = targetY;
    order++;
    const t = age / DUR;
    let scale = 1;
    if (t < 0.3) {
      const q = t / 0.3, c1 = 2.4, c3 = c1 + 1;
      scale = 0.45 + 0.55 * (1 + c3 * Math.pow(q - 1, 3) + c1 * Math.pow(q - 1, 2));
    }
    const alpha = (t < 0.08 ? t / 0.08 : Math.min(1, (1 - t) / 0.4));
    const a = Math.max(0, Math.min(1, alpha)) * cfg.opacity;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, p.y);
    const px = Math.round(cfg.fontSizePx * scale);
    ctx.font = `900 ${px}px "Bahnschrift", "Arial Black", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.shadowColor = cfg.glowColor;
    ctx.shadowBlur = 24;
    ctx.lineWidth = 10;
    ctx.strokeStyle = cfg.strokeColor;
    ctx.strokeText(p.text, 0, 0);
    ctx.shadowBlur = 0;
    const grad = ctx.createLinearGradient(0, -px * 0.55, 0, px * 0.55);
    grad.addColorStop(0, cfg.colorTop);
    grad.addColorStop(0.45, cfg.colorMid);
    grad.addColorStop(1, cfg.colorBottom);
    ctx.fillStyle = grad;
    ctx.fillText(p.text, 0, 0);
    ctx.restore();
  }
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
  drawStagePopups();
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
  if (isSelectedNote(nt)) {
    for (const im of holdImgs) drawSelectionHoldSlice(im, x, y, wpx, hpx, rotAngle, 1);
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
  if (isSelectedNote(nt)) {
    drawSelectionOverlay(tapImg, x, y, sz, sz, 0, 1);
    if (nt.ex) drawSelectionOverlay(pickTapEx(nt), x, y, TAP_EX_SIZE * sc, TAP_EX_SIZE * sc, 0, 1);
  }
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
    if (isSelectedNote(nt)) drawSelectionOverlay(fanImg, fx, fy, fanW, fanH, fr, alpha);
  }
  const ps = 0.32 * SCALE; drawImageRot(pointImg, cx, cy, ps, ps, 0, alpha);
  drawHandOverlay(pointImg, cx, cy, ps, ps, 0, alpha, nt.hand);
  if (isSelectedNote(nt)) drawSelectionOverlay(pointImg, cx, cy, ps, ps, 0, alpha);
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
        if (isSelectedNote(sl.note)) drawSelectionOverlay(sl.arrowImg, ar.x, ar.y, w, h, ar.rot, a);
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
        if (isSelectedNote(nt)) {
          ctx.save();
          ctx.globalAlpha *= 0.5;
          ctx.drawImage(tintImage(imgs[i], "#ffffff"), -w * SCALE / 2, -h * SCALE / 2, w * SCALE, h * SCALE);
          ctx.restore();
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
      if (isSelectedNote(nt)) {
        drawSelectionOverlay(chooseStar(nt), x, y, sw, sh, 0, 1);
        if (nt.ex) drawSelectionOverlay(chooseStarEx(nt), x, y, sw, sh, 0, 1);
      }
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
      if (isSelectedNote(nt)) {
        drawSelectionOverlay(chooseSlideStar(nt), x, y, sw, sh, rot, a);
        if (nt.slideEx) drawSelectionOverlay(chooseSlideStarEx(nt), x, y, sw, sh, rot, a);
      }
    }
  }
}
