"use strict";

// ---------- chart-specific event detection: wrap-around ----------
// A wrap event happens when:
// - hand A has a diagonal line l through A and the center/opposite key
// - hand B is downstream/upstream of A according to the side of l and the
//   angle between AB and l (> 45 degrees)
// - the relation flips from (A upstream, B downstream) to
//   (B upstream, A downstream), or the reverse
// - either hand becoming idle immediately resets the candidate state
// - at the crossing moment, hand B must be busy: hitting a note, holding a
//   hold, or moving along a slide path
// Event time is the moment B crosses l.

const WRAP_SAMPLE_HZ = 120;
const WRAP_HIT_EPS = 0.01;
let wrapEvents = [];
let wrapShow = true;

function wrapHandStateAt(hand, t) {
  const list = handTargetsDebug[hand] || [];
  let holding = null;
  let lastHit = null;

  for (let i = 0; i < list.length; i++) {
    const tg = list[i];
    if (tg.arrival > t + 1e-6) break;
    lastHit = tg;

    if (tg.path) {
      if (t >= tg.arrival - 1e-6 && t <= tg.endTime + 1e-6) {
        if (!holding || tg.arrival > holding.arrival) holding = tg;
      }
    } else if (tg.actionEnd > tg.arrival + 1e-6 && t <= tg.actionEnd + 1e-6) {
      if (!holding || tg.arrival > holding.arrival) holding = tg;
    }
  }

  if (holding) {
    return {
      active: true,
      holding: true,
      pos: holding.path ? holding.path(t) : holding.pos,
      target: holding
    };
  }

  if (lastHit && t - lastHit.arrival <= lastHit.quarter + 1e-6) {
    return {
      active: true,
      holding: false,
      pos: lastHit.pos,
      target: lastHit
    };
  }

  return { active: false, holding: false, pos: null, target: null };
}

function wrapHandBusyAt(hand, t) {
  const list = handTargetsDebug[hand] || [];

  for (let i = 0; i < list.length; i++) {
    const tg = list[i];
    if (tg.arrival > t + WRAP_HIT_EPS) break;

    if (tg.path) {
      if (t >= tg.arrival - 1e-6 && t <= tg.endTime + 1e-6) return true;
    } else if (tg.actionEnd > tg.arrival + 1e-6 &&
               t >= tg.arrival - 1e-6 && t <= tg.actionEnd + 1e-6) {
      return true;
    }

    if (Math.abs(tg.arrival - t) <= WRAP_HIT_EPS) return true;
  }

  return false;
}

function wrapRelationAt(aPos, bPos) {
  // Work in y-up math coordinates; app positions use screen coordinates.
  const lx = CX - aPos[0];
  const ly = aPos[1] - CY;
  const rx = bPos[0] - aPos[0];
  const ry = aPos[1] - bPos[1];
  const lenL = Math.hypot(lx, ly);
  const lenR = Math.hypot(rx, ry);

  if (lenL < 1e-6 || lenR < 1e-6) {
    return { valid: false, s: 0, side: 0, angle: 0, relation: null };
  }

  const s = lx * ry - ly * rx;
  const dot = lx * rx + ly * ry;
  const angle = Math.acos(clamp(dot / (lenL * lenR), -1, 1));
  const side = s > 1e-6 ? 1 : s < -1e-6 ? -1 : 0;
  let relation = null;

  if (angle > Math.PI / 4 + 1e-6 && side !== 0) {
    // Left of directed l means B is downstream of A (A is upstream).
    relation = side > 0 ? "B_down" : "B_up";
  }

  return { valid: true, s, side, angle, relation };
}

function wrapAngleAround(aPos, bPos) {
  return Math.atan2(aPos[1] - bPos[1], bPos[0] - aPos[0]);
}

