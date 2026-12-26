import { Input, BlobSource, MP4, QTFF, WEBM, MATROSKA, CanvasSink } from 'mediabunny';
import { signatureCollector, THUMB } from '../style/measure.mjs';
import { summarize } from '../style/summarize.mjs';
import { hits } from '../core/catalog.mjs';
import { createPlanner, describeShots } from '../core/planner.mjs';
import * as tf from '@tensorflow/tfjs';

export const resource = JSON.parse(document.getElementById('flycut-data').textContent);
document.getElementById('flycut-data').remove();
const bytes = (data) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
const builtin = new Map(),
  library = new Map(),
  urls = new Map(),
  features = new Map();
const uuid = () => crypto.randomUUID().replaceAll('-', '');
for (const [filename, encoded] of Object.entries(resource.examples)) {
  const image = filename.endsWith('.jpg');
  const blob = new File([bytes(encoded)], filename, { type: image ? 'image/jpeg' : 'video/webm' });
  const id = (image && !filename.startsWith('fx-') ? 'p' : '') + filename.split('.')[0];
  builtin.set(id, blob);
  urls.set(id, URL.createObjectURL(blob));
}
delete resource.examples;
for (const [key, encoded] of Object.entries(resource.music)) {
  const track = new Blob([bytes(encoded)], { type: 'audio/mpeg' });
  builtin.set('bgm-' + key, track);
  urls.set('bgm-' + key, URL.createObjectURL(track));
}
delete resource.music;
export async function decodeMusic(key, sampleRate) {
  const data = await builtin.get('bgm-' + key).arrayBuffer();
  return new OfflineAudioContext(2, 1, sampleRate).decodeAudioData(data);
}
export const poster = (id) => (/^r\d+$/.test(id) ? urls.get('p' + hits[Number(id.slice(1))].cover) : urls.get(id));
export const postBitmap = (key) => createImageBitmap(builtin.get('fx-' + key));
export const sampleURL = (id) => urls.get(id);
export const referenceURL = (id) => URL.createObjectURL(library.get(id).blob);
export const asset = (id) => library.get(id);

