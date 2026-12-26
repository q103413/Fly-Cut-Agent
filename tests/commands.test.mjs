import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = vm.createContext({ structuredClone });
vm.runInContext(readFileSync('public/catalog.js', 'utf8'), ctx);
vm.runInContext(readFileSync('public/commands.js', 'utf8'), ctx);
const p = {
  media: [
    { id: 1, sourceDuration: 3 },
    { id: 2, sourceDuration: 4 },
  ],
  clips: [
    { id: 1, start: 0, duration: 1 },
    { id: 2, start: 1, duration: 2 },
  ],
};
test('local edit instructions update a draft in order', () => {
  const q = ctx.changePlan(p, '第2段移到开头，第一段改为旋转，静音');
  assert.equal(q.clips[0].id, 2);
  assert.equal(q.clips[0].effect, 'spin');
  assert(q.muted);
  assert.equal(p.clips[0].id, 1);
  assert.equal(ctx.changePlan(q, '第1段改成1.2秒').clips[0].duration, 1.2);
  assert.equal(ctx.changePlan(p, '删除第2段').clips.length, 1);
});
test('audio commands switch music and original tracks independently', () => {
  const a = ctx.changePlan(p, '关闭原声，配乐换成山月回响，背景音乐音量调到30%');
  assert.equal(a.musicTrack, 'silk');
  assert.equal(a.musicVolume, 30);
  assert.ok(a.muted && a.musicEnabled);
  assert.equal(ctx.changePlan(a, '打开原声').musicEnabled, true);
  assert.equal(ctx.changePlan(a, '关闭配乐').muted, true);
  assert.equal(ctx.changePlan(a, '静音').musicEnabled, false);
  assert.equal(ctx.dialogueIntent('关闭原声').sound.muted, true);
  assert.equal(ctx.dialogueIntent('不要背景音乐', { editing: true }).type, 'edit');
  assert.equal(ctx.dialogueIntent('背景音乐音量调到 30%').sound.musicVolume, 30);
  assert.throws(() => ctx.changePlan(a, '配乐音量调到101%'));
});
test('invalid changes do not edit the original timeline', () => {
  assert.throws(() => ctx.changePlan(p, '删除第2段，删除第1段'));
  assert.throws(() => ctx.changePlan(p, '第1段改成4秒'));
  assert.throws(() => ctx.changePlan(p, '没有这个功能'));
  assert.equal(p.clips.length, 2);
});

test('zoom and whip commands change only the requested shots', () => {
  const q = ctx.changePlan(p, '第一段改为推近，第2段改为甩镜');
  assert.equal(q.clips[0].effect, 'zoom');
  assert.equal(q.clips[1].effect, 'whip');
});

test('Mandarin conversation selects source, framing and target duration', () => {
  const request = ctx.dialogueIntent('帮我用示例素材，按追浪假期试剪一条九比十六的短片，十五秒以内。');
  assert.equal(request.type, 'setup');
  assert.equal(request.sample, true);
  assert.equal(request.scene, 6);
  assert.equal(request.limit, '15');
  assert.equal(request.ratio, '9:16');
  assert.equal(request.start, true);
  assert.equal(ctx.dialogueIntent('停止监听。').type, 'stop');
  assert.equal(ctx.dialogueIntent('停止任务').type, 'cancel');
  assert.equal(ctx.dialogueIntent('不要合成').type, 'no');
  assert.equal(ctx.dialogueIntent('合成').confirm, false);
  assert.equal(ctx.dialogueIntent('确认合成').confirm, true);
});

test('Mandarin follow-up targets one shot and keeps the rest intact', () => {
  const state = { editing: true, count: 2 };
  const op = ctx.dialogueIntent('帮我把第二个镜头改成一点五秒。', state);
  assert.equal(op.target, 2);
  const shorter = ctx.changePlan(p, op.text);
  assert.equal(shorter.clips[1].duration, 1.52);
  state.focus = op.target;
  const again = ctx.dialogueIntent('再短一点。', state);
  const next = ctx.changePlan(shorter, again.text);
  assert(next.clips[1].duration < shorter.clips[1].duration);
  assert.deepEqual(next.clips[0], p.clips[0]);
  assert.equal(ctx.dialogueIntent('换一个', state).target, 2);
  assert.equal(ctx.dialogueIntent('删除', state).type, 'askShot');
  assert.equal(ctx.dialogueIntent('删除第十二个镜头', state).text, '删除第12段');
  assert.throws(() => ctx.changePlan(p, ctx.dialogueIntent('删除第十二个镜头', state).text));
});

