'use strict';
// All speech ranges use absolute source frames, with an exclusive end. A cut never retimes the source.
globalThis.Transcript = (() => {
  const frame = seconds => Math.round(seconds*25);
  const bounds = c => [frame(c.start),frame(c.start)+frame(c.duration)];
  function group(words) {
    const cues=[];
    let line=[];
    function flush() {
      if (!line.length) return;
      const a=line[0][0], b=line.at(-1)[1], text=line.map(w=>w[2]).join('').trim();
      const previous=cues.at(-1);
      // Do not flash a one-character tail after wrapping a continuous phrase.
      if (previous && b-a<12 && a-previous.b<5 && previous.text.length+text.length<=24 &&
          !/[。？！!?；]$/.test(previous.text) && !/^(嗯+|呃+|啊+)$/.test(text)) {
        previous.words.push(...line);
        previous.text=previous.words.map(w=>w[2]).join('').trim();
        previous.b=b;
      } else cues.push({a,b,text,words:line});
      line=[];
    }
    for (const [a,b,text] of words) {
      if(!Number.isInteger(a) || !Number.isInteger(b) || a<0 || a>=b || !text.trim()) continue;
      if(line.length && (a-line.at(-1)[1]>=9 || b-line[0][0]>125 ||
          (line.map(w=>w[2]).join('').length+text.length>20))) flush();
      line.push([a,b,text]);
      if (/[。？！!?；]$/.test(text.trim())) flush();
    }
    flush();
    return cues;
  }
  function visible(c) {
    const [start,end]=bounds(c);
    return (c.cues||[]).flatMap((cue,index)=>{
      if (cue.b<=start || cue.a>=end) return [];
      const a=Math.max(start,cue.a),b=Math.min(end,cue.b);
      const words=(cue.words||[[cue.a,cue.b,cue.text]]).filter(([s,e])=>s<b && e>a)
        .map(([s,e,t])=>[Math.max(a,s),Math.min(b,e),t]);
      const text=words.map(w=>w[2]).join('').trim();
      return text ? [{index,a,b,words,text}] : [];
    });
  }
  function rows(c) {
    const [a,b]=bounds(c);
    const lines=visible(c);
    const seen=new Set();
    const result=lines.map((cue,i)=>{
      const key=cue.text.replace(/[\s，。！？、,.!]/g,'');
      const repeat=key.length>=3 && seen.has(key);
      seen.add(key);
      const filler=/^(嗯+|呃+|啊+|那个|就是说|然后呢|那个那个|怎么说呢|um+|uh+)$/i.test(key);
      const score=(/关键|结论|核心|注意|重点|步骤|第一|其实|一定|重要|为什么|[0-9%]/.test(key)?3:0)+
        Math.min(1.8,key.length/10)+Math.min(1, (cue.b-cue.a)/65);
      return {...cue,kind:repeat?'重复':filler?'语气词':'',score:repeat||filler?-1:score,order:i};
    });
    // Quiet windows are independent of model timestamps. Never remove overlapping speech by default.
    for(const [from,to] of c.pauses||[]) {
      const x=Math.max(a,from),y=Math.min(b,to);
      if(y-x>=8 && !lines.some(line=>line.words.some(([s,e])=>s<y&&e>x)))
        result.push({a:x,b:y,text:'停顿 '+((y-x)/25).toFixed(2)+' 秒',kind:'停顿',words:[]});
    }
    return result.sort((x,y)=>x.a-y.a);
  }
  function cut(c,ranges,keep=false) {
    const [a,b]=bounds(c);
    const merged=[];
    for (const [x,y] of ranges.map(([x,y])=>[Math.max(a,x),Math.min(b,y)]).sort((r,s)=>r[0]-s[0])) {
      if(!Number.isInteger(x)||!Number.isInteger(y)||x>=y) continue;
      const last=merged.at(-1);
      if(last && x<=last[1]) last[1]=Math.max(y,last[1]); else merged.push([x,y]);
    }
    if (!merged.length) throw Error('请先选中要处理的文字或停顿。');
    let cursor=a;
    const rest=[];
    for (const [x,y] of merged) {
      if(x>cursor) rest.push([cursor,x]);
      cursor=y;
    }
    if(cursor<b) rest.push([cursor,b]);
    const spans=keep?merged:rest;
    if (spans.some(([x,y])=>y-x<3)) throw Error('切点会留下不足 0.12 秒的碎片，请扩大选区或调整入点。');
    return spans.map(([x,y],i)=>{
      const part={...c,start:x/25,duration:(y-x)/25,effect:i?'cut':c.effect};
      part.cues=visible(part).map(({a,b,text,words})=>({a,b,text,words}));
      part.pauses=(part.pauses||[]).filter(([s,e])=>s>=x&&e<=y);
      return part;
    });
  }
  // Still images have no source seek offset, so rebase their subtitle frames on a split.
  function rebaseStill(c) {
    const shift=frame(c.start);
    if (!shift) return;
    if (c.cues) c.cues=visible(c).map(({a,b,text,words})=>({
      a:a-shift, b:b-shift, text, words:words.map(([s,e,t])=>[s-shift,e-shift,t]),
    }));
    c.start=0;
  }
  function parseSrt(text) {
    const stamp=(h,m,s,ms)=>frame(3600*+h+60*+m+(+s)+(+ms)/1000);
    const lines=[];
    for (const block of text.trim().replace(/\r/g,'').split(/\n\s*\n/)) {
      const match=block.match(/(\d{1,2}):(\d\d):(\d\d)[,.](\d{3})\s*-->\s*(\d{1,2}):(\d\d):(\d\d)[,.](\d{3})[^\n]*\n([\s\S]+)/);
      if(!match) continue;
      const a=stamp(...match.slice(1,5)), b=stamp(...match.slice(5,9));
      const line=match[9].replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
      if(line && a<b) {
        if(Array.from(line).length>40) throw Error('请将每条字幕控制在 40 字内。');
        if(a<(lines.at(-1)?.b||0)) throw Error('字幕存在重叠或时间倒序，请先调整时间码。');
        lines.push({a,b,text:line});
      }
    }
    if(!lines.length) throw Error('没有读取到有效的 SRT 字幕。');
    return lines;
  }
  function srt(clips) {
    const stamp=n=>new Date(n*40).toISOString().slice(11,23).replace('.',',');
    let pos=0;
    const out=[];
    for (const c of clips) {
      for(const cue of visible(c)) out.push((out.length+1)+'\n'+stamp(pos+cue.a-frame(c.start))+
        ' --> '+stamp(pos+cue.b-frame(c.start))+'\n'+cue.text);
      pos+=frame(c.duration);
    }
    return out.join('\n\n');
  }
  return {group,visible,rows,cut,rebaseStill,parseSrt,srt};
})();
