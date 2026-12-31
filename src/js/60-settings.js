"use strict";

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
  if (typeof syncSelectionMode === "function") syncSelectionMode();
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
  delete cfg.segments;
  cfg.handIconSizePct = handIconSizePct;
  cfg.handIconTint = handIconTint;
  cfg.danmakuHeightPx = danmakuHeightPx;
  cfg.danmakuDurationMs = danmakuDurationMs;
  cfg.danmakuSideWidthPx = danmakuSideWidthPx;
  cfg.stagePopupFontPx = stagePopupCfg.fontSizePx;
  cfg.stagePopupDurationMs = stagePopupCfg.durationMs;
  cfg.stagePopupOffsetX = stagePopupCfg.offsetX;
  cfg.stagePopupOffsetY = stagePopupCfg.offsetY;
  cfg.stagePopupSpacingPx = stagePopupCfg.spacingPx;
  cfg.stagePopupOpacity = stagePopupCfg.opacity;
  cfg.stagePopupColorTop = stagePopupCfg.colorTop;
  cfg.stagePopupColorMid = stagePopupCfg.colorMid;
  cfg.stagePopupColorBottom = stagePopupCfg.colorBottom;
  cfg.stagePopupGlowColor = stagePopupCfg.glowColor;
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
    $("stage").style.cursor = "pointer";
    if (!handMode) setSectionOpen("markBody", "markToggle", false);
    if (typeof syncSelectionMode === "function") syncSelectionMode();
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
  const danmakuHeight = configNumber(cfg, ["danmakuHeightPx", "danmakuHeight"]);
  if (danmakuHeight !== undefined) applyDanmakuHeight(danmakuHeight);
  const danmakuDuration = configNumber(cfg, ["danmakuDurationMs", "danmakuDuration"]);
  if (danmakuDuration !== undefined) applyDanmakuDuration(danmakuDuration);
  const danmakuSideWidth = configNumber(cfg, ["danmakuSideWidthPx", "danmakuSideWidth"]);
  if (danmakuSideWidth !== undefined) applyDanmakuSideWidth(danmakuSideWidth);
  const popupNumbers = {
    fontSizePx: ["stagePopupFontPx"],
    durationMs: ["stagePopupDurationMs"],
    offsetX: ["stagePopupOffsetX"],
    offsetY: ["stagePopupOffsetY"],
    spacingPx: ["stagePopupSpacingPx"],
    opacity: ["stagePopupOpacity"]
  };
  for (const [key, keys] of Object.entries(popupNumbers)) {
    const value = configNumber(cfg, keys);
    if (value !== undefined) applyStagePopupNumber(key, value);
  }
  const popupColors = {
    colorTop: "stagePopupColorTop",
    colorMid: "stagePopupColorMid",
    colorBottom: "stagePopupColorBottom",
    glowColor: "stagePopupGlowColor"
  };
  for (const [key, cfgKey] of Object.entries(popupColors)) {
    if (typeof cfg[cfgKey] === "string") applyStagePopupColor(key, cfg[cfgKey]);
  }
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
  } catch (e) {
    console.error("配置读取失败：", e);
  }
}

async function reloadChartFromProject() {
  if (!projectDir) {
    showError("无法重新加载", "请先通过“打开谱面项目文件夹”选择谱面目录。");
    return;
  }
  const previousTime = chartTime;
  const previousDiff = $("diff").value;
  const wasPlaying = playing;
  if (wasPlaying) setPlaying(false);
  try {
    const files = new Map();
    for await (const [name, handle] of projectDir.entries()) {
      if (handle.kind === "file") files.set(name, handle);
    }
    const chartName = files.has("maidata(reviewed).txt") ? "maidata(reviewed).txt" : files.has("maidata.txt") ? "maidata.txt" : "";
    if (!chartName) throw new Error("谱面目录中缺少 maidata.txt 或 maidata(reviewed).txt");
    const text = await (await files.get(chartName).getFile()).text();
    loadChartFromText(text, chartName);
    if (previousDiff && chartData.charts[parseInt(previousDiff, 10)]) $("diff").value = previousDiff;
    applyDifficulty();
    chartTime = clamp(previousTime, -INTRO_DURATION, maxT);
    setTime(chartTime);
  } catch (e) {
    showError("重新加载谱面失败", (e && e.message) || String(e));
  } finally {
    if (wasPlaying) setPlaying(true);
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
