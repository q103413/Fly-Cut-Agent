import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/project.js';
import '../public/transcript.js';
import { generationPayload } from '../core/generation.mjs';
import { mediaPoints } from '../core/usage.mjs';
import { framing, paintSource } from '../core/framing.mjs';
import { captionText, typeset, sourceCues } from '../core/typography.mjs';

const P = globalThis.FlyCutProject;
const inputs = [
  { id:'r1', type:'video', sourceDuration:61.24, hasAudio:true },
  { id:'p0', type:'image', sourceDuration:60, hasAudio:false },
];

test('Order-based edit keeps speech, fits slides, counts full frames and retains unused media', () => {
  const p = P.ordered(inputs,'16:9','lesson',600,'cut','none');
  assert.deepEqual(p.clips.map(c=>[c.id,c.duration,c.fit]), [['r1',61.24,'contain'],['p0',3,'contain']]);
  assert.throws(()=>P.validate(p),/60 秒/);
  p.projectLimit=600;
  P.validate(p);
  const cut = P.ordered(inputs,'9:16','family',15,'fade','none');
  assert.equal(cut.clips.length,1);
  assert.equal(cut.clips[0].duration,15);
  assert.equal(cut.media.length,2);
  assert.equal(cut.clips[0].fit,'cover');
  const full=P.ordered(Array(10).fill(inputs[0]),'3:4','finance',600,'cut','none');
  P.validate({...full,projectLimit:600});
  assert.equal(full.clips.reduce((a,c)=>a+Math.round(c.duration*25),0),15000);
  assert.throws(()=>P.validate({...full,projectLimit:600,clips:[...full.clips,full.clips[0]]}),/600 秒/);
});

test('Platform clones preserve cuts and locks without sharing mutable state', () => {
  const p=P.ordered(inputs,'3:4','general',60,'cut','none');
  p.clips[0].locked=true;
  const a=P.variant(p,'douyin'), b=P.variant(p,'bili');
  assert.deepEqual([a.width,a.height,b.width,b.height],[720,1280,1280,720]);
  a.clips[0].caption='竖屏';b.media.pop();
  assert.equal(b.clips[0].locked,true);
  assert.equal(p.clips[0].caption,undefined);
  assert.equal(a.media.length,2);
  assert.deepEqual(P.variant(a,'base',[810,1080]),{...a,width:810,height:1080});
});

test('Frame-accurate split keeps captions with both halves and removes duplicate entrance', () => {
  const clip={id:'r1',start:1.2,duration:3.4,caption:'第一步',effect:'fly'};
  const [a,b]=P.split(clip,1.133);
  assert.deepEqual([a.duration,b.start,b.duration,b.effect,b.caption],[1.12,2.32,2.28,'cut','第一步']);
  for (const x of [-1,0,.08,3.32,4,NaN]) assert.throws(()=>P.split(clip,x));
});

test('Music follows audio in selected shots only and respects manual silence', () => {
  const p={media:inputs,clips:[{id:'p0'}],autoMusic:true};
  P.autoSound(p);
  assert.equal(p.musicEnabled,true);
  p.clips.push({id:'r1'});
  P.autoSound(p);
  assert.equal(p.musicEnabled,false);
  p.clips.pop();
  p.autoMusic=false;
  P.autoSound(p);
  assert.equal(p.musicEnabled,false);
});

test('Canvas rotation, constrained pan, and bounded caption text', () => {
  assert.deepEqual(framing({rotation:'90',pan:3,fit:'odd'}),{rotation:0,pan:1,fit:'cover',push:false});
  assert.equal(framing({fit:'contain',push:true}).push,false);
  const coords=[];
  paintSource({canvas:{width:720,height:1280},save(){},restore(){},fillRect(){},translate(...x){coords.push(x);},
    rotate(rad){coords.push(rad);},drawImage(){}},{width:1280,height:720},{rotation:90});
  assert.deepEqual(coords,[[360,640],Math.PI/2]);
  assert.equal(captionText('  10%\n{abc} '),'10% {abc}');
  const t=typeset('测'.repeat(55),720,1280);
  assert.equal(t.lines.join('').length,40);
  assert.ok(t.lines.every(l=>l.length*t.size<=720*.88));
});

