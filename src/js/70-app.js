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
  getHandTargets: () => handTargetsDebug
};

let mergeTags = [];
let noteJumpAnim = 0;
function cancelNoteJump() {
  if (noteJumpAnim) { cancelAnimationFrame(noteJumpAnim); noteJumpAnim = 0; }
}
function animateSeekTo(target, duration = 220) {
  cancelNoteJump();
  const start = chartTime;
  if (Math.abs(target - start) < 1e-4) { setTime(target); return; }
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / duration);
    const e = 1 - Math.pow(1 - p, 3);
    if (p < 1) {
      setTime(start + (target - start) * e, false);
      noteJumpAnim = requestAnimationFrame(step);
    } else {
      noteJumpAnim = 0;
      setTime(target, true);
    }
  };
  noteJumpAnim = requestAnimationFrame(step);
}
function isMarkMode() { return handMode && showSequenceMarks; }
function setFloatVisible(el, visible) {
  if (!el) return;
  const isVisible = el.dataset.floatVisible === "1";
  if (visible) {
    if (isVisible) return;
    el.dataset.floatVisible = "1";
    el.classList.remove("leaving");
    void el.offsetWidth;
    el.classList.add("visible");
  } else {
    if (!isVisible) return;
    el.dataset.floatVisible = "0";
    el.classList.remove("visible");
    el.classList.remove("leaving");
    void el.offsetWidth;
    el.classList.add("leaving");
  }
}
function updateMergeButton() {
  const box = $("mergeSelected");
  if (!box) return;
  const n = selectedParts.size;
  const show = n > 0 && !isMarkMode();
  setFloatVisible(box, show);
  const text = $("mergeBubble");
  if (text) text.textContent = `已选中 ${n} 个 note`;
  const header = $("segmentHeader");
  setFloatVisible(header, !show && !!chartData);
}
function clearSelection() {
  if (!selectedParts.size) { updateMergeButton(); return; }
  selectedParts.clear();
  updateMergeButton();
  draw(chartTime);
}
function syncSelectionMode() {
  if (isMarkMode()) selectedParts.clear();
  updateMergeButton();
}
function toggleSelectAt(e) {
  if (chartTime < 0) return;
  const canvas = $("stage"), r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * W / r.width;
  const y = (e.clientY - r.top) * H / r.height;
  const hit = hitTestHand(x, y, chartTime);
  const rec = hit && hit.nt ? hit.nt._reviewRec : null;
  if (!rec) return;
  if (selectedParts.has(rec)) selectedParts.delete(rec); else selectedParts.add(rec);
  updateMergeButton();
  draw(chartTime);
}
function renderMergeTags() {
  const list = $("mergeTagList");
  list.innerHTML = "";
  mergeTags.forEach((tag, idx) => {
    const chip = document.createElement("span");
    chip.className = "tagChip";
    const text = document.createElement("span");
    text.textContent = tag;
    const x = document.createElement("button");
    x.type = "button"; x.className = "tagRemove"; x.textContent = "×";
    x.addEventListener("click", () => { mergeTags.splice(idx, 1); renderMergeTags(); });
    chip.appendChild(text); chip.appendChild(x);
    list.appendChild(chip);
  });
}
function selectedStartBpm() {
  const n = parseInt($("diff").value, 10);
  const ch = chartData && chartData.charts ? chartData.charts[n] : null;
  if (!ch || !selectedParts.size) return null;
  const first = Array.from(selectedParts).sort((a, b) => a.start - b.start)[0];
  return timingStateAt(ch.body, first.start).bpm;
}
function openMergeDialog() {
  if (!selectedParts.size || isMarkMode()) return;
  mergeTags = [];
  renderMergeTags();
  const now = new Date(), p = v => String(v).padStart(2, "0");
  $("mergeFileName").value = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  $("mergeTagInput").value = "";
  $("mergeRecordBpm").checked = false;
  $("mergeSimai").value = buildSelectedSimai(false);
  const bpm = selectedStartBpm();
  $("mergeBpmHint").textContent = bpm === null ? "" : `（在 simai 开头写入 (${bpm})）`;
  const dlg = $("mergeDialog");
  if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  $("mergeTagInput").focus();
}
async function saveMergeDialog() {
  const simai = $("mergeSimai").value.trim();
  if (!simai) { showError("无法保存", "simai 代码不能为空。"); return; }
  const tags = mergeTags.slice();
  const pending = $("mergeTagInput").value.trim();
  if (pending) tags.push(pending);
  const fileName = $("mergeFileName").value.trim();
  if (!configBaseName(fileName)) { showError("无法保存", "请填写文件名（不含后缀名）。"); return; }
  try {
    const name = await saveMergedConfig({ simai, tag: tags }, fileName);
    $("mergeDialog").close();
    clearSelection();
    showToast(`已保存 ${name}`);
  } catch (e) {
    showError("保存配置失败", e.message || String(e));
  }
}

