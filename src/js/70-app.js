"use strict";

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
  getHandTargets: () => handTargetsDebug,
  getWrapEvents: () => wrapEvents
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
  $("wrapToggle").addEventListener("click", () => {
    const open = $("wrapBody").classList.contains("collapsed");
    $("wrapBody").classList.toggle("collapsed", !open);
    $("wrapToggle").textContent = open ? "▾" : "▸";
  });
  $("wrapShow").addEventListener("change", e => {
    wrapShow = e.target.checked;
    draw(chartTime);
  });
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
  $("reloadChart").addEventListener("click", reloadChartFromProject);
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
