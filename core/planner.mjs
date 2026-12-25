// Shared by the standalone browser and FFmpeg editions.
import { effects, intensityOf, matchEffect } from './motion.mjs';
export { effects };
const rate = 25,
  snap = (t) => Math.round(t * rate) / rate;
export const sizes = { '16:9': [1280, 720], '1:1': [960, 960], '9:16': [720, 1280], '4:5': [864, 1080] };
import { covers, scenes, hits, music, postOf, recommendMusic, soundSettings } from './catalog.mjs';
import { musicMatches } from './music.mjs';
export const themes = covers.map((item) => item.name);
function sample(all, n) {
  if (all.length <= n) return all;
  return Array.from({ length: n }, (_, i) => all[Math.floor((i * (all.length - 1)) / (n - 1))]);
}
export async function describeShots(m, stats, reference, signal, frame, embed) {
  // Generated samples have exact cut sheets. Keep the measured motion and
  // visual embeddings but avoid splitting a lens flare or losing a soft cut.
  const sampleInfo = reference && /^r\d+$/.test(m.id) && hits[Number(m.id.slice(1))];
  if (sampleInfo?.frames) {
    let cursor = 0;
    const shots = sampleInfo.frames.map((length, index) => {
      const start = cursor / rate;
      cursor += length;
      const end = cursor / rate;
      const center = (start + end) / 2;
      const measured = stats.shots.find((s) => s.start <= center && s.end > center);
      const kind = !index ? 'start' : !sampleInfo.transitions.includes(index) ? 'cut' :
        ['film','petals'].includes(sampleInfo.post) ? 'transition' : 'flash';
      return { start, end, kind, motion: measured?.motion ?? 0 };
    });
    stats = { shots, cuts: shots.map(s => s.start) };
  }
  const still = m.type === 'image';
  let list = [];
  for (const shot of stats.shots) {
    if (reference && shot.start >= 60) break;
    const end = Math.min(shot.end, m.sourceDuration, reference ? 60 : Infinity);
    if (end - shot.start < 0.12) continue;
    const n = reference || still ? 1 : Math.max(1, Math.floor((end - shot.start) / 3));
    for (let i = 0; i < n; i++) {
      const start = snap(shot.start + ((end - shot.start) * i) / n);
      const flashIntro = reference && stats.flashes?.some((t) => t >= start && t < Math.min(end, start + 0.32));
      list.push({
        ...shot,
        ...(flashIntro ? { kind: 'flash' } : {}),
        shotStart: shot.start,
        start,
        end: snap(shot.start + ((end - shot.start) * (i + 1)) / n),
      });
    }
  }
  list = reference ? list.slice(0, 36) : sample(list, 10);
  const items = [];
  for (const shot of list) {
    signal?.throwIfAborted();
    const raw = await frame(m, still ? 0 : (shot.start + shot.end) * 0.5, false, signal).catch(() => {
      signal?.throwIfAborted();
      return frame(m, 0, false, signal);
    });
    let sum = 0,
      sq = 0,
      edge = 0,
      last = 0;
    for (let i = 0; i < raw.length; i += 3) {
      const v = (raw[i] + 2 * raw[i + 1] + raw[i + 2]) / 1020;
      sum += v;
      sq += v * v;
      edge += Math.abs(v - last);
      last = v;
    }
    const mean = sum / (224 * 224);
    const contrast = Math.sqrt(Math.max(0, sq / (224 * 224) - mean * mean));
    const quality = Math.min(1, contrast * 3 + (edge / 50176) * 4) * Math.max(0, 1 - Math.abs(0.5 - mean));
    items.push({ ...shot, brightness: mean, quality, vec: await embed(raw) });
  }
  if (!items.length) throw Error('没有可匹配的有效镜头');
  return { items, cutCount: stats.cuts.length };
}
// Keep adjacent analysis windows together for long reference shots. Never
// join different source shots or bridge a skipped section of a long video.
function sourceWindows(items, span) {
  if (span <= 3) return items;
  const windows = [];
  for (const item of items) {
    const previous = windows.at(-1);
    if (previous && previous.shotStart === item.shotStart && previous.end === item.start &&
        previous.end - previous.start < span - 0.001) {
      previous.end = item.end;
    } else windows.push({ ...item });
  }
  return windows;
}
function select(slots, pool, limit, effect, candidates) {
  const used = new Map(),
    counts = new Map(),
    clips = [];
  let elapsed = 0;
  for (const slot of slots) {
    const want = snap(Math.min(slot.end - slot.start, limit - elapsed));
    if (want < 0.16) {
      if (limit - elapsed < 0.16) break;
      continue;
    }
    let best = null;
    for (const p of pool) {
      const { m } = p;
      if (m.type === 'image' && counts.has(m.id) && !slot.kind) continue;
      const start = used.get(p) ?? p.start;
      const remaining = Math.floor((Math.min(p.end, m.sourceDuration) - start) * 25 + 0.0001) / 25;
      if (remaining < 0.16) continue;
      const similarity = slot.vec.reduce((sum, v, i) => sum + v * p.vec[i], 0);
      const motion = Math.abs(slot.motion - p.motion),
        light = Math.abs(slot.brightness - p.brightness);
      const score =
        similarity * 0.82 +
        p.quality * 0.22 -
        motion * 0.23 -
        light * 0.18 +
        Math.min(1, remaining / want) * 0.55 -
        (counts.get(m.id) || 0) * 0.17 -
        (clips.at(-1)?.id === m.id ? 0.32 : 0);
      const fits = !slot.kind || remaining >= want;
      if (!best || (fits && !best.fits) || (fits === best.fits && score > best.score))
        best = { score, p, start, remaining, similarity, motion, fits };
    }
    if (!best) break;
    const { p, start, remaining, similarity, motion } = best;
    const duration = snap(Math.min(remaining, want));
    used.set(p, snap(start + duration));
    counts.set(p.m.id, (counts.get(p.m.id) || 0) + 1);
    const reason =
      similarity > 0.78
        ? '画面特征相近'
        : p.quality < 0.2
          ? '补足镜头时长'
          : motion < 0.15
            ? '运动幅度匹配'
            : p.quality > 0.7
              ? '细节清晰'
              : '节奏匹配';
    clips.push({
      id: p.m.id,
      start: p.m.type === 'image' ? 0 : start,
      duration,
      effect: effect === 'match' ? matchEffect(slot.kind) : effect,
      reason,
    });
    candidates.push({ clip: clips.at(-1), feature: p });
    elapsed = snap(elapsed + duration);
    if (elapsed >= limit - 0.03) break;
  }
  if (!clips.length) throw Error('素材太短，无法组成剪辑，请补充镜头');
  return clips;
}
// Add unused, disjoint intervals so the model can replace shots as well as reorder the local cut.
function extendCandidates(candidates, pool, effect) {
  const chosen = new Set(candidates.map((c) => c.feature));
  const extra = pool.filter((item) => !chosen.has(item)).sort((a, b) => b.quality - a.quality);
  for (const feature of extra) {
    if (candidates.length >= 40) break;
    const { m, start, end } = feature;
    const duration = Math.min(3, Math.floor((Math.min(end, m.sourceDuration) - start) * rate + 1e-5) / rate);
    if (duration < 0.16) continue;
    candidates.push({ feature, clip: { id: m.id, start, duration, effect } });
  }
}
export function createPlanner({ load, describe, frame }) {
  return async function plan(input, getMedia, cache, progress, signal, models) {
    const { ids, mode, choice, ref, ratio, effect, limit } = input;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 24 ||
      !Object.hasOwn(sizes, ratio) ||
      (!effects.includes(effect) && !(mode && effect === 'match')) ||
      ![0, 1, 2].includes(mode) ||
      ![0, 15, 30, 60].includes(limit)
    )
      throw Error('检查素材数量、比例和时长');
    const style = mode === 2 ? null : (mode ? hits : scenes)[choice];
    if (mode !== 2 && (!Number.isInteger(choice) || !style)) throw Error('请选择场景或参考样片');
    const post = postOf(input.post ?? style?.post);
    const intensity = intensityOf(input.intensity);
    let media = await Promise.all([...new Set(ids)].map((id) => getMedia(id)));
    const [width, height] = sizes[ratio];
    let title,
      slots = [],
      reference,
      note;
    progress(0.04, '加载本地视觉模型');
    await load();
    progress(0.1, mode ? '分析参考视频的切点与运动幅度' : '读取场景的节奏与画面特征');
    if (mode) {
      const m = await getMedia(mode === 1 ? 'r' + choice : ref);
      if (m.type !== 'video') throw Error('参考素材需要是视频');
      media = media.filter((asset) => asset.id !== m.id);
      if (!media.length) throw Error('参考片不能同时作为成片素材，请先从左侧移除');
      const { items, cutCount } = await describe(m, cache, true, signal);
      slots = items;
      reference = m;
      title = mode === 1 ? style.name : m.name.replace(/\.[^.]+$/, '').slice(0, 26) || '自定义参考';
      note =
        (m.sourceDuration > 60 ? '参考片前 60 秒识别出 ' : '参考片识别出 ') +
        cutCount +
        ' 个镜头' +
        (items.length < cutCount ? '，按顺序取前 ' + items.length + ' 个有效镜头' : '');
    } else {
      const { items } = await describe(await getMedia('p' + style.cover), cache, false, signal);
      const times = style.times;
      const n =
        limit && media.length > 1
          ? 36
          : Math.min(18, Math.max(media.length, media.some((m) => m.type === 'video') ? 6 : 1));
      for (let i = 0; i < n; i++)
        slots.push({ ...items[0], motion: style.motion, end: times[i % times.length] });
      title = style.name;
      note = '按场景节奏、画面相似度和清晰度选取';
    }
    const pool = [];
    const longest = mode ? Math.min(limit || 60, Math.max(...slots.map((s) => s.end - s.start))) : 0;
    for (const [i, m] of media.entries()) {
      signal.throwIfAborted();
      progress(0.2 + (0.7 * i) / media.length, '分析素材 ' + (i + 1) + ' / ' + media.length, m.id, i);
      const { items } = await describe(m, cache, false, signal);
      pool.push(...sourceWindows(items, longest).map((p) => ({ ...p, m })));
    }
    progress(0.9, '匹配镜头并编排时间线');
    const candidates = [];
    let clips = select(slots, pool, limit || 60, effect, candidates);
    let planning = { mode: 'builtin' }, scorePick;
    const original = !!input.voiceId || (!input.muted && media.some(m => m.hasAudio));
    if (input.assist?.id && models) {
      extendCandidates(candidates, pool, effect === 'match' ? 'cut' : effect);
      const result = await models.assist(
        input.assist,
        {
          candidates,
          slots,
          reference,
          scene: mode === 2 ? '上传参考' : title,
          soundtrack: { music, original },
          ratio,
          limit: limit || 60,
          initial: clips.length,
          frame,
          effects,
        },
        progress,
        signal,
      );
      if (result.clips) clips = result.clips;
      planning = result.planning;
      if (result.score && planning.mode === 'model') {
        const cover = style?.cover ?? -1;
        try {
          [scorePick] = musicMatches({ scenes: [{ cover }], original }, { matches: [{ ...result.score, cover }] });
        } catch {
          // A bad optional recommendation never invalidates a usable shot list.
        }
      }
    }
    signal.throwIfAborted();
    if (post !== 'none') clips = clips.map((clip) => ({ ...clip, post }));
    return {
      title,
      musicCover: style?.cover ?? -1,
      width,
      height,
      fps: rate,
      ...(scorePick && { scorePick }),
      ...soundSettings({ musicTrack: recommendMusic(style), ...input,
        ...(scorePick && input.followMusic === true && !input.musicId && {
          musicTrack: scorePick.track,
          ...(input.followVolume === true && { musicVolume: scorePick.volume }),
        }),
      }),
      intensity,
      ...(mode ? { referenceShots: slots.map(({ start, end, kind }) => ({ start, end, kind })) } : {}),
      clips,
      note,
      planning,
      media: media.map(({ path, ...m }) => m),
    };
  };
}
