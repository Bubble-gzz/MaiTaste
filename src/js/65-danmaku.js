"use strict";

// ---------- right-side danmaku area ----------
let danmakuHeightPx = 420;
let danmakuDurationMs = 4000;
let danmakuSideWidthPx = 260;
let danmakuItems = [];
let danmakuLastFrame = 0;
let danmakuStarted = false;
let danmakuResizeDrag = null;
const DANMAKU_GAP = 8;
const DANMAKU_FADE_MS = 350;
const DANMAKU_HIGHLIGHT_MS = 1200;
const DANMAKU_POP_MS = 380;
const DANMAKU_DRIFT_PX_PER_SEC = 14;

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

function layoutDanmakuTargets() {
  let acc = 0;
  for (let i = danmakuItems.length - 1; i >= 0; i--) {
    const item = danmakuItems[i];
    item.targetBottom = acc;
    acc += item.height + DANMAKU_GAP;
  }
}

function pushDanmaku(text) {
  const area = $("danmakuArea");
  if (typeof triggerStagePopup === "function") triggerStagePopup(text);
  if (!area) return;
  const el = document.createElement("div");
  el.className = "danmakuItem";
  el.textContent = text;
  area.appendChild(el);
  const item = {
    el,
    bottom: 0,
    targetBottom: 0,
    height: el.offsetHeight || 32,
    born: performance.now()
  };
  danmakuItems.push(item);
  layoutDanmakuTargets();
}

function clearDanmaku() {
  const area = $("danmakuArea");
  if (area) area.innerHTML = "";
  danmakuItems = [];
  if (Array.isArray(stagePopups)) stagePopups.length = 0;
}

function danmakuTick(now) {
  const dt = Math.min(0.1, Math.max(0, (now - danmakuLastFrame) / 1000));
  danmakuLastFrame = now;
  const k = 1 - Math.exp(-dt * 14);
  for (let i = danmakuItems.length - 1; i >= 0; i--) {
    const item = danmakuItems[i];
    const age = now - item.born;
    const target = item.targetBottom + (age / 1000) * DANMAKU_DRIFT_PX_PER_SEC;
    item.bottom += (target - item.bottom) * k;
    if (Math.abs(target - item.bottom) < 0.05) item.bottom = target;
    const top = danmakuHeightPx - item.bottom - item.height;
    let opacity = 1;
    if (age < 120) opacity *= age / 120;
    if (age > danmakuDurationMs) {
      opacity *= 1 - Math.min(1, (age - danmakuDurationMs) / DANMAKU_FADE_MS);
    }
    if (top < 0) {
      const out = (-top) / Math.max(1, item.height);
      opacity *= Math.max(0, 1 - out);
    }
    const hl = Math.max(0, 1 - age / DANMAKU_HIGHLIGHT_MS);
    const bg = mixRgb([39, 49, 74], [245, 214, 120], hl);
    const fg = mixRgb([255, 255, 255], [30, 36, 50], hl);
    const border = mixRgb([75, 85, 117], [255, 230, 150], hl);
    const p = Math.min(1, age / DANMAKU_POP_MS);
    const c1 = 1.70158, c3 = c1 + 1;
    const eased = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    const scale = 0.55 + 0.45 * eased;
    item.el.style.transform = `translateY(${-item.bottom}px) scale(${scale})`;
    item.el.style.opacity = String(Math.max(0, Math.min(1, opacity)));
    item.el.style.backgroundColor = `rgba(${bg[0]},${bg[1]},${bg[2]},${0.92 + 0.08 * hl})`;
    item.el.style.color = `rgb(${fg[0]},${fg[1]},${fg[2]})`;
    item.el.style.borderColor = `rgb(${border[0]},${border[1]},${border[2]})`;
    item.el.style.boxShadow = hl > 0 ? `0 0 ${18 * hl}px rgba(255,220,120,${0.75 * hl})` : "none";
  }
  for (let i = danmakuItems.length - 1; i >= 0; i--) {
    const item = danmakuItems[i];
    const top = danmakuHeightPx - item.bottom - item.height;
    if (now - item.born > danmakuDurationMs + DANMAKU_FADE_MS || top <= -item.height) {
      item.el.remove();
      danmakuItems.splice(i, 1);
      layoutDanmakuTargets();
    }
  }
  requestAnimationFrame(danmakuTick);
}

function setDanmakuSideWidth(value) {
  const n = clamp(Number(value) || 260, 180, 800);
  danmakuSideWidthPx = Math.round(n);
  const app = $("app");
  if (app) app.style.setProperty("--danmaku-side-width", danmakuSideWidthPx + "px");
  const input = $("danmakuSideWidthNum");
  if (input) input.value = String(danmakuSideWidthPx);
}

function applyDanmakuSideWidth(v) {
  setDanmakuSideWidth(v);
  scheduleConfigSave();
}

function initDanmaku() {
  const area = $("danmakuArea");
  if (!area) return;
  area.style.height = danmakuHeightPx + "px";
  setDanmakuSideWidth(danmakuSideWidthPx);
  const handle = $("danmakuResize");
  if (handle && !handle.dataset.bound) {
    handle.dataset.bound = "1";
    handle.addEventListener("pointerdown", e => {
      e.preventDefault();
      danmakuResizeDrag = { x: e.clientX, w: danmakuSideWidthPx };
      if (handle.setPointerCapture) handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener("pointermove", e => {
      if (!danmakuResizeDrag) return;
      setDanmakuSideWidth(danmakuResizeDrag.w + (danmakuResizeDrag.x - e.clientX));
    });
    const endDrag = () => {
      if (!danmakuResizeDrag) return;
      danmakuResizeDrag = null;
      scheduleConfigSave();
    };
    handle.addEventListener("pointerup", endDrag);
    handle.addEventListener("pointercancel", endDrag);
  }
  if (danmakuStarted) return;
  danmakuStarted = true;
  danmakuLastFrame = performance.now();
  requestAnimationFrame(danmakuTick);
}

function applyDanmakuHeight(v) {
  const n = clamp(Number(v) || 420, 100, 2000);
  danmakuHeightPx = Math.round(n);
  const area = $("danmakuArea");
  if (area) area.style.height = danmakuHeightPx + "px";
  const input = $("danmakuHeightNum");
  if (input) input.value = String(danmakuHeightPx);
  layoutDanmakuTargets();
  scheduleConfigSave();
}

function applyDanmakuDuration(v) {
  const n = clamp(Number(v) || 4000, 300, 30000);
  danmakuDurationMs = Math.round(n);
  const input = $("danmakuDurationNum");
  if (input) input.value = String(danmakuDurationMs);
  scheduleConfigSave();
}