test('spoken requests add reversible real effects while preserving four shots and 5.60 seconds', () => {
  const edit = { editing: true, count: 4 };
  const base = { ...p, clips: Array.from({ length: 4 }, (_, i) =>
    ({ id: 1 + i % 2, start: 0, duration: 1.4, effect: 'cut' })) };
  const snapshot = structuredClone(base);
  const op = ctx.dialogueIntent('增加炫酷特效特效', edit);
  assert.equal(op.type, 'edit');
  const q = ctx.changePlan(base, op.text);
  assert.deepEqual(q.clips.map(c => c.post), ['neon', 'blast', 'embers', 'neon']);
  assert.deepEqual(q.clips.map(c => c.effect), ['zoom', 'whip', 'spin', 'fly']);
  assert.deepEqual(q.clips.map(({ id, start, duration }) => [id, start, duration]),
    base.clips.map(c => [c.id, c.start, c.duration]));
  assert.deepEqual(base, snapshot);
  assert.deepEqual(ctx.changePlan(base, ctx.dialogueIntent('把特效拉满', edit).text), q);
  const less = ctx.changePlan(q, '删除第2镜的爆破粒子');
  assert.equal(less.clips.length, 4);
  assert.equal(less.clips[1].post, 'none');
  assert.equal(less.clips[1].effect, 'whip');
  assert.deepEqual(less.clips[0], q.clips[0]);
  const clean = ctx.changePlan(q, '去掉全片特效');
  assert(clean.clips.every(c => c.post === 'none' && c.effect === 'cut'));
  assert.equal(ctx.dialogueIntent('我不想增加炫酷特效', edit).type, 'no');
  assert.equal(ctx.dialogueIntent('为什么未识别增加炫酷特效', edit).type, 'help');
});

test('style names select the right preset without overwriting their post effects', () => {
  const { scenes, hits, covers } = ctx.FlyCutCatalog;
  assert.equal(scenes.length, 12);
  assert.equal(hits.length, 21);
  covers.forEach(({ name, cover }, index) => {
    assert.equal(cover, index);
    const op = ctx.dialogueIntent('选择' + name);
    assert.equal(op.scene, cover, name);
    assert.equal(op.post, '', name);
  });
  for (const hit of hits.filter(h => h.frames))
    assert.equal(hit.frames.reduce((a,b) => a+b), Math.round(hit.seconds * 25));
  assert.equal(ctx.dialogueIntent('选择高燃卡点加飞雪').post, 'snow');
  assert.equal(ctx.dialogueIntent('增加炫酷特效特效').post, 'combo');
});

test('new reference vocabulary and reversible shot locks', () => {
  assert.equal(ctx.dialogueIntent('上传同款').reference,true);
  assert.equal(ctx.dialogueIntent('一键剪同款').start,true);
  const op = ctx.dialogueIntent('锁定第二镜',{editing:true,count:2});
  const next = ctx.changePlan(p, op.text);
  assert.equal(next.clips[1].locked,true);
  assert.equal(p.clips[1].locked,undefined);
  assert.equal(ctx.changePlan(next,'解锁第二镜').clips[1].locked,false);
});

test('Attraction and spiral prompts map to exportable transitions',()=>{
  assert.equal(ctx.dialogueIntent('镜头飞来飞去').fx,'vortex');
  assert.equal(ctx.dialogueIntent('增加元素吸引特效').fx,'magnet');
  const q=ctx.changePlan(p,'第1段磁力合屏，第2段螺旋飞入');
  assert.equal(q.clips[0].effect,'magnet');
  assert.equal(q.clips[1].effect,'vortex');
});
