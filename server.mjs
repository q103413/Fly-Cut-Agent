import { recognize } from './speech/recognize.mjs';
import { createServer } from 'node:http';
import { createReadStream, createWriteStream } from 'node:fs';
import { open, readFile, writeFile, mkdir, rm, stat, lstat, statfs, readdir } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { join, extname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { inspect, inspectAudio, plan, effects, sizes, frame } from './director.mjs';
import { covers, hits, postOf, soundSettings } from './core/catalog.mjs';
import { intensityOf } from './core/motion.mjs';
import { createUsage } from './core/usage.mjs';
import { createModels } from './model.mjs';
import { createGeneration, downloadResult } from './core/generation.mjs';
import { render } from './render/render.mjs';
import { toOpenReel } from './reel/bridge.mjs';

// In server mode only the dedicated gateway on the private Docker network can authenticate.
const tokenPath = process.env.FLYCUT_GATEWAY_KEY;
const gatewayToken = tokenPath ? (await readFile(tokenPath, 'utf8')).trim() : null;
if (tokenPath && !/^[a-f0-9]{64}$/.test(gatewayToken)) throw Error('网关密钥无效');
const gatewayHost = process.env.FLYCUT_GATEWAY_HOST;
const gatewayScheme = process.env.FLYCUT_GATEWAY_SCHEME || 'https';
if (tokenPath && !['http', 'https'].includes(gatewayScheme)) throw Error('网关协议无效');
if (tokenPath && !gatewayHost) throw Error('需要指定网关主机');
const root = import.meta.dirname,
  app = join(root, 'public');
const publicDemo = process.env.FLYCUT_PUBLIC_DEMO === '1';
const dataRoot = resolve(process.env.FLYCUT_DATA || join(homedir(), '.flycut-local'));
const data = publicDemo ? join(dataRoot, 'temporary-demo') : dataRoot;
const usage = !tokenPath && !publicDemo ? createUsage(join(data, 'config')) : null;
const models = publicDemo
  ? createModels(data, { managed: true, folder: process.env.FLYCUT_DEMO_CONFIG || join(data, 'published') })
  : createModels(data, { localRelay: !tokenPath, usage });
const demoPage = publicDemo
  ? Buffer.from((await readFile(join(app, 'index.html'), 'utf8')).replace('<body ', '<body data-demo="true" '))
  : null;
const media = join(data, 'media'),
  works = join(data, 'works');
for (const dir of [media, works]) await mkdir(dir, { recursive: true, mode: 0o700 });
const uid = () => randomUUID().replaceAll('-', ''),
  valid = (s) => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const tasks = new Map();
const thumbs = new Map();
let queue = Promise.resolve();
let pendingPreviews = 0;
async function shotPreview(id, time) {
  const m = await getMedia(id);
  ok(m.type === 'video' && Number.isFinite(time) && time >= 0 && time <= m.sourceDuration, '预览时间无效');
  const key = id + '/' + time;
  if (!thumbs.has(key)) {
    ok(!publicDemo || pendingPreviews < 60, '预览任务繁忙，请稍后重试');
    pendingPreviews++;
    const task = queue
      .then(() => frame(m, time, true))
      .catch(() => readFile(valid(id) ? join(media, id + '.jpg') : join(app, 6 + Number(id[1]) + '.jpg')))
      .finally(() => pendingPreviews--);
    queue = task.catch(() => null);
    thumbs.set(key, task);
    if (thumbs.size > 200) thumbs.delete(thumbs.keys().next().value);
  }
  return thumbs.get(key);
}
async function remember(id) {
  if (!valid(id)) return;
  const key = join(media, id + '.ref');
  const prior = await json(key).catch(() => ({ uses: 0 }));
  const { path, ...m } = await getMedia(id);
  await writeFile(key, JSON.stringify({ ...m, uses: prior.uses + 1, date: new Date() }));
}
let busy = false, clearing = false, uploads = 0, reserved = 0;
// Only the public demo's generated files expire. Never scan the private store.
if (publicDemo) {
  const expire = async () => {
    if (busy || uploads || pendingPreviews || clearing) return;
    clearing = true;
    try {
      const cutoff = Date.now() - 2 * 60 * 60 * 1000;
      for (const dir of [media, works]) {
        for (const name of await readdir(dir)) {
          if (!/^[a-f0-9]{32}(?:-ref3|-src[23])?\.(src|jpg|json|features|mp4)$/.test(name)) continue;
          const target = join(dir, name);
          if ((await stat(target)).mtimeMs < cutoff) await rm(target, { force: true });
        }
      }
    } catch (error) {
      console.warn('清理演示文件失败', error.code);
    } finally {
      clearing = false;
    }
  };
  await expire();
  setInterval(expire, 10 * 60 * 1000).unref();
}
async function checkStorage() {
  if (!tokenPath) return;
  const { bavail, bsize } = await statfs(data);
  ok(bavail * bsize >= reserved + 2 * 1024 ** 3, '服务器磁盘空间不足，请先下载并清理不再使用的作品或素材');
}
const content = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.jpg': 'image/jpeg',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
function ok(cond, message = '无效请求') {
  if (!cond) throw Error(message);
}
async function getMedia(id) {
  if (typeof id === 'string' && /^[pr](?:0|[1-9]\d?)$/.test(id)) {
    const image = id[0] === 'p', index = Number(id.slice(1));
    ok(image ? covers[index] : hits[index], '示例素材不存在');
    const file = image ? index + '.jpg' : id + '.webm';
    const path = join(app, file),
      size = (await stat(path)).size;
    return {
      id,
      name: file,
      size,
      path,
      type: image ? 'image' : 'video',
      sourceWidth: image ? 500 : 480,
      sourceHeight: image ? (index < 9 ? 329 : 330) : 320,
      sourceDuration: image ? 60 : hits[index].seconds,
      hasAudio: false,
    };
  }
  ok(valid(id), '素材引用错误');
  const m = await json(join(media, id + '.json')).catch(() => null);
  ok(m, '素材已移除，请重新添加');
  return { ...m, path: join(media, id + '.src') };
}
// Private desktop only. Generated clips pass the same inspection as uploads.
const generation = tokenPath || publicDemo ? null : await createGeneration({
  folder: join(data, 'config', 'generation-tasks'),
  profile: models.videoProfile,
  usage,
  getMedia,
  async importResult(url, name, format, audio) {
    ok(!clearing && uploads < 2, '正在清理或导入其他素材，请稍后重试');
    const id = uid(), file = join(media, id + '.src'), thumb = join(media, id + '.jpg');
    uploads++;
    try {
      const size = await downloadResult(url, file, audio ? 96 * 1024 ** 2 : undefined);
      // Keep SVG and GIF originals as downloads. Do not execute SVG or pass it to FFmpeg.
      const onlyFile = ['svg', 'gif'].includes(format);
      const m = audio ? await inspectAudio(file, id, name, size, audio) : onlyFile ? { id, name, type: 'file', size } : await inspect(file, id, name, size, thumb);
      if (!audio && !onlyFile) ok(m.type === (format === 'mp4' ? 'video' : 'image'));
      if (m.type === 'image') {
        const handle = await open(file, 'r');
        const bytes = Buffer.alloc(12);
        try { await handle.read(bytes); } finally { await handle.close(); }
        const ext = bytes[0] === 255 ? 'jpeg' : bytes[0] === 137 ? 'png' :
          bytes.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : null;
        ok(ext);
        m.name = name.replace(/\.\w+$/, '.' + ext);
      }
      await writeFile(join(media, id + '.json'), JSON.stringify(m));
      return m;
    } catch {
      await Promise.all([file, thumb].map((f) => rm(f, { force: true })));
      throw Error('下载或解码失败，请检查网络和磁盘后重新导入，无需重新付费生成');
    } finally {
      uploads--;
    }
  },
});
import { framing } from './core/framing.mjs';
import { captionText, sourceCues, sourcePauses } from './core/typography.mjs';

async function hydrate(body) {
  const { width, height, clips } = body;
  ok(
    Object.values(sizes).some(([w, h]) => w === width && h === height),
    '画面比例错误',
  );
  ok(Array.isArray(clips) && clips.length > 0 && clips.length <= 60, '请保留 1 到 60 个镜头');
  let total = 0;
  const list = [];
  for (const clip of clips) {
    const { id, start, duration, effect, post, caption } = clip;
    const m = await getMedia(id);
    ok(m.type === 'video' || m.type === 'image', '镜头必须是图片或视频');
    ok(
      [start, duration].every(Number.isFinite) && start >= 0 && duration >= 0.12 && effects.includes(effect),
      '剪辑参数无效',
    );
    const a = m.type === 'image' ? 0 : Math.round(start * 25) / 25,
      d = Math.round(duration * 25) / 25;
    ok(a + d <= m.sourceDuration + 0.0001, '镜头超出素材范围，请缩短时长或提前入点');
    total += d;
    list.push({ ...m, start: a, duration: d, effect, post: postOf(post),
      ...framing(clip), caption: captionText(caption), cues:sourceCues({...clip,start:a,duration:d}),
      pauses:sourcePauses({...clip,start:a,duration:d}) });
  }
  const max = !tokenPath && !publicDemo && body.projectLimit === 600 ? 600 : 60;
  ok(total <= max + .001, '总时长请控制在 ' + max + ' 秒内');
  const sound = soundSettings(body), tracks = {};
  for (const role of ['music', 'voice']) {
    const id = sound[role + 'Id'];
    if (!id || (role === 'music' && !sound.musicEnabled)) continue;
    ok(generation && valid(id), 'AI 音频仅限本机使用');
    const track = await getMedia(id);
    ok(track.type === 'audio' && track.role === role, '音轨类型不匹配');
    tracks[role + 'Path'] = track.path;
  }
  return {
    width,
    height,
    fps: 25,
    name: String(body.title || 'FlyCut 剪辑').slice(0, 60),
    ...sound, ...tracks,
    intensity: intensityOf(body.intensity),
    clips: list,
  };
}
async function compose(body, key, progress, signal) {
  await checkStorage();
  const plan = await hydrate(body);
  const edit = toOpenReel(plan);
  const dest = join(works, key);
  const { width, height, fps } = plan;
  const src = new Map();
  const clips = plan.clips.map(({ path, start, duration, effect, post, fit, rotation, pan, push, caption, cues, pauses, ...m }) => {
    src.set(m.id, m);
    return { id: m.id, start, duration, effect, post, fit, rotation, pan, push, caption, cues, pauses };
  });
  const result = {
    key,
    title: plan.name,
    musicCover: Number.isInteger(body.musicCover) ? body.musicCover : -1,
    width,
    height,
    fps,
    ...soundSettings(plan),
    intensity: plan.intensity,
    clips,
    media: [...src.values()],
    date: new Date(),
    note: tokenPath ? '来自服务器历史作品' : '来自本机历史作品',
  };
  try {
    progress(0.03, '校验 OpenReel 工程');
    await render(
      plan,
      dest + '.mp4',
      (n, index) =>
        progress(
          0.04 + 0.94 * n,
          '渲染镜头与转场 ' + (index + 1) + ' / ' + clips.length,
          clips[index].id, index,
        ),
      signal,
    );
    await writeFile(dest + '.json', JSON.stringify(edit, null, 2));
    if (!publicDemo) await writeFile(dest + '.work', JSON.stringify(result));
    return result;
  } catch (e) {
    await deleteWork(key);
    throw e;
  }
}
function deleteWork(id) {
  ok(valid(id));
  return Promise.all(['.mp4', '.json', '.work'].map((x) => rm(join(works, id + x), { force: true })));
}
function job(action, body) {
  ok(!busy && !clearing, '已有任务处理中，请稍候再试');
  busy = true;
  const id = uid(),
    controller = new AbortController();
  const status = { value: 0, label: '准备素材' };
  const progress = (value, label, focus, index) => Object.assign(status, { value, label, focus, index });
  tasks.set(id, { status, controller });
  setImmediate(async () => {
    try {
      const result =
        action === 'speech' ? await recognize(body,getMedia,progress,controller.signal) :
        action === 'plan'
          ? await plan(body, getMedia, media, progress, controller.signal, models)
          : await compose(body, id, progress, controller.signal);
      if (!publicDemo && action === 'plan' && body.mode === 2 && !body.template && !body.analyzeOnly) await remember(body.ref);
      Object.assign(status, { done: true, result, value: 1 });
    } catch (e) {
      console.error(e.message);
      status.error = controller.signal.aborted ? '任务已停止' : friendly(e);
    } finally {
      busy = false;
      setTimeout(() => tasks.delete(id), 1800000).unref();
    }
  });
  return { id };
}
async function input(req, limit = 256000) {
  if (req.headers['content-length']) ok(Number(req.headers['content-length']) <= limit * 4, '请求过大');
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    ok(body.length < limit, '请求过大，请检查图片大小');
  }
  return JSON.parse(body);
}
async function send(path, req, res, name, info) {
  const total = (info ?? await stat(path)).size;
  if (!res.hasHeader('Content-Type'))
    res.setHeader('Content-Type', content[extname(path)] || 'application/octet-stream');
  if (name) res.setHeader('Content-Disposition', 'attachment; filename="' + name + '"');
  res.setHeader('Accept-Ranges', 'bytes');
  let start = 0,
    end = total - 1;
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    start = Number(range[1]);
    if (range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + total });
      return res.end();
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + total);
  }
  res.setHeader('Content-Length', end - start + 1);
  if (req.method === 'HEAD') return res.end();
  await pipeline(createReadStream(path, { start, end }), res).catch(() => {});
}
function friendly(e) {
  if (e.code === 'ENOENT') return '找不到本地素材或 FFmpeg，请检查安装和文件';
  return /[\u4e00-\u9fff]/.test(e.message) && !e.message.includes('Command failed')
    ? e.message.slice(0, 170)
    : '处理失败，请确认文件可解码、磁盘空间充足。详情见启动窗口。';
}
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'",
  );
  res.setHeader('Cache-Control', 'no-store');
  function reply(obj, code = 200) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  }
  try {
    const host = req.headers.host;
    if (tokenPath) {
      ok(req.headers['x-flycut-internal'] === gatewayToken, '需要通过 FlyCut 网关访问');
      ok(host === gatewayHost || host === gatewayHost + (gatewayScheme === 'http' ? ':80' : ':443'), '无效域名');
      if (req.headers.origin) ok(req.headers.origin === gatewayScheme + '://' + gatewayHost, '不允许跨站访问');
    } else {
      ok(
        host === '127.0.0.1:' + server.address().port || host === 'localhost:' + server.address().port,
        '仅支持回环地址',
      );
      if (req.headers.origin) ok(req.headers.origin === 'http://' + host, '不允许跨站访问');
    }
    const url = new URL(req.url, 'http://localhost'),
      p = url.pathname;
    const q = url.searchParams;
    if (p === '/healthz' && req.method === 'GET')
      return reply({ name: 'FlyCut', revision: 'hk1', busy, publicDemo });
    if (publicDemo) {
      if (req.method === 'POST' && !['/api/upload', '/api/plan', '/api/render', '/api/reel', '/api/cancel'].includes(p))
        return reply({ error: '演示站不提供管理操作' }, 403);
      if (['/api/works', '/api/refs'].includes(p)) return reply([]);
      if (p === '/api/reference') return reply({ error: '请在当前页面选择参考视频' }, 404);
      if ((p === '/' || p === '/index.html') && ['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(200, { 'Content-Type': content['.html'], 'Content-Length': demoPage.length });
        return res.end(req.method === 'HEAD' ? undefined : demoPage);
      }
    }
    if (req.method === 'POST') {
      ok(req.headers['x-flycut'] === '1', '请从工作台发起操作');
      if (p === '/api/upload') {
        const size = Number(req.headers['content-length']);
        ok(size > 0 && size <= 1024 ** 3, '单个文件最大为 1 GB');
        ok(!clearing && uploads < 2, '正在清理或上传其他素材，请稍后重试');
        const id = uid(),
          file = join(media, id + '.src'),
          thumb = join(media, id + '.jpg');
        const name =
          String(q.get('name') || '素材')
            .split(/[\\/]/)
            .pop()
            .replace(/[\x00-\x1f]/g, '')
            .slice(0, 180) || '素材';
        uploads++;
        reserved += size;
        try {
          await checkStorage();
          await pipeline(req, createWriteStream(file, { flags: 'wx', mode: 0o600 }));
          const m = await inspect(file, id, name, size, thumb);
          await writeFile(join(media, id + '.json'), JSON.stringify(m));
          return reply(m);
        } catch (e) {
          await Promise.all([file, thumb].map((f) => rm(f, { force: true })));
          if (e.code === 'ENOENT' || e.message.startsWith('服务器磁盘空间不足')) throw e;
          throw Error('无法导入，请使用可解码的 MP4、MOV、WebM、JPG、PNG 或 WebP，时长不超过 10 分钟');
        } finally {
          uploads--;
          reserved -= size;
        }
      }
      const body = await input(req, generation && p === '/api/generation/create' ? 50 * 1024 ** 2 :
        !tokenPath && !publicDemo && ['/api/render','/api/reel'].includes(p) ? 2 * 1024 ** 2 : 256000);
      if (generation) {
        if (p === '/api/generation/create') return reply(await generation.submit(body));
        if (p === '/api/generation/resume') return reply(await generation.resume(body));
        if (p === '/api/generation/import') return reply(await generation.add(body.id, body.index));
        if (p === '/api/generation/switch') return reply(await models.change('switch', body));
      }
      if (!tokenPath && !publicDemo && p === '/api/speech') return reply(job('speech',body));
      if (generation && p === '/api/models/highlights') return reply(await models.highlights(body));
      if (generation && p === '/api/models/score') return reply(await models.score(body));
      if (p === '/api/models/refine' && !tokenPath && !publicDemo)
        return reply(await models.refine(body));
      if (p === '/api/models/save' || p === '/api/models/delete')
        return reply(await models.change(p.split('/').pop(), body));
      if (p === '/api/models/test' || p === '/api/models/list')
        return reply(await models.probe(p.split('/').pop(), body));
      if (publicDemo && p === '/api/plan' && body?.assist?.id) {
        const allowed = (await models.profiles()).some(
          (p) => p.id === body.assist.id && p.revision === body.assist.revision,
        );
        if (!allowed) return reply({ error: '模型未发布或已更新，请刷新页面重新选择' }, 403);
      }
      if (p === '/api/plan' || p === '/api/render') return reply(job(p.slice(5), body));
      if (p === '/api/cancel') {
        tasks.get(body.id)?.controller.abort();
        return reply({ ok: true });
      }
      if (p === '/api/remove') {
        await deleteWork(body.key);
        return reply({ ok: true });
      }
      if (p === '/api/clear') {
        ok(!busy && !uploads && !clearing, '请等待上传或当前任务结束');
        clearing = true;
        try {
          thumbs.clear();
          for (const f of await readdir(media))
            if (/^(?:[a-f0-9]{32}|p\d{1,2}|r\d{1,2})(?:-ref[234]?|-src[23]?)?\.(src|jpg|json|features|ref)$/.test(f))
              await rm(join(media, f), { force: true });
          return reply({ ok: true });
        } finally {
          clearing = false;
        }
      }
      if (p === '/api/reel') return reply(toOpenReel(await hydrate(body)));
    } else if (['GET', 'HEAD'].includes(req.method)) {
      if (!tokenPath && !publicDemo && p === '/api/source') {
        const id = q.get('id');
        ok(valid(id), '素材引用错误');
        const m = await getMedia(id);
        ok(['image','video'].includes(m.type), '只支持图像或视频');
        const ext = extname(m.name).toLowerCase();
        const types = { '.mp4':'video/mp4', '.mov':'video/quicktime', '.webm':'video/webm',
          '.jpeg':'image/jpeg', '.jpg':'image/jpeg', '.png':'image/png', '.webp':'image/webp',
          '.avif':'image/avif', '.gif':'image/gif', '.bmp':'image/bmp' };
        res.setHeader('Content-Type', types[ext] || 'application/octet-stream');
        res.setHeader('X-Content-Type-Options','nosniff');
        return await send(m.path, req, res);
      }
      if (usage && p === '/api/usage') return reply(await usage.status());
      if (generation && p === '/api/generation') return reply(await generation.list());
      if (generation && p === '/api/audio') {
        const m = await getMedia(q.get('id'));
        ok(m.type === 'audio', '音频不存在');
        const ext = extname(m.name).slice(1);
        const mime = { mp3: 'mpeg', wav: 'wav', ogg: 'ogg', flac: 'flac', m4a: 'mp4', aac: 'aac' }[ext];
        ok(mime);
        res.setHeader('Content-Type', 'audio/' + mime);
        return await send(m.path, req, res, q.has('download') ? 'FlyCut-' + m.id + '.' + ext : '');
      }
      if (generation && p === '/api/generation/file') {
        const m = await getMedia(generation.mediaId(q.get('id')));
        const ext = extname(m.name).slice(1);
        res.setHeader('Content-Type', m.type === 'file' ? 'application/octet-stream' :
          m.type === 'image' ? 'image/' + ext : 'video/mp4');
        if (m.type === 'file') res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
        return await send(m.path, req, res, q.has('download') || m.type === 'file' ? 'FlyCut-' + m.id + '.' + ext : '');
      }
      if (p === '/api/models') return reply(await models.profiles());
      if (p === '/api/frame') {
        const img = await shotPreview(q.get('id'), Number(q.get('t')));
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': img.length });
        return res.end(img);
      }
      if (p === '/api/refs') {
        const list = await Promise.all(
          (await readdir(media))
            .filter((f) => /^[a-f0-9]{32}\.ref$/.test(f))
            .map((f) => json(join(media, f)).catch(() => null)),
        );
        return reply(list.filter(Boolean).sort((a, b) => b.uses - a.uses || b.date.localeCompare(a.date)));
      }
      if (p === '/api/reference') {
        const id = q.get('id');
        ok(valid(id));
        const m = await json(join(media, id + '.ref'));
        res.setHeader('Content-Type', /\.webm$/i.test(m.name) ? 'video/webm' : 'video/mp4');
        return await send(join(media, id + '.src'), req, res);
      }
      if (p === '/api/works') {
        const list = await Promise.all(
          (await readdir(works))
            .filter((f) => /^[a-f0-9]{32}\.work$/.test(f))
            .map((f) => json(join(works, f)).catch(() => null)),
        );
        return reply(list.filter(Boolean).sort((a, b) => b.date.localeCompare(a.date)));
      }
      if (p === '/api/job') {
        const job = tasks.get(q.get('id'));
        ok(job, '当前任务已过期，请重新开始');
        return reply(job.status);
      }
      if (/^\/thumb\/[a-f0-9]{32}\.jpg$/.test(p)) return await send(join(media, p.slice(7)), req, res);
      if (/^\/out\/[a-f0-9]{32}\.(mp4|json)$/.test(p))
        return await send(
          join(works, p.slice(5)),
          req,
          res,
          q.has('download') ? 'FlyCut-' + p.slice(5, 12) + extname(p) : '',
        );
      const filename = p === '/' ? 'index.html' : p.slice(1);
      // Resolve current public assets on demand, including files added since startup.
      if (/^[a-zA-Z0-9_-]+\.(?:html|css|js|jpg|webm|svg|mp4|mp3)$/.test(filename)) {
        const path = join(app, filename);
        const info = await lstat(path).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (info?.isFile()) return await send(path, req, res, '', info);
      }
    }
    reply({ error: '未找到资源' }, 404);
  } catch (e) {
    if (res.headersSent) return res.destroy();
    reply({ error: friendly(e) }, 400);
  }
});
for (const cmd of [process.env.FFMPEG_PATH || 'ffmpeg', process.env.FFPROBE_PATH || 'ffprobe']) {
  try {
    execFileSync(cmd, ['-version'], { stdio: 'ignore', windowsHide: true });
  } catch {
    console.error('需要 FFmpeg 和 ffprobe，请参阅 README.md');
    process.exit(1);
  }
}
server.requestTimeout = 900000;
server.on('error', (e) => {
  if (!tokenPath && e.code === 'EADDRINUSE') server.listen(0, '127.0.0.1');
  else throw e;
});
server.on('listening', () => {
  if (tokenPath) {
    console.log('FlyCut HK ready');
    return;
  }
  const url = 'http://127.0.0.1:' + server.address().port;
  console.log('FlyCut  ' + url + '  •  Ctrl+C 停止服务\n本地数据目录 ' + data);
  if (process.argv.includes('--open')) {
    const win = process.platform === 'win32';
    const browser = spawn(
      win ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open',
      win ? ['url.dll,FileProtocolHandler', url] : [url],
      { detached: true, stdio: 'ignore' },
    );
    browser.on('error', () => console.log('请手动打开 ' + url));
    browser.unref();
  }
});
server.listen(
  Number(process.env.PORT || 32141),
  tokenPath && process.env.FLYCUT_DOCKER === '1' ? '0.0.0.0' : '127.0.0.1',
);
