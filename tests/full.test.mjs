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
  assert.equal((await fetch(url + '/api/source?id=r1')).status, 404);
  for (const endpoint of ['generation/create', 'generation/import', 'generation/switch', 'clear', 'remove', 'models/save', 'models/delete', 'models/test', 'models/list', 'speech', 'models/highlights', 'plan']) {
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
    const home = await fetch(url + '/');
    assert.equal(home.status, 200);
    const scripts = Array.from((await home.text()).matchAll(/<script src="([^"]+)"/g), m => m[1]);
    assert(scripts.includes('catalog.js') && scripts.indexOf('catalog.js') < scripts.indexOf('app.js'));
    assert(scripts.indexOf('dialogue.js') > scripts.indexOf('app.js'));
    assert(scripts.includes('home.js'));
    for (const [name, mime] of [['flycut.svg', 'image/svg+xml'], ['cinema.jpg', 'image/jpeg'], ['studio.jpg', 'image/jpeg']]) {
      const asset = await fetch(url + '/' + name, { method: 'HEAD' });
      assert.equal(asset.status, 200, name);
      assert.equal(asset.headers.get('content-type'), mime);
      assert(Number(asset.headers.get('content-length')) > 0);
    }
    for (const src of scripts) {
      const script = await fetch(new URL(src, url));
      assert.equal(script.status, 200, src);
      assert.match(script.headers.get('content-type'), /javascript/, src);
      assert((await script.text()).length > 0, src);
    }
    for (const src of ['missing.js', '.env', 'public/app.js', 'server.mjs', 'package.json'])
      assert.equal((await fetch(url + '/' + src)).status, 404, src);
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
    const neon = await run('plan', { ...conf, choice: 6 });
    assert.equal(neon.title, '霓虹街头');
    assert(neon.clips.length && neon.clips.every(c => c.post === 'neon'));
    const beat = await run('plan', {
      ...conf, mode: 1, choice: 4, ids: ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
    });
    assert.equal(beat.referenceShots.length, 7);
    assert.equal(beat.musicTrack, 'rush');
    assert.equal(beat.musicEnabled, false);
    const track = await fetch(url + '/bgm-rush.mp3', { headers: { Range: 'bytes=0-15' } });
    assert.equal(track.status, 206);
    assert.equal(track.headers.get('content-type'), 'audio/mpeg');
    await track.arrayBuffer();
    assert(beat.clips.every(c => c.post === 'blast'));
    assert.equal(Math.round(beat.clips.reduce((sum, c) => sum + c.duration, 0) * 25), 120);
    await assert.rejects(run('plan', { ...conf, choice: 12 }), /场景/);
    await assert.rejects(run('plan', { ...conf, mode: 1, choice: 21 }), /场景/);
    await assert.rejects(api('reel', { ...neon, clips: [{ ...neon.clips[0], post: 'fake' }] }), /后期/);
    const hot = await run('plan', { ...conf, mode: 1 });
    const own = await run('plan', { ...conf, mode: 2, ref: r.id, musicTrack: 'lemon', musicVolume: 42, musicEnabled: true });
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
    const source = await fetch(url + '/api/source?id=' + a.id, { headers: { Range: 'bytes=0-9' } });
    assert.equal(source.status,206);
    assert.equal((await source.arrayBuffer()).byteLength,10);
    const thumb1 = await (await fetch(url + '/api/frame?id=' + a.id + '&t=0.35')).arrayBuffer();
    const thumb2 = await (await fetch(url + '/api/frame?id=' + a.id + '&t=1.0')).arrayBuffer();
    assert(thumb1.byteLength > 256);
    assert.notDeepEqual(thumb1, thumb2);
    const plan = {
      ...own,
      clips: own.clips.map((c, i) => ({ ...c, effect: ['magnet', 'vortex', 'cut', 'fade'][i],
        cues:i===0?[{a:Math.round(c.start*25),b:Math.round(c.start*25)+4,text:'保留字幕'}]:[],
        caption: i === 0 ? '第 1 镜 · 100% [clip]' : '', rotation:i===1 ? 90 : 0,
        fit:i===1 ? 'contain' : 'cover', pan:.2, push:i===2 })),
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
    const saved = await api('works');
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0].clips[0].cues,plan.clips[0].cues);
    assert.equal(saved[0].clips[0].caption,plan.clips[0].caption);
    assert.equal(saved[0].clips[1].fit,'contain');
    assert.equal(saved[0].clips[1].rotation,90);
    assert.equal(saved[0].clips[2].pan,.2);
    assert.equal(saved[0].musicEnabled, true);
    assert.equal(saved[0].musicTrack, 'lemon');
    assert.equal(saved[0].musicVolume, 42);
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
