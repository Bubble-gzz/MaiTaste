"use strict";

// ---------- configuration recognition ----------
// Recognizers are pure chart-analysis functions. They return events sorted by time:
// { type, text, t, meta }
function recognizeInteractions(notes) {
  const events = [];
  const taps = notes
    .filter(nt => nt.kind === "tap" && (nt.hand === 1 || nt.hand === 2))
    .slice()
    .sort((a, b) => a.t - b.t);
  let seq = [];
  const flush = () => {
    if (seq.length >= 3) {
      const first = seq[0], last = seq[seq.length - 1];
      events.push({
        type: "interaction",
        text: `${seq.length}连交互`,
        t: last.t,
        meta: { count: seq.length, startT: first.t }
      });
    }
    seq = [];
  };
  for (const nt of taps) {
    if (!seq.length) { seq = [nt]; continue; }
    const prev = seq[seq.length - 1];
    const dt = nt.t - prev.t;
    const quarter = Number.isFinite(prev.quarter) && prev.quarter > 0 ? prev.quarter : 0.5;
    const maxGap = quarter / 4 + 1e-6;
    if (dt > 1e-6 && dt <= maxGap && nt.hand !== prev.hand) {
      seq.push(nt);
    } else {
      flush();
      seq = [nt];
    }
  }
  flush();
  return events;
}
function recognizeChartPatterns(notes) {
  const list = Array.isArray(notes) ? notes : chartNotes;
  const events = [];
  for (const ev of recognizeInteractions(list)) events.push(ev);
  events.sort((a, b) => a.t - b.t);
  return events;
}
