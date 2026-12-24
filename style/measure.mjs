// Vendored Agentcut Style Spy measurements. MIT, Copyright (c) 2026 Vlad. See LICENSE.Agentcut.
// https://github.com/deifos/Agentcut/blob/d75d6c2a777d2845322a2967bab977eeab6e1eca/packages/agentcut/src/studio/reference-measure.ts
// Extracted and type-stripped by import-agentcut.mjs. Keep the upstream algorithm intact.
/** Thumbnails are THUMB x THUMB whatever the aspect ratio: regions are fractions of the frame. */
export const THUMB = 64;
export const GRID = 8;
const CELL = THUMB / GRID;
const CELLS = GRID * GRID;
const SIG = 16;
const SIG_SIZE = SIG * SIG;

// Mean absolute luma change (0-255) per frame.
const CELL_ON = 10;
const CUT_SHARE = 0.45;
const CUT_CHANGE = 6;
const SLOW_CHANGE = 2;
const SLOW_SHARE = 0.6;
/** Two pictures this far apart (signature difference) are different pictures. */
const DIFFERENT = 12;
const SAME = 6;
const FLASH_FRAMES = 8;
const STEP_FRAMES = 4;
const EVENT_GAP = 2;
const EVENT_PEAK = 14;
const MAX_EVENTS = 60;
const BAND_MIN_EVENTS = 5;
const LOOK_DISTANCE = 10;

/** Signatures of raw THUMB x THUMB gray frames, fed one at a time. */
export function signatureCollector() {
  const cells               = [];
  const sigs               = [];
  let previous                    = null;
  return {
    add(pixels            ) {
      const cell = new Uint8Array(CELLS);
      const sig = new Uint8Array(SIG_SIZE);
      const sums = new Float64Array(CELLS);
      const sigSums = new Float64Array(SIG_SIZE);
      const sigCell = THUMB / SIG;
      for (let y = 0; y < THUMB; y += 1) {
        for (let x = 0; x < THUMB; x += 1) {
          const i = y * THUMB + x;
          sigSums[Math.floor(y / sigCell) * SIG + Math.floor(x / sigCell)] += pixels[i];
          if (previous) sums[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)] += Math.abs(pixels[i] - previous[i]);
        }
      }
      for (let i = 0; i < CELLS; i += 1) cell[i] = Math.min(255, Math.round(sums[i] / (CELL * CELL)));
      for (let i = 0; i < SIG_SIZE; i += 1) sig[i] = Math.round(sigSums[i] / (sigCell * sigCell));
      cells.push(cell);
      sigs.push(sig);
      previous = Uint8Array.from(pixels);
    },
    done()             {
      const count = cells.length;
      const cell = new Uint8Array(count * CELLS);
      const sig = new Uint8Array(count * SIG_SIZE);
      for (let i = 0; i < count; i += 1) {
        cell.set(cells[i], i * CELLS);
        sig.set(sigs[i], i * SIG_SIZE);
      }
      return { count, cell, sig };
    },
  };
}

/** Fractions of the frame from its top left: [x, y, width, height]. */

function median(values          ) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const round3 = (value        ) => Math.round(value * 1000) / 1000;

function cellBox(cells                  )      {
  let x0 = GRID, y0 = GRID, x1 = -1, y1 = -1;
  for (const c of cells) {
    const x = c % GRID, y = Math.floor(c / GRID);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [x0 / GRID, y0 / GRID, (x1 - x0 + 1) / GRID, (y1 - y0 + 1) / GRID].map(round3)       ;
}

function overlap(a     , b     ) {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a[2] * a[3] + b[2] * b[3] - w * h);
}

