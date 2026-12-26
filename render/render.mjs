// Local H.264 renderer. No shell, web resources, or model-generated filter strings.
import { postOf, postStrength, sheet, soundSettings } from '../core/catalog.mjs';
import { motion, effects } from '../core/motion.mjs';
import { framing } from '../core/framing.mjs';
import { typeset } from '../core/typography.mjs';
import { spawn } from 'node:child_process';
import { isAbsolute, join, resolve, dirname } from 'node:path';
import { mkdtemp, writeFile, rm, stat, rename, mkdir } from 'node:fs/promises';

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const ffprobe = process.env.FFPROBE_PATH || 'ffprobe';
const formats =
  'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpeg,mpegts,flv,asf,gif,apng,png_pipe,jpeg_pipe,webp_pipe,hevc,image2,mjpeg,bmp_pipe,tiff_pipe,avif,ogg,m4v,h264,mxf';
const localInput = ['-protocol_whitelist', 'file', '-format_whitelist', formats];
const quiet = ['-v', 'error', '-nostdin', '-y', '-progress', 'pipe:1', '-nostats'];
const rate = 48000;

function run(cmd, args, cwd, report, signal) {
  return new Promise((resolve, reject) => {
    const job = spawn(cmd, args.map(String), {
      cwd,
      windowsHide: true,
      signal,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '',
      stderr = '',
      failure;
    // Wait for stdio/file handles to close before cleaning temporary files on Windows.
    job.on('error', (err) => {
      failure = err;
    });
    job.stderr.on('data', (b) => {
      stderr = (stderr + b).slice(-2500);
    });
    job.stdout.on('data', (b) => {
      stdout += b;
      if (!report) return;
      const parts = stdout.split(/\r?\n/);
      stdout = parts.pop();
      for (const line of parts) {
        const value = /^out_time_us=(\d+)$/.exec(line);
        if (value) report(Number(value[1]) / 1e6);
      }
    });
    job.on('close', (code) => {
      if (failure) reject(failure);
      else if (code !== 0) reject(new Error(stderr.trim() || cmd + ' failed (' + code + ')'));
      else resolve(stdout);
    });
  });
}

function assTrack(clip,w,h) {
  const font=process.platform==='win32'?'Microsoft YaHei':process.platform==='darwin'?'PingFang SC':'Noto Sans CJK SC';
  const {size,bottom}=typeset('',w,h);
  const at=n=>new Date(n*40).toISOString().slice(12,22);
  const rows=['[Script Info]','ScriptType: v4.00+','PlayResX: '+w,'PlayResY: '+h,'WrapStyle: 2',
    '[V4+ Styles]','Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
    'Style: Speech,'+font+','+size+',&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,10,10,'+bottom+',1',
    '[Events]','Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text'];
  const base=Math.round(clip.start*25);
  for (const cue of clip.cues) {
    const safe=cue.text.replace(/[{}\\\r\n]/g,' ');
    const line=typeset(safe,w,h).lines.join('\\N');
    rows.push('Dialogue: 0,'+at(cue.a-base)+','+at(cue.b-base)+',Speech,,0,0,0,,'+line);
  }
  return rows.join('\n')+'\n';
}

function filters(clip, index, frames, plan, audio, hasAudio, samples, keepLast, matte) {
  const { width: w, height: h, fps } = plan;
  const g = [];
  const fx = clip.effect || 'cut';
  const { frames: transition, degrees, arc, zoom } = motion(fx, frames, fps, plan.intensity);
  const active = fx !== 'cut' && frames > 2;
  // Crop first so ultra-wide photos do not allocate a huge off-screen intermediate.
  const { rotation, pan, fit } = framing(clip);
  const orient = ['', 'transpose=clock,', 'hflip,vflip,', 'transpose=cclock,'][rotation/90];
  const cover = orient + (fit === 'contain'
    ? 'scale=' + w + ':' + h + ':force_original_aspect_ratio=decrease:force_divisible_by=2,' +
      'pad=' + w + ':' + h + ':(ow-iw)/2:(oh-ih)/2:black,setsar=1,format=yuv420p'
    : "crop=w='min(iw,ih*" +
    w +
    '/' +
    h +
    ")':h='min(ih,iw*" +
    h +
    '/' +
    w +
    ")':x=(iw-ow)*" + pan + ":y=(ih-oh)*" + pan + ",scale=" +
    w +
    ':' +
    h +
    ':flags=bicubic:out_range=tv:out_color_matrix=bt709,setsar=1,format=yuv420p');
  // Clamp each segment to an exact frame count, including VFR footage and short source tails.
  const normalize =
    clip.type === 'image'
      ? 'trim=end_frame=1,' + cover + ',settb=1/' + fps + ',setpts=0'
      : 'setpts=PTS-STARTPTS,fps=' + fps + ':start_time=0:eof_action=pass,' + cover;
  // Render a gentle push on stills only. Oversampling reduces jumps from integer crop offsets.
  const push = clip.push && fit === 'cover' && clip.type === 'image' && frames > 1;
  const drift = push ? ',scale=iw*2:ih*2,format=yuv444p,zoompan=' +
    "z='1+0.08*on/" + (frames-1) + "':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=" +
    frames + ':s=' + w + 'x' + h + ':fps=' + fps + ',format=yuv420p' : '';
  g.push(
    '[0:v:0]' +
      normalize + drift +
      ',tpad=stop_mode=clone:stop=' +
      frames +
      ',trim=end_frame=' +
      frames +
      ',settb=1/' +
      fps +
      ',setpts=N[clip]',
  );
  let out = 'clip';
  if (active && fx === 'zoom') {
    // One frame out per input frame, centred crop, no frozen backdrop.
    g.push(
      "[clip]zoompan=z='1+" + zoom + "*pow(max(0,1-on/" + transition +
      "),2)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=" + w + 'x' + h + ':fps=' + fps + '[mix]',
    );
    out = 'mix';
  } else if (active) {
    let front = 'clip';
    const hold = ',tpad=stop_mode=clone:stop=' + (frames - 1) + ',settb=1/' + fps + ',setpts=N[back]';
    if (index === 0) {
      g.push('[clip]split[front][first]');
      // A softly defocused backdrop avoids an empty opening frame.
      g.push(
        '[first]trim=end_frame=1,scale=160:90,boxblur=4:2,scale=' +
          w +
          ':' +
          h +
          ',setsar=1,eq=brightness=-0.12' +
          hold,
      );
      front = 'front';
    } else {
      g.push('[1:v:0]format=yuv420p,setsar=1,trim=end_frame=1' + hold);
    }
    const sign = index % 2 ? 1 : -1;
    const p = 'min(1,t*' + fps + '/' + transition + ')';
    const ease = 'pow(1-(' + p + '),2)';
    if (fx === 'magnet') {
      // Split on an even scanline for 4:2:0. Both edges reach the seam on the same frame.
      const edge = 2 * Math.floor(h/4);
      const x = sign + '*W*.22*sin(PI*' + p + ')*' + ease;
      const trail = ":enable='lt(t," + Math.max(1,transition-2)/fps + ")'";
      g.push('['+front+']split[upper][lower]');
      g.push('[upper]crop=iw:'+edge+':0:0,drawbox=0:ih-4:iw:4:0xffb263@0.9:t=fill'+trail+'[top]');
      g.push('[lower]crop=iw:'+(h-edge)+':0:'+edge+',drawbox=0:0:iw:4:0x67efff@0.9:t=fill'+trail+'[bottom]');
      g.push("[back][top]overlay=x='"+x+"':y='-h*"+ease+"':shortest=1[half]");
      g.push("[half][bottom]overlay=x='-("+x+")':y='"+edge+"+h*"+ease+"':shortest=1[mix]");
    } else {
      const offsets =
        fx === 'vortex' ? "x='" + sign + "*W*.92*" + ease + "*cos(PI*" + p + ")':y='-H*.74*" + ease + "*sin(PI*" + p + ")':" :
        fx === 'fly' ? "x='" + sign * 1.04 + '*W*' + ease + "':y='" + arc + "*H*sin(PI*" + p + ")':"
          : fx === 'whip' ? "x='" + sign + '*W*' + ease + "':" : '';
      const radians = (sign * degrees * Math.PI) / 180;
      const transform =
        fx === 'whip' ? 'null' : fx === 'fade'
          ? 'fade=t=in:n=' + transition + ':alpha=1'
          : "rotate=a='" + radians + '*' + ease + "':c=none:enable='lt(t," + transition / fps + ")'";
      g.push('[' + front + ']format=yuva420p,' + transform + '[layer]');
      g.push('[back][layer]overlay=' + offsets + 'shortest=1:format=yuv420[mix]');
    }
    out = 'mix';
  }
  // Capture the clean outgoing frame before applying the light pass.
  if (keepLast) {
    g.push('[' + out + ']split[clean][capture]');
    g.push('[capture]trim=start_frame=' + (frames - 1) + ',setpts=PTS-STARTPTS[still]');
    out = 'clean';
  }
  if (matte) {
    const { columns, rows } = sheet;
    g.push('[' + matte + ':v:0]untile=' + columns + 'x' + rows +
      ',loop=loop=-1:size=' + columns * rows + ',trim=end_frame=' + frames +
      ',settb=1/' + fps + ',setpts=N,scale=' + w + ':' + h + ',setsar=1,format=gbrp[light]');
    g.push('[' + out + ']format=gbrp[base]');
    g.push('[base][light]blend=all_mode=screen:all_opacity=' + postStrength(plan.intensity) +
      ':shortest=1,format=yuv420p[graded]');
  } else g.push('[' + out + ']null[graded]');
  const speech = clip.cues?.length;
  if (speech) g.push('[graded]ass=cue.ass[spoken]');
  const layer=speech?'[spoken]':'[graded]';
  if (clip.caption) {
    const { size, gap, bottom } = typeset(clip.caption,w,h);
    const font = process.platform === 'win32' ? "fontfile='C\\:/Windows/Fonts/msyh.ttc'" :
      process.platform === 'darwin' ? "font='PingFang SC'" : "font='Noto Sans CJK SC'";
    g.push(layer+'drawtext=' + font + ':textfile=caption.txt:expansion=none:fontsize=' + size +
      ':fontcolor=white:borderw=2:bordercolor=black:line_spacing=' + gap +
      ':x=(w-text_w)/2:y=' + (speech ? bottom : 'h-text_h-'+bottom) + '[output]');
  } else g.push(layer+'null[output]');
  if (audio) {
    // Keep silence for missing tracks; encode AAC once, avoiding per-cut AAC delay.
    const src = hasAudio
      ? '[0:a:0]aresample=' +
        rate +
        ':async=1:first_pts=0,aformat=sample_fmts=s16:channel_layouts=stereo,apad'
      : 'anullsrc=r=' + rate + ':cl=stereo';
    const ramp = Math.min(192, Math.floor(samples / 4));
    g.push(
      src +
        ',atrim=end_sample=' +
        samples +
        ',asetpts=N/SR/TB,afade=t=in:ns=' +
        ramp +
        ',afade=t=out:ss=' +
        (samples - ramp) +
        ':ns=' +
        ramp +
        '[sound]',
    );
  }
  return g.join(';');
}

/**
 * Render a plan's clips sequentially. start is the source in-point, in seconds.
 * The optional fourth argument accepts an AbortSignal for user cancellation.
 */
export async function render(plan, outputPath, onProgress = () => {}, signal) {
  const { width, height, fps, clips } = plan;
  const { musicEnabled, musicTrack, musicVolume } = soundSettings(plan);
  if (
    ![width, height].every((d) => Number.isInteger(d) && d >= 16 && d <= 4096 && d % 2 === 0) ||
    !Number.isFinite(fps) ||
    fps < 1 ||
    fps > 120 ||
    !Array.isArray(clips) ||
    !clips.length
  ) {
    throw new Error('请检查画面尺寸、帧率及镜头列表');
  }
  let duration = 0,
    totalFrames = 0;
  const spans = clips.map((c) => {
    if (
      !isAbsolute(c.path) ||
      !Number.isFinite(c.start) ||
      c.start < 0 ||
      !Number.isFinite(c.duration) ||
      c.duration <= 0 ||
      c.duration > 86400 ||
      !['image', 'video'].includes(c.type) ||
      !effects.includes(c.effect || 'cut')
    ) {
      throw new Error('镜头参数无效');
    }
    postOf(c.post);
    duration += c.duration;
    const startFrame = totalFrames;
    totalFrames = Math.max(startFrame + 1, Math.round(duration * fps));
    const frames = totalFrames - startFrame;
    const samples = Math.round((totalFrames * rate) / fps) - Math.round((startFrame * rate) / fps);
    return { frames, samples, startFrame };
  });
  const output = resolve(outputPath);
  await mkdir(dirname(output), { recursive: true });
  const dir = await mkdtemp(join(dirname(output), '.render-'));
  let lastProgress = -1, currentClip = 0;
  const progress = (n) => {
    if (n > lastProgress) {
      lastProgress = n;
      onProgress(n, currentClip);
    }
  };
  try {
    progress(0);
    const audioSources = new Set(),
      seen = new Set();
    for (const c of clips) {
      if (seen.has(c.path)) continue;
      if (!(await stat(c.path)).isFile() || resolve(c.path) === output) throw new Error('素材路径无效');
      if (!plan.muted && c.type === 'video') {
        const track = await run(
          ffprobe,
          [
            '-v',
            'error',
            ...localInput,
            '-select_streams',
            'a:0',
            '-show_entries',
            'stream=index',
            '-of',
            'csv=p=0',
            c.path,
          ],
          dir,
          null,
          signal,
        );
        if (track.trim()) audioSources.add(c.path);
      }
      seen.add(c.path);
    }
    const audio = audioSources.size > 0;
    const list = [];
    for (let i = 0; i < clips.length; i++) {
      currentClip = i;
      const clip = clips[i];
      const { frames, samples, startFrame } = spans[i];
      const seconds = frames / fps;
      const keepLast =
        i + 1 < clips.length && !['cut', 'zoom'].includes(clips[i + 1].effect || 'cut') && spans[i + 1].frames > 2;
      const post = postOf(clip.post);
      const args = [
        ...quiet,
        '-abort_on',
        'empty_output_stream',
        '-filter_complex_threads',
        3,
        '-threads',
        2,
        ...localInput,
      ];
      if (clip.type === 'video') args.push('-ss', clip.start.toFixed(6), '-t', (seconds + 0.1).toFixed(6));
      args.push('-i', clip.path);
      const backdrop = i && !['cut', 'zoom'].includes(clip.effect || 'cut') && frames > 2 ? 'end' + (i - 1) + '.bmp' : '';
      if (backdrop) args.push('-framerate', fps, '-i', backdrop);
      const matte = post === 'none' ? 0 : backdrop ? 2 : 1;
      if (matte) args.push('-i', join(import.meta.dirname, '..', 'public', 'fx-' + post + '.jpg'));
      if (clip.cues?.length) await writeFile(join(dir,'cue.ass'),assTrack(clip,plan.width,plan.height));
      if (clip.caption) {
        const { lines } = typeset(clip.caption,plan.width,plan.height);
        await writeFile(join(dir, 'caption.txt'), lines.join('\n'));
      }
      const graph = filters(clip, i, frames, plan, audio, audioSources.has(clip.path), samples, keepLast, matte);
      args.push('-filter_complex', graph, '-map', '[output]');
      if (audio) args.push('-map', '[sound]', '-c:a', 'pcm_s16le', '-ar', rate);
      const file = 'part' + i + '.mov';
      args.push(
        '-c:v',
        'libx264',
        '-threads',
        4,
        '-pix_fmt',
        'yuv420p',
        '-color_range',
        'tv',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-preset',
        'veryfast',
        '-crf',
        19,
        '-bf',
        0,
        '-r',
        fps,
        '-movie_timescale',
        rate,
        file,
      );
      if (keepLast) args.push('-map', '[still]', '-frames:v', 1, '-update', 1, 'end' + i + '.bmp');
      const tick = (t) => progress((0.96 * (startFrame + Math.min(t * fps, frames))) / totalFrames);
      await run(ffmpeg, args, dir, tick, signal);
      if (backdrop) await rm(join(dir, backdrop));
      tick(seconds);
      list.push("file '" + file + "'", 'duration ' + seconds.toFixed(9));
    }
    await writeFile(join(dir, 'segments.ffconcat'), list.join('\n') + '\n');
    const mux = [
      ...quiet,
      '-f',
      'concat',
      '-safe',
      1,
      '-i',
      'segments.ffconcat',
    ];
    // Mix once on the complete timeline. A cut never restarts the music.
    const extra = musicEnabled || !!plan.voicePath;
    if (extra) {
      const length = Math.round(totalFrames * rate / fps);
      const fade = Math.max(1, Math.min(Math.round(length / 4), rate * .6));
      const inputs = audio ? ['[0:a:0]'] : [], graph = [];
      const allowed = ['-protocol_whitelist', 'file', '-format_whitelist', 'mp3,wav,ogg,flac,aac,mov,mp4,m4a,3gp,3g2,mj2'];
      let index = 0;
      if (musicEnabled) {
        const song = plan.musicPath || join(import.meta.dirname, '..', 'public', 'bgm-' + musicTrack + '.mp3');
        mux.push('-stream_loop', '-1', ...allowed, '-i', song);
        graph.push('[' + (++index) + ':a:0]aresample=' + rate + ',atrim=end_sample=' + length +
          ',asetpts=N/SR/TB,volume=' + musicVolume / 100 +
          ',afade=t=in:ns=' + Math.min(960, fade) + ',afade=t=out:ss=' + (length - fade) + ':ns=' + fade + '[score]');
        inputs.push('[score]');
      }
      if (plan.voicePath) {
        mux.push(...allowed, '-i', plan.voicePath);
        graph.push('[' + (++index) + ':a:0]aresample=' + rate + ',apad=whole_len=' + length +
          ',atrim=end_sample=' + length + ',asetpts=N/SR/TB,volume=' + (plan.voiceVolume ?? 85) / 100 + '[voice]');
        inputs.push('[voice]');
      }
      graph.push(inputs.join('') + (inputs.length === 1 ? 'anull' :
        'amix=inputs=' + inputs.length + ':duration=first:normalize=0,alimiter=limit=0.96:level=0:latency=1') + '[mix]');
      mux.push('-filter_complex', graph.join(';'));
    }
    mux.push('-map', '0:v:0', '-c:v', 'copy');
    if (extra || audio) mux.push('-map', extra ? '[mix]' : '0:a:0', '-c:a', 'aac', '-b:a', '192k');
    mux.push('-movflags', '+faststart', 'final.mp4');
    await run(ffmpeg, mux, dir, (t) => progress(0.96 + 0.035 * Math.min(1, (t * fps) / totalFrames)), signal);
    await rename(join(dir, 'final.mp4'), output);
    progress(1);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 2 });
  }
}
