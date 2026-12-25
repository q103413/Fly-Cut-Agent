import '../public/catalog.js';

export const { scenes, hits, covers, posts, music, recommendMusic, soundSettings, sheet } = globalThis.FlyCutCatalog;

export function postOf(value = 'none') {
  if (typeof value !== 'string' || !Object.hasOwn(posts, value)) throw Error('请选择有效的后期特效');
  return value;
}

export function postStrength(intensity) {
  return intensity === 'soft' ? .45 : intensity === 'bold' ? 1 : .76;
}
