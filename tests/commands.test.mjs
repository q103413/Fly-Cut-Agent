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
