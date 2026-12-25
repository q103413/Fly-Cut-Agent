// node --test render/render.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { render } from './render.mjs';

const ff = process.env.FFMPEG_PATH || 'ffmpeg';
const probe = process.env.FFPROBE_PATH || 'ffprobe';
function rms(file, start, duration) {
  const pcm = execFileSync(ff, ['-v', 'error', '-ss', String(start), '-i', file, '-t', String(duration),
    '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-']);
  let energy = 0;
  for (let i = 0; i < pcm.length; i += 2) energy += pcm.readInt16LE(i) ** 2;
  return Math.sqrt(energy * 2 / pcm.length);
}
const asset = (file) => join(import.meta.dirname, '..', 'public', file);

test('frame-accurate mixed clips, all effects, silent gaps, mute and cancellation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flycut-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'source with tone.mp4');
  execFileSync(ff, [
    '-v',
    'error',
    '-i',
    asset('r0.webm'),
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=600:sample_rate=44100',
    '-vf',
    'scale=320:240',
    '-c:v',
    'libx264',
    '-c:a',
    'aac',
    '-t',
    '2.5',
    source,
  ]);
  const clips = [
    { path: asset('1.jpg'), type: 'image', duration: 0.8, start: 0, effect: 'fly' },
    { path: source, type: 'video', duration: 0.68, start: 1.4, effect: 'spin' },
    { path: asset('r1.webm'), type: 'video', duration: 0.48, start: 1, effect: 'fade' },
    { path: asset('r2.webm'), type: 'video', duration: 0.76, start: 0, effect: 'fly' },
    { path: asset('3.jpg'), type: 'image', duration: 0.48, start: 0, effect: 'cut' },
    { path: source, type: 'video', duration: 0.52, start: 0, effect: 'zoom' },
    { path: asset('0.jpg'), type: 'image', duration: 0.48, start: 0, effect: 'whip' },
  ];
  const plan = { clips, width: 360, height: 640, fps: 25 };
  const output = join(dir, 'out.mp4');
  for (const muted of [false, true]) {
    const progress = [];
    await render({ ...plan, muted }, output, (p) => progress.push(p));
    assert.equal(progress[0], 0);
    assert.equal(progress.at(-1), 1);
    assert.ok(progress.every((p, i) => i === 0 || progress[i - 1] < p));
    const { streams } = JSON.parse(
      execFileSync(probe, [
        '-v',
        'error',
        '-of',
        'json',
        '-show_entries',
        'stream=codec_name,duration,width,height,nb_frames',
        output,
      ]),
    );
    assert.equal(streams[0].codec_name, 'h264');
    assert.equal(streams[0].width, 360);
    assert.equal(streams[0].height, 640);
    assert.equal(Number(streams[0].nb_frames), 105);
    assert.equal(Number(streams[0].duration), 4.2);
    assert.equal(streams.length, muted ? 1 : 2);
    if (!muted) {
      assert.equal(streams[1].codec_name, 'aac');
      assert.ok(Math.abs(Number(streams[1].duration) - 4.2) < 0.024);
      assert.ok(rms(output, .1, .45) < 5);
      assert.ok(rms(output, .9, .42) > 800);
    }
  }
  const score = { ...plan, clips: clips.slice(0, 2), musicEnabled: true, musicTrack: 'drift', musicVolume: 25 };
  for (const muted of [true, false]) {
    await render({ ...score, muted }, output);
    assert.ok(rms(output, .12, .45) > 100, 'music covers the still');
    const level = rms(output, .9, .3);
    assert.ok(muted ? level > 100 && level < 1400 : level > 1600, 'only mix in the test tone if selected');
  }
  await assert.rejects(render({ ...score, musicTrack: '../private' }, output), /配乐|曲库/);
  await assert.rejects(render({ ...score, musicVolume: 101 }, output), /音量/);
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(render(plan, output, undefined, abort.signal), { name: 'AbortError' });
  assert.ok(!(await readdir(dir)).some((file) => file.startsWith('.render-')));
});

test('post light animates and loops on a still without changing the shot length', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flycut-light-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, 'light.mp4');
  const clip = { path: asset('1.jpg'), type: 'image', start: 0, duration: 2.12, effect: 'cut', post: 'neon' };
  const plan = { clips: [clip], width: 320, height: 180, fps: 25, muted: true };
  await assert.rejects(render({ ...plan, clips: [{ ...clip, post: 'bad' }] }, output), /后期/);
  await render(plan, output);
  const pixels = execFileSync(ff, ['-v', 'error', '-i', output,
    '-vf', 'scale=80:45', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']);
  const size = 80 * 45 * 3;
  assert.equal(pixels.length, 53 * size);
  const delta = n => {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Math.abs(pixels[i] - pixels[n * size + i]);
    return sum / size;
  };
  assert(delta(18) > 2 && delta(18) > delta(48), 'the light sheet should repeat after frame 48');
});

test('A generated voice plays once, generated music loops, and both can overlay the same clip', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'flycut-mix-'));
  t.after(() => rm(dir, { recursive:true, force:true }));
  const tone = join(dir,'test.wav'), file = join(dir,'mix.mp4');
  execFileSync(ff, ['-v','error','-f','lavfi','-i','sine=frequency=600:duration=0.4',tone], { windowsHide:true });
  const plan = { width:320, height:180, fps:25, voicePath:tone, voiceVolume:80,
    clips:[{ path:asset('1.jpg'), type:'image', duration:1.2, start:0, effect:'cut' }] };
  await render(plan,file);
  assert.ok(rms(file,.05,.25)>200);
  assert.ok(rms(file,.6,.35)<5);
  await render({ ...plan, musicPath:tone, musicEnabled:true, musicVolume:40 },file);
  assert.ok(rms(file,.65,.25)>100);
});
