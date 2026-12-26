// Shared by the standalone browser and FFmpeg editions.
import { templateSlots, checkRhythm, referenceInfo } from './rhythm.mjs';
import { effects, intensityOf, matchEffect } from './motion.mjs';
export { effects };
const rate = 25,
  snap = (t) => Math.round(t * rate) / rate;
export const sizes = { '16:9': [1280, 720], '3:2': [1080, 720], '4:3': [960, 720], '3:4': [810, 1080], '1:1': [960, 960], '9:16': [720, 1280], '4:5': [864, 1080] };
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
        shotStart: shot.start, shotEnd: end,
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
// Keep sampled intervals contiguous within a camera take. Never cross a detected cut.
// Long target shots need the whole take, shorter ones can use individual scored sections.
function sourceWindows(items, span) {
  if (!span) return items;
  const windows = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i], next = items[i + 1];
    if (item.shotEnd == null) { windows.push(item); continue; }
    const first = items[i-1]?.shotStart !== item.shotStart;
    if (span > 3 && !first) continue;
    const start = first ? snap(item.shotStart) : item.start;
    const end = span <= 3 && next?.shotStart === item.shotStart ? next.start : snap(item.shotEnd);
    windows.push({ ...item, start, end });
  }
  return windows;
}
function select(slots, pool, limit, effect, candidates, { longestFirst = false, flexible = false } = {}) {
  // Scene templates have flexible timings. A few leftover frames should not become a flash cut.
  // References and manually authored templates keep their deliberate three-frame cuts.
  const minShot = 12 / rate;
  const used = new Map(),
    counts = new Map(),
    clips = [];
  let elapsed = 0;
  const order = slots.map((_, i) => i);
  const length = i => slots[i].end - slots[i].start;
  if (longestFirst) order.sort((a, b) => length(b) - length(a));
  for (const index of order) {
    const slot = slots[index];
    const want = snap(Math.min(slot.end - slot.start, limit - elapsed));
    if (want < 0.12) {
      if (limit - elapsed < 0.12) break;
      continue;
    }
    let best = null;
    for (const p of pool) {
      const { m } = p;
      if (m.type === 'image' && counts.has(m.id) && flexible) continue;
      const start = used.get(p) ?? p.start;
      const remaining = Math.floor((Math.min(p.end, m.sourceDuration) - start) * 25 + 0.0001) / 25;
      if (remaining < 0.12) continue;
      if (flexible && clips.length && Math.min(want, remaining) < minShot) continue;
      const similarity = slot.vec.reduce((sum, v, i) => sum + v * p.vec[i], 0);
      const motion = Math.abs(slot.motion - p.motion),
        light = Math.abs(slot.brightness - p.brightness);
      const score =
        (slot.vec.length ? similarity : 0) * 0.82 +
        (flexible && !clips.length && slot.motion >= .5 && m.type === 'video' ? Math.min(.48, p.motion * 1.5) : 0) +
        p.quality * 0.22 -
        (slot.vec.length ? motion * 0.23 + light * 0.18 : 0) +
        Math.min(1, remaining / want) * 0.55 -
        (counts.get(m.id) || 0) * 0.17 -
        (m.type === 'image' && counts.has(m.id) ? 2 : 0) -
        (clips.at(-1)?.id === m.id ? 0.32 : 0);
      const fits = flexible ? remaining >= minShot : remaining >= want;
      if (!best || (fits && !best.fits) || (fits === best.fits && score > best.score))
        best = { score, p, start, remaining, similarity, motion, fits };
    }
    if (!best) break;
    const { p, start, remaining, similarity, motion } = best;
    let duration = snap(Math.min(remaining, want));
    if (flexible && remaining - duration < minShot) {
      // Keep a short tail with the same take, without crossing its detected end or the user limit.
      duration = snap(Math.min(remaining, limit - elapsed));
    }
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
      effect: effect === 'match' ? (slot.effect || matchEffect(slot.kind)) : effect,
      reason,
    });
    candidates.push({ clip: clips.at(-1), feature: p, index });
    elapsed = snap(elapsed + duration);
    if (elapsed >= limit - 0.03) break;
  }
  if (!clips.length) throw Error('素材太短，无法组成剪辑，请补充镜头');
  if (flexible) {
    // Consecutive extracts from the same file should not jump backwards in source time.
    for (let first = 0; first < clips.length;) {
      let end = first + 1;
      while (end < clips.length && clips[end].id === clips[first].id) end++;
      if (end > first + 1) {
        const run = candidates.slice(first, end).sort((a,b) => a.clip.start - b.clip.start);
        candidates.splice(first, run.length, ...run);
        clips.splice(first, run.length, ...run.map(c => c.clip));
      }
      first = end;
    }
  }
  if (longestFirst) {
    candidates.sort((a, b) => a.index - b.index);
    return candidates.map(c => c.clip);
  }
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
    if (duration < 0.12) continue;
    candidates.push({ feature, clip: { id: m.id, start, duration, effect } });
  }
}
export function createPlanner({ load, describe, frame }) {
  return async function plan(input, getMedia, cache, progress, signal, models) {
    const { ids, mode, choice, ref, ratio, effect, limit, template } = input;
    if (input.analyzeOnly === true) {
      const video = await getMedia(ref);
      if (video.type !== 'video') throw Error('请选择视频作为同款参考');
      await load();
      return referenceInfo(await describe(video, cache, true, signal));
    }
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
    if (mode === 2 && template) {
      slots = templateSlots(template);
      title = String(template.name || '个人模板').slice(0, 36);
      note = '按个人模板的 ' + slots.length + ' 个镜头匹配节奏';
    } else if (mode) {
      const m = await getMedia(mode === 1 ? 'r' + choice : ref);
      if (m.type !== 'video') throw Error('参考素材需要是视频');
      media = media.filter((asset) => asset.id !== m.id);
      if (!media.length) throw Error('参考片不能同时作为成片素材，请添加其他素材');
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
    if (mode && limit) {
      slots = slots.filter(s => Math.round((limit - s.start) * rate) >= 3).map(s => ({ ...s, end: Math.min(s.end, limit) }));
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
    let clips = select(slots, pool, limit || 60, effect, candidates, { flexible: mode === 0 });
    // Keep normal chronological matching if it fits. On a shortage try reserving the
    // longest intervals first, then restore the original reference order.
    if (mode && checkRhythm(slots, clips).length) {
      const retry = [];
      const alternative = select(slots, pool, limit || 60, effect, retry, { longestFirst:true });
      if (checkRhythm(slots, alternative).length < checkRhythm(slots, clips).length) {
        clips = alternative;
        candidates.splice(0, candidates.length, ...retry);
      }
    }
    let planning = { mode: 'builtin' }, scorePick;
    const original = !!input.voiceId || (!input.muted && media.some(m => m.hasAudio));
    if (input.assist?.id && models) {
      extendCandidates(candidates, pool, effect === 'match' ? 'cut' : effect);
      const result = await models.assist(
        input.assist,
        {
          candidates,
          lockRhythm: !!mode && input.lockRhythm === true,
          slots,
          reference,
          scene: mode === 2 ? '上传同款' : title,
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
      planning = result.planning;
      if (result.clips) {
        if (!mode || !input.lockRhythm || !checkRhythm(slots, result.clips).length) clips = result.clips;
        else planning = { mode: 'fallback', message: '模型修改了目标切点，已保留本地节奏方案' };
      }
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
    let needsReview = false;
    if (mode) {
      const missing = checkRhythm(slots, clips).filter(i => i <= slots.length);
      needsReview = missing.length > 0;
      if (missing.length) {
        const need = Math.max(...missing.map(i => slots[i - 1].end - slots[i - 1].start));
        note += '。第 ' + missing.join('、') + ' 镜时长不足，建议补充至少 ' + need.toFixed(2) + ' 秒的连续画面或图片';
      }
      const images = new Set(media.filter(m => m.type === 'image').map(m => m.id));
      const stills = clips.filter(c => images.has(c.id));
      if (new Set(stills.map(c => c.id)).size < stills.length) {
        needsReview = true;
        note += '。有图片重复使用，建议补充不同画面';
      }
    }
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
      ...(mode ? { needsReview,
        referenceShots: slots.map(({ start, end, kind }) => ({ start, end, kind })) } : {}),
      clips,
      // Send only bounded source ranges to the editor, never embeddings or disk paths.
      alternatives: pool.map(p => ({ id: p.m.id, start: p.start, end: p.end,
        quality: Math.round(p.quality * 100), motion: Math.round(p.motion * 100) })),
      note,
      planning,
      media: media.map(({ path, ...m }) => m),
    };
  };
}