test('Midjourney sends gateway field names, validates caps and ignores V9 for Niji', async () => {
  const url='https://example.com/ref.png';
  const request={model:'mj_imagine',prompt:'画面设计',mode:'MID_JOURNEY',ratio:'21:9',version:'9',
    quality:'2',stylize:'750',chaos:'25',style:'raw',images:Array(4).fill(url)};
  const out=await generationPayload(request);
  assert.deepEqual(out.params,{botType:'MID_JOURNEY',aspectRatio:'21:9',version:'9',n:1,
    quality:'2',stylize:'750',chaos:'25',style:'raw',images:request.images});
  assert.equal(mediaPoints(out),65);
  const niji=await generationPayload({model:'mj_imagine',prompt:'插画',botType:'NIJI_JOURNEY',aspectRatio:'4:5',version:'9'});
  assert.deepEqual(niji.params,{botType:'NIJI_JOURNEY',aspectRatio:'4:5',n:1,quality:'1',stylize:'100',chaos:'0'});
  for(const changes of [{quality:'3'},{stylize:'49'},{ratio:'1:6'},{chaos:'10'},{images:Array(5).fill(url)},{version:'10'},{mode:'niji'}])
    await assert.rejects(generationPayload({...request,...changes}));
});

test('Word cuts use source frames, preserve the original and close gaps in the exported timeline', () => {
  const words=[[50,59,'把'],[59,75,'这段'],[75,89,'删掉'],[89,100,'。']];
  const c={start:2,duration:2,effect:'magnet',cues:Transcript.group(words)};
  const parts=Transcript.cut(c,[[65,75],[59,70]]);
  assert.deepEqual(parts.map(p=>[p.start,p.duration,p.effect]),[[2,.36,'magnet'],[3,1,'cut']]);
  assert.equal(Transcript.srt(parts),'1\n00:00:00,000 --> 00:00:00,360\n把\n\n2\n00:00:00,360 --> 00:00:01,360\n删掉。');
  assert.equal(c.cues[0].text,'把这段删掉。');
  assert.equal(sourceCues({...c,start:2.36,duration:.64})[0].text,'这段');
  assert.equal(Transcript.cut(c,[[59,75]],true)[0].cues[0].text,'这段');
  assert.throws(()=>Transcript.cut(c,[[51,76]]),/碎片/);
});

test('Speech suggestions protect spoken ranges and flag repetitions, fillers and silence',()=>{
  const c={start:0,duration:5,pauses:[[12,30],[42,60]],
    cues:Transcript.group([[0,10,'嗯'],[31,55,'注意速度。'],[80,101,'注意速度。']])};
  const rows=Transcript.rows(c);
  assert.deepEqual(rows.map(r=>r.kind),['语气词','停顿','','重复']);
  assert(rows[2].score>rows[0].score);
  assert.equal(Transcript.srt(Transcript.cut(c,[[12,30]])).includes('00:00:00,520'),true);
});

test('Source SRT is trimmed to the shot, rebased to the timeline and rejects overlaps',()=>{
  const first='1\r\n00:00:02,000 --> 00:00:04,000\r\n<i>主旨</i>';
  const cues=Transcript.parseSrt(first);
  assert.deepEqual(cues,[{a:50,b:100,text:'主旨'}]);
  assert.throws(()=>Transcript.parseSrt(first+'\n\n'+first),/重叠/);
  assert.equal(Transcript.srt([{start:0,duration:1},{start:3,duration:2,cues}]),
    '1\n00:00:01,000 --> 00:00:02,000\n主旨');
});

test('A short wrapped tail stays attached and image captions rebase after a split',()=>{
  const cues=Transcript.group([[0,90,'一二三四五六七八九十一二三四五六七八九十'],[90,94,'好']]);
  assert.equal(cues.length,1);
  const image={start:3.6,duration:1,cues};
  Transcript.rebaseStill(image);
  assert.equal(image.start,0);
  assert.deepEqual(image.cues,[{a:0,b:4,text:'好',words:[[0,4,'好']]}]);
  assert.deepEqual(sourceCues(image),image.cues);
});
