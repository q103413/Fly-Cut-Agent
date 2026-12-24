import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {signatureCollector, THUMB} from './measure.mjs';
import {summarize} from './summarize.mjs';
import {analyze} from './analyze.mjs';

test('a brief flash does not create two spurious cuts', () => {
  const samples = signatureCollector();
  for (let i = 0; i < 75; i++) {
    samples.add(new Uint8Array(THUMB * THUMB).fill(i === 7 ? 255 : i < 25 || i >= 50 ? 0 : 150));
  }
  const result = summarize(samples.done(), 25);
  assert.deepEqual(result.flashes, [0.28]);
  assert.deepEqual(result.cuts, [0, 1, 2]);
  assert.equal(result.shots[0].look, result.shots[2].look);
  assert.equal(result.shots[1].motion, 0);
});

test('decode a silent MP4 under a path containing non-ASCII and spaces', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'flycut '));
  const file = join(dir, '测试 1.mp4');
  try {
    execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', 'color=c=white:size=128x72:rate=30:d=1',
      '-f', 'lavfi', '-i', 'color=c=black:size=128x72:rate=30:d=1',
      '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0', '-an', '-c:v', 'mpeg4', file
    ]);
    const result = await analyze(file);
    assert.equal(result.duration, 2);
    assert.deepEqual(result.cuts, [0, 1]);
    assert.equal(result.shots[0].kind, 'start');
    assert.equal(result.shots[1].kind, 'cut');
    assert.ok(result.shots[0].brightness > result.shots[1].brightness);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

test('reject URLs', async () => {
  await assert.rejects(analyze('https://example.org/test.mp4'), /本地视频/);
});

test('a reference never decodes past 60 seconds, longer source clips remain usable', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'flycut-cap-'));
  const file = join(dir, 'long.mp4');
  try {
    execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', 'color=c=white:size=64x36:rate=5:d=62',
      '-an', '-c:v', 'mpeg4', file,
    ]);
    assert.equal((await analyze(file, { reference: true })).duration, 60);
    assert.equal((await analyze(file)).duration, 62);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
