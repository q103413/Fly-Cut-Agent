import test from 'node:test';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm, stat, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createModels, validateEdit } from '../model.mjs';

test('Models: private storage, no key reuse across providers, no unsafe endpoints', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'FlyCut config '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const models = createModels(dir);
  assert.deepEqual(await models.profiles(), []);
  const apiKey = randomBytes(24).toString('hex');
  const first = {
    baseUrl: 'https://first.example/v1/chat/completions/',
    model: 'vendor/video-text-v2',
    apiKey,
  };
  for (const baseUrl of [
    '',
    'http://localhost:8000/v1',
    'http://127.0.0.1:8080/v1',
    'https://169.254.169.254/v1',
    'https://[::1]/v1',
    'https://first.example/v1?key=foo',
    'https://user:pass@first.example/v1',
    'file:///tmp/x',
  ]) {
    await assert.rejects(models.change('save', { ...first, baseUrl }));
  }
  const p = await models.change('save', first);
  assert.equal(p.baseUrl, 'https://first.example/v1');
  assert(!JSON.stringify(p).includes(apiKey));
  await assert.rejects(models.change('save', { ...p, baseUrl: 'https://second.example/v1' }), /密钥/);
  await assert.rejects(models.probe('list', { ...p, baseUrl: 'https://second.example/v1' }), /密钥/);
  await assert.rejects(models.change('save', { ...p, revision: 'wrong', model: 'other' }), /配置已变更/);
  const second = await models.change('save', { ...p, model: 'second', copy: true });
  const restored = await createModels(dir).profiles();
  assert.deepEqual(restored, [p, second]);
  const file = join(dir, 'config', 'models.json');
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o077, 0);
  await models.change('delete', p);
  await models.change('delete', second);
  assert.deepEqual(await models.profiles(), []);
  assert(!(await readFile(file, 'utf8')).includes(apiKey));
});
test('Models: validate indices, durations, effects, total frames and discard untrusted fields', () => {
  const a = { clip: { id: 'p0', start: 0, duration: 1, effect: 'fly' } };
  const run = (clips) => validateEdit({ clips }, [a, a], 1, ['fly', 'cut']);
  for (const bad of [
    [],
    null,
    [{}],
    [{ index: 3 }],
    [{ index: -1 }],
    [{ index: 1 }, { index: 1 }],
    [{ index: 1, duration: 0.1 }],
    [{ index: 1, duration: '1' }],
    [{ index: 1, duration: 1.1 }],
    [{ index: 1, effect: 'unknown' }],
    [{ index: 1 }, { index: 2 }],
  ]) {
    assert.throws(() => run(bad));
  }
  const [clip] = run([
    { index: 2, id: 'malicious', start: 5, reason: '<html>', duration: 0.79, effect: 'cut' },
  ]);
  assert.equal(clip.id, 'p0');
  assert.equal(clip.start, 0);
  assert.equal(clip.duration, 0.8);
  assert(!JSON.stringify(clip).includes('html'));
});

