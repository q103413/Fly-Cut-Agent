'use strict';
const SpeechEdit = (() => {
  const T=Transcript;
  const desktop=()=>!pageEngine && !hosted && !publicDemo;
  let active;
  function panel() {
    return '<details id="speechEdit"><summary>字幕与文字剪辑 · '+
      (T.visible(draft.clips[Desk.index()]).length+' 句')+
      '</summary><div class="speech-bar">'+
      (desktop()?'<select id="speechLang" aria-label="识别语言"><option value="zh">中文</option><option value="en">英语</option><option value="auto">自动检测</option></select>'+
      '<button id="recognize">识别本镜原声</button><button id="stopReading" hidden>停止</button>':'')+
      '<input type="file" hidden id="speechFile" accept=".srt"><button id="fromSrt">导入原片 SRT</button>'+
      '<button id="toSrt">导出全片 SRT</button></div><div id="speechStatus" role="status"></div>'+
      '<div id="speechRows"></div><div id="speechTools" class="speech-bar">'+
      '<button id="suggestBest">选精彩句</button><button id="suggestCuts">选停顿和冗余</button>'+
      (desktop()?'<button id="modelPicks">AI 分析字幕</button>':'')+
      '<button id="clearWords">取消选择</button><button id="retainWords">只留选段</button>'+
      '<button id="deleteWords">剪掉选段</button></div><small id="speechCount"></small></details>';
  }
  function mount(open) {
    const details=$('speechEdit'), status=$('speechStatus'), list=$('speechRows');
    const p=draft, i=Desk.index(), c=p.clips[i], media=p.media.find(m=>m.id===c.id);
    const rows=T.rows(c), spoken=rows.filter(row=>row.words.length);
    const available=()=>details.isConnected && dlg.open && draft===p;
    const report=message=>{status.textContent=message;};
    const selection=()=>Array.from(list.querySelectorAll('.word[aria-pressed=true]'));
    const ranges=()=>selection().map(el=>[+el.dataset.a,+el.dataset.b]);
    const update=()=>{
      const count=ranges().reduce((sum,[a,b])=>sum+b-a,0);
      $('speechCount').textContent=count?'已选 '+(count/25).toFixed(2)+' 秒 · 修改前会列出原片时间范围':'点击字词或整句选择，点时间试听。校对只改文字。';
      $('deleteWords').disabled=$('retainWords').disabled=!count||c.locked;
    };
    details.open=open;
    $('speechTools').hidden=!rows.length;
    $('speechCount').hidden=!rows.length;
    $('toSrt').disabled=!p.clips.some(item=>T.visible(item).length);
    $('fromSrt').disabled=!!c.locked;
    if(!desktop()) report('此版本可导入原片 SRT。离线自动识别请使用本机 Node 工作台。');
    else if(c.locked) report('已锁定，请先解锁再修改。');
    else if(!media.hasAudio) report('本镜没有原声音轨，可导入 SRT 或手动加字幕。');
    else report('在本机识别当前镜头对应的原片，保留本镜时间范围。识别不会发送到云端。');
    const sec=n=>(n/25).toFixed(2);
    const blocks=rows.map(row=>{
      const block=document.createElement('div');
      block.className='speech-line';
      block.innerHTML='<button class="listen-row" title="在原片对应位置试听">▶ '+sec(row.a)+'</button>'+
        '<button class="choose-line">'+(row.kind||'整句')+'</button><div class="tokens"></div>'+
        (row.words.length?'<button class="correct-line">校对</button>':'');
      const tokens=block.querySelector('.tokens');
      const words=row.words.length?row.words:[[row.a,row.b,row.text]];
      for(const [a,b,text] of words) {
        const word=document.createElement('button');
        word.className='word'; word.dataset.a=a;word.dataset.b=b;
        word.textContent=text;word.title=sec(a)+'–'+sec(b)+' 秒';word.setAttribute('aria-pressed','false');
        word.onclick=()=>{word.setAttribute('aria-pressed',word.getAttribute('aria-pressed')!=='true');update();};
        tokens.append(word);
      }
      const select=value=>{for(const word of tokens.children) word.setAttribute('aria-pressed',String(value));};
      block.querySelector('.choose-line').onclick=()=>{
        select(!!tokens.querySelector('[aria-pressed=false]'));update();
      };
      block.querySelector('.listen-row').onclick=()=>{
        $('head').dispatchEvent(new CustomEvent('audition',{detail:row}));
      };
      const correction=block.querySelector('.correct-line');
      if(correction) {
        correction.disabled=!!c.locked;
        correction.onclick=()=>{
          const text=prompt('校对本句，保留原声和时间范围。留空仅移除字幕。',row.text)?.trim();
          if(text==null || text===row.text) return;
          if(Array.from(text).length>40) return report('每句最多 40 字。');
          alter(()=>{
            c.cues=c.cues.slice();
            if(!text) c.cues.splice(row.index,1);
            else c.cues[row.index]={a:row.a,b:row.b,text};
          },'已校对字幕，未剪除音画。');
        };
      }
      list.append(block);
      return {row,select,block};
    });
    function choose(test) {
      for (const item of blocks) item.select(test(item.row));
      update();
    }
    $('clearWords').onclick=()=>choose(()=>false);
    $('suggestBest').onclick=()=>{
      const top=spoken.filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,Math.min(8,Math.ceil(spoken.length/3)));
      choose(r=>top.includes(r));
      report('本地按信息量、关键词和数字推荐。请试听上下文，尤其注意条件和否定词。');
    };
    $('suggestCuts').onclick=()=>{
      choose(r=>!!r.kind);
      report(selection().length?'已标记疑似停顿、重复或语气词，请试听后取舍。':'未发现明显冗余。');
    };
    const apply=keep=>{
      try {
        if(!available() || c.locked) return;
        const spans=ranges(), parts=T.cut(c,spans,keep);
        if(media.type==='image') parts.forEach(T.rebaseStill);
        const count=p.clips.length-1+parts.length;
        if(count<1||count>60) throw Error('修改后需保留 1 到 60 镜，请缩小选择范围。');
        const removed=c.duration-parts.reduce((sum,x)=>sum+x.duration,0);
        if(removed<.01) throw Error('未改变片段范围。');
        const merged=[];
        for(const [a,b] of spans) {
          if(merged.length && merged.at(-1)[1]===a) merged.at(-1)[1]=b;
          else merged.push([a,b]);
        }
        if(!confirm((keep?'只保留':'剪掉')+'第 '+(i+1)+' 镜中以下原片区间（秒）\n'+
          merged.slice(0,12).map(([a,b])=>sec(a)+'–'+sec(b)).join('、')+(merged.length>12?' 等 '+merged.length+' 处':'')+
          '\n将同步剪除 '+removed.toFixed(2)+' 秒画面和原声，后续镜头前移。可以撤销。')) return;
        if(alter(()=>p.clips.splice(i,1,...parts),'已按文字剪除 '+removed.toFixed(2)+' 秒音画。')) {
          $('head').value=0;$('head').dispatchEvent(new Event('input'));
        }
      } catch(e){report(e.message);}
    };
    $('deleteWords').onclick=()=>apply(false);
    $('retainWords').onclick=()=>apply(true);
    const install=(cues,pauses)=>{
      const visible=T.visible({...c,cues}).map(({a,b,text,words})=>({a,b,text,words}));
      if(!visible.length && !pauses.length) return report('本镜范围没有识别到语音或可用时间码。');
      if(c.cues?.length && !confirm('替换本镜原有的时间字幕？可以撤销。')) return;
      alter(()=>{c.cues=visible;c.pauses=pauses;},'已载入 '+visible.length+' 句时间字幕。');
    };
    $('fromSrt').onclick=()=>$('speechFile').click();
    $('speechFile').onchange=async e=>{
      const file=e.target.files[0];
      e.target.value='';
      try {
        if(!file) return;
        if(file.size>1024*1024) throw Error('SRT 文件不能超过 1 MB。');
        const text=await file.text();
        if(available()) install(T.parseSrt(text),[]);
      }catch(err){report(err.message);}
    };
    $('toSrt').onclick=()=>{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob(['\ufeff'+T.srt(p.clips)],{type:'text/plain;charset=utf-8'}));
      link.download='FlyCut.srt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
    };
    update();
    if(!desktop()) return;
    const start=$('recognize'), cancel=$('stopReading');
    start.disabled=!media.hasAudio||c.locked;
    cancel.onclick=async()=>{if(active)await api('cancel',{id:active}).catch(()=>{});};
    start.onclick=async()=>{
      if(active) return report('已有语音识别任务，请稍候。');
      start.disabled=true;report('正在读取本机原声音轨…');
      try {
        const {id}=await api('speech',{id:c.id,language:$('speechLang').value});
        active=id;cancel.hidden=false;
        while(available()) {
          const state=await api('job?id='+id);
          if(state.error) throw Error(state.error);
          if(!available()) break;
          if(state.done) {
            const {words,pauses}=state.result;
            install(T.group(words),pauses.filter(([a,b])=>a<(c.start+c.duration)*25 && b>c.start*25));
            return;
          }
          report(state.label+' · 请保持本镜打开，切换镜头会停止识别。');
          await wait(450);
        }
        await cancel.onclick();
      } catch(e) {report(e.message);}
      finally {active=null;start.disabled=false;cancel.hidden=true;}
    };
    const ai=$('modelPicks');
    ai.disabled=!spoken.length;
    ai.onclick=async()=>{
      const model=currentProfile();
      if(!model) return report('在首页「更多设置」选择剪辑模型后再使用。');
      if(spoken.length>160) return report('单次最多分析 160 句，可先拆分长镜头。');
      if(!confirm('向 '+profileName(model)+' 发送当前镜头的 '+spoken.length+' 句字幕文本，不含音视频。'+
        (localUsage?'本次消耗 '+localUsage.weights.text+' 个本机测试点。':'可能产生费用。')+'继续？')) return;
      ai.disabled=true;
      try {
        report('正在分析字幕…');
        const result=await api('models/highlights',{id:model.id,revision:model.revision,confirmed:true,lines:spoken.map(x=>x.text)});
        if(!available()) return;
        for(const {row,block} of blocks) {
          const n=spoken.indexOf(row)+1;
          if(!n) continue;
          const kind=result.highlights.includes(n)?'精彩':result.filler.includes(n)?'待精简':'';
          block.querySelector('.choose-line').textContent=kind||'整句';
          row.kind=kind==='待精简'?kind:'';
        }
        choose(r=>result.highlights.includes(spoken.indexOf(r)+1));
        $('suggestBest').onclick=()=>choose(r=>result.highlights.includes(spoken.indexOf(r)+1));
        report('模型已标注精彩句和待精简内容。请试听并核对语义，确认后才会剪片。');
      }catch(e){report(e.message);}
      finally {ai.disabled=false;refreshUsage();}
    };
  }
  return {panel,mount};
})();
