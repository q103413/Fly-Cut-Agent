import {spawn} from 'node:child_process';
import {isAbsolute, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {stat} from 'node:fs/promises';
import {signatureCollector, THUMB} from './measure.mjs';
import {summarize} from './summarize.mjs';

const fps = 25, maxSeconds = 600;
const frameSize = THUMB * THUMB;

export async function analyze(file, {signal, reference = false, ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'} = {}) {
  if (!isAbsolute(file) || !(await stat(file)).isFile()) throw new Error('请传入本地视频文件的完整路径');
  const input = signatureCollector();
  // Sample on presentation time for variable frame rate footage. Avoid fetching external media.
  const processVideo = spawn(ffmpeg, [
    '-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
    '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,flv,mpeg,mpegts,asf,ogg,mxf,h264,hevc',
    '-threads', '2', '-i', file, '-map', '0:v:0', '-an', '-sn', '-dn',
    '-vf', `setpts=PTS-STARTPTS,fps=${fps},scale=${THUMB}:${THUMB}:flags=area,format=gray`,
    '-frames:v', String(reference ? 60 * fps : maxSeconds * fps + 1), '-threads', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'
  ], {shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal, timeout: 180000, killSignal: 'SIGKILL'});
  let pending = Buffer.alloc(0), error = '';
  processVideo.stderr.on('data', chunk => { error = (error + chunk).slice(-500); });
  processVideo.stdout.on('data', chunk => {
    const buffer = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    let offset = 0;
    while (buffer.length - offset >= frameSize) {
      input.add(buffer.subarray(offset, offset + frameSize));
      offset += frameSize;
    }
    pending = buffer.subarray(offset);
  });
  const code = await new Promise((done, fail) => {
    processVideo.once('error', fail);
    processVideo.once('close', done);
  });
  if (code !== 0 || pending.length) throw new Error('参考视频解码失败，建议使用 MP4 或 WebM。' + error);
  const signatures = input.done();
  if (signatures.count > maxSeconds * fps) throw new Error('请将参考视频缩短至 10 分钟以内');
  return summarize(signatures, fps);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (!process.argv[2]) throw new Error('node style/analyze.mjs <视频文件路径>');
    console.log(JSON.stringify(await analyze(resolve(process.argv[2]))));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
