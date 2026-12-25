import test from 'node:test';
import { strict as assert } from 'node:assert';
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, utimes, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { parsePortableEdit } from '../reel/openreel-core.mjs';

test('Public demo: no sign-in, private file access or admin actions', { timeout: 30000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'flycut-demo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const demo = join(dir, 'temporary-demo', 'works');
  const privateDir = join(dir, 'works');
  const old = 'a'.repeat(32) + '.mp4';
  const recent = 'b'.repeat(32) + '.mp4';
  for (const folder of [demo, privateDir]) {
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, old), 'old');
    await utimes(join(folder, old), 1, 1);
  }
  await writeFile(join(demo, recent), 'new');
  const p = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: '0', FLYCUT_DATA: dir, FLYCUT_PUBLIC_DEMO: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(async () => {
    if (p.exitCode === null) {
      const closed = once(p, 'close');
      p.kill();
      await closed;
    }
  });
  const [output] = await once(p.stdout, 'data');
  const [url] = output.toString().match(/http:\/\/127.0.0.1:\d+/);
  for (const path of ['/', '/index.html']) {
    const page = await fetch(url + path);
    assert.equal(page.status, 200);
    assert.equal(page.headers.has('www-authenticate'), false);
    assert.match(await page.text(), /<body data-demo="true"/);
  }
  assert.equal((await (await fetch(url + '/healthz')).json()).publicDemo, true);
  for (const endpoint of ['works', 'models', 'refs']) {
    assert.deepEqual(await (await fetch(url + '/api/' + endpoint)).json(), []);
  }
  assert.equal((await fetch(url + '/api/generation')).status, 404);
  for (const endpoint of ['generation/create', 'generation/import', 'generation/switch', 'clear', 'remove', 'models/save', 'models/delete', 'models/test', 'models/list', 'plan']) {
    const response = await fetch(url + '/api/' + endpoint, {
      method: 'POST', headers: { 'X-FlyCut': '1' }, body: JSON.stringify({ assist: { id: 'private' } }),
    });
    assert.equal(response.status, 403);
  }
  assert.equal(await readFile(join(privateDir, old), 'utf8'), 'old');
  await assert.rejects(readFile(join(demo, old)), { code: 'ENOENT' });
  assert.equal((await fetch(url + '/out/' + old)).ok, false);
  assert.equal(await (await fetch(url + '/out/' + recent)).text(), 'new');
});

