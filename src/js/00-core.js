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
