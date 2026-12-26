import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { get as httpsGet } from 'node:https';
import { isIP } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { publicLookup, serviceJSON } from '../model.mjs';
import { ModelError, check, text } from './protocol.mjs';

import { audioModels, audioPayload, audioResults } from './audio.mjs';

const cinematic = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
const h3 = 'minimax-h3', kling = 'kling-v4.5-preview';
const imageRatios = ['auto','1:1','16:9','9:16','4:3','3:4','3:2','2:3','5:4','4:5','2:1','1:2','21:9','9:21'];
function midjourney(input, config) {
  const botType = input.mode ?? input.botType;
  const aspectRatio = input.ratio ?? input.aspectRatio;
  check(config.ratios.includes(aspectRatio), 'Midjourney 画幅无效');
  const params = { botType, aspectRatio, n: 1 };
  for (const [key, options, fallback] of [
    ['quality', ['0.25','0.5','1','2'], '1'],
    ['stylize', ['0','50','100','250','500','750','1000'], '100'],
    ['chaos', ['0','25','50','75','100'], '0'],
    ['style', ['', 'raw'], ''],
    ['version', ['', '9','8.2','8.1','7'], ''],
  ]) {
    if (key === 'version' && botType === 'NIJI_JOURNEY') continue;
    const value = input[key] ?? fallback;
    check(options.includes(value), 'Midjourney 参数无效 · ' + key);
    if (value) params[key] = value;
  }
  return params;
}
function imageParams(input, config) {
  if (config.id === 'mj_imagine') return midjourney(input, config);
  const { ratio, resolution, quality, version, background, size, complexity, format } = input;
  check(['flare','sunburst'].includes(version) && ['auto','opaque','transparent'].includes(background)
    && ['auto','low','medium','high','xhigh','max'].includes(quality), '图片版本、背景或画质无效');
  const params = { version, quality, background };
  if (config.id === 'gpt-image-2.6') {
    check(['low','medium','high'].includes(complexity) && ['png','jpeg','webp','svg','gif'].includes(format),
      '图片复杂度或输出格式无效');
    check(background !== 'transparent' || ['png','webp'].includes(format), '透明背景请选 PNG 或 WebP');
    Object.assign(params, { complexity, output_format: format });
    if (format === 'gif') {
      check(['4','6','9','12','16'].includes(input.frames) && ['100','200','300','500','1000'].includes(input.frameMs),
        'GIF 帧数或时长无效');
      return { ...params, frame_count: input.frames, frame_duration_ms: input.frameMs };
    }
  }
  if (size) {
    const [w,h] = String(size).split('x').map(Number);
    check(size === 'auto' || (/^\d{2,5}x\d{2,5}$/.test(size) && !(w%16) && !(h%16) && w/h >= 1/3 &&
      w/h <= 3 && w*h >= 655360 && w*h <= 8294400), '请用 1536x864 这样的尺寸，宽高为 16 的倍数，长宽比不超过 3，像素总数 655360 至 8294400');
    params.size = size;
  } else {
    const custom = config.id === 'gpt-image-2.5' && /^\d{1,5}:\d{1,5}$/.test(ratio);
    const [w,h] = String(ratio).split(':').map(Number);
    check((config.ratios.includes(ratio) || (custom && w/h >= 1/3 && w/h <= 3)) &&
      config.resolutions.includes(resolution) && (ratio === 'auto') === (resolution === 'auto'), '请核对图片比例与分辨率');
    Object.assign(params, { aspect_ratio: ratio, resolution });
  }
  return params;
}
export const generationModels = [
  ...['2.5','2.6'].map((v) => ({ id: 'gpt-image-' + v, name: 'GPT Image ' + v, image: true,
    ratios: imageRatios, resolutions: ['1K','2K','4K','auto'], modes: [{ name: v === '2.5' ? '多图融合 · 透明背景' : '位图 · SVG · GIF', max: 16 }] })),
  { id: 'mj_imagine', name: 'Midjourney', image: true,
    ratios: ['1:1','16:9','9:16','4:3','3:4','3:2','2:3','4:5','5:4','21:9'], resolutions: [],
    modes: [{ id: 'MID_JOURNEY', name: 'MJ 写实', max: 4 }, { id: 'NIJI_JOURNEY', name: 'Niji 动漫', max: 4 }] },
  { id: 'muse-video', name: 'Muse Video', ratios: ['16:9', '9:16'], resolutions: ['720p'], min: 4, max: 30,
    modes: [{ name: '文生 / 单图参考', max: 1 }] },
  { id: 'grok-imagine-video-1.5-preview', name: 'Grok Video 3.5', ratios: ['16:9', '9:16', '1:1', '3:2', '2:3'],
    resolutions: ['720p', '480p'], min: 1, max: 15, modes: [{ name: '首帧生视频', min: 1, max: 1 }] },
  { id: h3, name: 'MiniMax H3', ratios: ['adaptive', ...cinematic], resolutions: ['768P','1080P','2K','4K'], min: 4, max: 15,
    modes: [{ id: 'shouweizhen', name: '文生 / 首尾帧', max: 2 }, { id: 'cankaosheng', name: '多模态参考', max: 9 }] },
  { id: kling, name: '可灵 V4.5', ratios: [...cinematic,'adaptive'], resolutions: ['480p','1080p'], min: 3, max: 45,
    modes: [{ id: 'wensheng', name: '文生视频', max: 0 }, { id: 'shouweizhen', name: '首尾帧', min: 1, max: 2 }] },
];
const modelFor = (id) => generationModels.find((m) => m.id === id) || audioModels.find((m) => m.id === id);
const validID = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id);
const interval = 8000;

