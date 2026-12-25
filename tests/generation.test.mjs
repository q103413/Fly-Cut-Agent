import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { createModels } from '../model.mjs';
import { providerRequest } from '../core/providers.mjs';
import { createGeneration, generationPayload } from '../core/generation.mjs';

const base = { model: 'muse-video', prompt: '湖面', ratio: '16:9', resolution: '720p', duration: 5 };
const ref = 'https://example.com/frame.jpg';
const image = { model: 'gpt-image-2.6', prompt: '人物海报', ratio: '3:4', resolution: '2K',
  format: 'png', background: 'transparent', complexity: 'high', version: 'flare', quality: 'max' };
async function temp(t) {
  const folder = await mkdtemp(join(tmpdir(), 'FlyCut-generation-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}
test('Shared local credential uses each native API. Linked choices are neither serialized nor published.', async t => {
  const folder = await temp(t);
  const models = createModels(folder,{ localRelay: true });
  const apiKey = randomUUID();
  const saved = await models.change('save', { model: 'gemini-3.8-flash', protocol: 'gemini',
    apiKey, baseUrl: 'https://api.vv666.ai/v1beta' });
  const profiles = await models.profiles();
  assert.equal(profiles.length, 4);
  assert.equal((await createModels(folder).profiles()).length, 1);
  assert(!JSON.stringify(profiles).includes(apiKey));
  const urls = profiles.map((p) => {
    const req = providerRequest({ ...p, apiKey }, 'test');
    if (p.protocol === 'gemini') assert.equal(req.headers['x-goog-api-key'], apiKey);
    return p.baseUrl + req.path;
  });
  assert.deepEqual(urls, ['/v1beta/models/gemini-3.8-flash:generateContent', '/v1/messages',
    '/v1/chat/completions','/v1/responses'].map(path => 'https://api.vv666.ai' + path));
  await models.change('delete', saved);
  assert.deepEqual(await models.profiles(), []);
  assert.equal(await models.videoProfile(), undefined);
});
test('Muse, Grok, MiniMax and Kling enforce distinct wire parameters before paid submission', async () => {
  assert.deepEqual(await generationPayload(base), { model: base.model, prompt: base.prompt,
    params: { duration:'5', resolution:'720p', aspect_ratio:'16:9' } });
  const grok = { ...base, model:'grok-imagine-video-1.5-preview', resolution:'480p', duration:1 };
  await assert.rejects(generationPayload(grok), /数量/);
  assert.deepEqual((await generationPayload({ ...grok, images:[ref] })).params.images,[ref]);
  await assert.rejects(generationPayload({ ...base, duration:31 }));
  const mini = { ...base, model:'minimax-h3', mode:'cankaosheng', ratio:'adaptive', resolution:'768P',
    images:[ref], videos:['https://example.com/v.mp4'], audio:['data:audio/wav;base64,UklGRg=='] };
  assert.deepEqual((await generationPayload(mini)).params, { mode:mini.mode, duration:'5', resolution:'768P',
    aspect_ratio:'adaptive', image_url:[ref], video_url:mini.videos, audio_url:mini.audio });
  for (const changes of [{ videos:['data:video/mp4;base64,dA=='] }, { audio:Array(4).fill(ref) },
    { videos:['http://127.0.0.1/v'] }, { images:Array(10).fill(ref) }, { mode:'shouweizhen' }])
    await assert.rejects(generationPayload({ ...mini, ...changes }));
  const frame = 'data:image/jpeg;base64,' + (await readFile('public/6.jpg')).toString('base64');
  const k = { ...base, model:'kling-v4.5-preview', resolution:'1080p', duration:45,
    mode:'shouweizhen', images:[frame,ref] };
  const payload = await generationPayload(k);
  assert.deepEqual(payload.params.images,[frame,ref]);
  assert(!('aspect_ratio' in payload.params));
  await assert.rejects(generationPayload({ ...k, duration:46 }));
  await assert.rejects(generationPayload({ ...k, mode:'wensheng' }));
});
test('Images support custom pixels, transparency, up to 16 references and GIF-only controls', async () => {
  const input = { ...image, images:Array(16).fill(ref), size:'1536x864' };
  const { params } = await generationPayload(input);
  assert.equal(params.images.length, 16);
  assert.equal(params.size, '1536x864');
  assert(!('resolution' in params));
  for (const changes of [{ size:'1000x10' }, { images:Array(17).fill(ref) }, { format:'jpeg' }, { ratio:'auto' }])
    await assert.rejects(generationPayload({ ...image,...changes }));
  const old = await generationPayload({ ...image, model:'gpt-image-2.5', ratio:'7:3' });
  assert.equal(old.params.aspect_ratio, '7:3');
  assert(!('output_format' in old.params));
  const gif = await generationPayload({ ...image, background:'auto', format:'gif', frames:'9', frameMs:'200' });
  assert.equal(gif.params.frame_duration_ms,'200');
  assert.equal(gif.params.frame_count,'9');
  assert(!('aspect_ratio' in gif.params));
});

const profile = async () => ({ id:'test', revision:'revision', apiKey:'mock-credential', origin:'https://api.vv666.ai' });
const task = () => ({ ...base, profileId:'test', revision:'revision', id:randomUUID(), confirmed:true });
async function pollUntil(engine, id, state) {
  for (let i = 0; i < 100; i++) {
    const item = (await engine.list()).items.find((v) => v.id === id);
    if (item?.state === state) { await wait(40); return item; }
    await wait(20);
  }
  assert.fail('no state ' + state);
}
test('Dedupe POST, survive restart, poll to final, hide signed URLs and upgrade only eligible drafts', async t => {
  const folder = await temp(t);
  let now = Date.now(), polls = 0;
  const sent = [];
  const mock = { folder, profile, now:() => now, pollMs:30,
    call:async (p,id,payload) => {
      if (!id) { sent.push(payload); return { task_id: String(sent.length) }; }
      if (!polls++) return { task_id:id, is_final:false, state:'running', progress:'45%' };
      return { task_id:id, is_final:true, state:'success', result_url:'https://cdn.example.com/a?private=token',cost:0.13 };
    },
    getMedia:async () => ({ id:'local', path:'private' }),
    importResult:async () => ({ id:'local' }),
  };
  let service = await createGeneration({ ...mock, pollMs:60000 });
  const req = { ...task(), model:'kling-v4.5-preview', mode:'wensheng', resolution:'480p' };
  await assert.rejects(service.submit({ ...req, confirmed:false }));
  await Promise.all([service.submit(req),service.submit(req)]);
  service.close();
  assert.equal(sent.length,1);
  service = await createGeneration(mock);
  t.after(() => service.close());
  const result = await pollUntil(service, req.id, 'success');
  assert.equal(sent.length,1);
  assert(result.canUpgrade);
  assert.equal(result.cost,0.13);
  assert(!JSON.stringify(await service.list()).includes('private'));
  assert.deepEqual(await service.add(req.id),{id:'local'});
  assert.deepEqual(await service.add(req.id),{id:'local'});
  const next = { ...task(), draft:req.id, duration:45 };
  await service.submit(next);
  assert.deepEqual(sent.at(-1).params, { draft_task_id:'1', duration:'5', resolution:'1080p' });
  await pollUntil(service,next.id,'success');
  now += 15 * 86400000;
  await assert.rejects(service.submit({ ...task(), draft:req.id }),/14/);
  assert.equal(sent.length,2);
});
test('Uncertain submissions are recovered by ID without recharging. Bad task files do not block the editor.',async t=>{
  const folder = await temp(t);
  const req = task();
  await writeFile(join(folder,randomUUID()+'.json'),'{invalid');
  let sent = 0;
  const service = await createGeneration({ folder, profile, pollMs:15, call:async (p,id)=>{
    if (!id) { sent++; throw Error('timeout'); }
    return { task_id:id, state:'failed',is_final:true,error:p.apiKey };
  } });
  t.after(()=>service.close());
  assert.equal((await service.submit(req)).state,'unknown');
  await service.submit(req);
  await service.resume({id:req.id, taskId:'56789'});
  await pollUntil(service,req.id,'failed');
  assert.equal(sent,1);
  assert(!JSON.stringify(await service.list()).includes('mock-credential'));
});

test('Audio payloads follow each provider and ignore hidden form values', async () => {
  const suno = { model:'suno-v6', prompt:'静谧弦乐' };
  assert.deepEqual((await generationPayload({ ...suno, mv:'v6-mini', lyrics:'skip' })).params,
    { make_instrumental:'instrumental', mv:'v6-mini' });
  const song = await generationPayload({ ...suno, mode:'song', prompt:'', lyrics:'测试', vocal_gender:'f' });
  assert.equal(song.params.lyrics,'测试');
  assert.equal(song.params.vocal_gender,'f');
  await assert.rejects(generationPayload({ ...suno, prompt:'', lyrics:'test' }));
  const hailuo = { model:'music-2.5+', prompt:'轻音乐' };
  await assert.rejects(generationPayload({ ...hailuo, mode:'song' }));
  assert.deepEqual((await generationPayload(hailuo)).params,
    { is_instrumental:'instrumental', sample_rate:'44100', bitrate:'256000' });
  const voice = { model:'doubao-seed-tts-3.0', prompt:'测试朗读', speed:'0.75', format:'ogg_opus', language_code:'yue' };
  const { params } = await generationPayload(voice);
  assert.equal(params.sample_rate,'48000');
  assert.equal(params.language_code,'yue');
  await assert.rejects(generationPayload({ ...voice, speed:'12' }));
  await assert.rejects(generationPayload({ ...voice, prompt:'a'.repeat(1001) }));
});

test('Suno exposes both tracks without signed URLs, and reuses the selected download', async t => {
  const folder = await temp(t), downloads = [], media = new Map();
  const engine = await createGeneration({ folder, profile, pollMs:15,
    call:async (_, id) => id ? { task_id:id, is_final:true, state:'success',
      result_url:['https://cdn.example.org/a?private=1','https://cdn.example.org/b?private=2'] } : { task_id:'two' },
    getMedia:async id => media.get(id),
    importResult:async (url, name, format, role) => {
      downloads.push(url);
      assert.equal(format, 'mp3');
      assert.equal(role, 'music');
      media.set(name, { id:name, type:'audio' });
      return media.get(name);
    },
  });
  t.after(() => engine.close());
  const { id } = await engine.submit({ ...task(), model:'suno-v6' });
  const result = await pollUntil(engine,id,'success');
  assert.equal(result.tracks.length,2);
  assert(!JSON.stringify(result).includes('private'));
  await assert.rejects(engine.add(id,2));
  const track = await engine.add(id,1);
  await engine.add(id,1);
  assert.deepEqual(downloads,['https://cdn.example.org/b?private=2']);
  const [item] = (await engine.list()).items;
  assert.equal(item.tracks[1].mediaId,track.id);
  assert.equal(item.tracks[0].mediaId,undefined);
});

test('Audio polling pauses after 15 minutes and never resubmits', async t => {
  const folder = await temp(t);
  let now = 0, posts = 0;
  const engine = await createGeneration({ folder, profile, now:() => now, pollMs:20,
    call:async (_, id) => {
      if (!id) { posts++; return { task_id:'speech' }; }
      return { task_id:id, state:'success', is_final:true, result_url:'https://cdn.example.org/voice' };
    },
  });
  t.after(() => engine.close());
  const { id } = await engine.submit({ ...task(), model:'doubao-seed-tts-3.0' });
  now += 900000;
  await pollUntil(engine,id,'paused');
  await engine.resume({ id });
  await pollUntil(engine,id,'success');
  assert.equal(posts,1);
});
