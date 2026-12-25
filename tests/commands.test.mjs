import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = vm.createContext({ structuredClone });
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
