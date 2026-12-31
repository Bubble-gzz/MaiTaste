"use strict";

(function () {
  function groupKey(group) {
    const buttons = group.notes.map(nt => nt.button).sort((a, b) => a - b);
    return buttons.join("/");
  }
  function recognize(notes) {
    const events = [];
    const groups = patternGroupTaps(patternTaps(notes));
    let seq = [];
    const flush = () => {
      if (seq.length === 2) {
        const first = seq[0], last = seq[1];
        const size = first.notes.length;
        const double = size >= 2;
        events.push({
          type: "bullet",
          text: double ? "双押子弹" : "子弹",
          tags: double ? ["子弹", "双押子弹"] : ["子弹"],
          t: last.t,
          startT: first.t,
          endT: last.t,
          meta: { count: seq.length, size, buttons: first.notes.map(nt => nt.button).sort((a, b) => a - b) }
        });
      }
      seq = [];
    };
    for (const g of groups) {
      if (!seq.length) { seq = [g]; continue; }
      const prev = seq[seq.length - 1];
      const dt = g.t - prev.t;
      const maxGap = patternMaxGap(patternQuarter(prev), 0.25);
      if (dt > 1e-6 && dt <= maxGap && groupKey(g) === groupKey(prev)) {
        seq.push(g);
      } else {
        flush();
        seq = [g];
      }
    }
    flush();
    return events;
  }
  window.MaiPatterns.register({ id: "bullet", recognize });
})();