export function makeCanvas(w, h, read = false) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: read });
  if (!ctx) throw Error('此浏览器无法创建剪辑画布');
  return ctx;
}
export function cover(ctx, img) {
  const w = ctx.canvas.width,
    h = ctx.canvas.height;
  const k = Math.max(w / img.width, h / img.height);
  ctx.drawImage(img, (w - k * img.width) / 2, (h - k * img.height) / 2, k * img.width, k * img.height);
}
function smallImage(img) {
  const ctx = makeCanvas(320, 180);
  cover(ctx, img);
  return ctx.canvas.toDataURL('image/jpeg', 0.79);
}
export function preview(clip) {
  const samples = library.get(clip.id)?.thumbs || [];
  const mid = clip.start + clip.duration / 2;
  const closest = samples.reduce((a, b) => (!a || Math.abs(mid - a.t) > Math.abs(mid - b.t) ? b : a), null);
  return closest?.src || poster(clip.id);
}
export function videoSink(v, width, height, fit = 'cover') {
  return new CanvasSink(v.track, { width, height, fit, poolSize: 2 });
}
async function readVideo(v) {
  if (!globalThis.VideoDecoder) throw Error('请在新版 Chrome 或 Edge 中打开本地文件或 HTTPS 网址');
  v.input = new Input({ formats: [MP4, QTFF, WEBM, MATROSKA], source: new BlobSource(v.blob) });
  const track = (v.track = await v.input.getPrimaryVideoTrack());
  if (!track || !(await track.canDecode())) throw Error('浏览器无法解码此视频，请使用 H.264 MP4 或 VP9 WebM');
  v.audio = await v.input.getPrimaryAudioTrack();
  v.zero = await track.getFirstTimestamp();
  const sourceDuration = (await track.computeDuration()) - v.zero;
  const sourceWidth = await track.getDisplayWidth(),
    sourceHeight = await track.getDisplayHeight();
  if (!Number.isFinite(sourceDuration) || sourceDuration < 0.16 || sourceDuration > 600.01)
    throw Error('请使用 0.16 秒到 10 分钟的视频');
  if (!sourceWidth || !sourceHeight || sourceWidth * sourceHeight > 40000000)
    throw Error('视频分辨率超出限制');
  v.meta = { ...v.meta, type: 'video', sourceWidth, sourceHeight, sourceDuration, hasAudio: !!v.audio };
  v.sink = videoSink(v, 384, 240);
  const thumb = await v.sink.getCanvas(v.zero + Math.min(0.08, sourceDuration / 2));
  if (!thumb) throw Error('无法读取视频首帧');
  return smallImage(thumb.canvas);
}
async function inspect(blob, id) {
  if (!blob?.size || blob.size > 1024 ** 3) throw Error('文件为空或超过 1 GB');
  const v = {
    blob,
    meta: { id, name: blob.name.slice(0, 180), size: blob.size, lastModified: blob.lastModified },
    thumbs: [],
  };
  let thumbnail;
  try {
    if (
      /^image\/(jpeg|png|webp|avif|bmp|gif)$/i.test(blob.type) ||
      /\.(jpe?g|png|webp|avif|bmp|gif)$/i.test(blob.name)
    ) {
      v.image = await createImageBitmap(blob);
      if (v.image.width * v.image.height > 40000000) throw Error('图片分辨率超过 4000 万像素');
      v.meta = {
        ...v.meta,
        type: 'image',
        sourceWidth: v.image.width,
        sourceHeight: v.image.height,
        sourceDuration: 60,
        hasAudio: false,
      };
      thumbnail = smallImage(v.image);
    } else {
      thumbnail = await readVideo(v);
    }
    if (!builtin.has(id)) urls.set(id, thumbnail);
    library.set(id, v);
    return v.meta;
  } catch (e) {
    v.image?.close();
    v.input?.dispose();
    throw /[\u4e00-\u9fff]/.test(e.message) ? e : Error('无法读取该文件，请检查格式和浏览器解码支持');
  }
}
export function addFile(file) {
  return inspect(file, uuid());
}
export async function relink(expected, file) {
  if (!/^[0-9a-f]{32}$/.test(expected.id) || expected.size !== file.size || expected.name !== file.name.slice(0,180))
    throw Error('请重新选择同名、同大小的原始文件');
  const item = await inspect(file,expected.id);
  if (item.type !== expected.type || item.sourceWidth !== expected.sourceWidth ||
      item.sourceHeight !== expected.sourceHeight || Math.abs(item.sourceDuration-expected.sourceDuration) > .04) {
    const v = library.get(item.id);
    v.input?.dispose();
    v.image?.close();
    library.delete(item.id);
    urls.delete(item.id);
    throw Error('素材尺寸或时长已变化，请选择原始文件');
  }
  return item;
}
export async function getMedia(id) {
  if (library.has(id)) return library.get(id).meta;
  if (builtin.has(id)) return inspect(builtin.get(id), id);
  throw Error('原素材已释放，请重新选择');
}
export function clearMedia() {
  for (const [id, v] of library) {
    v.image?.close();
    v.input?.dispose();
    if (!builtin.has(id)) urls.delete(id);
  }
  library.clear();
  features.clear();
}
let net = null;
async function load() {
  if (net) return;
  await tf.setBackend('cpu');
  await tf.ready();
  const { modelTopology, weightsManifest } = resource.topology;
  const m = await tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology,
      weightSpecs: weightsManifest[0].weights,
      weightData: bytes(resource.weights).buffer,
    }),
  );
  net = tf.model({ inputs: m.inputs, outputs: m.getLayer('global_average_pooling2d_1').output });
  delete resource.weights;
  delete resource.topology;
}
export const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));
async function embed(rgb) {
  await breathe();
  const v = tf.tidy(() => net.predict(tf.tensor4d(rgb, [1, 224, 224, 3]).div(127.5).sub(1)).dataSync());
  const n = Math.hypot(...v) || 1;
  return Array.from(v, (x) => x / n);
}
async function frame(m, time, thumb, signal) {
  signal?.throwIfAborted();
  const v = library.get(m.id);
  let img = v.image;
  if (!img) {
    const sink = thumb ? v.sink : videoSink(v, 224, 224, 'fill');
    const snapshot = await sink.getCanvas(v.zero + Math.min(time, m.sourceDuration - 0.01));
    img = snapshot?.canvas;
    if (!img) throw Error('无法读取素材帧');
    if (!thumb && v.thumbs.length < 48) v.thumbs.push({ t: time, src: smallImage(img) });
  }
  if (thumb) return smallImage(img);
  const ctx = makeCanvas(224, 224, true);
  ctx.drawImage(img, 0, 0, 224, 224);
  const pixels = ctx.getImageData(0, 0, 224, 224).data,
    rgb = new Uint8Array(224 * 224 * 3);
  for (let i = 0, k = 0; i < pixels.length; i += 4) {
    rgb[k++] = pixels[i];
    rgb[k++] = pixels[i + 1];
    rgb[k++] = pixels[i + 2];
  }
  return rgb;
}
async function analyze(v, reference, signal) {
  if (v.image) return { shots: [{ start: 0, end: 60, motion: 0 }], cuts: [0] };
  const input = signatureCollector();
  const duration = Math.min(v.meta.sourceDuration, reference ? 60 : 600);
  const fps = duration <= 60 ? 25 : duration <= 180 ? 10 : 5;
  const n = Math.ceil(duration * fps);
  const times = Array.from({ length: n }, (_, i) => v.zero + i / fps);
  const gray = new Uint8Array(THUMB * THUMB),
    ctx = makeCanvas(THUMB, THUMB, true);
  const sink = videoSink(v, THUMB, THUMB, 'fill');
  let count = 0;
  for await (const item of sink.canvasesAtTimestamps(times)) {
    signal.throwIfAborted();
    if (item) {
      ctx.drawImage(item.canvas, 0, 0);
      const pixels = ctx.getImageData(0, 0, THUMB, THUMB).data;
      for (let i = 0, j = 0; i < pixels.length; i += 4)
        gray[j++] = (77 * pixels[i] + 150 * pixels[i + 1] + 29 * pixels[i + 2]) >> 8;
    }
    input.add(gray);
    if (++count % 32 === 0) await breathe();
  }
  return summarize(input.done(), fps);
}
async function describe(m, cache, reference, signal) {
  const key = m.id + (reference ? ':ref' : ':src');
  if (!features.has(key)) {
    const stats = await analyze(library.get(m.id), reference, signal);
    const result = await describeShots(m, stats, reference, signal, frame, embed);
    signal.throwIfAborted();
    features.set(key, result);
  }
  return features.get(key);
}
export const plan = createPlanner({ load, describe, frame });
