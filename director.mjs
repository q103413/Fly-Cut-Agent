import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { analyze } from './style/analyze.mjs';
import net from './vendor/net.cjs';

const exec = promisify(execFile);
const ff = process.env.FFMPEG_PATH || 'ffmpeg';
const formats =
  'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,flv,mpeg,mpegts,asf,ogg,mxf,h264,hevc,image2,jpeg_pipe,png_pipe,webp_pipe,bmp_pipe';
const safe = ['-protocol_whitelist', 'file', '-format_whitelist', formats];
const rate = 25,
  snap = (t) => Math.round(t * rate) / rate;
const root = import.meta.dirname;
export const sizes = { '16:9': [1280, 720], '1:1': [960, 960], '9:16': [720, 1280] };
export const effects = ['fly', 'spin', 'fade', 'cut'];
export const themes = [
  '旅行大片',
  '极限运动',
  '日常记录',
  '美食探店',
  '城市夜景',
  '产品广告',
  '追浪假期',
  '极速狂飙',
  '夏日派对',
];
const patterns = [
  [2.4, 1.8, 2, 1.4, 2.8],
  [1, 0.64, 0.8, 1.32, 0.92],
  [3, 2.4, 2.8, 2.2],
  [1.4, 2, 1.24, 1.8],
  [1.8, 1.28, 2.2, 1.64],
  [1.52, 1, 1.2, 2.4],
];
const motions = [0.3, 0.72, 0.16, 0.35, 0.48, 0.24];
export async function frame(m, time, thumb = false, signal) {
  const { stdout } = await exec(
    ff,
    [
      '-nostdin',
      '-v',
      'error',
      ...safe,
      ...(m.type === 'video' ? ['-ss', String(Math.max(0, time))] : []),
      '-threads',
      '2',
      '-i',
      m.path,
      '-frames:v',
      '1',
      '-vf',
      thumb ? 'scale=384:240:force_original_aspect_ratio=increase,crop=384:240' : 'scale=224:224:flags=area',
      '-threads',
      '1',
      ...(thumb ? ['-c:v', 'mjpeg', '-f', 'image2pipe'] : ['-pix_fmt', 'rgb24', '-f', 'rawvideo']),
      'pipe:1',
    ],
    { encoding: 'buffer', signal, timeout: 40000, windowsHide: true },
  );
  if (thumb ? stdout.length < 30 : stdout.length !== 224 * 224 * 3)
    throw Error('无法读取视频画面，请换用标准 MP4 或 JPG');
  return stdout;
}
export async function inspect(path, id, name, size, thumb) {
  const { stdout } = await exec(
    process.env.FFPROBE_PATH || 'ffprobe',
    [
      '-v',
      'error',
      ...safe,
      '-show_entries',
      'format=duration,format_name:stream=codec_type,codec_name,width,height,duration:stream_side_data=rotation',
      '-of',
      'json',
      path,
    ],
    { timeout: 25000, windowsHide: true },
  );
  const { streams, format } = JSON.parse(stdout);
  const video = streams.find((s) => s.codec_type === 'video');
  if (!video?.width || video.width * video.height > 40000000) throw Error('未检测到有效画面，或分辨率过高');
  const still = /pipe|image2/.test(format.format_name);
  const duration = still ? 60 : Number(video.duration || format.duration);
  if (!Number.isFinite(duration) || duration < 0.16 || duration > 600.01)
    throw Error('支持 0.16 秒到 10 分钟的素材');
  const portrait = Math.abs(video.side_data_list?.find((v) => v.rotation)?.rotation || 0) % 180 === 90;
  const m = {
    id,
    name,
    size,
    type: still ? 'image' : 'video',
    sourceDuration: duration,
    sourceWidth: portrait ? video.height : video.width,
    sourceHeight: portrait ? video.width : video.height,
    hasAudio: streams.some((s) => s.codec_type === 'audio'),
  };
  await writeFile(thumb, await frame({ ...m, path }, 0, true));
  return m;
}
function sample(all, n) {
  if (all.length <= n) return all;
  return Array.from({ length: n }, (_, i) => all[Math.floor((i * (all.length - 1)) / (n - 1))]);
}
async function describe(m, cache, reference = false, signal) {
  const key = join(cache, m.id + (reference ? '-ref' : '-src') + '.features');
  try {
    return JSON.parse(await readFile(key, 'utf8'));
  } catch {}
  const still = m.type === 'image';
  const stats = still
    ? { shots: [{ start: 0, end: 60, motion: 0 }], cuts: [0] }
    : await analyze(m.path, { signal });
  let list = [];
  for (const shot of stats.shots) {
    if (reference && shot.start >= 60) break;
    const end = Math.min(shot.end, m.sourceDuration);
    if (end - shot.start < 0.12) continue;
    const n = reference || still ? 1 : Math.max(1, Math.floor((end - shot.start) / 3));
    for (let i = 0; i < n; i++) {
      const start = snap(shot.start + ((end - shot.start) * i) / n);
      list.push({ ...shot, start, end: snap(shot.start + ((end - shot.start) * (i + 1)) / n) });
    }
  }
  list = reference ? list.slice(0, 36) : sample(list, 10);
  const items = [];
  for (const shot of list) {
    signal?.throwIfAborted();
    const raw = await frame(m, still ? 0 : (shot.start + shot.end) * 0.5).catch(() => frame(m, 0));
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
    items.push({ ...shot, brightness: mean, quality, vec: net.embed(raw) });
  }
  if (!items.length) throw Error('没有可匹配的有效镜头');
  const result = { items, cutCount: stats.cuts.length };
  await writeFile(key, JSON.stringify(result));
  return result;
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
      if (!best || score > best.score) best = { score, p, start, remaining, similarity, motion };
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
    clips.push({ id: p.m.id, start: p.m.type === 'image' ? 0 : start, duration, effect, reason });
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
export async function plan(input, getMedia, cache, progress, signal, models) {
  const { ids, mode, choice, ref, ratio, effect, limit } = input;
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 24 ||
    !Object.hasOwn(sizes, ratio) ||
    !effects.includes(effect) ||
    ![0, 1, 2].includes(mode) ||
    ![0, 15, 30, 60].includes(limit)
  )
    throw Error('检查素材数量、比例和时长');
  const media = await Promise.all([...new Set(ids)].map((id) => getMedia(id)));
  const [width, height] = sizes[ratio];
  let title,
    slots = [],
    reference,
    note;
  progress(0.04, '加载本地视觉模型');
  await net.load(join(root, 'models'));
  progress(0.1, mode ? '分析参考视频的切点与运动幅度' : '读取场景的节奏与画面特征');
  if (mode) {
    if (mode === 1 && ![0, 1, 2].includes(choice)) throw Error('请选择参考样片');
    const m = await getMedia(mode === 1 ? 'r' + choice : ref);
    if (m.type !== 'video') throw Error('参考素材需要是视频');
    const { items, cutCount } = await describe(m, cache, true, signal);
    slots = items;
    reference = m;
    title = mode === 1 ? themes[6 + choice] : m.name.replace(/\.[^.]+$/, '').slice(0, 26) || '自定义参考';
    note =
      '参考片识别出 ' +
      cutCount +
      ' 个镜头' +
      (items.length < cutCount ? '，按顺序取前 ' + items.length + ' 个有效镜头' : '');
  } else {
    if (!Number.isInteger(choice) || !patterns[choice]) throw Error('请选择预设');
    const { items } = await describe(await getMedia('p' + choice), cache, false, signal);
    const times = patterns[choice];
    const n =
      limit && media.length > 1
        ? 36
        : Math.min(18, Math.max(media.length, media.some((m) => m.type === 'video') ? 6 : 1));
    for (let i = 0; i < n; i++)
      slots.push({ ...items[0], motion: motions[choice], end: times[i % times.length] });
    title = themes[choice];
    note = '按场景节奏、画面相似度和清晰度选取';
  }
  const pool = [];
  for (const [i, m] of media.entries()) {
    signal.throwIfAborted();
    progress(0.2 + (0.7 * i) / media.length, '分析素材 ' + (i + 1) + ' / ' + media.length, m.id);
    const { items } = await describe(m, cache, false, signal);
    pool.push(...items.map((p) => ({ ...p, m })));
  }
  progress(0.9, '匹配镜头并编排时间线');
  const candidates = [];
  let clips = select(slots, pool, limit || 60, effect, candidates);
  let planning = { mode: 'builtin' };
  if (input.assist?.id && models) {
    extendCandidates(candidates, pool, effect);
    const result = await models.assist(
      input.assist,
      {
        candidates,
        slots,
        reference,
        scene: mode === 2 ? '上传参考' : title,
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
  }
  signal.throwIfAborted();
  return { title, width, height, fps: rate, clips, note, planning, media: media.map(({ path, ...m }) => m) };
}
