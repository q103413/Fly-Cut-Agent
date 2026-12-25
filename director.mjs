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
const root = import.meta.dirname;
import { hits } from './core/catalog.mjs';
import { createPlanner, describeShots } from './core/planner.mjs';
export { sizes, effects, themes } from './core/planner.mjs';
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
export async function inspectAudio(path, id, name, size, role) {
  const { stdout } = await exec(process.env.FFPROBE_PATH || 'ffprobe', [
    '-v', 'error', '-protocol_whitelist', 'file', '-format_whitelist', 'mp3,wav,ogg,flac,aac,mov,mp4,m4a,3gp,3g2,mj2',
    '-select_streams', 'a:0', '-show_entries', 'format=duration,format_name:stream=codec_name,channels',
    '-of', 'json', path,
  ], { timeout: 20000, windowsHide: true });
  const { streams, format } = JSON.parse(stdout);
  const ext = { mp3: 'mp3', wav: 'wav', ogg: 'ogg', flac: 'flac', aac: 'aac', mov: 'm4a' }[format.format_name.split(',')[0]];
  const sourceDuration = Number(format.duration);
  if (!ext || !streams[0]?.channels || streams[0].channels > 8 || !Number.isFinite(sourceDuration) ||
      sourceDuration <= 0 || sourceDuration > 1200) throw Error('请检查音频格式或时长');
  return { id, name: name.replace(/\.\w+$/, '.' + ext), type: 'audio', size, role, sourceDuration };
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
async function describe(m, cache, reference = false, signal) {
  const builtIn = reference && /^r\d+$/.test(m.id);
  const cutSheet = builtIn && hits[Number(m.id.slice(1))]?.frames;
  const file = m.id + (cutSheet ? '-ref4' : reference ? '-ref3' : '-src3') + '.features';
  if (builtIn) {
    try {
      return JSON.parse(await readFile(join(root, 'models', file), 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  const key = join(cache, file);
  try {
    return JSON.parse(await readFile(key, 'utf8'));
  } catch {}
  const still = m.type === 'image';
  const stats = still
    ? { shots: [{ start: 0, end: 60, motion: 0 }], cuts: [0] }
    : await analyze(m.path, { signal, reference });
  const result = await describeShots(m, stats, reference, signal, frame, net.embed);
  await writeFile(key, JSON.stringify(result));
  return result;
}
// Run in the container build only. No uploads or account data are used.
export async function precomputeReferences() {
  const cache = join(root, 'models');
  await net.load(cache);
  for (const [i, { seconds: sourceDuration }] of hits.entries()) {
    const id = 'r' + i;
    const m = { id, type: 'video', sourceDuration, path: join(root, 'public', id + '.webm') };
    await describe(m, cache, true);
  }
}
export const plan = createPlanner({ load: () => net.load(join(root, 'models')), describe, frame });
