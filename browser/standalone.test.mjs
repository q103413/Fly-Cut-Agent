import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { Script } from 'node:vm';

test('Standalone page embeds all code, model weights and example media', async () => {
  const html = await readFile('dist/FlyCut.html', 'utf8');
  assert(html.includes('data-gateway="false"'));
  assert(!/<script[^>]+src=|<link[^>]+stylesheet/i.test(html));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 19);
  for (const name of ['FlyCutProject', '自由剪辑', 'AI 快剪', 'AI 剪爆款', '热门剪辑', 'splitClip', 'canvasRatio', 'reconnect', '磁力合屏', '螺旋飞入', 'motionMix', 'SpeechEdit', 'parseSrt', 'magnet-field'])
    assert(html.includes(name), name);
  assert(html.includes('id="recentProjects"'));
  assert(html.includes('function planningProgress(media,'));
  assert(html.includes('function planningLights(canvas)'));
  assert(html.includes('id="homeMotion"'));
  assert(html.includes('id="lightTrails"'));
  for (const name of ['flycut.svg', 'studio.jpg']) {
    assert(!html.includes('"' + name + '"'));
    assert(html.includes((await readFile('public/' + name)).toString('base64')));
  }
  assert(html.includes('function blastScene('));
  for (const id of ['blast','storm','blade','bloom']) assert(html.includes("id: '" + id + "'"));
  assert(html.includes('function arcadeScene('));
  assert(html.includes('function compositionProgress(plan,'));
  assert(html.includes('function flightLights('));
  assert(html.includes('id="previewFlight"'));
  for (const [, script] of scripts) new Script(script);
  const data = JSON.parse(html.match(/id="flycut-data">([^<]+)<\/script>/)[1]);
  assert.deepEqual(Buffer.from(data.weights, 'base64'), await readFile('models/weights.bin'));
  assert.equal(Object.keys(data.examples).length, 60);
  assert.equal(Object.keys(data.music).length, 5);
  for (const [key, file] of Object.entries(data.music))
    assert.deepEqual(Buffer.from(file, 'base64'), await readFile('public/bgm-' + key + '.mp3'));
  assert(data.examples['20.jpg'] && data.examples['r8.webm'] && data.examples['fx-blast.jpg']);
  for (const [name, file] of Object.entries(data.examples))
    assert.deepEqual(Buffer.from(file, 'base64'), await readFile('public/' + name));
  const served = await readFile('gateway/embed/index.html', 'utf8');
  assert(served === html.replace('data-gateway="false"', 'data-gateway="true"'));
});

const context = {
  scene: '测试',
  ratio: '16:9',
  limit: 15,
  initial: 1,
  slots: [{ start: 0, end: 1 }],
  effects: ['cut', 'fade'],
  candidates: [
    {
      clip: { id: 'private-id', start: 0, duration: 1, effect: 'cut' },
      feature: { quality: 0.5, m: { type: 'image', name: 'private.jpg' } },
    },
  ],
  frame: async () => 'data:image/jpeg;base64,/9j/1234',
};
const reply = () =>
  Response.json({ choices: [{ message: { content: '{"clips":[{"index":1,"effect":"fade"}]}' } }] });
test('Offline default, temporary direct profile, optional frames, local fallback and deletion', async (t) => {
  globalThis.document = { body: { dataset: { gateway: 'false' } } };
  t.after(() => delete globalThis.document);
  const { profiles, assist } = await import('./profiles.mjs?standalone');
  const key = randomBytes(24).toString('hex');
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return reply();
  });
  assert.deepEqual(await profiles(), []);
  const p = await profiles('save', {
    baseUrl: 'https://model.example/v1',
    model: 'vision',
    apiKey: key,
    label: 'vision',
  });
  assert.equal(calls.length, 0);
  assert(!JSON.stringify(await profiles()).includes(key));
  await assert.rejects(profiles('save', { ...p, baseUrl: 'https://other.example/v1' }));
  const plan = await assist({ ...p, prompt: '淡入' }, context, () => {}, new AbortController().signal);
  assert.equal(plan.clips[0].effect, 'fade');
  assert.equal(calls[0].url, 'https://model.example/v1/chat/completions');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.redirect, 'error');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer ' + key);
  assert(!/image_url|private-id|private\.jpg/.test(calls[0].options.body));
  await assist({ ...p, frames: true }, context, () => {}, new AbortController().signal);
  assert.match(calls[1].options.body, /image_url/);
  await profiles('delete', p);
  const fallback = await assist(p, context, () => {}, new AbortController().signal);
  assert.equal(fallback.planning.mode, 'fallback');
  assert.deepEqual(await profiles(), []);
  assert.equal(calls.length, 2);
});
test('Managed profile uses the same-origin Go gateway and cannot be edited by the browser', async (t) => {
  globalThis.document = { body: { dataset: { gateway: 'true' } } };
  t.after(() => delete globalThis.document);
  const { profiles, assist } = await import('./profiles.mjs?gateway');
  let sent;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === './api/models')
      return Response.json([{ id: 'a', revision: 'v', baseUrl: 'https://model.example', model: 'vision' }]);
    sent = { url, options };
    return reply();
  });
  const [p] = await profiles();
  assert(p.managed);
  await assert.rejects(profiles('delete', p));
  const result = await assist(p, context, () => {}, new AbortController().signal);
  assert.equal(result.planning.mode, 'model');
  assert.equal(sent.url, './api/plan');
  assert(!sent.options.headers.Authorization);
  assert.deepEqual(Object.keys(JSON.parse(sent.options.body)).sort(), ['content', 'id', 'revision']);
});

test('Embeddable panel contains the self-contained UI, with no local generation code or duplicated sidebar', async () => {
  const html = await readFile('dist/LinkeAI/flycut/index.html','utf8');
  assert.equal(html === await readFile('dist/FlyCut.html','utf8'),true);
  assert(!html.includes('function openAudioStudio('));
  assert(!html.includes('<nav'));
  assert(html.includes('musicPicks'));
  assert(html.includes('flycutvisibilitychange'));
  const { flycutAgent } = await import('../dist/LinkeAI/flycut/flycut-panel.mjs');
  assert.equal(flycutAgent.name,'AI 剪辑');
  assert(flycutAgent.url.endsWith('/flycut/index.html'));
});