test(
  'Model HTTP: opt-in, switching, list, probe, reference privacy, export, fallback, cancellation',
  { timeout: 120000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'FlyCut 模型 '));
    const secret = randomBytes(24).toString('hex');
    const calls = [];
    let mode = 'normal';
    const mock = createServer(async (req, res) => {
      let raw = '';
      for await (const part of req) raw += part;
      calls.push({ path: req.url, auth: req.headers.authorization, raw, body: raw ? JSON.parse(raw) : null });
      if (mode === 'delay') {
        return;
      }
      if (mode === 'reject') {
        res.writeHead(401);
        return res.end(secret);
      }
      if (mode === 'redirect') {
        res.writeHead(307, { Location: '/stolen' });
        return res.end();
      }
      if (req.url === '/v1/models')
        return res.end(
          JSON.stringify({ data: [{ id: 'vision' }, { id: 'text' }, { id: 'text' }, { id: '<script>' }] }),
        );
      let clips =
        mode === 'probe'
          ? [{ index: 1, duration: 1, effect: 'cut' }]
          : [
              { index: 2, duration: 0.32, effect: 'spin' },
              { index: 1, duration: 0.36, effect: 'cut' },
            ];
      if (mode === 'invalid') clips = [{ index: 999 }];
      const content =
        mode === 'junk' ? secret : '\x60\x60\x60json\n' + JSON.stringify({ clips, score: { track:'silk', alt:'rush', volume:44, reason:'弦乐配慢镜头', style:'温暖弦乐' } }) + '\n\x60\x60\x60';
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
    mock.listen(0, '127.0.0.1');
    await once(mock, 'listening');
    const p = spawn(process.execPath, ['server.mjs'], {
      env: { ...process.env, PORT: '0', FLYCUT_DATA: dir },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let errors = '';
    p.stderr.on('data', (chunk) => (errors += chunk));
    t.after(async () => {
      mock.closeAllConnections();
      mock.close();
      if (p.exitCode === null) {
        p.kill();
        await once(p, 'close');
      }
      await rm(dir, { recursive: true, force: true });
      assert(!errors.includes(secret));
    });
    const url = await new Promise((resolve, reject) => {
      p.on('exit', () => reject(Error('FlyCut startup failed')));
      p.stdout.on('data', (s) => {
        const hit = s.toString().match(/http:\/\/127.0.0.1:\d+/);
        if (hit) resolve(hit[0]);
      });
    });
    async function api(path, body) {
      const r = await fetch(
        url + '/api/' + path,
        body
          ? {
              method: 'POST',
              headers: { 'X-FlyCut': '1' },
              body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
            }
          : {},
      );
      const raw = await r.text();
      assert(!raw.includes(secret));
      const o = JSON.parse(raw);
      if (o.error) throw Error(o.error);
      return o;
    }
    async function done(id) {
      for (let i = 0; i < 900; i++) {
        const status = await api('job?id=' + id);
        if (status.done) return status.result;
        await delay(50);
      }
      throw Error('job timeout');
    }
    const input = {
      ids: ['p0', 'p1', 'p2', 'p3'],
      mode: 0,
      choice: 0,
      ratio: '16:9',
      limit: 15,
      effect: 'fly',
    };
    const plan = async (options) => done((await api('plan', { ...input, ...options })).id);
    assert.deepEqual(await api('models'), []);
    assert.equal((await plan()).planning.mode, 'builtin');
    assert.equal((await plan({ assist: { id: 'missing' } })).planning.mode, 'fallback');
    const baseUrl = 'http://127.0.0.1:' + mock.address().port + '/v1';
    await mkdir(join(dir, 'config'));
    await writeFile(
      join(dir, 'config', 'models.json'),
      JSON.stringify({ profiles: [{ id: 'first', label: 'text', baseUrl, apiKey: secret, model: 'text' }] }),
    );
    assert.equal((await fetch(url + '/config/models.json')).status, 404);
    assert.equal((await fetch(url + '/api/models/save', { method: 'POST', body: '{}' })).status, 400);
    const [first] = await api('models');
    assert.deepEqual((await api('models/list', first)).models, ['text', 'vision']);
    assert.equal(calls.length, 1);
    mode = 'probe';
    assert.equal((await api('models/test', first)).ok, true);
    assert(!calls.at(-1).raw.includes('image_url'));
    const second = await api('models/save', { ...first, copy: true, model: 'vision', label: '视觉' });
    assert.equal((await api('models')).length, 2);
    mode = 'normal';
    const local = await plan();
    assert.equal(calls.length, 2);
    const cut = await plan({ followMusic:true, followVolume:true, assist: { ...first, prompt: '前两段对调' } });
    assert.equal(cut.planning.mode, 'model');
    assert.equal(cut.musicTrack, 'silk');
    assert.equal(cut.musicVolume, 44);
    assert.equal(cut.scorePick.alt, 'rush');
    assert.deepEqual(
      cut.clips.map((x) => x.id),
      [local.clips[1].id, local.clips[0].id],
    );
    assert.equal(cut.clips[0].effect, 'spin');
    const plain = calls.at(-1);
    assert.equal(plain.path, '/v1/chat/completions');
    assert.equal(plain.body.model, 'text');
    assert.equal(plain.body.max_tokens, 4096);
    assert.equal((await api('usage')).today, 80);
    assert(plain.raw.includes('前两段对调'));
    assert(!/image_url|\.jpg|\.webm|\.src|\.flycut-local|\.features/.test(plain.raw));
    const movie = await done((await api('render', cut)).id);
    assert.equal((await fetch(url + '/out/' + movie.key + '.mp4')).status, 200);
    assert.equal(calls.at(-1), plain);
    const hot = await plan({ mode: 1, musicTrack: 'lemon', musicVolume: 21, assist: second });
    assert.equal(hot.musicTrack, 'lemon');
    assert.equal(hot.musicVolume, 21);
    assert.equal(hot.planning.mode, 'model');
    assert.equal(calls.at(-1).body.model, 'vision');
    assert(!calls.at(-1).raw.includes('image_url'));
    const userFile = await api('upload?name=private-name.webm', await readFile('public/r0.webm'));
    const ref = await plan({ mode: 2, ref: userFile.id, assist: { ...second, frames: true } });
    assert.equal(ref.planning.mode, 'model');
    assert.equal(ref.planning.frames, true);
    const withFrames = calls.at(-1);
    const parts = withFrames.body.messages[1].content;
    const pictures = parts.filter((x) => x.type === 'image_url');
    assert(pictures.length > 0 && pictures.length <= 12);
    assert(pictures.every((x) => x.image_url.url.startsWith('data:image/jpeg;base64,/9j/')));
    assert(parts.some((x) => x.text?.startsWith('参考节拍')));
    assert(!withFrames.raw.includes(userFile.id) && !withFrames.raw.includes('private-name'));
    assert(ref.clips.every((c) => c.id !== userFile.id));
    for (mode of ['invalid', 'reject', 'redirect', 'junk']) {
      const fallback = await plan({ assist: first });
      assert.equal(fallback.planning.mode, 'fallback');
      assert.deepEqual(fallback.clips, local.clips);
      if (mode === 'reject') assert.match(fallback.planning.message, /鉴权失败/);
    }
    assert(calls.every((c) => c.auth === 'Bearer ' + secret && c.path.startsWith('/v1/')));
    mode = 'delay';
    const before = calls.length;
    const { id } = await api('plan', { ...input, assist: second });
    for (let n = 0; n < 100 && calls.length === before; n++) await delay(30);
    assert.equal(calls.length, before + 1);
    await api('cancel', { id });
    await assert.rejects(done(id), /已停止/);
    await api('models/delete', second);
    assert.deepEqual(await api('models'), [first]);
  },
);

test('Native providers: catalog, authentication, refinement, thumbnails and daily demo cap', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'flycut-provider-'));
  const file = join(folder, 'models.json');
  const secret = randomBytes(24).toString('hex');
  const log = [];
  const mock = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = raw && JSON.parse(raw);
    log.push({ url: req.url, headers: req.headers, body, raw });
    if (!raw) {
      const data = [{ id: 'demo' }, { id: secret }];
      const models = [
        { name: 'models/demo', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/embedding', supportedGenerationMethods: ['embedContent'] },
        { name: 'models/../invalid' },
      ];
      return res.end(JSON.stringify({ data, models }));
    }
    const text = JSON.stringify({highlights:[1,1,5],filler:[0,1,2], clips: [{ index: 1, duration: 0.8, effect: 'fade', path: 'untrusted' }] });
    const reply = req.url.endsWith('/messages') ? { content: [{ type: 'text', text }] }
      : req.url.endsWith('/responses') ? { output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }
      : req.url.endsWith(':generateContent') ? { candidates: [{ content: { parts: [{ thought: true, text: 'ignored' }, { text }] } }] }
      : { choices: [{ message: { content: text } }] };
    res.end(JSON.stringify(reply));
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  t.after(async () => {
    mock.closeAllConnections();
    mock.close();
    await rm(folder, { recursive: true, force: true });
  });
  const baseUrl = 'http://127.0.0.1:' + mock.address().port + '/v1';
  const profiles = ['chat', 'gemini', 'anthropic', 'responses'].map((protocol) => ({
    id: protocol, label: protocol, protocol, baseUrl, apiKey: secret, model: 'demo',
  }));
  await writeFile(file, JSON.stringify({ profiles, dailyLimit: 1 }));
  const client = createModels(folder, { folder });
  const context = {
    candidates: [{ clip: { id: 'private-id', duration: 1, start: 0, effect: 'cut' }, feature: { m: { type: 'image' } } }],
    slots: [], effects: ['cut', 'fade'], limit: 1, initial: 1, frame: async () => Buffer.from('mock-frame'),
  };
  const call = (service, p) => service.assist({ ...p, frames: true }, context, () => {}, new AbortController().signal);
  for (const p of await client.profiles()) {
    assert.deepEqual(await client.probe('list', p), { models: ['demo'] });
    assert.deepEqual(await client.probe('test', p), { ok: true });
    await assert.rejects(client.probe('test', { ...p, protocol: p.protocol === 'chat' ? 'gemini' : 'chat' }), /密钥/);
    const input = { ...p, prompt: '让第一镜更柔和', shots: [{ duration: 1, effect: 'cut', id: 'private-id' }] };
    assert.deepEqual(await client.refine(input), { changes: [{ index: 1, duration: 0.8, effect: 'fade' }] });
    assert(!log.at(-1).raw.includes('private-id'));
    const result = await call(client, p);
    assert.equal(result.planning.mode, 'model');
    const { url, headers, body, raw } = log.at(-1);
    assert(!raw.includes('private-id') && !raw.includes(secret) && !url.includes(secret));
    assert(raw.includes(Buffer.from('mock-frame').toString('base64')));
    if (p.protocol === 'gemini') {
      assert.equal(headers['x-goog-api-key'], secret);
      assert.equal(url, '/v1/models/demo:generateContent');
      assert(body.contents[0].parts.at(-1).inlineData.data);
    } else if (p.protocol === 'anthropic') {
      assert.equal(headers['x-api-key'], secret);
      assert.equal(url, '/v1/messages');
      assert(body.messages[0].content.at(-1).source.data);
    } else {
      assert.equal(headers.authorization, 'Bearer ' + secret);
      if (p.protocol === 'responses') {
        assert.equal(url, '/v1/responses');
        assert.equal(body.store, false);
        assert.equal(body.input[0].content.at(-1).type, 'input_image');
      } else assert.equal(url, '/v1/chat/completions');
    }
  }
  let paid=0;
  const analyzer=createModels(folder,{folder,localRelay:true,usage:{chat(frames){assert.equal(frames,false);paid++;}}});
  const [profile]=await analyzer.profiles();
  const speech={...profile,lines:['注意这个切点','呃']};
  await assert.rejects(analyzer.highlights(speech),/确认/);
  await assert.rejects(analyzer.highlights({...speech,confirmed:true,lines:Array(161).fill('长文本')}),/160/);
  assert.equal(paid,0);
  assert.deepEqual(await analyzer.highlights({...speech,confirmed:true}),{highlights:[1],filler:[2]});
  assert.equal(paid,1);
  assert(!log.at(-1).raw.includes('private-id'));
  const managed = () => createModels(folder, { managed: true, folder });
  const [first] = await managed().profiles();
  assert.deepEqual(Object.keys(first).sort(), ['id','label','managed','revision']);
  await assert.rejects(managed().change('save', first));
  await assert.rejects(managed().probe('list', first));
  await assert.rejects(managed().refine(first));
  const before = log.length;
  assert.equal((await call(managed(), first)).planning.mode, 'model');
  assert.equal((await call(managed(), first)).planning.mode, 'fallback');
  assert.equal(log.length, before + 1);
});
