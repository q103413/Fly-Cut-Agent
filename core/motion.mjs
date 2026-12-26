// Keep all renderers and the portable project on the same frame clock.
export const effects = ['fly', 'spin', 'fade', 'cut', 'zoom', 'whip', 'magnet', 'vortex'];
const levels = { soft: 0.55, normal: 1, bold: 1.45 };

export function intensityOf(level = 'normal') {
  if (typeof level !== 'string' || !Object.hasOwn(levels, level)) throw Error('请选择特效强度');
  return level;
}

export function motion(effect, count, fps, level) {
  const power = levels[intensityOf(level)];
  const duration = effect === 'whip' ? 0.28 : ['magnet','vortex'].includes(effect) ? 0.64 : 0.48;
  return {
    frames: Math.max(1, Math.round(Math.min(duration * fps * power, count * 0.48))),
    degrees: (effect === 'spin' ? 160 : effect === 'vortex' ? 82 : 12) * power,
    arc: 0.16 * power,
    zoom: 0.36 * power,
  };
}

// Agentcut distinguishes hard cuts, gradual transitions and brief flashes.
// Approximate flashes with a fast slide, without adding strobing light.
export function matchEffect(kind) {
  if (kind === 'transition') return 'fade';
  if (kind === 'flash') return 'whip';
  return 'cut';
}
