import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createPlanner, describeShots } from '../core/planner.mjs';
import { templateSlots } from '../core/rhythm.mjs';
import { hits } from '../core/catalog.mjs';

const rgb = new Uint8Array(224*224*3).fill(128);
const signal = new AbortController().signal;
const noop = () => {};

async function simulate(refDurations, durations, options = {}, models) {
  const sum = a => a.reduce((n,x) => n+x,0);
  const describe = async (m, _, reference, signal) => {
    let cursor = 0;
    const shots = (reference ? refDurations : [m.sourceDuration]).map((duration,i) => {
      const start = cursor;
      cursor += duration;
      return { start, end:cursor, kind: i ? 'cut' : 'start', motion:0 };
    });
    return describeShots(m, { shots, cuts:shots.map(s=>s.start) }, reference, signal, async()=>rgb, async()=>[1]);
  };
  const plan = createPlanner({ load: noop, describe });
  const get = async id => ({ id, name:id, type:'video', sourceDuration:id==='ref' ? sum(refDurations) : durations[+id] });
  return plan({ ids:durations.map((_,i)=>String(i)), ref:'ref', mode:2, ratio:'3:2', effect:'match',
    lockRhythm:true, limit:0, ...options }, get, null, noop, signal, models);
}

test('flexible scene cuts keep sub-12-frame tails with their take, but preserve intentional reference flashes', async () => {
  const pool = [[0,.8],[.8,1.4],[1.4,2.4],[2.4,3.2],[3.2,3.8],[3.8,5]];
  const plan = createPlanner({load:noop,describe:async m=>({
    items:(m.type==='image'?[[0,60]]:pool).map(([start,end])=>({
      start,end,brightness:.5,quality:.8,vec:[1],motion:m.type==='image'?0:.42,
    })),
  })});
  const media = async id=>({id,type:id==='video'?'video':'image',sourceDuration:id==='video'?5:60});
  const p=await plan({ids:['video','photo'],mode:0,choice:1,effect:'cut',limit:15,ratio:'9:16'},media,null,noop,signal);
  assert.equal(p.clips[0].id,'video');
  assert.ok(p.clips.every(c=>c.duration>=.48));
  assert.equal(p.clips.filter(c=>c.id==='photo').length,1);
  assert.equal(p.clips.filter(c=>c.id==='video').reduce((n,c)=>n+Math.round(25*c.duration),0),125);
  for(let i=1;i<p.clips.length;i++) {
    const a=p.clips[i-1],b=p.clips[i];
    if(a.id===b.id) assert.ok(a.start+a.duration<=b.start+.0001);
  }
  const fixed=await simulate([.12,.16,.2],[1]);
  assert.deepEqual(fixed.clips.map(c=>c.duration),[.12,.16,.2]);
});

test('all shipped references match their frame sheets, durations and output aspect', () => {
  for (const [i,item] of hits.entries()) {
    const frames = item.frames.reduce((a,b)=>a+b);
    assert.equal(frames, Math.round(item.seconds*25));
    assert(item.category);
    const info = JSON.parse(execFileSync(process.env.FFPROBE_PATH || 'ffprobe',
      ['-v','error','-count_packets','-select_streams','v:0','-show_entries','stream=width,height,nb_read_packets',
        '-of','json','public/r'+i+'.webm'], {windowsHide:true})).streams[0];
    assert.equal(Number(info.nb_read_packets),frames,item.name);
    assert.equal(info.width/info.height,1.5,item.name);
  }
});

test('30s timing is retained from a continuous 60s take with sparse analysis', async () => {
  for (const times of [Array(5).fill(6),Array(15).fill(2),[2,5,8,15]]) {
    const d = await simulate(times,[60]);
    assert.equal(d.needsReview,false);
    assert.deepEqual(d.clips.map(c=>c.duration), times);
    assert.equal(d.width/d.height,1.5);
    for (const c of d.clips) assert(c.start + c.duration <= 60);
  }
});

test('reserve the long take, flag real gaps, keep 3-frame cuts', async () => {
  const fit = await simulate([2,5],[5,2]);
  assert.deepEqual(fit.clips.map(c=>[c.id,c.duration]), [['1',2],['0',5]]);
  assert.equal((await simulate([2,5],[2,2])).needsReview,true);
  const flash = await simulate([1,.12,1],[3]);
  assert.deepEqual(flash.clips.map(c=>c.duration),[1,.12,1]);
});

test('analyze without sources and reuse template without the original file',async () => {
  const report = await simulate([2,1,1],[],{ analyzeOnly:true });
  assert.equal(report.count,3);
  assert.equal(report.longest,2);
  const template = { name:'我的节奏', clips:[{ frames:50, effect:'cut' }, { frames:25, effect:'fade' }] };
  const result = await simulate([],[8],{ ref:undefined,template });
  assert.deepEqual(result.clips.map(c=>[c.duration,c.effect]),[[2,'cut'],[1,'fade']]);
  for (const c of [{frames:2,effect:'cut'}, {frames:1501,effect:'fade'}, {frames:25,effect:'bad'}])
    assert.throws(()=>templateSlots({clips:[c]}),/模板/);
});

test('a short model response cannot overwrite a locked reference sheet',async () => {
  const model = { assist:async()=>({planning:{mode:'model'},clips:[{id:'0',start:0,duration:1,effect:'cut'}]}) };
  const result = await simulate([2,2],[6],{ assist:{id:'mock'} },model);
  assert.equal(result.planning.mode,'fallback');
  assert.deepEqual(result.clips.map(c=>c.duration),[2,2]);
});
