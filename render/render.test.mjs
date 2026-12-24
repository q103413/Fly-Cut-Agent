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
const asset = (file) => join(import.meta.dirname, '..', 'public', file);

test('frame-accurate mixed clips, all effects, silent gaps, mute and cancellation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flycut-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'source with silence.mp4');
  execFileSync(ff, [
    '-v',
    'error',
    '-i',
    asset('r0.webm'),
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=mono',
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
    }
  }
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(render(plan, output, undefined, abort.signal), { name: 'AbortError' });
  assert.ok(!(await readdir(dir)).some((file) => file.startsWith('.render-')));
});
