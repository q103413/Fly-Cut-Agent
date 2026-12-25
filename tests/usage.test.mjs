import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createUsage, mediaPoints } from '../core/usage.mjs';
import { createGeneration } from '../core/generation.mjs';
import { createModels } from '../model.mjs';

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'FlyCut-usage-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('Shared budget survives new instances and only resets on Shanghai day and month boundaries', async t => {
  const dir = await temp(t);
  let clock = Date.parse('2026-01-30T15:59:59Z');
  const env = { FLYCUT_DAILY_POINTS: '80', FLYCUT_MONTHLY_POINTS: '120' };
  const open = () => createUsage(dir, { now: () => clock, env });
  const calls = await Promise.allSettled([open().chat(), open().chat(), open().chat()]);
  assert.equal(calls.filter(c => c.status === 'fulfilled').length, 2);
  assert.equal((await open().status()).today, 80);
  await assert.rejects(open().chat(), /今日剩余 0 点/);
  clock += 1000;
  assert.equal((await open().status()).today, 0);
  await assert.rejects(open().chat(true), /本月剩余 40 点/);
  assert.equal((await open().chat()).total, 120);
  clock += 86400000;
  assert.equal((await open().status()).total, 0);
  assert.equal((await open().chat(true)).today, 80);
  clock -= 86400000;
  await assert.rejects(open().chat(), /本机时间/);
});

test('Bad storage and invalid or zero caps never turn into unlimited spending', async t => {
  const dir = await temp(t);
  await assert.rejects(createUsage(dir, { env: { FLYCUT_DAILY_POINTS: '-1' } }).chat(), /配置/);
  await assert.rejects(createUsage(dir, { env: { FLYCUT_MONTHLY_POINTS: '0' } }).chat(), /本月剩余 0 点/);
  await writeFile(join(dir, 'usage.sqlite'), 'broken database contents');
  await assert.rejects(createUsage(dir).chat(), /已阻止/);
});

test('Validated media settings determine credits, including the duration of an upgrade', () => {
  const price = (model, params = {}) => mediaPoints({ model, params });
  assert.equal(price('gpt-image-2.5'), 50);
  assert.equal(price('gpt-image-2.6'), 65);
  assert.equal(price('muse-video', { duration: '5', resolution: '720p' }), 105);
  assert.equal(price('kling-v4.5-preview', { duration: '5', resolution: '480p' }), 310);
  assert.equal(price('kling-v4.5-preview', { duration: '5', resolution: '1080p', draft_task_id: '9' }), 1155);
  assert.equal(price('minimax-h3', { duration: '4', resolution: '768P', image_url: Array(7).fill('ref') }), 336);
  assert.throws(() => price('minimax-h3', { video_url: ['url'] }), /参考视频/);
  assert.equal(mediaPoints({ model: 'minimax-h3', params: {
    duration: '4', resolution: '768P', video_url: ['v1','v2'],
  } }, 120), 520);
  assert.throws(() => price('unknown'), /计算/);
});

test('Quota rejection sends nothing, leaves no phantom jobs, duplicate IDs consume once', async t => {
  const dir = await temp(t);
  const folder = join(dir, 'jobs');
  const usage = createUsage(dir, { env: { FLYCUT_DAILY_POINTS: '105' } });
  let called = 0;
  const manager = await createGeneration({
    folder, usage, profile: async () => ({ id: '1', revision: 'r', apiKey: randomUUID() }),
    call: async () => ({ task_id: ++called }),
  });
  t.after(() => manager.close());
  const req = { profileId: '1', revision: 'r', confirmed: true, id: randomUUID(), model: 'muse-video',
    prompt: 'Sunrise', ratio: '16:9', duration: 5, resolution: '720p', points: 0 };
  await assert.rejects(manager.submit({ ...req, duration: 6 }), /今日剩余/);
  assert.deepEqual(await readdir(folder), []);
  assert.equal(called, 0);
  await manager.submit(req);
  await manager.submit(req);
  await assert.rejects(manager.submit({ ...req, id: randomUUID() }), /今日剩余 0 点/);
  assert.equal(called, 1);
  assert.equal((await manager.list()).items.length, 1);
  assert.equal((await usage.status()).today, 105);
});

test('Connection tests and dialogue cannot bypass a zero budget', async t => {
  const dir = await temp(t);
  const usage = createUsage(dir, { env: { FLYCUT_DAILY_POINTS: '0' } });
  const models = createModels(dir, { usage });
  const profile = await models.change('save', { model:'test', protocol:'chat',
    baseUrl:'https://example.invalid/v1', apiKey: randomUUID() });
  await assert.rejects(models.probe('test', profile), /今日剩余 0 点/);
  await assert.rejects(models.refine({ ...profile, prompt: '缩短开头', shots: [{ duration: 1, effect: 'cut' }] }),
    /今日剩余 0 点/);
});

test('Audio shares the global ledger and has independent atomic caps at both boundaries', async t => {
  const folder = await temp(t), env = { FLYCUT_AUDIO_DAILY_POINTS:'120', FLYCUT_AUDIO_MONTHLY_POINTS:'140' };
  let now = Date.parse('2026-03-05T10:00:00Z');
  const usage = createUsage(folder, { env, now:() => now });
  const music = { model:'suno-v6', params:{} };
  const speech = n => ({ model:'doubao-seed-tts-3.0', prompt:'字'.repeat(n), params:{} });
  const results = await Promise.allSettled([usage.media(music),usage.media(music)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length,1);
  await assert.rejects(usage.media(speech(1)),/今日音频/);
  await usage.chat();
  assert.equal((await usage.status()).today,160);
  now += 86400000;
  await assert.rejects(usage.media(speech(101)),/本月音频/);
  env.FLYCUT_DAILY_POINTS = '0';
  await assert.rejects(usage.media(speech(90)));
  assert.equal((await usage.status()).audio.total,120);
  env.FLYCUT_DAILY_POINTS = '500';
  await usage.media(speech(100));
  assert.equal((await usage.status()).audio.total,140);
  env.FLYCUT_AUDIO_MONTHLY_POINTS = '0';
  await assert.rejects(usage.media(speech(1)));
  assert.equal((await usage.status()).total,180);
});