test(
  'Local HTTP: upload, plan all styles, change cuts, export, reopen and clear',
  { timeout: 180000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'FlyCut 测试 '));
    const p = spawn(process.execPath, ['server.mjs'], {
      env: { ...process.env, PORT: '0', FLYCUT_DATA: dir },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    t.after(async () => {
      if (p.exitCode === null) {
        p.kill();
        await once(p, 'close');
      }
      await rm(dir, { recursive: true, force: true });
    });
    const url = await new Promise((resolve, reject) => {
      p.on('exit', () => reject(new Error('启动失败')));
      p.stdout.on('data', (s) => {
        const m = s.toString().match(/http:\/\/127.0.0.1:\d+/);
        if (m) resolve(m[0]);
      });
    });
    async function api(path, o) {
      const r = await fetch(
        url + '/api/' + path,
        o
          ? { method: 'POST', headers: { 'X-FlyCut': '1' }, body: Buffer.isBuffer(o) ? o : JSON.stringify(o) }
          : {},
      );
      const info = await r.json();
      if (info.error) throw Error(info.error);
      return info;
    }
    async function run(path, b) {
      const { id } = await api(path, b);
      for (let i = 0; i < 1200; i++) {
        const r = await api('job?id=' + id);
        if (r.done) return r.result;
        await delay(100);
      }
      throw Error('超时');
    }
    assert.equal((await fetch(url + '/')).status, 200);
    assert.equal((await fetch(url + '/api/plan', { method: 'POST', body: '{}' })).status, 400);
    assert.equal(
      (await fetch(url + '/api/works', { headers: { Origin: 'https://example.org' } })).status,
      400,
    );
    const upload = async (file) =>
      api('upload?name=' + encodeURIComponent('镜头 ' + file), await readFile('public/' + file));
    await assert.rejects(api('upload?name=fake.mp4', Buffer.from('invalid file')));
    const a = await upload('r1.webm'),
      b = await upload('0.jpg'),
      c = await upload('6.jpg'),
      d = await upload('4.jpg'),
      r = await upload('r0.webm');
    assert.equal(b.type, 'image');
    assert.equal(a.type, 'video');
    const conf = {
      ids: [a.id, b.id, c.id, d.id],
      mode: 0,
      choice: 0,
      ratio: '9:16',
      limit: 15,
      effect: 'fly',
    };
    const preset = await run('plan', conf);
    assert.equal(preset.width, 720);
    assert(preset.clips.length > 0);
    const hot = await run('plan', { ...conf, mode: 1 });
    const own = await run('plan', { ...conf, mode: 2, ref: r.id });
    assert.deepEqual(hot.clips, own.clips);
    assert.equal(own.clips.length, 4);
    assert(own.clips.every((c) => c.id !== r.id));
    assert.equal(own.clips[0].id, c.id);
    assert.equal(own.clips[1].id, b.id);
    const refs = await api('refs');
    assert.equal(refs[0].id, r.id);
    assert.equal(refs[0].uses, 1);
    const matched = await run('plan', {
      ...conf, mode: 2, ref: r.id, ids: [r.id, ...conf.ids], effect: 'match', intensity: 'bold', ratio: '4:5',
    });
    assert.deepEqual([matched.width, matched.height], [864, 1080]);
    assert.equal(matched.intensity, 'bold');
    assert(!matched.media.some((m) => m.id === r.id));
    assert.equal(matched.referenceShots.length, 4);
    assert(matched.clips.every((c) => c.id !== r.id && ['cut', 'fade', 'whip'].includes(c.effect)));
    await assert.rejects(run('plan', { ...conf, mode: 2, ref: r.id, ids: [r.id] }), /参考片/);
    await assert.rejects(run('plan', { ...conf, intensity: 'invalid' }), /强度/);
    const videoResponse = await fetch(url + '/api/reference?id=' + r.id, { headers: { Range: 'bytes=0-5' } });
    assert.equal(videoResponse.status, 206);
    const thumb1 = await (await fetch(url + '/api/frame?id=' + a.id + '&t=0.35')).arrayBuffer();
    const thumb2 = await (await fetch(url + '/api/frame?id=' + a.id + '&t=1.0')).arrayBuffer();
    assert(thumb1.byteLength > 256);
    assert.notDeepEqual(thumb1, thumb2);
    const plan = {
      ...own,
      clips: own.clips.map((c, i) => ({ ...c, effect: ['fly', 'spin', 'cut', 'fade'][i] })),
    };
    await assert.rejects(api('reel', { ...plan, clips: [{ ...plan.clips[0], duration: 110 }] }));
    const out = await run('render', plan);
    const video = url + '/out/' + out.key + '.mp4';
    assert.equal((await fetch(video, { headers: { Range: 'bytes=0-23' } })).status, 206);
    const mp4 = Buffer.from(await (await fetch(video)).arrayBuffer());
    const portable = await (await fetch(url + '/out/' + out.key + '.json')).text();
    const edit = parsePortableEdit(portable);
    const file = join(dir, '测试.mp4');
    await writeFile(file, mp4);
    const stream = JSON.parse(
      execFileSync(process.env.FFPROBE_PATH || 'ffprobe', [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height,nb_frames,codec_name,duration',
        '-of',
        'json',
        file,
      ]),
    ).streams[0];
    assert.equal(stream.width, 720);
    assert.equal(stream.height, 1280);
    assert.equal(stream.codec_name, 'h264');
    assert.equal(+stream.nb_frames, Math.round(plan.clips.reduce((s, c) => s + c.duration, 0) * 25));
    console.log('MP4', stream, 'OpenReel', edit.version);
    if (process.env.FLYCUT_TEST_EXPORT) await writeFile(process.env.FLYCUT_TEST_EXPORT, mp4);
    assert.equal((await api('works')).length, 1);
    await api('clear', {});
    assert.equal((await api('refs')).length, 0);
    assert.equal((await api('works')).length, 1);
    await api('remove', { key: out.key });
    assert.equal((await api('works')).length, 0);
  },
);