function wrapAngleDelta(aFrom, bFrom, aTo, bTo) {
  let d = wrapAngleAround(aTo, bTo) - wrapAngleAround(aFrom, bFrom);
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function lerpPoint(p, q, f) {
  return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
}

function wrapButtonOf(state) {
  const b = state && state.target ? state.target.button : null;
  return Number.isFinite(b) ? b : null;
}

function buildWrapEvents() {
  wrapEvents = [];

  if (!Array.isArray(chartNotes) || chartNotes.length === 0) {
    renderWrapUI();
    return;
  }

  const endT = Number.isFinite(maxT) ? Math.max(0, maxT) : 0;
  const dt = 1 / WRAP_SAMPLE_HZ;

  let lastRelation = null;
  let lastNonZero = null;
  let pendingFlip = null;

  for (let i = 0; ; i++) {
    const t = i * dt;
    if (t > endT + 1e-9) break;

    const stateA = wrapHandStateAt(1, t);
    const stateB = wrapHandStateAt(2, t);

    if (!stateA.active || !stateB.active) {
      lastRelation = null;
      lastNonZero = null;
      pendingFlip = null;
      continue;
    }

    const rel = wrapRelationAt(stateA.pos, stateB.pos);
    if (!rel.valid) {
      lastRelation = null;
      lastNonZero = null;
      pendingFlip = null;
      continue;
    }

    const current = {
      t,
      aPos: stateA.pos,
      bPos: stateB.pos,
      aTarget: stateA.target,
      bTarget: stateB.target,
      s: rel.s,
      side: rel.side,
      relation: rel.relation
    };

    if (lastNonZero && current.side !== 0 && lastNonZero.side !== 0 &&
        current.side !== lastNonZero.side) {
      const denom = lastNonZero.s - current.s;
      const rawF = Math.abs(denom) > 1e-9 ? lastNonZero.s / denom : 0;
      const f = clamp(rawF, 0, 1);
      const crossingTime = lastNonZero.t + (t - lastNonZero.t) * f;
      const crossingA = lerpPoint(lastNonZero.aPos, current.aPos, f);
      const crossingB = lerpPoint(lastNonZero.bPos, current.bPos, f);
      const angularDelta = wrapAngleDelta(
        lastNonZero.aPos, lastNonZero.bPos,
        current.aPos, current.bPos
      );

      pendingFlip = {
        time: crossingTime,
        point: crossingB,
        aPos: crossingA,
        bPos: crossingB,
        sideFrom: lastNonZero.side,
        sideTo: current.side,
        direction: angularDelta >= 0 ? "counterclockwise" : "clockwise",
        aTarget: lastNonZero.aTarget,
        bTarget: current.bTarget
      };
    }

    if (current.relation) {
      if (!lastRelation) {
        // Start a fresh relation after both hands became active.
        lastRelation = current.relation;
        pendingFlip = null;
      } else if (current.relation !== lastRelation) {
        // B must be actively hitting/holding/sliding at the crossing instant;
        // merely being within one beat of its last hit is not enough.
        if (pendingFlip && wrapHandBusyAt(2, pendingFlip.time)) {
          wrapEvents.push({
            t: pendingFlip.time,
            direction: pendingFlip.direction,
            refHand: 1,
            crossHand: 2,
            crossPoint: pendingFlip.point,
            aPos: pendingFlip.aPos,
            bPos: pendingFlip.bPos,
            aButton: wrapButtonOf({ target: pendingFlip.aTarget }),
            bButton: wrapButtonOf({ target: pendingFlip.bTarget }),
            fromSide: pendingFlip.sideFrom > 0 ? "left" : "right",
            toSide: pendingFlip.sideTo > 0 ? "left" : "right"
          });
        }
        lastRelation = current.relation;
        pendingFlip = null;
      } else {
        // The relation returned to the same value without completing a swap.
        pendingFlip = null;
      }
    }

    if (current.side !== 0) lastNonZero = current;
  }

  wrapEvents.sort((a, b) => a.t - b.t);
  renderWrapUI();
}

function renderWrapUI() {
  const summary = $("wrapSummary");
  const list = $("wrapList");
  if (!summary || !list) return;

  list.innerHTML = "";

  if (!wrapEvents.length) {
    summary.textContent = chartNotes && chartNotes.length ? "未检测到绕手事件" : "加载谱面后分析";
    return;
  }

  summary.textContent = `检测到 ${wrapEvents.length} 次绕手事件`;
  for (const ev of wrapEvents) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wrapEvent";
    const dir = ev.direction === "clockwise" ? "顺时针" : "逆时针";
    btn.textContent = `${ev.t.toFixed(3)}s · ${dir}`;
    btn.title = `A 手 ${ev.aButton ?? "?"} → B 手 ${ev.bButton ?? "?"}`;
    btn.addEventListener("click", () => {
      setPlaying(false);
      setTime(ev.t);
    });
    list.appendChild(btn);
  }
}

function drawWrapOverlay(t) {
  if (!wrapShow || !wrapEvents.length) return;

  const windowSec = 0.12;
  for (const ev of wrapEvents) {
    if (Math.abs(ev.t - t) > windowSec) continue;

    const p = ev.crossPoint;
    const label = ev.direction === "clockwise" ? "顺时针绕手" : "逆时针绕手";
    ctx.save();
    ctx.strokeStyle = "#ffd84a";
    ctx.fillStyle = "rgba(255,216,74,0.18)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p[0], p[1], 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = "bold 24px 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = "#ffe88a";
    ctx.textAlign = "center";
    ctx.fillText(label, clamp(p[0], 90, W - 90), clamp(p[1] - 30, 30, H - 20));
    ctx.restore();
  }
}
