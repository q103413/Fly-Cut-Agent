import { registerAacEncoder } from '@mediabunny/aac-encoder';
import {
  Output,
  Mp4OutputFormat,
  WebMOutputFormat,
  BufferTarget,
  CanvasSource,
  AudioBufferSink,
  AudioBufferSource,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';
import { postOf, postStrength, sheet, soundSettings } from '../core/catalog.mjs';
import { paintSource, framing } from '../core/framing.mjs';
import { typeset, captionText, sourceCues } from '../core/typography.mjs';
import { asset, makeCanvas, videoSink, breathe, postBitmap, decodeMusic } from './media.mjs';
import { toOpenReel } from '../reel/bridge.mjs';
import { motion } from '../core/motion.mjs';
import { effects, sizes } from '../core/planner.mjs';

const fps = 25,
  sampleRate = 48000,
  bitrate = 4000000;
function validate(plan) {
  if (
    !Object.values(sizes).some(([w, h]) => w === plan.width && h === plan.height) ||
    !Array.isArray(plan.clips) ||
    plan.clips.length < 1 ||
    plan.clips.length > 60
  )
    throw Error('请检查输出比例和镜头数量');
  let frames = 0;
  const clips = plan.clips.map((c) => {
    const m = asset(c.id)?.meta;
    if (!m) throw Error('原素材已释放，可下载已合成的影片或重新导入素材');
    const start = m.type === 'image' ? 0 : Math.round(c.start * fps) / fps;
    const count = Math.round(c.duration * fps);
    if (
      !Number.isFinite(start + count) ||
      start < 0 ||
      count < 3 ||
      start + count / fps > m.sourceDuration + 0.0001 ||
      !effects.includes(c.effect)
    )
      throw Error('镜头时间超出素材范围，请检查入点和时长');
    frames += count;
    return { ...m, cues:sourceCues(c), caption: captionText(c.caption), ...framing(c), start, duration: count / fps, count, post: postOf(c.post), effect: c.effect, intro: motion(c.effect, count, fps, plan.intensity) };
  });
  const limit = plan.projectLimit === 600 ? 600 : 60;
  if (frames > fps * limit) throw Error('总时长不能超过 ' + limit + ' 秒');
  return {
    title: plan.title,
    width: plan.width,
    height: plan.height,
    fps,
    ...soundSettings(plan),
    intensity: plan.intensity,
    clips,
    frames,
  };
}
export function reel(plan) {
  return toOpenReel(validate(plan));
}
const audioOptions = { numberOfChannels: 2, sampleRate, bitrate: 128000 };
let registered = false;
export async function pickFormat(width, height, audio) {
  if (!globalThis.VideoEncoder)
    throw Error('此浏览器没有可用的视频编码器，请用新版 Chrome 或 Edge 打开本地文件或 HTTPS 网址');
  if (
    audio &&
    !registered &&
    globalThis.Worker &&
    globalThis.WebAssembly &&
    !(await canEncodeAudio('aac', audioOptions).catch(() => false))
  ) {
    registerAacEncoder();
    registered = true;
  }
  for (const [video, sound, ext] of [
    ['avc', 'aac', 'mp4'],
    ['vp9', 'opus', 'webm'],
    ['vp8', 'opus', 'webm'],
  ]) {
    const ok = await canEncodeVideo(video, { width, height, bitrate }).catch(() => false);
    if (ok && (!audio || (await canEncodeAudio(sound, audioOptions).catch(() => false))))
      return { video, sound, ext };
  }
  throw Error(
    audio
      ? '当前设备无法同时编码音视频，可换浏览器或关闭原声和配乐后重试'
      : '当前设备无法编码该视频，请更换支持 WebCodecs 的桌面浏览器',
  );
}
async function* images(v, c, width, height) {
  if (v.image) {
    const still = makeCanvas(width, height);
    for (let i = 0; i < c.count; i++) {
      if (!i || c.push) paintSource(still, v.image, c, 1+.08*i/(c.count-1));
      yield still.canvas;
    }
    return;
  }
  const times = Array.from({ length: c.count }, (_, i) => v.zero + c.start + (i + 0.25) / fps);
  const adjusted = c.rotation || c.pan !== .5;
  const scale = Math.min(1, 2560 / Math.max(v.meta.sourceWidth, v.meta.sourceHeight));
  const sink = adjusted ? videoSink(v, Math.max(1, Math.round(v.meta.sourceWidth*scale)),
    Math.max(1, Math.round(v.meta.sourceHeight*scale)), 'fill') : videoSink(v, width, height, c.fit);
  const frame = adjusted && makeCanvas(width, height);
  let last;
  for await (const item of sink.canvasesAtTimestamps(times)) {
    if (item && adjusted) {
      paintSource(frame, item.canvas, c);
      last = frame.canvas;
    } else if (item) last = item.canvas;
    if (!last) throw Error('镜头开头无法解码，请调整入点');
    yield last;
  }
}
// Use the same 25 fps timeline as the portable OpenReel project.
function paint(ctx, bg, frame, c, index, i) {
  const { width: w, height: h } = ctx.canvas;
  const { frames: intro, zoom, degrees, arc } = c.intro;
  if (c.effect === 'cut' || i >= intro) {
    ctx.drawImage(frame, 0, 0, w, h);
    return;
  }
  if (index === 0 && i === 0) {
    bg.save();
    bg.filter = 'blur(15px) brightness(0.80)';
    bg.drawImage(frame, -w * 0.06, -h * 0.06, w * 1.12, h * 1.12);
    bg.restore();
  }
  ctx.drawImage(bg.canvas, 0, 0);
  const s = index % 2 ? 1 : -1;
  const t = i / intro,
    r = (1 - t) ** 2;
  ctx.save();
  if (c.effect === 'fade') {
    ctx.globalAlpha = t;
    ctx.drawImage(frame, 0, 0);
  } else if (c.effect === 'zoom') {
    const k = zoom * r;
    ctx.drawImage(frame, -w * k / 2, -h * k / 2, w * (1 + k), h * (1 + k));
  } else if (c.effect === 'magnet') {
    const edge = 2 * Math.floor(h/4);
    const x = s*w*.22*Math.sin(Math.PI*t)*r;
    ctx.drawImage(frame,0,0,w,edge,x,-edge*r,w,edge);
    ctx.drawImage(frame,0,edge,w,h-edge,-x,edge+(h-edge)*r,w,h-edge);
    if(i < intro-2) {
      ctx.fillStyle='#ffb263';ctx.fillRect(x,edge*(1-r)-4,w,4);
      ctx.fillStyle='#67efff';ctx.fillRect(-x,edge+(h-edge)*r,w,4);
    }
  } else if (c.effect === 'vortex') {
    ctx.translate(w/2+s*w*.92*r*Math.cos(Math.PI*t), h/2-h*.74*r*Math.sin(Math.PI*t));
    ctx.rotate(s*r*degrees*Math.PI/180);
    ctx.drawImage(frame,-w/2,-h/2);
  } else if (c.effect === 'whip') {
    ctx.drawImage(frame, s * w * r, 0);
  } else {
    const flying = c.effect === 'fly';
    ctx.translate(
      w / 2 + (flying ? s * 1.04 * w * r : 0),
      h / 2 + (flying ? arc * h * Math.sin(Math.PI * t) : 0),
    );
    ctx.rotate((s * r * degrees * Math.PI) / 180);
    ctx.drawImage(frame, -w / 2, -h / 2);
  }
  ctx.restore();
}
// Copy only the selected ranges of the original material. Image slots and gaps stay silent.
async function shotAudio(v, c, signal) {
  const length = c.count * (sampleRate / fps);
  const output = new AudioBuffer({ numberOfChannels: 2, sampleRate, length });
  if (!v?.audio) return output;
  if (!(await v.audio.canDecode())) throw Error('浏览器无法解码这条原声，可勾选「静音」后重试');
  const start = v.zero + c.start;
  const sink = new AudioBufferSink(v.audio);
  for await (const { buffer, timestamp } of sink.buffers(start, start + c.duration)) {
    signal.throwIfAborted();
    const first = Math.round((timestamp - start) * sampleRate);
    const end = Math.min(length, first + Math.round(buffer.duration * sampleRate));
    for (let ch = 0; ch < 2; ch++) {
      const src = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
      const dest = output.getChannelData(ch);
      for (let i = Math.max(0, first); i < end; i++) {
        const pos = ((i - first) * buffer.sampleRate) / sampleRate;
        const j = Math.min(src.length - 1, Math.floor(pos));
        dest[i] = src[j] + (src[Math.min(j + 1, src.length - 1)] - src[j]) * (pos - j);
      }
    }
  }
  return output;
}
// Use absolute sample offsets, so music runs through cuts, silent clips and stills.
function mixScore(buffer, music, tick, plan) {
  const offset = tick * (sampleRate / fps);
  const end = plan.frames * (sampleRate / fps);
  const fade = Math.min(end / 4, sampleRate * .6);
  const gain = plan.musicVolume / 100;
  for (let ch = 0; ch < 2; ch++) {
    const src = music.getChannelData(Math.min(ch, music.numberOfChannels - 1));
    const dst = buffer.getChannelData(ch);
    for (let i = 0; i < dst.length; i++) {
      const pos = offset + i;
      const ramp = Math.min(1, pos / Math.min(960, fade), (end - pos) / fade);
      const mixed = dst[i] + src[pos % src.length] * gain * ramp;
      dst[i] = Math.min(.98, Math.max(-.98, mixed));
    }
  }
}
export async function render(draft, progress, signal) {
  const plan = validate(draft);
  const { clips, width, height, frames } = plan;
  const music = plan.musicEnabled ? await decodeMusic(plan.musicTrack, sampleRate) : null;
  const withAudio = !!music || (!plan.muted && clips.some((c) => c.hasAudio));
  const format = await pickFormat(width, height, withAudio);
  const ext = format.ext;
  let matte, matteKey;
  const ctx = makeCanvas(width, height),
    background = makeCanvas(width, height);
  const target = new BufferTarget();
  const output = new Output({
    format: ext === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target,
  });
  const video = new CanvasSource(ctx.canvas, { codec: format.video, bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: fps });
  const audio = withAudio ? new AudioBufferSource({ codec: format.sound, bitrate: 128000 }) : null;
  if (audio) output.addAudioTrack(audio);
  try {
    await output.start();
    let tick = 0;
    for (const [index, c] of clips.entries()) {
      signal.throwIfAborted();
      if (c.post !== matteKey) {
        matte?.close();
        matte = c.post === 'none' ? null : await postBitmap(c.post);
        matteKey = c.post;
      }
      const v = asset(c.id);
      if (audio) {
        const pcm = await shotAudio(plan.muted ? null : v, c, signal);
        if (music) mixScore(pcm, music, tick, plan);
        await audio.add(pcm);
      }
      const title = c.caption && typeset(c.caption, width, height);
      const captions=c.cues.map(cue=>({...cue,layout:typeset(cue.text,width,height)}));
      let current=0;
      let i = 0;
      for await (const pic of images(v, c, width, height)) {
        signal.throwIfAborted();
        paint(ctx, background, pic, c, index, i);
        if (i === c.count - 1) background.drawImage(ctx.canvas, 0, 0);
        if (matte) {
          const { width: w, height: h, columns, rows } = sheet;
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = postStrength(plan.intensity);
          ctx.drawImage(matte, (i % columns) * w, Math.floor(i / columns) % rows * h, w, h, 0, 0, width, height);
          ctx.restore();
        }
        const sourceFrame = Math.round(c.start*fps)+i;
        while (captions[current]?.b<=sourceFrame) current++;
        const cue = captions[current];
        for (const subtitle of [title,cue?.a<=sourceFrame ? cue.layout : null]) {
          if (!subtitle) continue;
          const { lines, size, gap, bottom } = subtitle;
          ctx.save();
          ctx.font = size + 'px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.strokeStyle = 'black'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.fillStyle = 'white';
          lines.forEach((line,j) => {
            const y = subtitle===title && captions.length ? bottom + (j+1)*(size+gap) :
              height - bottom - (lines.length-1-j)*(size+gap);
            ctx.strokeText(line, width/2, y, width*.92);
            ctx.fillText(line, width/2, y, width*.92);
          });
          ctx.restore();
        }
        await video.add(tick / fps, 1 / fps);
        i++;
        tick++;
        if (tick % 6 === 1 || i === c.count) {
          progress(
            (tick / frames) * 0.98,
            '在浏览器合成 ' + ext.toUpperCase() + ' · 第 ' + (index + 1) + ' / ' + clips.length + ' 个镜头',
            c.id, index,
          );
          await breathe();
        }
      }
      if (i !== c.count) throw Error('素材帧不完整，请缩短该镜头');
    }
    signal.throwIfAborted();
    await output.finalize();
    signal.throwIfAborted();
    if (!target.buffer?.byteLength) throw Error('没有生成可用的影片');
    return {
      ext,
      video: new Blob([target.buffer], { type: 'video/' + ext }),
      project: new Blob([JSON.stringify(toOpenReel(plan), null, 2)], { type: 'application/json' }),
    };
  } catch (e) {
    if (output.state === 'started') await output.cancel().catch(() => {});
    throw e;
  } finally {
    matte?.close();
    ctx.canvas.width = 1;
    background.canvas.width = 1;
  }
}
