"use strict";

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
  patternTriggerTime = chartTime;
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
