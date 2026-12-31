"use strict";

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
let selectedParts = new Set();
let patternEvents = [];
let patternTriggerTime = 0;
let stagePopups = [];
let stagePopupLastFrame = 0;
let stagePopupCfg = {
  fontSizePx: 64,
  durationMs: 800,
  offsetX: 460,
  offsetY: -240,
  spacingPx: 68,
  opacity: 0.78,
  colorTop: "#ffffff",
  colorMid: "#ffe36a",
  colorBottom: "#ff9d2e",
  glowColor: "#ffaa28",
  strokeColor: "#1a1206"
};
const STAGE_POPUP_NUMBER_FIELDS = {
  fontSizePx: { id: "stagePopupFontNum", min: 16, max: 200, step: 1 },
  durationMs: { id: "stagePopupDurationNum", min: 200, max: 5000, step: 50 },
  offsetX: { id: "stagePopupOffsetXNum", min: -900, max: 900, step: 10 },
  offsetY: { id: "stagePopupOffsetYNum", min: -500, max: 500, step: 10 },
  spacingPx: { id: "stagePopupSpacingNum", min: 10, max: 300, step: 2 },
  opacity: { id: "stagePopupOpacityNum", min: 0.1, max: 1, step: 0.05 }
};
const STAGE_POPUP_COLOR_FIELDS = {
  colorTop: "stagePopupColorTop",
  colorMid: "stagePopupColorMid",
  colorBottom: "stagePopupColorBottom",
  glowColor: "stagePopupGlowColor"
};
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
