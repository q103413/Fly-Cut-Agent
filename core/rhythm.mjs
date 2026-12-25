import { effects } from './motion.mjs';

// Templates carry only a timing sheet, never file paths, original frames or audio.
export function templateSlots(template) {
  if (!Array.isArray(template?.clips) || !template.clips.length || template.clips.length > 60)
    throw Error('模板需要 1 到 60 个镜头');
  let cursor = 0;
  return template.clips.map(({ frames, effect }, i) => {
    if (!Number.isInteger(frames) || frames < 3 || cursor + frames > 1500 || !effects.includes(effect))
      throw Error('模板时长或转场无效');
    const start = cursor / 25;
    cursor += frames;
    return { start, end: cursor / 25, effect, motion: .35, brightness: .5, vec: [],
      kind: !i ? 'start' : effect === 'fade' ? 'transition' : effect === 'whip' ? 'flash' : 'cut' };
  });
}

export function referenceInfo({ items, cutCount }) {
  const mean = (shots, value) => shots.reduce((n, s) => n + value(s), 0) / shots.length;
  const duration = s => s.end - s.start;
  const half = Math.max(1, Math.floor(items.length / 2));
  const first = mean(items.slice(0, half), duration), last = mean(items.slice(-half), duration);
  const motion = mean(items, s => s.motion), light = mean(items, s => s.brightness);
  const kinds = { cut: '硬切', transition: '渐变', flash: '闪变' };
  const transitions = [...new Set(items.slice(1).map(s => kinds[s.kind] || '硬切'))];
  return {
    count: items.length, detected: cutCount, duration: items.at(-1).end,
    longest: Math.max(...items.map(duration)),
    rhythm: items.length === 1 ? '连续长镜' : first > last * 1.35 ? '前慢后快' :
      last > first * 1.35 ? '前快后慢' : mean(items, duration) < 1.2 ? '密集快切' : '均匀节奏',
    picture: (light < .36 ? '暗调' : light > .62 ? '明亮' : '中间调') +
      (motion > .55 ? ' · 运动感强' : motion < .22 ? ' · 画面平稳' : ' · 适度运动'),
    transitions: transitions.join('、') || '无转场',
    shots: items.map(({ start, end, kind }) => ({ start, end, kind })),
  };
}

// Compare the complete cut sheet, including the tail and any missing shots.
export function checkRhythm(slots, clips) {
  const issues = [];
  for (const [i, slot] of slots.entries()) {
    const frames = Math.round((slot.end - slot.start) * 25);
    if (frames !== Math.round((clips[i]?.duration || 0) * 25)) issues.push(i + 1);
  }
  if (clips.length > slots.length) issues.push(slots.length + 1);
  return issues;
}
