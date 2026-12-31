"use strict";

(function () {
  function handsOnButtons(group) {
    if (group.notes.length !== 2) return null;
    const a = group.notes[0], b = group.notes[1];
    const ha = patternTapHand(a), hb = patternTapHand(b);
    if (!ha || !hb || ha === hb) return null;
    if (a.button === b.button) return null;
    const map = { 1: 0, 2: 0 };
    map[ha] = a.button;
    map[hb] = b.button;
    return map;
  }
  function recognize(notes) {
    const events = [];
    const groups = patternGroupTaps(patternTaps(notes));
    let seq = [];
    const flush = () => {
      if (seq.length >= 2) {
        const first = seq[0], last = seq[seq.length - 1];
        const count = seq.length;
        events.push({
          type: "sweep",
          text: `${count}颗双扫`,
          tags: ["扫键", "双扫", `${count}颗扫键`],
          t: last.t,
          startT: first.t,
          endT: last.t,
          meta: { count }
        });
      }
      seq = [];
    };
    let prevMap = null, prevT = 0, prevQuarter = 0.5;
    for (const g of groups) {
      const map = handsOnButtons(g);
      if (!map) { flush(); prevMap = null; continue; }
      if (seq.length) {
        const dt = g.t - prevT;
        const limit = prevQuarter * 0.5;
        const moved = map[1] !== prevMap[1] || map[2] !== prevMap[2];
        if (dt > 1e-6 && dt < limit - 1e-6 && moved) {
          seq.push(g);
        } else {
          flush();
          seq = [g];
        }
      } else {
        seq = [g];
      }
      prevMap = map; prevT = g.t; prevQuarter = g.quarter;
    }
    flush();
    return events;
  }
  window.MaiPatterns.register({ id: "sweep", recognize });
})();
