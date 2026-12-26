'use strict';
const Desk = (() => {
  const P = FlyCutProject;
  const modes = {
    free:['自由剪辑','按原片顺序，手动精剪',0],
    quick:['AI 快剪','自动挑镜头，匹配节奏',9],
    viral:['AI 剪爆款','套用爆款或上传参考片',7],
    popular:['热门剪辑','从人气风格开始创作',11],
  };
  let entry = 'quick', topic = 'general', platform = 'base';
  let project, selected = 0, offset = 0, redo = [], histories = {};
  let previewURL, stopPlaying, durationLimit, trackHTML;
  const files = new Map();
  const storeKey = 'flycut.projects.v1.' + (window.FlyCutBrowser ? 'browser' : 'desktop');
  const canStore = () => !publicDemo && !hosted;
  const local = () => !publicDemo && !hosted && !pageEngine;
  const pressed = (el, test) => el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',test(b)));
  function setup() {
    durationLimit = (publicDemo || hosted) ? 60 : 600;
    $('entries').innerHTML = Object.entries(modes).map(([key,[name,text,id]]) =>
      '<button type="button" data-entry="'+key+'"><strong>'+name+'</strong><span>'+text+'</span></button>').join('');
    for (const b of $('entries').children) {
      const key = b.dataset.entry;
      b.style.backgroundImage = 'linear-gradient(90deg,#171217ed 5%,#1613199e 67%,#170e142c),url('+poster('p'+modes[key][2])+')';
      b.onclick = ()=>choose(key);
    }
    const group = (id,label,data,fn) => {
      $(id).innerHTML = '<b>'+label+'</b>'+Object.entries(data).map(([key,[title]]) =>
        '<button type="button" data-key="'+key+'">'+title+'</button>').join('');
      $(id).querySelectorAll('button').forEach(b=>b.onclick=()=>fn(b.dataset.key));
    };
    group('platforms','发布平台',P.platforms,key=>{
      platform=key;
      $('ratio').value=P.platforms[key][1];
      sameCut.summary();
    });
    group('topics','场景剪辑',P.topics,key=>{
      topic=key;
      choose(entry==='free'?'free':'quick');
    });
    $('ratio').addEventListener('change',()=>{
      if ($('ratio').value!==P.platforms[platform][1]) platform='base';
      sameCut.summary();
    });
    $('heroImport').onclick=()=>{revealSources();$('files').click();};
    $('heroUpload').onclick=()=>{
      if (assets.length && !confirm('用示例替换当前待剪素材列表？已保存的工程不受影响。')) return;
      demo();revealSources();
    };
    choose('quick');
    shelf();
    dlg.addEventListener('close',dispose);
    document.addEventListener('keydown',keyDown);
    document.addEventListener('flycutvisibilitychange',()=>{if(studioHidden()) stopPlaying?.();});
  }
  function choose(key) {
    entry=key;
    if (key==='popular') indices[0]=6;
    else if (key!=='viral') indices[0]=P.topics[topic][1];
    mode(key==='viral' ? 1 : 0);
    $('fx').value=key==='viral'?'match':key==='popular'?'fly':key==='free'?'cut':P.topics[topic][3];
    $('post').value=key==='free'?'none':'auto';
    $('fx').onchange();refreshPost();sameCut.summary();
    if (window.FlyCutTalk) usageSummary();
  }
  function sync(n) {
    if (n) entry='viral';
    else if (entry==='viral') entry='popular';
    $('looks').hidden = entry==='free' || entry==='quick';
    $('lookTitle').textContent = n?'爆款参考':'热门风格 · 编辑精选';
    $('topics').hidden = !!n || entry==='popular';
    pressed($('entries'),b=>b.dataset.entry===entry);
  }
  function styleChanged() {entry='popular';}
  function useStyle(item) {
    const scene=item.sequence ? scenes.findIndex(s=>s.cover===item.sequence[0]) :
      [0,1,2,6,7,8,11,10,11][hits.indexOf(item)];
    styleChanged();
    indices[0]=scene>=0?scene:2;
    mode(0);
    $('post').value=item.post || 'none';
    $('fx').value=scenes[indices[0]].motion>.5?'whip':'fade';
    $('fx').onchange();refreshPost();sameCut.summary();
    revealSources();
    msg('已套用「'+item.name+'」的相近风格「'+scenes[indices[0]].name+'」，按你的素材重新安排切点。');
  }
  function summary() {
    if (!$('entries').children.length) return;
    const free=entry==='free', quick=entry==='quick', spec=P.topics[topic];
    pressed($('topics'),b=>b.dataset.key===topic);
    pressed($('platforms'),b=>b.dataset.key===platform);
    const title = quick || free ? (topic==='general' ? modes[entry][0] : spec[0]+' · '+modes[entry][0]) : modes[entry][0];
    const info=free?'按原片顺序进入时间线，图片默认 3 秒':quick?spec[2]:
      tab?'选择参考片，沿用切点和节奏':'先挑风格，自动匹配镜头与后期';
    $('strategy').textContent = P.platforms[platform][0]+' · '+sameCut.ratio()+'　'+info;
    if (!tab) {
      $('makeCut').querySelector('span').textContent = free?'进入编辑器':quick?'开始 AI 快剪':'套用风格剪辑';
      if (quick || free) $('sourceHint').textContent=title+' · '+info;
    }
    const orderedCut=free || (quick && !!spec[4] && !$('modelSelect').value);
    document.body.classList.toggle('ordered-cut',orderedCut);
    if(quick && spec[4] && !orderedCut) $('cutSummary').textContent='模型选镜 · 最多 60 秒，请核对讲解顺序';
    if (orderedCut) {
      $('lengths').options[0].text='按原片顺序';
      $('cutSummary').textContent = '顺序剪辑 · 最多 '+(+$('lengths').value || durationLimit)+' 秒';
    }
    document.body.classList.toggle('manual-cut',free);
    $('modelPrompt').placeholder=free?'内置指令，例如全部淡入、第二段改成 3 秒':'例如，第 2 镜改成淡入，关闭原声，开启背景音乐';
  }
  const manual = ()=>entry==='free';
  const ordered = ()=>manual() || (entry==='quick' && P.topics[topic][4] && !currentProfile());
  function instruction() {
    return entry==='quick' && topic!=='general' ? P.topics[topic][0]+'剪辑，'+P.topics[topic][2]+'。' : '';
  }
  async function build() {
    const cap = +$('lengths').value || durationLimit;
    const cut=P.ordered(assets,sameCut.ratio(),topic,cap,$('fx').value,chosenPost()==='combo'?'none':chosenPost());
    const name = topic==='general' ? modes[entry][0] : P.topics[topic][0]+'剪辑';
    const choices=soundDesk.planningChoices(), command=$('modelPrompt').value.trim();
    Object.assign(cut,choices,{projectLimit:durationLimit,title:name, intensity:$('intensity').value,
      musicCover:activeStyle()?.cover ?? -1});
    if (pageEngine) {
      loading=true;
      $('makeCut').disabled=true;
      try {for(const m of cut.media) await pageEngine.getMedia(m.id);}
      finally {loading=false; $('makeCut').disabled=false;}
    }
    lastAction='';
    draft=cut;
    try {
      if (chosenPost()==='combo') draft=changePlan(draft,'增加炫酷特效');
      if (command) draft=changePlan(draft,command);
    } catch(e) { lastAction=e.message; }
    start(choices.autoMusic && !/音乐|配乐|原声/.test(command));
    window.FlyCutTalk?.newDraft();
    edit();
  }
  function start(autoMusic=false, fromWork=false) {
    const initial=fromWork?'base':platform;
    undo=[];redo=[];histories={};selected=0;offset=0;
    if (!fromWork && entry==='quick' && topic!=='general') draft.title=P.topics[topic][0]+'剪辑';
    draft.projectLimit=durationLimit;
    draft.autoMusic=autoMusic && draft.autoMusic!==false;
    P.autoSound(draft);
    project={id: Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),
      active:initial, size:[draft.width,draft.height], variants:{}};
    if(!fromWork) draft.topic=(entry==='quick'||entry==='free')?topic:'general';
    if(!fromWork && (entry==='popular' || (entry==='quick' && ['sport','travel','food','shop'].includes(topic)))) {
      for (const c of draft.clips) if (draft.media.find(m=>m.id===c.id)?.type==='image') c.push=true;
    }
    if(!fromWork && (entry==='quick'||entry==='free') && P.topics[topic][4])
      draft.clips.forEach(c=>{c.fit=P.topics[topic][4];});
    if (!fromWork) save();
  }
  function records() {
    if (!canStore()) return [];
    try {
      const rows=JSON.parse(localStorage.getItem(storeKey)||'[]');
      return Array.isArray(rows) ? rows.filter(r=>r && Object.hasOwn(P.platforms,r.active) && r.variants?.[r.active]?.clips).slice(0,8) : [];
    }catch {return [];}
  }
  function recordExport(work) {
    if(!project) return;
    project.exports=[{key:work.key,version:project.active},...(project.exports||[])].slice(0,20);
    save();
  }
  function openWork(work) {
    const saved=records().find(row=>row.exports?.some(item=>item.key===work.key));
    const key=saved?.exports.find(item=>item.key===work.key)?.version;
    draft=structuredClone(work);
    start(false,true);
    lastAction='';
    if (saved?.variants[key] && !pageEngine) {
      try {
        validateRecord(saved);
        project=saved;project.active=key;
        draft=structuredClone(saved.variants[key]);
        lastAction='已打开这条成片对应的最新草稿';
      } catch { /* A damaged draft must not prevent viewing the exported movie. */ }
    }
    $('resume').hidden=false;
    finished(work);
  }
  function save() {
    if(!project || !draft) return;
    project.variants[project.active]=structuredClone(draft);
    if(!canStore()) return '仅当前页面';
    try {
      const list=[project,...records().filter(r=>r.id!==project.id)].slice(0,8);
      localStorage.setItem(storeKey,JSON.stringify(list,(k,v)=>
        ['path','videoURL','projectURL','prompt','planning','apiKey','token'].includes(k)?undefined:v));
      shelf();
      return '已存本机';
    }catch {return '保存失败，请检查浏览器存储';}
  }
  function shelf() {
    const list=records(), box=$('draftShelf');
    box.hidden=!list.length;
    box.replaceChildren();
    if(!list.length) return;
    const heading=document.createElement('b');heading.textContent='最近工程';box.append(heading);
    for (const r of list) {
      const v=r.variants[r.active], group=document.createElement('div'), b=document.createElement('button');
      b.textContent=String(v.title).slice(0,16)+' · '+Object.keys(r.variants).length+' 版';
      b.title='打开 '+v.title;
      b.onclick=()=>restore(r);
      const del=document.createElement('button');del.textContent='×';del.setAttribute('aria-label','移除草稿 '+v.title);
      del.onclick=()=>{
        if(!confirm('移除这个工程的所有草稿版本？素材和成片会保留。')) return;
        localStorage.setItem(storeKey,JSON.stringify(records().filter(row=>row.id!==r.id)));
        if(project?.id===r.id){project=null;draft=null;$('resume').hidden=true;}
        shelf();
      };
      group.append(b,del);box.append(group);
    }
  }
  async function reconnect(r) {
    const unique=new Map();
    for(const plan of Object.values(r.variants)) for(const m of plan.media) unique.set(m.id,m);
    const missing=[];
    for (const m of unique.values()) {
      try {await pageEngine.getMedia(m.id);}
      catch {missing.push(m);}
    }
    if(!missing.length) return true;
    show(heading('重新关联工程素材')+
      '<p>浏览器保存了剪辑记录。请重新选择以下原文件，仅在本页读取。</p>'+
      '<p>'+missing.map(m=>esc(m.name)).join('、')+'</p>'+
      '<input id="reconnect" type="file" multiple accept="image/*,video/*"><p id="reconnectNote" role="status"></p>');
    const picker=$('reconnect'), info=$('reconnectNote');
    picker.onchange=async()=>{
      picker.disabled=true;
      try {
        let matched=0;
        for (const m of missing) {
          const f=Array.from(picker.files).find(x=>x.name.slice(0,180)===m.name && x.size===m.size &&
            (m.lastModified==null || x.lastModified===m.lastModified));
          if (f) {await pageEngine.relink(m,f);matched++;}
        }
        if(!matched) throw Error('文件名、大小或修改时间不同，请重新选择原文件。');
        if (picker.isConnected && dlg.open) await restore(r);
      }catch(e){info.textContent=e.message;}
      finally {picker.disabled=false;picker.value='';}
    };
    return false;
  }
  function validateRecord(r) {
    if (!Array.isArray(r.size) || !Object.values(P.sizes).some(([w,h])=>r.size[0]===w && r.size[1]===h)) throw Error();
    for (const [key,v] of Object.entries(r.variants)) {
        if (!Object.hasOwn(P.platforms,key) || !Array.isArray(v.media) ||
          v.media.some(m=>!/^(?:[pr]\d{1,2}|[0-9a-f]{32})$/.test(m.id))) throw Error();
      P.validate(v);
    }
  }
  async function restore(r) {
    try {
      validateRecord(r);
      if (pageEngine && !await reconnect(r)) return;
      project=r;draft=structuredClone(r.variants[r.active]);undo=[];redo=[];histories={};
      selected=0;offset=0;lastAction='已恢复本地草稿';
      window.FlyCutTalk?.newDraft();edit();
    } catch {msg('草稿无法打开，请检查工程数据。');}
  }
  function clear() {
    project=null;files.clear();
    if(canStore()) {try{localStorage.removeItem(storeKey);}catch{}}
    shelf();
  }
  function switchTo(key) {
    if(project.active===key) return;
    save();
    histories[project.active]={undo,redo,selected,offset};
    draft=project.variants[key] ? structuredClone(project.variants[key]) : P.variant(draft,key,project.size);
    project.active=key;
    ({undo,redo,selected,offset}=histories[key] || {undo:[],redo:[],selected,offset:0});
    lastAction=project.variants[key]?'已切换到独立版本':'已从当前版本复制，可独立精修';
    edit();
  }
  function history(back=true) {
    const from=back?undo:redo;
    if (!from.length) return;
    (back?redo:undo).push(draft);
    const title=draft.title;
    draft=from.pop();draft.title=title;offset=0;lastAction=back?'已撤销':'已重做';edit();
  }
  function changed(before) {
    if(before.musicEnabled!==draft.musicEnabled || before.musicId!==draft.musicId) draft.autoMusic=false;
    P.autoSound(draft);
    P.validate(draft);
    redo=[];
  }
  function dispose() {
    stopPlaying?.();stopPlaying=null;
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL=null;
  }
  function frame() {
    selected=Math.max(0,Math.min(draft.clips.length-1,selected));
    const c=draft.clips[selected];
    offset=Math.min(Math.max(0,offset),c.duration);
    return c;
  }
  function timeline() {
    const clip=frame(), m=draft.media.find(x=>x.id===clip.id);
    let pos=0;
    trackHTML=draft.clips.map((c,i)=>{
      const left=pos;
      pos=Math.round((pos+c.duration)*25)/25;
      return '<button type="button" data-index="'+i+'" draggable="'+!c.locked+'" aria-pressed="'+(i===selected)+
        '" title="镜头 '+(i+1)+' · '+left.toFixed(2)+'–'+pos.toFixed(2)+' 秒 · 拖动排序" style="flex-grow:'+c.duration+';flex-basis:'+
        Math.min(c.duration*42,260)+'px"><img alt="" src="'+esc(preview(c))+'"><span>'+(i+1)+(c.locked?' 锁':'')+
        ' · '+c.duration.toFixed(2)+'s</span><small>'+esc(c.caption||'')+'</small></button>';
    }).join('');
    const versions=Object.entries(P.platforms).map(([id,[name,ratio]])=>
      '<button type="button" data-version="'+id+'" title="'+(project.variants[id]?'打开已保存版本':'从当前版本创建副本')+
      '" aria-pressed="'+(project.active===id)+'">'+(project.variants[id]?'':'＋')+name+(id==='base'?'':' '+ratio)+'</button>').join('');
    const playable=m.type==='video', fit=clip.fit==='contain'?'contain':'cover';
    const canvas=project.active==='base' ? '<select aria-label="通用画幅" id="canvasRatio">'+
      Object.entries(P.sizes).map(([key,[w,h]])=>'<option '+(draft.width===w&&draft.height===h?'selected':'')+'>'+key+'</option>').join('')+'</select>':'';
    const disabled=clip.locked?' disabled':'';
    return '<div class="version-bar"><b>发布版本</b>'+versions+canvas+'<button id="renameProject">重命名</button>'+
      '<small id="saveStatus"></small></div><div class="edit-grid"><div class="monitor">'+
      '<div class="monitor-screen"><div class="viewport" style="--ar:'+draft.width/draft.height+'">'+
      (playable?'<video playsinline preload="auto" id="rush"></video>':'<img id="rush" alt="镜头预览">')+
      '<span id="captionView" class="'+(clip.cues?.length?'above':'')+'">'+esc(clip.caption||'')+'</span><span id="cueView"></span></div></div>'+
      '<div class="playbar"><button id="playCut">播放</button><input type="range" id="head" aria-label="当前镜头播放头" min="0" max="'+
      clip.duration+'" step=".04" value="'+offset+'"><output id="timecode"></output></div>'+
      '<small id="monitorHint">原片连播 · 配乐、转场与光效以合成为准</small></div>'+
      '<div class="inspect"><div class="inspector-title"><strong>镜头 '+(selected+1)+' / '+draft.clips.length+'</strong>'+
      (playable || fit==='contain' ? '' : '<button id="stillPush" aria-pressed="'+!!clip.push+'"'+disabled+'>轻推镜</button>')+
      '<button id="rotateSource"'+disabled+'>旋转 90°</button><select id="frameFit" aria-label="画面适配" '+(clip.locked?'disabled':'')+'><option value="cover">铺满裁切</option>'+
      '<option value="contain" '+(fit==='contain'?'selected':'')+'>完整显示</option></select></div>';
  }
  function tools() {
    const c=frame(), disabled=c.locked?' disabled':'';
    const prefix={lesson:'步骤',finance:'数据来源',talk:'要点',family:'成长记录'}[draft.topic];
    return '<form id="captions">'+(prefix?'<button type="button" id="addPrefix"'+disabled+'>'+esc(prefix)+'</button>':'')+'<input maxlength="40" placeholder="本镜字幕 · 最多 40 字" aria-label="本镜字幕" value="'+
      esc(c.caption||'')+'"'+disabled+'><button'+disabled+'>应用字幕</button></form></div></div>'+
      '<div class="cut-tools"><strong>时间线</strong><button id="undoStep" '+(undo.length?'':'disabled')+'>撤销</button>'+
      '<button id="redoStep" '+(redo.length?'':'disabled')+'>重做</button><button id="splitClip"'+disabled+'>在播放头拆分</button>'+
      '<button id="trimStart" title="去掉当前镜头播放头之前的内容"'+disabled+'>设为入点</button>'+
      '<button id="trimEnd" title="去掉当前镜头播放头之后的内容"'+disabled+'>设为出点</button>'+
      '<button id="cloneClip"'+disabled+'>复制这镜</button>'+
      '<button id="motionMix">磁力混剪</button><button id="insertClip">＋ 插入素材</button><input type="file" accept="image/*,video/*" hidden id="insertSource">'+
      '<small>点击选镜 · 拖动排序</small></div><div class="timeline" id="timeline">'+trackHTML+'</div>';
  }
  function selection(i) {
    if (i<0 || i>=draft.clips.length) return;
    selected=i;offset=0;lastAction='';edit();
  }
  function split() {
    try {
      const c=frame(), parts=P.split(c,offset);
      if (draft.media.find(m=>m.id===c.id).type==='image') Transcript.rebaseStill(parts[1]);
      if(alter(()=>draft.clips.splice(selected,1,...parts),'已在播放头处拆分')) selection(selected+1);
    }catch(e){dlg.querySelector('.feedback').textContent=e.message;}
  }
  async function insert(file) {
    if(!file || loading) return;
    if(draft.media.length>=24 || draft.clips.length>=60)
      return dlg.querySelector('.feedback').textContent='每份工程最多 24 个素材、60 镜。';
    const original=draft, after=selected;
    const feedback=dlg.querySelector('.feedback');
    try {
      loading=true;feedback.textContent='正在读取新素材…';
      const controller=new AbortController();
      if (await sameCut.duplicate(file,false,controller.signal)) throw Error('请勿重复添加参考片。');
      const m=await sendMedia(file, controller.signal,()=>{});
      if(original!==draft || !feedback.isConnected || !dlg.open) return;
      const duration=Math.min(m.type==='image'?3:Math.floor(m.sourceDuration*25)/25, +(draft.projectLimit-total(draft)).toFixed(2));
      if(duration<.12) throw Error('剩余时长不足，请先缩短时间线。');
      files.set(m.id,file);
      if (alter(()=>{
        draft.media.push(m);
        draft.clips.splice(after+1,0,{id:m.id,start:0,duration,effect:'cut',post:'none',reason:'手动插入'});
        draft.alternatives?.push({id:m.id,start:0,end:m.sourceDuration,quality:0,motion:0});
      })) selection(after+1);
    }catch(e){feedback.textContent=e.message;}
    finally{loading=false;}
  }
  function monitor(autoplay) {
    const c=frame(), m=draft.media.find(x=>x.id===c.id);
    const media=$('rush'), head=$('head'), at=$('timecode'), play=$('playCut'), hint=$('monitorHint');
    const video=m.type==='video';
    const before=draft.clips.slice(0,selected).reduce((sum,item)=>sum+item.duration,0);
    let playing=false, raf, origin, fallback=false, auditionEnd;
    const viewport=media.parentNode;
    const turn=c.rotation||0, sideways=turn%180!==0;
    const sw=sideways?m.sourceHeight:m.sourceWidth, sh=sideways?m.sourceWidth:m.sourceHeight;
    const fit=c.fit==='contain', wide=sw/sh>draft.width/draft.height;
    const k=(fit?Math.min:Math.max)(draft.width/sw,draft.height/sh);
    let pan=fit ? .5 : (c.pan ?? .5);
    media.style.width=m.sourceWidth*k/draft.width*100+'%';
    media.style.height=m.sourceHeight*k/draft.height*100+'%';
    media.style.transform='translate(-50%,-50%) rotate('+turn+'deg)';
    const position=()=>{
      media.style.left=(.5+(1-sw*k/draft.width)*(pan-.5))*100+'%';
      media.style.top=(.5+(1-sh*k/draft.height)*(pan-.5))*100+'%';
    };
    position();
    if (!fit && !c.locked && Math.abs(sw/sh-draft.width/draft.height)>.001) {
      viewport.classList.add('pannable');
      hint.textContent='可拖动画面调整裁切 · 配乐与特效以合成为准';
      viewport.onpointerdown=e=>{
        const start=wide?e.clientX:e.clientY, initial=pan;
        const distance=wide?viewport.clientWidth*(1-sw*k/draft.width):viewport.clientHeight*(1-sh*k/draft.height);
        if(!distance) return;
        viewport.setPointerCapture(e.pointerId);
        viewport.onpointermove=ev=>{
          pan=Math.max(0,Math.min(1,initial+((wide?ev.clientX:ev.clientY)-start)/distance));
          position();
        };
        viewport.onpointerup=viewport.onpointercancel=()=>{
          viewport.onpointermove=viewport.onpointerup=viewport.onpointercancel=null;
          if(Math.abs(initial-pan)>.001) setClip(selected,'pan',pan);
        };
      };
    }
    const cues=Transcript.visible(c);
    const update=()=>{
      const frame=Math.floor((c.start+offset)*25+1e-5);
      const shown=cues.find(cue=>cue.a<=frame && cue.b>frame)?.text || '';
      if ($('cueView').textContent!==shown) $('cueView').textContent=shown;
      if(!video && !fit && c.push) media.style.transform='translate(-50%,-50%) rotate('+turn+'deg) scale('+(1+.08*offset/c.duration)+')';
      head.value=offset;
      at.textContent=(before+offset).toFixed(2)+' / '+total(draft)+' s';
      $('timeline').querySelector('[aria-pressed=true]').style.setProperty('--pos',(offset/c.duration*100)+'%');
    };
    const seek=()=>{if(video && !fallback) media.currentTime=c.start+Math.min(offset,c.duration-.04);};
    const stop=()=>{
      cancelAnimationFrame(raf);playing=false;auditionEnd=undefined;
      if(video) media.pause();
      play.textContent='播放';
    };
    stopPlaying=stop;
    const tick=()=>{
      if(!playing || !media.isConnected || !dlg.open) return stop();
      offset=video&&!fallback ? Math.max(0,media.currentTime-c.start) : (performance.now()-origin)/1000;
      if(auditionEnd!==undefined && (offset>=auditionEnd || (video && media.ended && !fallback))) {
        offset=auditionEnd;
        stop();seek();update();return;
      }
      if(offset>=c.duration-.005 || (video && media.ended && !fallback)) {
        stop();offset=c.duration;update();
        if(selected<draft.clips.length-1) {selected++;offset=0;edit(true);}
        return;
      }
      update();raf=requestAnimationFrame(tick);
    };
    function startPlayback() {
      if (offset>=c.duration-.01) {
        if(selected===draft.clips.length-1 && selected>0){selected=0;offset=0;edit(true);return;}
        offset=0;
      }
      if(auditionEnd===undefined && offset<.02) Magnet.demo(c,draft.clips[selected-1],draft.intensity);
      seek();playing=true;play.textContent='暂停';
      origin=performance.now()-offset*1000;
      if(video && !fallback) media.play().catch(()=>{
        if (playing && !fallback) {stop();hint.textContent='请点击播放，或合成后查看。';}
      });
      raf=requestAnimationFrame(tick);
    }
    head.addEventListener('audition',e=>{
      stop();
      offset=Math.max(0,e.detail.a/25-c.start);
      auditionEnd=Math.min(c.duration,e.detail.b/25-c.start);
      update();startPlayback();
    });
    play.onclick=()=>playing?stop():startPlayback();
    head.oninput=()=>{stop();offset=+head.value;seek();update();};
    media.onerror=()=>{
      fallback=true;
      if(video) media.poster=preview(c);
      hint.textContent='当前格式无法预览或素材已移除，显示抽帧。';
      origin=performance.now()-offset*1000;
    };
    const original=files.get(c.id);
    if(video){media.muted=!!draft.muted;media.poster=preview(c);}
    if(original) media.src=previewURL=URL.createObjectURL(original);
    else if (pageEngine) media.src=previewURL=pageEngine.referenceURL(c.id);
    else if (/^r/.test(c.id)) media.src=c.id+'.webm';
    else if (/^p/.test(c.id)) media.src=poster(c.id);
    else if (local()) media.src='./api/source?id='+c.id;
    else if(video) {fallback=true;hint.textContent='当前使用抽帧预览。';}
    else media.src=poster(c.id);
    seek();update();
    if(autoplay) startPlayback();
  }
  function bind(autoplay) {
    const c=frame();
    $('saveStatus').textContent=save();
    $('renameProject').onclick=()=>{
      const title=prompt('工程名称',draft.title)?.trim().slice(0,60);
      if(!title) return;
      draft.title=title;for(const v of Object.values(project.variants)) v.title=title;
      edit();
    };
    dlg.querySelectorAll('[data-version]').forEach(b=>b.onclick=()=>switchTo(b.dataset.version));
    let drag=-1;
    for(const b of $('timeline').children) {
      const i=Number(b.dataset.index);
      b.onclick=()=>{selection(i);Magnet.fly($('timeline').children[i]);};
      b.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',String(i));};
      b.ondragend=()=>{drag=-1;};
      b.ondragover=e=>e.preventDefault();
      b.ondrop=e=>{
        e.preventDefault();
        if(drag<0 || drag===i) return;
        if(alter(()=>draft.clips.splice(i,0,draft.clips.splice(drag,1)[0]))) selection(i);
      };
    }
    const track=$('timeline'), b=track.children[selected];
    track.scrollLeft=b.offsetLeft-(track.clientWidth-b.clientWidth)/2;
    if ($('canvasRatio')) $('canvasRatio').onchange=e=>alter(()=>{
      [draft.width,draft.height]=P.sizes[e.target.value];
    });
    if ($('stillPush')) $('stillPush').onclick=()=>setClip(selected,'push',!c.push);
    $('rotateSource').onclick=()=>alter(()=>{c.rotation=((c.rotation||0)+90)%360;c.pan=.5;});
    const trim=left=>{
      const pos=Math.round(offset*25)/25;
      const duration=left?Math.round((c.duration-pos)*25)/25:pos;
      if(duration<.12) return dlg.querySelector('.feedback').textContent='请移动播放头，至少保留 0.12 秒。';
      alter(()=>{
        if(left && draft.media.find(m=>m.id===c.id).type==='video') c.start=Math.round((c.start+pos)*25)/25;
        c.duration=duration;offset=0;
      },left?'已修剪片头':'已修剪片尾');
    };
    $('trimStart').onclick=()=>trim(true);
    $('trimEnd').onclick=()=>trim(false);
    $('frameFit').onchange=e=>setClip(selected,'fit',e.target.value);
    if ($('addPrefix')) $('addPrefix').onclick=()=>{
      const input=$('captions').querySelector('input');
      input.value=($('addPrefix').textContent+(['lesson','talk'].includes(draft.topic)?' '+(selected+1):'')+' · '+input.value).slice(0,40);
      input.focus();
    };
    $('captions').onsubmit=e=>{
      e.preventDefault();
      if(!c.locked) setClip(selected,'caption',e.target.querySelector('input').value.trim());
    };
    $('motionMix').disabled=draft.clips.every(item=>item.locked);
    $('motionMix').onclick=()=>{
      if (alter(()=>draft.clips.forEach((item,i)=>{
        if (item.locked) return;
        item.effect=['magnet','vortex','cut','fly'][i%4];
        item.post=['embers','neon','none','film'][i%4];
      }),'已应用磁力转场和光效，保留锁定镜头。')) {
        Magnet.demo(frame(),draft.clips[selected-1],draft.intensity);
      }
    };
    $('splitClip').onclick=split;
    $('undoStep').onclick=()=>history();
    $('redoStep').onclick=()=>history(false);
    $('cloneClip').onclick=()=>{
      if(alter(()=>draft.clips.splice(selected+1,0,{...c}))) selection(selected+1);
    };
    $('insertClip').onclick=()=>$('insertSource').click();
    $('insertSource').onchange=e=>insert(e.target.files[0]);
    monitor(autoplay);
  }
  function keyDown(e) {
    if (!dlg.open || !dlg.classList.contains('editor') || e.target.closest('input,textarea,select,[contenteditable]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='z') history(!e.shiftKey);
    else if(e.key===' ' && !e.target.closest('button')) $('playCut').click();
    else if(e.key==='ArrowRight') selection(selected+1);
    else if(e.key==='ArrowLeft') selection(selected-1);
    else return;
    e.preventDefault();
  }
  function command(raw) {
    if (!dlg.open || !dlg.classList.contains('editor')) return;
    if (/^(?:帮我|来个|增加|加上|使用|开启|让镜头|镜头|全部)*(?:飞来飞去|磁力混剪|元素相互吸引|元素吸引)(?:的)?(?:效果|动效|特效|转场)?[。！!]?$/.test(raw)) {
      if ($('motionMix').disabled) return '镜头均已锁定，请先解锁。';
      $('motionMix').click();return lastAction;
    }
    if (/^(重做|恢复上一步)$/.test(raw)) {if(!redo.length)return '没有可重做的操作。';history(false);return '已重做。';}
    if (/^(播放|暂停|继续播放|播放预览)$/.test(raw)) {
      if (($('playCut').textContent==='暂停') !== (raw==='暂停')) $('playCut').click();
      return raw==='暂停'?'已暂停。':'正在预览时间线。';
    }
    const caption=raw.match(/^(?:第(\d+)[镜段])?(?:加|设置|修改|添加)?字幕(?:为|改成|是|[：:])?\s*(.{1,40})$/);
    if (caption) {
      const i=caption[1]?+caption[1]-1:selected;
      if (!draft.clips[i] || draft.clips[i].locked) return '镜头不存在或已锁定。';
      selected=i;setClip(i,'caption',caption[2]);return '已更新第 '+(i+1)+' 镜字幕。';
    }
    const version=Object.keys(P.platforms).find(k=>new RegExp('^(切换到|切换|换成|创建|生成)'+P.platforms[k][0]+'(版本|版)?$','i').test(raw));
    if(version){switchTo(version);return '当前版本为'+P.platforms[version][0]+'。';}
  }
  return {setup,openWork,recordExport,useStyle,setupAfterClear:()=>choose('quick'),sync,summary,styleChanged,manual,ordered,build,instruction,start,save,clear,changed,
    history,selection,command,timeline,tools,bind,dispose,files,index:()=>selected};
})();
