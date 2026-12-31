"use strict";

// ---------- UI / loading ----------
let chartData = null;

// ---------- segments ----------
const SEGMENT_COLORS = ["#4ea1ff", "#ffb84d", "#6ee7a8", "#ff6b9d", "#b58cff", "#ffd84a"];
let segments = [];
function validSegmentColor(c) { return /^#[0-9a-fA-F]{6}$/.test(String(c)) ? String(c) : ""; }
function segmentMinTime() { return -INTRO_DURATION; }
function segmentMaxTime() { return Math.max(maxT, segmentMinTime() + 0.001); }
function normalizeSegments() {
  const min = segmentMinTime(), max = segmentMaxTime();
  const src = Array.isArray(segments) ? segments : [];
  const items = [];
  for (const s of src) {
    if (!s || typeof s !== "object") continue;
    const start = Number(s.start);
    if (!Number.isFinite(start)) continue;
    if (start >= max - 1e-6) continue;
    items.push({
      start,
      title: typeof s.title === "string" ? s.title : "",
      color: validSegmentColor(s.color) || SEGMENT_COLORS[0]
    });
  }
  items.sort((a, b) => a.start - b.start);
  const base = items.length ? items[0] : { title: "", color: SEGMENT_COLORS[0] };
  const out = [{ start: min, title: base.title, color: base.color }];
  for (let i = 1; i < items.length; i++) {
    const s = items[i];
    if (s.start > min + 1e-6 && s.start - out[out.length - 1].start > 1e-6) out.push(s);
  }
  segments = out;
}
function resetSegments() {
  segments = [{ start: segmentMinTime(), title: "", color: SEGMENT_COLORS[0] }];
  normalizeSegments();
  renderSeekSegments();
  updateSeekUI();
}
function renderSeekSegments() {
  const box = $("seekSegments");
  if (!box) return;
  box.innerHTML = "";
  const max = segmentMaxTime();
  segments.forEach((seg, idx) => {
    const end = idx + 1 < segments.length ? segments[idx + 1].start : max;
    const el = document.createElement("div");
    el.className = "seekSeg";
    el.style.flex = `${Math.max(end - seg.start, 0)} 0 0`;
    el.style.setProperty("--seg-color", seg.color);
    const fill = document.createElement("div");
    fill.className = "segFill";
    el.appendChild(fill);
    box.appendChild(el);
  });
  const delBtn = $("segmentDeleteCurrent");
  if (delBtn) delBtn.hidden = segments.length <= 1;
}
function currentSegmentIndex(t) {
  let idx = 0;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].start <= t + 1e-6) idx = i;
    else break;
  }
  return idx;
}
function updateSeekUI(t = chartTime) {
  if (!segments.length) return;
  const els = $("seekSegments").children;
  const max = segmentMaxTime();
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const end = i + 1 < segments.length ? segments[i + 1].start : max;
    const el = els[i];
    if (!el) continue;
    const p = clamp((t - seg.start) / Math.max(end - seg.start, 1e-6), 0, 1);
    const fill = el.firstElementChild;
    if (fill) fill.style.width = `${p * 100}%`;
  }
  const seg = segments[currentSegmentIndex(t)];
  const titleEl = $("segmentTitle"), textEl = $("segmentTitleText");
  if (titleEl && textEl) {
    const title = seg ? seg.title : "";
    const song = (chartData && chartData.title) || "";
    textEl.textContent = title || song || "未命名段落";
    textEl.classList.toggle("placeholder", !title);
    titleEl.style.borderColor = seg ? seg.color : "#3a435b";
  }
}
function updateSeekTip(clientX) {
  const bar = $("seekBar"), tip = $("seekTip");
  if (!bar || !tip) return;
  if (!segments.length) { tip.classList.remove("show"); return; }
  const r = bar.getBoundingClientRect();
  const ratio = clamp((clientX - r.left) / Math.max(r.width, 1), 0, 1);
  const t = segmentMinTime() + ratio * (segmentMaxTime() - segmentMinTime());
  const seg = segments[currentSegmentIndex(t)];
  tip.textContent = seg.title || (chartData && chartData.title) || "未命名段落";
  tip.style.left = `${clamp(clientX - r.left, 0, r.width)}px`;
  tip.classList.add("show");
}
function hideSeekTip() {
  const tip = $("seekTip");
  if (tip) tip.classList.remove("show");
}
function openSegmentDialog() {
  if (!chartData || !segments.length) return;
  const seg = segments[currentSegmentIndex(chartTime)];
  if (!seg) return;
  const dlg = $("segmentDialog");
  dlg.dataset.start = String(seg.start);
  const input = $("segmentTitleInput");
  input.value = seg.title;
  input.placeholder = (chartData && chartData.title) || "";
  $("segmentColorInput").value = validSegmentColor(seg.color) || SEGMENT_COLORS[0];
  $("segmentDelete").hidden = segments.length <= 1;
  if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  input.focus();
  input.select();
}
function saveSegmentDialog() {
  const dlg = $("segmentDialog");
  const start = Number(dlg.dataset.start);
  const seg = segments.find(s => Math.abs(s.start - start) < 1e-6);
  if (seg) {
    seg.title = $("segmentTitleInput").value.trim();
    seg.color = validSegmentColor($("segmentColorInput").value) || seg.color;
    renderSeekSegments();
    updateSeekUI();
    markReviewedDirty();
  }
  dlg.close();
}
function deleteCurrentSegment() {
  if (!chartData || segments.length <= 1) return;
  const idx = currentSegmentIndex(chartTime);
  segments.splice(idx, 1);
  normalizeSegments();
  renderSeekSegments();
  updateSeekUI();
  markReviewedDirty();
}
function deleteSegmentFromDialog() {
  const dlg = $("segmentDialog");
  if (segments.length <= 1) { dlg.close(); return; }
  const start = Number(dlg.dataset.start);
  const idx = segments.findIndex(s => Math.abs(s.start - start) < 1e-6);
  if (idx >= 0) {
    segments.splice(idx, 1);
    normalizeSegments();
    renderSeekSegments();
    updateSeekUI();
    markReviewedDirty();
  }
  dlg.close();
}
function splitSegmentAtCurrentTime() {
  if (!chartData || !segments.length) return;
  const min = segmentMinTime(), max = segmentMaxTime();
  if (chartTime <= min + 0.05 || chartTime >= max - 0.05) return;
  const idx = currentSegmentIndex(chartTime);
  if (Math.abs(chartTime - segments[idx].start) < 0.05) return;
  const mother = segments[idx];
  let color = SEGMENT_COLORS[segments.length % SEGMENT_COLORS.length];
  if (color === mother.color) color = SEGMENT_COLORS[(segments.length + 1) % SEGMENT_COLORS.length];
  segments.splice(idx + 1, 0, { start: chartTime, title: "", color });
  renderSeekSegments();
  updateSeekUI();
  markReviewedDirty();
}
function applySegmentsConfig(list) {
  if (!Array.isArray(list)) return;
  segments = list
    .filter(s => s && typeof s === "object" && Number.isFinite(Number(s.start)))
    .map(s => ({ start: Number(s.start), title: typeof s.title === "string" ? s.title : "", color: validSegmentColor(s.color) || SEGMENT_COLORS[0] }));
  normalizeSegments();
  renderSeekSegments();
  updateSeekUI();
}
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
  $("songTitle").textContent = chartData.title || name || "chart";
  $("songArtist").textContent = chartData.artist || "";
  $("coverImg").src = bgUrl || new URL("../assets/default-bg.png", document.baseURI).href;
  $("coverWrap").hidden = false;
  $("diff").closest(".diffRow").hidden = false;
  $("reloadChart").hidden = false;
  $("segmentHeader").hidden = false;
  applyDifficulty();
  if (Array.isArray(chartData.segments) && chartData.segments.length) applySegmentsConfig(chartData.segments);
  else resetSegments();
  chartTime = -INTRO_DURATION;
  setTime(chartTime);
  if (!bgImg) loadDefaultBg();
}
function applyDifficulty() {
  if (!chartData) return;
  const n = parseInt($("diff").value, 10);
  const ch = chartData.charts[n]; if (!ch) return;
  chartNotes = parseNotes(ch.body);
  patternEvents = recognizeChartPatterns(chartNotes);
  patternTriggerTime = chartTime;
  if (typeof clearDanmaku === "function") clearDanmaku();
  for (const rec of reviewParts) for (const nt of rec.notes) nt._reviewRec = rec;
  selectedParts.clear();
  if (typeof updateMergeButton === "function") updateMergeButton();
  comboTimes = chartNotes.map(nt => nt.t).sort((a, b) => a - b);
  buildSlideObjects(); buildEvents(); buildSfxEvents(); buildHandTimelines();
  markReviewedDirty();
  const last = chartNotes.reduce((m, nt) => Math.max(m, nt.t + (nt.kind === "hold" ? nt.dur : nt.kind === "slide" ? nt.wait + nt.move : 0)), 0);
  const audioEnd = audioReady && Number.isFinite(audio.duration) ? audio.duration - firstSec : 0;
  maxT = Math.max(last + 2, audioEnd);
  chartTime = Math.min(chartTime, maxT);
  normalizeSegments();
  renderSeekSegments();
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
  updateSeekUI(t);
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
  audio.play().catch(err => { console.error("音频播放失败：", err); });
  return true;
}
function setTime(t, seekAudio = true) {
  chartTime = clamp(t, -INTRO_DURATION, maxT);
  patternTriggerTime = chartTime;
  lastSfxTime = chartTime;
  audioActive = false;
  if (audioReady && seekAudio) {
    const target = firstSec + chartTime - audioDelaySec();
    audio.currentTime = Math.max(0, Math.min(target, Number.isFinite(audio.duration) ? audio.duration : target));
  }
  updateTimeLabel(chartTime);
  draw(chartTime);
}
function setPlaying(p) {
  playing = p;
  $("play").textContent = playing ? "暂停" : "播放";
  if (playing) {
    lastNow = performance.now();
    lastSfxTime = chartTime - 1e-4;
    patternTriggerTime = chartTime;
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
    if (chartTime >= patternTriggerTime) {
      for (const ev of patternEvents) {
        if (ev.t > patternTriggerTime && ev.t <= chartTime) {
          if (typeof pushDanmaku === "function") pushDanmaku(ev.text);
        }
      }
    }
    patternTriggerTime = chartTime;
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
  }).catch(err => { ok = false; console.error(file.name + "：", err); });
  audioReady = ok;
  if (chartData) { applyDifficulty(); setTime(chartTime); }
}
function loadBgFile(file) {
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  bgUrl = URL.createObjectURL(file);
  $("coverImg").src = bgUrl;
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
function timingStateAt(body, pos) {
  let bpm = 120, n = 4, slot = 4 * 60 / bpm / n, slotCustom = false, i = 0;
  while (i < pos) {
    const ch = body[i];
    if (ch === "(") {
      const j = body.indexOf(")", i);
      if (j < 0 || j >= pos) break;
      const val = parseFloat(body.slice(i + 1, j));
      if (Number.isFinite(val)) { bpm = val; slot = 4 * 60 / bpm / n; slotCustom = false; }
      i = j + 1; continue;
    }
    if (ch === "{") {
      const j = body.indexOf("}", i);
      if (j < 0 || j >= pos) break;
      const inner = body.slice(i + 1, j);
      if (inner.startsWith("#")) {
        const val = parseFloat(inner.slice(1));
        if (Number.isFinite(val)) { slot = val; slotCustom = true; }
      } else {
        const val = parseFloat(inner);
        if (Number.isFinite(val)) { n = val; slot = 4 * 60 / bpm / n; slotCustom = false; }
      }
      i = j + 1; continue;
    }
    i++;
  }
  return { bpm, n, slot, slotCustom };
}
function cleanupSimaiSnippet(str) {
  return str.split(",").map(tok => tok.replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "")).join(",").trim();
}
function buildSelectedSimai(includeBpm) {
  const n = parseInt($("diff").value, 10);
  const ch = chartData && chartData.charts ? chartData.charts[n] : null;
  if (!ch || !selectedParts.size) return "";
  const body = ch.body;
  const recs = Array.from(selectedParts).sort((a, b) => a.start - b.start);
  const first = recs[0], last = recs[recs.length - 1];
  const st = timingStateAt(body, first.start);
  const fmt = v => String(v);
  let prefix = "";
  if (includeBpm) {
    prefix += `(${fmt(st.bpm)})`;
    if (st.slotCustom) prefix += `{#${fmt(st.slot)}}`;
    else if (st.n !== 4) prefix += `{${fmt(st.n)}}`;
  } else {
    const startN = st.slotCustom ? 4 * 60 / (st.bpm * st.slot) : st.n;
    if (Number.isFinite(startN) && startN !== 4) prefix += `{${fmt(Number(startN.toPrecision(10)))}}`;
  }
  const parts = reviewParts.slice().sort((a, b) => a.start - b.start);
  let partIdx = parts.findIndex(p => p.start >= first.start);
  let out = prefix;
  let srcBpm = st.bpm;
  const end = last.end;
  let i = first.start;
  while (i < end) {
    const p = parts[partIdx];
    if (p && p.start === i) {
      if (selectedParts.has(p)) out += p.raw;
      i = p.end; partIdx++; continue;
    }
    const c = body[i];
    if (c === "(") {
      const j = body.indexOf(")", i);
      if (j > 0 && j < end) {
        const val = parseFloat(body.slice(i + 1, j));
        if (Number.isFinite(val)) srcBpm = val;
        if (includeBpm) out += body.slice(i, j + 1);
        i = j + 1; continue;
      }
    }
    if (c === "{") {
      const j = body.indexOf("}", i);
      if (j > 0 && j < end) {
        const inner = body.slice(i + 1, j);
        if (inner.startsWith("#")) {
          const val = parseFloat(inner.slice(1));
          if (includeBpm) out += body.slice(i, j + 1);
          else if (Number.isFinite(val) && srcBpm > 0) {
            const effN = 4 * 60 / (srcBpm * val);
            if (Number.isFinite(effN)) out += `{${fmt(Number(effN.toPrecision(10)))}}`;
          }
        } else {
          out += body.slice(i, j + 1);
        }
        i = j + 1; continue;
      }
    }
    out += c; i++;
  }
  return cleanupSimaiSnippet(out);
}
function configBaseName(value) {
  let s = String(value || "").trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/[. ]+$/g, "");
  if (/\.maiconf$/i.test(s)) s = s.slice(0, -".maiconf".length);
  return s;
}
async function saveMergedConfig(data, baseName) {
  if (!projectDir) throw new Error("请先通过“打开谱面项目文件夹”选择谱面目录。");
  let permission = "granted";
  if (projectDir.queryPermission) permission = await projectDir.queryPermission({ mode: "readwrite" });
  if (permission !== "granted" && projectDir.requestPermission) permission = await projectDir.requestPermission({ mode: "readwrite" });
  if (permission !== "granted") throw new Error("没有获得谱面目录的写入权限");
  const dir = await projectDir.getDirectoryHandle("配置", { create: true });
  const now = new Date(), p = v => String(v).padStart(2, "0");
  const fallback = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  const base = configBaseName(baseName) || fallback;
  let name = `${base}.maiconf`, idx = 1;
  for (;;) {
    try { await dir.getFileHandle(name); name = `${base}-${idx++}.maiconf`; } catch (e) { break; }
  }
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(data, null, 2));
  await writable.close();
  return name;
}
function buildReviewedText() {
  const n = parseInt($("diff").value, 10);
  const ch = chartData && chartData.charts ? chartData.charts[n] : null;
  let out = chartText || "";
  if (ch && chartText) {
    const newBody = buildReviewedBody();
    const header = `&inote_${n}=`;
    const headerPos = out.indexOf(header);
    let replaced = false;
    if (headerPos >= 0) {
      const bodyStart = headerPos + header.length;
      if (out.slice(bodyStart, bodyStart + ch.body.length) === ch.body) {
        out = out.slice(0, bodyStart) + newBody + out.slice(bodyStart + ch.body.length);
        replaced = true;
      }
    }
    if (!replaced) {
      const p = out.indexOf(ch.body);
      if (p >= 0) out = out.slice(0, p) + newBody + out.slice(p + ch.body.length);
    }
  }
  if (segments.length) {
    const line = `&segments=${JSON.stringify(segments.map(s => ({ start: s.start, title: s.title || "", color: s.color })))}`;
    if (/^&segments=.*$/m.test(out)) out = out.replace(/^&segments=.*$/m, () => line);
    else {
      const inote = out.search(/^&inote_\d+=/m);
      out = inote >= 0 ? out.slice(0, inote) + line + "\n" + out.slice(inote) : line + "\n" + out;
    }
  }
  return out;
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
