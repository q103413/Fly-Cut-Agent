import { analyzeSignatures, GRID } from './measure.mjs';

const rounded = value => Math.round(value * 1000) / 1000;

function mean(array, start, end) {
  let total = 0;
  for (let i = start; i < end; i++) total += array[i];
  return total / Math.max(1, end - start);
}

/** Convert Agentcut frame ranges to seconds and derive shot descriptors for matching. */
export function summarize(signatures, fps) {
  if (!signatures.count || !(fps > 0)) throw new Error('未读取到有效视频帧');
  const { cuts, shots, rhythm } = analyzeSignatures(signatures, fps);
  const time = frame => rounded(frame / fps);
  const cutByFrame = new Map(cuts.map(cut => [cut.frame, cut]));
  const cells = GRID * GRID;
  const size = signatures.sig.length / signatures.count;
  const segments = shots.map(({startFrame: a, endFrameExclusive: b, look}) => {
    // Exclude the cut itself when scoring how much motion there is within a shot.
    const change = mean(signatures.cell, (a + 1) * cells, b * cells);
    const luma = mean(signatures.sig, a * size, b * size);
    return {
      start: time(a), end: time(b), look,
      motion: rounded(Math.min(1, Math.log2(1 + change) / 6)),
      brightness: rounded(luma / 255),
      kind: cutByFrame.get(a)?.kind ?? 'start'
    };
  });
  return {
    duration: time(signatures.count), cuts: segments.map(s => s.start),
    shots: segments, rhythm, fps,
    flashes: cuts.filter(c => c.kind === 'flash').map(c => time(c.frame))
  };
}
