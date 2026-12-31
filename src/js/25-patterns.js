"use strict";

// ---------- configuration recognition core ----------
// Recognizers live in src/js/patterns/*.js and register themselves here.
window.MaiPatterns = {
  recognizers: [],
  register(def) {
    if (!def || typeof def.recognize !== "function") return;
    this.recognizers.push(def);
  }
};

function patternTapHand(nt) {
  return nt && (nt.hand === 1 || nt.hand === 2) ? nt.hand : 0;
}

function patternTaps(notes) {
  return notes
    .filter(nt => nt.kind === "tap" && patternTapHand(nt))
    .slice()
    .sort((a, b) => a.t - b.t);
}

function patternQuarter(nt) {
  return Number.isFinite(nt && nt.quarter) && nt.quarter > 0 ? nt.quarter : 0.5;
}

function patternMaxGap(quarter, fraction) {
  return quarter * fraction + 1e-6;
}

function patternGroupTaps(taps) {
  const groups = [];
  for (const nt of taps) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(nt.t - last.t) < 1e-6) last.notes.push(nt);
    else groups.push({ t: nt.t, notes: [nt], quarter: patternQuarter(nt) });
  }
  return groups;
}

function recognizeChartPatterns(notes) {
  const list = Array.isArray(notes) ? notes : chartNotes;
  const events = [];
  for (const rec of window.MaiPatterns.recognizers) {
    let found = [];
    try {
      found = rec.recognize(list) || [];
    } catch (e) {
      console.error("pattern recognizer failed:", rec.id, e);
    }
    for (const ev of found) {
      if (ev) events.push(ev);
    }
  }
  events.sort((a, b) => a.t - b.t || (a.startT || 0) - (b.startT || 0));
  return events;
}