const mb = 1024 ** 2;
function external(value) {
  let url;
  try { url = new URL(value); } catch { /* Show a local validation message. */ }
  check(url && value.length <= 8192 && ['https:', 'http:'].includes(url.protocol) &&
    !url.username && !url.password && url.hostname.includes('.') && !url.hostname.endsWith('.local') &&
    !/^(?:127\.|10\.|0\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname),
    '请使用可公开访问的媒体直链');
  return value;
}
function imageType(b) {
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpeg';
  if (b.subarray(0,8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP') return 'webp';
  throw new ModelError('参考图需为 JPG、PNG 或 WebP');
}
function klingDimensions(bytes, type) {
  if (type === 'png' && bytes.length >= 24) return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  for (let i = 2; i + 8 < bytes.length && bytes[i] === 255;) {
    if (bytes[i + 1] === 255) { i++; continue; }
    if ([192,193,194,195].includes(bytes[i + 1])) return [bytes.readUInt16BE(i+7), bytes.readUInt16BE(i+5)];
    const size = bytes.readUInt16BE(i+2);
    if (size < 2) break;
    i += size + 2;
  }
  throw new ModelError('无法识别可灵首尾帧尺寸，请使用标准 JPG 或 PNG');
}

export async function generationPayload(input, getMedia) {
  const { ratio, resolution, duration, model, images = [], audio = [], videos = [] } = input;
  const config = modelFor(model);
  if (config?.audio) return audioPayload(input, config);
  const prompt = text(input.prompt);
  const mode = config?.modes.find((m) => m.id === (model === 'mj_imagine' ? input.mode ?? input.botType : input.mode));
  check(config && mode, '生成模型或生成模式无效');
  check(prompt && prompt.length <= 2000 && !/sk-[a-zA-Z0-9_-]{12,}/.test(prompt), '请填写 1 至 2000 字的画面描述，勿含密钥');
  const follow = model === kling && mode.id === 'shouweizhen';
  let params;
  if (config.image) params = imageParams(input, config);
  else {
    check((follow || config.ratios.includes(ratio)) && config.resolutions.includes(resolution), '画面比例或分辨率不受支持');
    check(Number.isInteger(duration) && duration >= config.min && duration <= config.max, '视频时长不在模型范围内');
    params = { resolution, duration: String(duration) };
    if (!follow) params.aspect_ratio = ratio;
    if (mode.id) params.mode = mode.id;
  }
  const multi = mode.id === 'cankaosheng';
  check(Array.isArray(images) && images.length >= (mode.min || 0) && images.length <= mode.max, '首帧或参考图片数量不符合模型要求');
  for (const values of [audio,videos])
    check(Array.isArray(values) && values.length <= (multi ? 3 : 0), '仅多模态参考支持视频和音频，各最多 3 个');
  let total = 0;
  async function inline(value, kind) {
    let bytes, mime;
    if (kind === 'image' && typeof value?.id === 'string') {
      const m = await getMedia(value.id);
      check(m.type === 'image' && m.size <= 10*mb, '请选择 10 MB 以内的图片素材');
      bytes = await readFile(m.path);
    } else {
      check(typeof value === 'string', '参考文件无效');
      if (!value.startsWith('data:')) return external(value);
      const head = value.slice(0, value.indexOf(','));
      check(head.length < 50 && /^data:(image\/(?:jpeg|png|webp)|audio\/[\w.+-]+);base64$/.test(head) &&
        head.startsWith('data:' + kind + '/') && value.length < 14*mb, '请使用支持的音频或图片格式');
      mime = head.slice(5, -7);
      bytes = Buffer.from(value.slice(head.length + 1), 'base64');
    }
    total += bytes.length;
    check(bytes.length && bytes.length <= 10*mb && total <= 30*mb, '内联文件单个最大 10 MB，合计最大 30 MB');
    if (kind === 'image') {
      const type = imageType(bytes);
      mime = 'image/' + type;
      if (follow) {
        check(type !== 'webp', '可灵首尾帧仅支持 JPG 和 PNG');
        const [w,h] = klingDimensions(bytes, type);
        check(Math.min(w,h) >= 300 && w/h >= .4 && w/h <= 2.5, '可灵图片短边需至少 300 像素，宽高比在 0.4 至 2.5 之间');
      }
    }
    const data = 'data:' + mime + ';base64,' + bytes.toString('base64');
    check(typeof value !== 'string' || data === value, '文件格式与内容不匹配');
    return data;
  }
  if (images.length) {
    const refs = [];
    for (const image of images) refs.push(await inline(image,'image'));
    params[multi ? 'image_url' : 'images'] = refs;
  }
  if (videos.length) params.video_url = videos.map(external);
  if (audio.length) {
    params.audio_url = [];
    for (const sound of audio) params.audio_url.push(await inline(sound,'audio'));
  }
  return { model, prompt, params };
}

async function request(profile, task, body) {
  const path = task ? '/v1/media/status?task_id=' + encodeURIComponent(task) : '/v1/media/generate';
  const headers = { Authorization: 'Bearer ' + profile.apiKey, Accept: 'application/json' };
  const value = await serviceJSON(profile.origin, { path, headers, body }, task ? 20000 : 90000);
  return value?.data && typeof value.data === 'object' ? value.data : value;
}

function resultURL(value, base) {
  const url = new URL(value, base);
  check(url.protocol === 'https:' && !url.port && !url.username && !url.password &&
    url.hostname.includes('.') && !isIP(url.hostname) && !url.hostname.includes(':'), '成片地址无效');
  return url;
}

// Result links belong to a CDN. Fetch without any provider headers and check
// each redirect's DNS at connect time. Never give FFmpeg a remote URL.
export async function downloadResult(value, file, max = 1024 ** 3) {
  const signal = AbortSignal.timeout(240000);
  let url = resultURL(value);
  for (let i = 0; i < 4; i++) {
    const stream = await new Promise((resolve, reject) => {
      httpsGet(url, { family: 4, autoSelectFamily: false, lookup: publicLookup, agent: false, signal }, resolve)
        .on('error', reject);
    });
    if ([301,302,303,307,308].includes(stream.statusCode) && stream.headers.location) {
      stream.destroy();
      url = resultURL(stream.headers.location, url);
      continue;
    }
    if (stream.statusCode !== 200 || Number(stream.headers['content-length']) > max) {
      stream.destroy();
      throw new ModelError('无法下载生成结果或文件过大');
    }
    let size = 0;
    await pipeline(stream, async function* (source) {
      for await (const chunk of source) {
        size += chunk.length;
        check(size <= max, '生成结果超过大小限制');
        yield chunk;
      }
    }, createWriteStream(file, { flags: 'wx', mode: 0o600 }), { signal });
    return size;
  }
  throw new ModelError('成片地址重定向过多');
}

export async function createGeneration({ folder, profile, getMedia, importResult, usage, call = request, now = Date.now, pollMs = interval }) {
  let closed = false;
  const tasks = new Map(), timers = new Map(), importing = new Set();
  const path = (job) => join(folder, job.id + '.json');
  const eligible = (job) => job.model === kling && job.resolution === '480p' && job.state === 'success' &&
    now() - job.created < 14 * 86400000;
  const visible = (job) => {
    const { id, taskId, model, ratio, duration, resolution, created, state, progress, cost, message, mediaId } = job;
    return { id, taskId, model, ratio, duration, resolution, created, state, progress, cost, message, mediaId,
      format: job.format, canUpgrade: eligible(job),
      ...(modelFor(model).audio && { audio: modelFor(model).audio, tracks: (job.urls || []).map((_, index) =>
        ({ index, mediaId: job.audioIds?.[index] })) }) };
  };
  function find(id) {
    const job = tasks.get(id);
    check(job, '未找到生成任务');
    return job;
  }
  async function save(job) {
    const tmp = path(job) + '.' + randomUUID() + '.tmp';
    try {
      await mkdir(folder, { recursive: true, mode: 0o700 });
      await writeFile(tmp, JSON.stringify(job), { flag: 'wx', mode: 0o600 });
      await rename(tmp, path(job));
    } catch {
      await rm(tmp, { force: true }).catch(() => {});
      throw new ModelError('生成任务记录未写入，请检查本机存储');
    }
  }
  function schedule(job) {
    clearTimeout(timers.get(job.id));
    timers.delete(job.id);
    if (closed || !['pending', 'running'].includes(job.state)) return;
    const timer = setTimeout(() => poll(job).catch(() => {
      job.state = 'paused';
      job.message = '本地记录写入失败，请检查存储后继续查询';
    }), pollMs);
    timers.set(job.id, timer);
    timer.unref();
  }
  function pause(job, message) {
    job.state = 'paused';
    job.message = message;
  }
  async function poll(job) {
    const minutes = modelFor(job.model).audio ? 15 : modelFor(job.model).image ? 10 : 70;
    if (now() - job.started >= minutes * 60000) {
      pause(job, '查询已达 ' + minutes + ' 分钟，平台任务可能仍在运行');
    } else {
      try {
        const p = await profile(job.profileId);
        check(p, '原模型配置不存在');
        const status = await call(p, job.taskId);
        check(status && String(status.task_id) === job.taskId && typeof status.is_final === 'boolean',
          '服务商任务编号或状态无效');
        const progress = Number.parseFloat(status.progress);
        job.message = '';
        if (status.is_final === true) {
          check(['success','failed'].includes(status.state), '未识别服务商的最终状态');
          if (status.state === 'success') {
            if (modelFor(job.model).audio) {
              job.urls = audioResults(status, job.model).map(v => resultURL(v).href);
            } else {
              check(typeof status.result_url === 'string' && status.result_url.length <= 16384, '尚未取得成片链接');
              job.url = resultURL(status.result_url).href;
            }
            job.progress = 100;
          }
          job.state = status.state;
          if (Number.isFinite(status.cost)) job.cost = status.cost;
          if (status.state === 'failed') job.message = '平台生成失败，请按任务号查看原因';
        } else {
          check(['pending','running'].includes(status.state), '任务状态待确认');
          job.state = status.state;
          if (Number.isFinite(progress)) job.progress = Math.min(99, Math.max(0, progress));
        }
      } catch (e) {
        if ([400,401,402,403,404].includes(e.status)) pause(job, e.message);
        else if (e instanceof ModelError && !e.status && !/超时|连接模型/.test(e.message)) pause(job, e.message);
        else job.message = '查询暂未成功，将继续查询同一任务';
      }
    }
    await save(job);
    schedule(job);
  }

  // Never replay a POST on startup, even if the process died before a response.
  for (const name of await readdir(folder).catch((e) => { if (e.code === 'ENOENT') return []; throw e; })) {
    if (!/^[a-f0-9-]{36}\.json$/.test(name)) continue;
    const job = await readFile(join(folder, name), 'utf8').then(JSON.parse).catch(() => null);
    if (!job || job.id + '.json' !== name || !modelFor(job.model) || (job.taskId && !validID(job.taskId))) {
      console.warn('跳过损坏的生成任务记录', name);
      continue;
    }
    if (job.state === 'sending') job.state = 'unknown';
    tasks.set(job.id, job);
    schedule(job);
  }
  async function list() {
    const p = await profile();
    const items = [...tasks.values()].sort((a,b) => b.created - a.created).map(visible);
    const outputs = items.flatMap(item => item.tracks || [item]);
    await Promise.all(outputs.filter((item) => item.mediaId).map(async (item) => {
      if (!await getMedia(item.mediaId).catch(() => null)) delete item.mediaId;
    }));
    return { models: generationModels, audioModels, items, profile: p && { id: p.id, revision: p.revision, origin: p.origin } };
  }

  async function submit(body) {
    const p = await profile(body.profileId);
    check(p && p.id === body.profileId && p.revision === body.revision, '请先配置 Gemini 3.8 Flash 或刷新当前接口');
    check(body.confirmed === true, '请确认授权本次付费生成');
    check(typeof body.id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.id), '请求编号无效');
    if (tasks.has(body.id)) return visible(find(body.id));
    let payload;
    let { id, model, duration, ratio, resolution } = body;
    if (body.draft) {
      const source = find(body.draft);
      check(eligible(source) && source.profileId === p.id, '仅可升级同一配置下 14 天内已完成的可灵 480p 样片');
      model = kling;
      duration = source.duration;
      ratio = source.ratio;
      resolution = '1080p';
      payload = { model, prompt: '将已完成的样片转为正片',
        params: { draft_task_id: source.taskId, resolution, duration: String(duration) } };
    } else {
      payload = await generationPayload(body, getMedia);
      if (model === kling && body.mode === 'shouweizhen') ratio = '跟随图片';
      if (tasks.has(id)) return visible(find(id));
    }
    const config = modelFor(model);
    const format = config.audio ? (payload.params.format || 'mp3') : config.image ? payload.params.output_format || 'png' : 'mp4';
    if (config.audio) {
      duration = ratio = resolution = undefined;
    } else if (config.image) {
      duration = undefined;
      ratio = payload.params.size || payload.params.aspect_ratio || payload.params.aspectRatio || 'auto';
      resolution = payload.params.resolution || format;
    }
    const job = { id, format, profileId: p.id, model, duration, ratio, resolution, state: 'sending', created: now(), progress: 0 };
    tasks.set(id, job);
    try {
      await save(job);
      try {
        await usage?.media(payload);
      } catch (error) {
        await rm(path(job), { force: true });
        throw error;
      }
    } catch (e) {
      tasks.delete(id);
      throw e;
    }
    try {
      const result = await call(p, null, payload);
      const task = result?.task_id;
      check((typeof task === 'string' || Number.isSafeInteger(task)) && validID(String(task)) &&
        !String(task).includes(p.apiKey), '未获得有效任务编号');
      job.taskId = String(task);
      job.state = 'pending';
      job.started = now();
    } catch (e) {
      const rejected = [400,401,402,403,404,413,422,429].includes(e.status);
      job.state = rejected ? 'failed' : 'unknown';
      job.message = rejected ? e.message : '提交结果未确认，请先核对平台记录，再用任务号找回';
    }
    await save(job);
    schedule(job);
    return visible(job);
  }

  async function resume(body) {
    const job = find(body.id);
    const p = await profile(job.profileId);
    check(p, '请先恢复原模型配置');
    check(job.state === 'paused' || job.state === 'unknown', '此任务无需重新查询');
    if (!job.taskId || job.recovered) {
      const id = text(body.taskId);
      check(validID(id) && !id.startsWith('sk-'), '请填写正确的平台任务号');
      check(![...tasks.values()].some((j) => j !== job && j.taskId === id), '该任务已在列表中');
      job.taskId = id;
      job.recovered = true;
    }
    job.state = 'pending';
    job.message = '';
    job.started = now();
    await save(job);
    schedule(job);
    return visible(job);
  }

  async function add(id, index = 0) {
    const job = find(id);
    const config = modelFor(job.model);
    check(Number.isInteger(index) && index >= 0 && index < (job.urls?.length || 1), '音轨编号无效');
    const url = config.audio ? job.urls?.[index] : job.url;
    const existingId = config.audio ? job.audioIds?.[index] : job.mediaId;
    check(job.state === 'success' && url, '任务还没有可导入的结果');
    check(!importing.has(id), '此任务正在导入');
    importing.add(id);
    try {
      if (existingId) {
        const existing = await getMedia(existingId).catch(() => null);
        if (existing) {
          const { path, ...m } = existing;
          return m;
        }
      }
      const suffix = config.audio ? '-' + (index + 1) : '';
      const media = await importResult(url, config.name + '-' + job.taskId + suffix + '.' + job.format, job.format, config.audio);
      if (config.audio) (job.audioIds ??= [])[index] = media.id;
      else job.mediaId = media.id;
      await save(job);
      return media;
    } finally {
      importing.delete(id);
    }
  }
  function mediaId(id) {
    const { mediaId } = find(id);
    check(mediaId, '请先导入已生成的视频');
    return mediaId;
  }
  return { list, submit, resume, add, mediaId, close() {
    closed = true;
    for (const timer of timers.values()) clearTimeout(timer);
  } };
}