/** Cuts, shots, looks, events and caption bands from frame signatures. */
export function analyzeSignatures(s            , fps        )           {
  const n = s.count;
  const change = new Float32Array(n);
  const share = new Float32Array(n);
  for (let f = 1; f < n; f += 1) {
    let sum = 0, on = 0;
    for (let c = 0; c < CELLS; c += 1) {
      const v = s.cell[f * CELLS + c];
      sum += v;
      if (v >= CELL_ON) on += 1;
    }
    change[f] = sum / CELLS;
    share[f] = on / CELLS;
  }
  const distance = (a        , b        ) => {
    const i = Math.max(0, Math.min(n - 1, a)) * SIG_SIZE, j = Math.max(0, Math.min(n - 1, b)) * SIG_SIZE;
    let sum = 0;
    for (let k = 0; k < SIG_SIZE; k += 1) sum += Math.abs(s.sig[i + k] - s.sig[j + k]);
    return sum / SIG_SIZE;
  };

  // Whole-frame changes, grouped into runs of consecutive frames.
  const whole = (f        ) => (change[f] >= CUT_CHANGE && share[f] >= CUT_SHARE) || (change[f] >= SLOW_CHANGE && share[f] >= SLOW_SHARE);
  const longRun = Math.max(6, Math.round(fps * 1.5));
  const found                = [];
  const taken = new Uint8Array(n);
  const spike = (f        ) =>
    change[f] >= 20 && share[f] >= CUT_SHARE && change[f] >= 3 * Math.max(change[f - 1] ?? 0, change[f + 1] ?? 0, 1) && distance(f - 1, f) >= DIFFERENT;
  for (let f = 1; f < n; f += 1) {
    if (!whole(f)) continue;
    let end = f;
    while (end + 1 < n && whole(end + 1)) end += 1;
    const length = end - f + 1;
    let peak = f;
    for (let k = f; k <= end; k += 1) if (change[k] > change[peak]) peak = k;
    const spikes           = [];
    for (let k = f; k <= end; k += 1) if (spike(k)) spikes.push(k);
    if (length <= 2) {
      if (distance(f - 1, end) >= DIFFERENT) found.push({ frame: peak, kind: "cut" });
      else if (change[peak] >= 20) found.push({ frame: f, kind: "flash", endFrame: end });
    } else if (spikes.length) {
      for (const k of spikes) found.push({ frame: k, kind: "cut" });
    } else if (length <= longRun && distance(f - 1, end) >= DIFFERENT) {
      // A hard cut that opens a run of motion is still a cut.
      if (change[f] >= 20 && change[f] >= 2 * median(Array.from(change.subarray(f + 1, end + 1)))) found.push({ frame: f, kind: "cut" });
      else found.push({ frame: f, kind: "transition", endFrame: end + 1 });
    }
    for (let k = f; k <= end; k += 1) taken[k] = 1;
    f = end;
  }
  // A picture that comes back within a few frames was a flash, not two cuts.
  const merged                = [];
  for (let i = 0; i < found.length; i += 1) {
    const a = found[i], b = found[i + 1];
    if (a.kind === "cut" && b?.kind === "cut" && b.frame - a.frame <= FLASH_FRAMES && distance(a.frame - 1, b.frame) < SAME) {
      merged.push({ frame: a.frame, kind: "flash", endFrame: b.frame });
      i += 1;
    } else merged.push(a);
  }
  // Animation drawn every second or third frame steps like a row of cuts: it is one transition.
  const cuts                = [];
  for (let i = 0; i < merged.length; i += 1) {
    let j = i;
    while (merged[j].kind === "cut" && merged[j + 1]?.kind === "cut" && merged[j + 1].frame - merged[j].frame <= STEP_FRAMES) j += 1;
    if (j === i) { cuts.push(merged[i]); continue; }
    const first = merged[i].frame, last = merged[j].frame;
    if (distance(first - 1, last) >= DIFFERENT) cuts.push({ frame: first, kind: "transition", endFrame: last + 1 });
    i = j;
  }

  const bounds = [0, ...cuts.filter((c) => c.kind !== "flash" && c.frame > 0 && c.frame < n).map((c) => c.frame), n];
  const ranges = bounds.slice(0, -1).map((start, i) => ({ start, end: bounds[i + 1] })).filter((r) => r.end > r.start);

  // Looks: shots whose middle frames match.
  const looks                                                    = [];
  const shotLook           = [];
  ranges.forEach((range, index) => {
    const middle = Math.floor((range.start + range.end) / 2);
    const look = looks.find((l) => distance(l.middle, middle) < LOOK_DISTANCE);
    if (look) look.shots.push(index);
    else looks.push({ id: `L${looks.length + 1}`, shots: [index], middle });
    shotLook.push((look ?? looks[looks.length - 1]).id);
  });
  const shots                 = ranges.map((range, i) => ({ id: `s${i + 1}`, startFrame: range.start, endFrameExclusive: range.end, look: shotLook[i] }));

  // Events: cells that change far more than they usually do in their shot, outside whole-frame changes.
  const flashFrames = new Uint8Array(n);
  for (const cut of cuts) if (cut.kind === "flash") for (let k = cut.frame; k <= (cut.endFrame ?? cut.frame); k += 1) flashFrames[k] = 1;
  const bursts                                                                          = [];
  for (const range of ranges) {
    const limit = new Float32Array(CELLS);
    for (let c = 0; c < CELLS; c += 1) {
      const values           = [];
      for (let f = range.start + 1; f < range.end; f += 1) values.push(s.cell[f * CELLS + c]);
      limit[c] = Math.max(CELL_ON, 3 * median(values));
    }
    let open                                 = null;
    for (let f = range.start + 1; f < range.end; f += 1) {
      if (taken[f] || flashFrames[f]) continue;
      const on           = [];
      let peak = 0;
      for (let c = 0; c < CELLS; c += 1) {
        const v = s.cell[f * CELLS + c];
        if (v >= limit[c]) { on.push(c); peak = Math.max(peak, v); }
      }
      if (on.length < 2 && peak < 30) continue;
      if (open && f - open.last <= EVENT_GAP + 1) {
        open.last = f;
        open.strength = Math.max(open.strength, peak);
        for (const c of on) open.cells.add(c);
      } else {
        open = { frame: f, last: f, cells: new Set(on), strength: peak };
        bursts.push(open);
      }
    }
  }
  const strong = bursts.filter((b) => b.strength >= EVENT_PEAK).map((b) => ({ frame: b.frame, settledFrame: b.last + 1, box: cellBox(b.cells), strength: b.strength }));

  // Bands: short changes that keep returning to the same place (captions, counters, tickers).
  const groups                                       = [];
  for (const event of strong) {
    if (event.settledFrame - event.frame > Math.max(8, fps / 3) || event.box[2] * event.box[3] > 0.3) continue;
    const group = groups.find((g) => overlap(g.box, event.box) >= 0.4);
    if (group) group.items.push(event);
    else groups.push({ box: event.box, items: [event] });
  }
  const inBand = new Set                         ();
  const bands                 = [];
  for (const group of groups) {
    if (group.items.length < BAND_MIN_EVENTS) continue;
    for (const item of group.items) inBand.add(item);
    bands.push({ id: `b${bands.length + 1}`, box: group.box, frames: group.items.map((item) => item.frame) });
  }
  const events = strong
    .filter((event) => !inBand.has(event))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, MAX_EVENTS)
    .sort((a, b) => a.frame - b.frame)
    .map((event, i) => ({ id: `e${i + 1}`, ...event }));

  const step = Math.max(1, Math.round(fps / 2));
  let rhythm = "";
  for (let f = 0; f < n; f += step) {
    let peak = 0;
    for (let k = f; k < Math.min(n, f + step); k += 1) peak = Math.max(peak, change[k]);
    rhythm += String(Math.min(9, Math.round(Math.log2(1 + peak) * 1.3)));
  }

  return {
    cuts,
    shots,
    looks: looks.map((look) => {
      const longest = [...look.shots].sort((a, b) => ranges[b].end - ranges[b].start - (ranges[a].end - ranges[a].start))[0];
      return { id: look.id, shots: look.shots.map((i) => `s${i + 1}`), example: `s${longest + 1}` };
    }),
    events,
    bands,
    rhythm,
  };
}