test('reference rhythm spans adjacent windows without mixing shots or inventing flash cuts', async () => {
  const { createPlanner, describeShots } = await import('../core/planner.mjs');
  const describe = async (m, _, reference, signal) => describeShots(m,
    reference ? {
      shots: [{ start: 0, end: 7, kind: 'start' }, { start: 7, end: 8, kind: 'transition' },
              { start: 8, end: 9, kind: 'cut' }],
      cuts: [0, 7, 8], flashes: [8.12],
    } : {
      shots: [{ start: 0, end: 9, motion: 0 }], cuts: [0],
    }, reference, signal, async () => new Uint8Array(224 * 224 * 3), async () => [1]);
  const plan = createPlanner({ load: async () => {}, describe });
  const draft = await plan({ ids: ['original'], ref: 'ref', mode: 2, ratio: '4:5', effect: 'match', limit: 0 },
    async (id) => ({ id, name: id, type: 'video', sourceDuration: 9 }), null, () => {}, new AbortController().signal);
  assert.deepEqual(draft.clips.map((c) => [c.start, c.duration, c.effect]), [[0, 7, 'cut'], [7, 1, 'fade'], [8, 1, 'whip']]);
  assert.equal(draft.referenceShots.length, 3);
});

test('gateway accepts only the configured host and scheme, with its private token', { timeout: 30000 }, async () => {
  const { createServer } = await import('node:net');
  const { randomBytes } = await import('node:crypto');
  const dir = await mkdtemp(join(tmpdir(), 'flycut-gateway-'));
  const key = randomBytes(32).toString('hex');
  const token = join(dir, 'key');
  try {
    await writeFile(token, key);
    for (const scheme of ['http', 'https']) {
      const socket = createServer();
      socket.listen(0, '127.0.0.1');
      await once(socket, 'listening');
      const port = socket.address().port;
      await new Promise((resolve) => socket.close(resolve));
      const host = '127.0.0.1';
      const child = spawn(process.execPath, ['server.mjs'], {
        env: {
          ...process.env, PORT: String(port), FLYCUT_DATA: dir, FLYCUT_GATEWAY_KEY: token,
          FLYCUT_GATEWAY_HOST: host, FLYCUT_GATEWAY_SCHEME: scheme, FLYCUT_DOCKER: '0',
        },
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      try {
        await Promise.race([
          once(child.stdout, 'data'),
          once(child, 'exit').then(() => { throw Error('gateway startup failed'); }),
        ]);
        const post = async (origin, auth = key, domain = host) => {
          const { request } = await import('node:http');
          return new Promise((resolve, reject) => {
            const req = request({ hostname: host, port, method: 'POST', path: '/api/cancel',
              headers: { Host: domain, Origin: origin, 'X-FlyCut-Internal': auth, 'X-FlyCut': '1' } },
              (res) => { res.resume(); resolve(res.statusCode); });
            req.on('error', reject);
            req.end('{}');
          });
        };
        const origin = scheme + '://' + host;
        assert.equal(await post(origin), 200);
        assert.equal(await post(origin, key, host + (scheme === 'http' ? ':80' : ':443')), 200);
        assert.equal(await post((scheme === 'http' ? 'https' : 'http') + '://' + host), 400);
        assert.equal(await post(origin, 'invalid'), 400);
        assert.equal(await post(origin, key, 'example.org'), 400);
      } finally {
        if (child.exitCode === null) {
          child.kill();
          await once(child, 'close');
        }
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
