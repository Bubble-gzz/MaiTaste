"use strict";

(function () {
  function recognize(notes) {
    const events = [];
    const taps = patternTaps(notes);
    let seq = [];
    const flush = () => {
      if (seq.length >= 3) {
        const first = seq[0], last = seq[seq.length - 1];
        events.push({
          type: "interaction",
          text: `${seq.length}连交互`,
          tags: ["交互"],
          t: last.t,
          startT: first.t,
          endT: last.t,
          meta: { count: seq.length }
        });
      }
      seq = [];
    };
    for (const nt of taps) {
      if (!seq.length) { seq = [nt]; continue; }
      const prev = seq[seq.length - 1];
      const dt = nt.t - prev.t;
      const maxGap = patternMaxGap(patternQuarter(prev), 0.25);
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
  window.MaiPatterns.register({ id: "interaction", recognize });
})();