async function init() {
  $("play").disabled = true;
  try { await loadAssets(); } catch (e) { console.error(e); return; }
  preloadSfx();
  handIcons[1].img = IMG.glove_left || null;
  handIcons[2].img = IMG.glove_right || null;
  buildBase(); draw(0);
  drawHandIconPreview(1); drawHandIconPreview(2);
  $("stage").style.cursor = "pointer";
  $("play").disabled = false;
  loadLastProjectDir().then(h => { if (h) lastDirHandle = h; }).catch(() => {});
  $("play").addEventListener("click", () => { cancelNoteJump(); setPlaying(!playing); });
  const seekBar = $("seekBar");
  let seekDragging = false;
  const seekTimeAt = (clientX) => {
    const r = seekBar.getBoundingClientRect();
    const ratio = clamp((clientX - r.left) / Math.max(r.width, 1), 0, 1);
    return segmentMinTime() + ratio * (segmentMaxTime() - segmentMinTime());
  };
  seekBar.addEventListener("pointerdown", e => {
    if (e.button !== 0 || !chartData) return;
    cancelNoteJump();
    seekDragging = true;
    seekBar.setPointerCapture(e.pointerId);
    if (playing) setPlaying(false);
    hideSeekTip();
    setTime(seekTimeAt(e.clientX));
  });
  seekBar.addEventListener("pointermove", e => {
    if (!chartData) return;
    if (seekDragging) { setTime(seekTimeAt(e.clientX)); return; }
    updateSeekTip(e.clientX);
  });
  const endSeekDrag = e => {
    if (!seekDragging) return;
    seekDragging = false;
    if (seekBar.hasPointerCapture(e.pointerId)) seekBar.releasePointerCapture(e.pointerId);
  };
  seekBar.addEventListener("pointerup", endSeekDrag);
  seekBar.addEventListener("pointercancel", endSeekDrag);
  seekBar.addEventListener("pointerleave", () => { if (!seekDragging) hideSeekTip(); });
  $("splitSegment").addEventListener("click", splitSegmentAtCurrentTime);
  $("segmentDeleteCurrent").addEventListener("click", deleteCurrentSegment);
  $("segmentTitle").addEventListener("click", openSegmentDialog);
  $("segmentSave").addEventListener("click", saveSegmentDialog);
  $("segmentDelete").addEventListener("click", deleteSegmentFromDialog);
  $("segmentCancel").addEventListener("click", () => $("segmentDialog").close());
  $("diff").addEventListener("change", () => { setPlaying(false); chartTime = -INTRO_DURATION; applyDifficulty(); setTime(chartTime); });
  $("handMode").addEventListener("change", e => {
    handMode = e.target.checked;
    $("stage").style.cursor = "pointer";
    if (!handMode) setSectionOpen("markBody", "markToggle", false);
    syncSelectionMode();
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
    if (!isMarkMode() || chartTime < 0) return;
    const canvas = $("stage"), r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * W / r.width;
    const y = (e.clientY - r.top) * H / r.height;
    const hit = hitTestHand(x, y, chartTime);
    if (!hit) return;
    setHandState(hit, side);
    draw(chartTime);
  };
  $("stage").addEventListener("click", e => {
    if (isMarkMode()) markHandAt(e, 1);
    else toggleSelectAt(e);
  });
  $("stage").addEventListener("contextmenu", e => {
    if (!isMarkMode()) return;
    e.preventDefault();
    markHandAt(e, 2);
  });
  $("stage").addEventListener("mousedown", e => {
    if (e.button !== 1) return;
    if (!isMarkMode()) return;
    e.preventDefault();
    markHandAt(e, 3);
  });
  $("stage").addEventListener("wheel", e => {
    if (!e.deltaY) return;
    e.preventDefault();
    cancelNoteJump();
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
  $("danmakuHeightNum").addEventListener("change", e => applyDanmakuHeight(e.target.value));
  $("danmakuDurationNum").addEventListener("change", e => applyDanmakuDuration(e.target.value));
  $("danmakuSideWidthNum").addEventListener("change", e => applyDanmakuSideWidth(e.target.value));
  for (const [key, meta] of Object.entries(STAGE_POPUP_NUMBER_FIELDS)) {
    $(meta.id).addEventListener("change", e => applyStagePopupNumber(key, e.target.value));
  }
  for (const [key, id] of Object.entries(STAGE_POPUP_COLOR_FIELDS)) {
    $(id).addEventListener("input", e => applyStagePopupColor(key, e.target.value));
  }
  const bindDebugToggle = (bodyId, toggleId) => {
    $(toggleId).addEventListener("click", () => {
      const open = $(bodyId).classList.contains("collapsed");
      setSectionOpen(bodyId, toggleId, open);
    });
  };
  bindDebugToggle("debugStagePopupBody", "debugStagePopupToggle");
  bindDebugToggle("debugDanmakuBody", "debugDanmakuToggle");
  bindDebugToggle("debugStarSlideBody", "debugStarSlideToggle");
  bindDebugToggle("debugBounceBody", "debugBounceToggle");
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
  $("mergeBubble").addEventListener("click", openMergeDialog);
  $("mergeSaveBtn").addEventListener("click", openMergeDialog);
  $("mergeClear").addEventListener("click", clearSelection);
  $("mergeTag").addEventListener("contextmenu", e => { e.preventDefault(); openMergeDialog(); });
  $("mergeTagInput").addEventListener("keydown", e => {
    if (e.isComposing) return;
    if (e.key !== "Enter" && e.code !== "Enter") return;
    e.preventDefault(); e.stopPropagation();
    const v = e.target.value.trim();
    if (!v) return;
    mergeTags.push(v);
    e.target.value = "";
    renderMergeTags();
  });
  $("mergeRecordBpm").addEventListener("change", e => {
    $("mergeSimai").value = buildSelectedSimai(e.target.checked);
  });
  $("mergeSave").addEventListener("click", saveMergeDialog);
  $("mergeCancel").addEventListener("click", () => $("mergeDialog").close());
  window.addEventListener("keydown", e => {
    if ($("mergeDialog").open) return;
    const target = e.target || {};
    const tag = (target.tagName || "").toLowerCase();
    const editing = tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
    if (e.code === "Enter" && !editing && tag !== "button") {
      if (selectedParts.size && !isMarkMode()) { e.preventDefault(); openMergeDialog(); return; }
    }
    if (e.code === "Escape" && !editing) {
      if (selectedParts.size) { e.preventDefault(); clearSelection(); return; }
    }
    if (editing) return;
    if (e.code === "KeyT") { e.preventDefault(); splitSegmentAtCurrentTime(); }
    else if (e.code === "Space") { e.preventDefault(); cancelNoteJump(); setPlaying(!playing); }
    else if (e.code === "ArrowLeft") { e.preventDefault(); cancelNoteJump(); if (playing) setPlaying(false); setTime(chartTime - 1); }
    else if (e.code === "ArrowRight") { e.preventDefault(); cancelNoteJump(); if (playing) setPlaying(false); setTime(chartTime + 1); }
    else if (e.code === "KeyA") {
      e.preventDefault();
      const i = lowerBound(comboTimes, chartTime - 1e-6) - 1;
      if (i >= 0) { if (playing) setPlaying(false); animateSeekTo(comboTimes[i]); }
    }
    else if (e.code === "KeyD") {
      e.preventDefault();
      const i = upperBound(comboTimes, chartTime + 1e-6);
      if (i < comboTimes.length) { if (playing) setPlaying(false); animateSeekTo(comboTimes[i]); }
    }
  });
  initDanmaku();
  requestAnimationFrame(tick);
}
init();
