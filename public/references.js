'use strict';

// Shared home flow for the server, the offline page and the embedded panel.
const sameCut = (() => {
  const store = (key, value) => {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem('flycut.' + key) || '[]');
      localStorage.setItem('flycut.' + key, JSON.stringify(value));
      return true;
    } catch { return value === undefined ? [] : false; }
  };
  const list = key => {
    const data = store(key);
    return Array.isArray(data) ? data : [];
  };
  const localFiles = new WeakMap();
  // Different upload IDs may still describe identical bytes. Check on device, before uploading.
  async function duplicate(file, isRef, signal) {
    const candidates = isRef ? assets : tab === 2 && !activeTemplate && ref ? [ref] : [];
    for (const candidate of candidates) {
      const other = localFiles.get(candidate);
      if (!other || other.size !== file.size) continue;
      let same = true;
      for (let pos=0; pos<file.size; pos += 1024*1024) {
        signal.throwIfAborted();
        const [a,b] = await Promise.all([file,other].map(f => f.slice(pos,pos+1024*1024).arrayBuffer()));
        const bytes = new Uint8Array(b);
        if (new Uint8Array(a).some((byte,i) => bytes[i] !== byte)) { same = false; break; }
      }
      if (same) return true;
    }
    return false;
  }
  const stars = new Set(list('stars').filter(Number.isInteger));
  const templates = list('timings').filter(t => typeof t?.name === 'string' && Array.isArray(t.clips) &&
    t.clips.length && t.clips.length <= 60 && t.clips.every(c => Number.isInteger(c?.frames) && c.frames >= 3));
  const categories = ['全部', '卡点', '旅行', '美食', '产品', '运动', '电影感', '日常', '收藏'];
  const url = i => pageEngine ? pageEngine.sampleURL('r' + i) : 'r' + i + '.webm';
  const perPage = 4;
  let filter = '全部', page = 0, activeTemplate = null, scanning = null;
  const measured = new Map();
  const template = () => tab === 2 ? activeTemplate : null;
  function ratio() {
    if ($('ratio').value !== 'auto') return $('ratio').value;
    if (!tab) return '16:9';
    if (tab === 1) return '3:2';
    if (activeTemplate && [...$('ratio').options].slice(1).some(o => o.value === activeTemplate.ratio)) return activeTemplate.ratio;
    if (!ref || activeTemplate) return '16:9';
    const distance = name => {
      const [w,h] = name.split(':').map(Number);
      return Math.abs(Math.log(w / h * ref.sourceHeight / ref.sourceWidth));
    };
    return [...$('ratio').options].slice(1).map(o => o.value).sort((a,b) => distance(a) - distance(b))[0];
  }
  function summary() {
    const style = activeStyle(), saved = template(), info = measured.get(ref?.id);
    const count = tab === 1 ? style.frames.length : tab === 2 ? saved?.clips.length || info?.count : 0;
    const duration = tab === 1 ? style.seconds : tab !== 2 ? 0 :
      saved ? saved.clips.reduce((s,c) => s+c.frames,0)/25 : info?.duration;
    const title = style?.name || saved?.name || ref?.name || '请先上传同款视频';
    const limit = +$('lengths').value;
    const size = ratio();

    $('makeMedia').hidden = !!(hosted || publicDemo || pageEngine || assets.length >= 24);
    $('sourceHint').textContent = title + (count ? ' · ' + count + ' 镜 · 建议准备 ' + Math.min(count,24) + ' 份素材' :
      tab === 0 ? ' · 根据素材自动编排' : '');
    $('autoHint').textContent = size + ' · ' + $('fx').selectedOptions[0].text;
    $('cutSummary').textContent = (duration ? Math.min(limit || 60, duration) + ' 秒 · ' : limit ? limit + ' 秒内 · ' : '') +
      (tab ? '同款节奏' : '智能编排');
    $('makeCut').querySelector('span').textContent = tab ? '一键 AI 剪同款' : '一键 AI 剪辑';
    $('lengths').options[0].text = tab ? '跟随参考' : '智能匹配';
    $('ratio').options[0].text = tab ? '跟随参考 · ' + ($('ratio').value === 'auto' ? size : '自动') : '默认横屏';
    $('makeCut').disabled = !!scanning;
    Desk.summary();
  }
  function choose(i) {
    if (dlg.open) closeBox();
    indices[1] = i;
    mode(1);
    revealSources();
  }
  function previewHit(i) {
    const item = hits[i];
    show(heading(item.name) + '<video playsinline controls loop autoplay src="' + url(i) + '"></video>' +
      '<div class="preview-foot"><div><b>' + item.rhythm + ' · ' + item.seconds + ' 秒</b>' +
      '<br><small>' + item.frames.length + ' 镜 · 建议准备 ' + item.frames.length + ' 份素材</small></div>' +
      '<button id="borrowStyle">用风格</button><button class="primary">跟切点剪同款</button></div>', 'hit-preview');
    $('borrowStyle').onclick = () => { closeBox();Desk.useStyle(item); };
    dlg.querySelector('.primary').onclick = () => choose(i);
    soundDesk.sample(dlg.querySelector('video'),item);
  }
  function gallery() {
    const el = $('styles');
    const eligible = hits.map((_,i) => i).filter(i => filter === '全部' ||
      (filter === '收藏' ? stars.has(i) : hits[i].category === filter));
    const pages = Math.max(1,Math.ceil(eligible.length / perPage));
    page = Math.min(page, pages - 1);
    const ids = eligible.slice(page * perPage, (page+1) * perPage);
    const selected = indices[1];
    el.innerHTML = '<div class="browse"><div class="categories" role="group" aria-label="样片分类">' +
      categories.map(name => '<button aria-pressed="' + (filter === name) + '" data-category="' + name + '">' +
        (name === '收藏' ? icon('heart',14) : '') + name + '</button>').join('') +
      '</div><div class="pager"><button aria-label="上一页" ' + (page ? '' : 'disabled') + '>‹</button>' +
      '<span>' + (page+1) + ' / ' + pages + '</span><button aria-label="下一页" ' +
      (page+1 < pages ? '' : 'disabled') + '>›</button></div></div>' +
      '<div class="reels">' + ids.map(i => {
        const item = hits[i], starred = stars.has(i), on = selected === i;
        return '<article class="reel' + (on ? ' picked' : '') + '" data-hit="' + i + '">' +
          '<button class="watch" aria-label="预览' + item.name + '"><img alt="" src="' + poster('r'+i) + '">' +
          '<span class="play-chip">' + icon('play',14) + '</span><span class="time-chip">' + item.seconds + 's</span></button>' +
          '<button class="star" aria-label="收藏' + item.name + '" aria-pressed="' + starred + '">' + icon('heart',17) + '</button>' +
          '<div class="reel-line"><b>' + item.name + '</b><button class="pick" aria-pressed="' + on +
          '" aria-label="' + item.name + '剪同款">' + (on ? icon('check',14) + '已选' : '剪同款') +
          '</button></div><small>' + item.frames.length + ' 镜 · 建议 ' + item.frames.length + ' 份素材</small></article>';
      }).join('') + '</div>' + (!ids.length ? '<p class="empty-favs">还没有收藏。点视频右上角的爱心，把喜欢的样片放到这里。</p>' : '');
    for (const btn of el.querySelectorAll('[data-category]')) btn.onclick = () => {
      filter = btn.dataset.category;
      page = 0;
      gallery();
    };
    el.querySelectorAll('.pager button').forEach((button,i) => button.onclick = () => { page += i ? 1 : -1; gallery(); });
    for (const card of el.querySelectorAll('[data-hit]')) {
      const i = +card.dataset.hit, watch = card.querySelector('.watch');
      watch.onclick = () => previewHit(i);
      watch.onpointerenter = e => {
        if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const player = document.createElement('video');
        player.muted = player.loop = player.playsInline = true;
        player.src = url(i);
        watch.append(player);
        player.play().catch(() => player.remove());
      };
      watch.onpointerleave = () => {
        const player = watch.querySelector('video');
        player?.pause();
        player?.remove();
      };
      card.querySelector('.pick').onclick = () => choose(i);
      card.querySelector('.star').onclick = e => {
        if (stars.has(i)) stars.delete(i); else stars.add(i);
        if (!store('stars',[...stars])) msg('浏览器禁止保存，收藏仅在本页保留。');
        e.currentTarget.setAttribute('aria-pressed', stars.has(i));
        if (filter === '收藏') gallery();
      };
    }
  }
  function drawTemplates(el) {
    if (!templates.length) return;
    const box = document.createElement('div');
    box.className = 'my-timings';
    box.innerHTML = '<small>我的模板 · 此浏览器</small>';
    templates.forEach((t,i) => {
      const row = document.createElement('div');
      row.innerHTML = '<button aria-pressed="' + (activeTemplate === t) + '">' + esc(t.name) + ' · ' +
        t.clips.length + ' 镜</button><button aria-label="删除模板 ' + esc(t.name) + '">×</button>';
      row.firstChild.onclick = () => { activeTemplate = t; mode(2); };
      row.lastChild.onclick = () => {
        if (!confirm('删除此浏览器里的模板「' + t.name + '」？')) return;
        if (activeTemplate === t) activeTemplate = null;
        templates.splice(i,1);
        if (!store('timings',templates)) msg('只从本页移除，浏览器未允许更新存储。');
        mode(2);
      };
      box.append(row);
    });
    el.append(box);
  }
  function save(sheet, feedback) {
    const clips = sheet.clips.map(c => ({ frames: Math.round(c.duration * 25), effect: c.effect }));
    if (clips.reduce((sum,c) => sum+c.frames,0) > 1500) return feedback.textContent = '模板总时长不能超过 60 秒';
    const name = prompt('模板名称（仅在此浏览器保存切点、转场和比例）', sheet.title || '我的同款')?.trim().slice(0,36);
    if (!name) return;
    const size = [...$('ratio').options].slice(1).find(o => {
      const [w,h] = o.value.split(':').map(Number);
      return w*sheet.height === h*sheet.width;
    })?.value || ratio();
    const next = { name, clips, ratio: size };
    const existing = templates.findIndex(t => t.name === name);
    if (existing >= 0) {
      if (!confirm('已有同名模板，覆盖原模板？')) return;
      if (activeTemplate === templates[existing]) activeTemplate = next;
      templates.splice(existing,1);
    }
    templates.unshift(next);
    const ok = store('timings', templates);
    if (tab === 2) mode(2);
    feedback.textContent = ok ? '已保存，去「上传同款」可复用模板。' : '浏览器禁止保存，模板仅在本页可用。';
  }
  function uploaded(el) {
    const saved = activeTemplate, info = measured.get(ref?.id);
    const useFile = '<button class="primary" id="replaceRef">' + icon('upload') + (saved || ref ? '更换视频' : '上传同款') + '</button>';
    if (saved) {
      el.innerHTML = '<div class="same-drop"><b>' + esc(saved.name) + ' · ' + saved.clips.length +
        ' 镜</b><p>使用保存的节奏和转场，无需重新导入原视频。</p><div>' + useFile +
        '<button id="clearRef">退出模板</button></div></div>';
    } else if (ref) {
      el.innerHTML = '<div class="ref-info"><video id="refview" controls playsinline src="' + refUrl +
        '"></video><div><b>' + esc(ref.name) + '</b><p>' + ref.sourceDuration.toFixed(2) + ' 秒 · ' +
        ref.sourceWidth + ' × ' + ref.sourceHeight + '</p><div id="refReport"></div><div class="buttons">' +
        useFile + '<button id="clearRef">移除</button></div></div></div>';
      const report = $('refReport');
      if (info) {
        report.innerHTML = '<p>' + info.count + ' 镜 · ' + info.rhythm + ' · ' + info.transitions +
          '</p><p>' + info.picture + ' · 最长连续镜头 ' + info.longest.toFixed(2) + ' 秒</p>' +
          (ref.sourceDuration > 60 || info.detected > info.count ? '<p>仅取前 60 秒内最多 36 镜，本次使用 ' +
            info.duration.toFixed(2) + ' 秒。</p>' : '') +
          '<button id="saveRef">保存为我的模板</button>';
        $('saveRef').onclick = () => save({ title: ref.name.replace(/\.[^.]+$/,''), width: ref.sourceWidth,
          height: ref.sourceHeight, clips: info.shots.map(s => ({ duration: s.end - s.start,
            effect: s.kind === 'flash' ? 'whip' : s.kind === 'transition' ? 'fade' : 'cut' })) }, report);
      } else if (scanning) report.textContent = '正在分析镜头、节奏与画面…';
      else {
        report.textContent = '未完成分析。';
        const retry = document.createElement('button');
        retry.textContent = '重新分析';
        retry.onclick = () => analyze(ref);
        report.append(retry);
      }
    } else {
      el.innerHTML = '<div class="same-drop">' + useFile + '<p>把喜欢的视频拖到这里</p>' +
        '<small>分析前 60 秒、最多 36 镜。参考画面和声音不会加入成片。</small></div>';
    }
    $('replaceRef').onclick = () => $('reference').click();
    if ($('clearRef')) $('clearRef').onclick = () => {
      if (saved) activeTemplate = null;
      else { URL.revokeObjectURL(refUrl); ref = null; refUrl = ''; }
      mode(2);
    };
    drop('styles',true);
    drawTemplates(el);
    el.insertAdjacentHTML('beforeend','<div class="saved" id="savedRefs"></div>');
    showRefs();
  }
  async function analyze(video) {
    activeTemplate = null;
    const ticket = {};
    scanning = ticket;
    mode(2);
    try {
      if (!measured.has(video.id)) {
        const { id } = await api('plan',{ref: video.id, analyzeOnly: true});
        while (true) {
          const result = await api('job?id=' + id);
          if (result.error) throw Error(result.error);
          if (result.done) { measured.set(video.id,result.result); break; }
          await wait(200);
        }
      }
    } catch (e) {
      if (ref === video) msg('分析同款失败 · ' + e.message);
    } finally {
      if (scanning === ticket) {
        scanning = null;
        if (tab === 2) mode(2); else summary();
      }
    }
  }
  function render(n) {
    const el = $('styles');
    el.querySelectorAll('video').forEach(v => v.pause());
    el.ondragover = el.ondrop = el.ondragleave = null;
    el.classList.remove('over');
    const previous = tab;
    Desk.sync(n);
    tab = n;
    $('styleCount').textContent = n === 2 ? '同款分析 · 我的模板' : n ? hits.length + ' 条内置精选' : scenes.length + ' 个场景';
    $('matchFx').disabled = $('matchFx').hidden = !n;
    if (!n && $('fx').value === 'match') $('fx').value = 'fly';
    if (n && !previous) $('fx').value = 'match';
    $('fx').onchange();
    document.querySelectorAll('.tabs button').forEach(b => {
      b.classList.toggle('on', +b.dataset.mode === n);
      b.setAttribute('aria-pressed', +b.dataset.mode === n);
    });
    if (n === 2) uploaded(el);
    else if (n === 1) {
      if (previous !== 1 || !el.querySelector('[data-hit="' + indices[1] + '"]')) {
        filter = '全部'; page = Math.floor(indices[1] / perPage);
      }
      gallery();
    } else {
      el.innerHTML = '<div class="grid style-grid scenes">' + scenes.map((item,i) =>
        '<button class="card' + (indices[0] === i ? ' on' : '') + '" aria-pressed="' + (indices[0] === i) +
        '" data-scene="' + i + '"><img alt="" src="' + poster('p' + item.cover) +
        '"><strong>' + item.name + '</strong><span class="card-meta">' + item.rhythm + '</span></button>'
      ).join('') + '</div>';
      el.querySelectorAll('[data-scene]').forEach(button => button.onclick = () => {
        indices[0] = +button.dataset.scene; Desk.styleChanged(); mode(0); revealSources();
      });
    }
    refreshPost();
    summary();
    soundDesk.refresh();
  }
  return { render, ratio, summary, template, analyze, save, duplicate, localFiles, busy: () => !!scanning,
    reset() { activeTemplate = null; measured.clear(); } };
})();

function lockedConflict(previous, next) {
  let start = 0, after = 0;
  for (const [index,c] of previous.entries()) {
    const n = next[index];
    if (c.locked && (!n || start !== after ||
      JSON.stringify(c.cues)!==JSON.stringify(n.cues) || JSON.stringify(c.pauses)!==JSON.stringify(n.pauses) ||
      ['id','start','duration','effect','post','fit','pan','rotation','push','caption'].some(key => n[key] !== c[key]))) return index+1;
    start += Math.round(c.duration * 25);
    after += Math.round((n?.duration || 0) * 25);
  }
  return 0;
}

function swapSource(plan, index) {
  const shot = plan.clips[index];
  if (!shot || shot.locked) return false;
  const intervals = plan.alternatives || plan.media.map(m => ({id:m.id, start:0, end:m.sourceDuration, motion:0, quality:0}));
  const current = intervals.find(a => a.id === shot.id && a.start <= shot.start && a.end > shot.start);
  const options = [];
  for (const item of intervals) {
    const { id, end } = item;
    const media = plan.media.find(m => m.id === id);
    if (!media) continue;
    const used = plan.clips.filter(c => c.id === id).sort((a,b) => a.start - b.start);
    if (media.type === 'image' && used.length) continue;
    let start = item.start;
    for (const c of used) {
      if (start + shot.duration <= c.start + .0001) break;
      start = Math.max(start, Math.round((c.start+c.duration)*25)/25);
    }
    if (start + shot.duration > Math.min(end,media.sourceDuration) + .0001) continue;
    const score = item.quality - Math.abs(item.motion - (current?.motion || 0)) -
      (used.length ? 200 : 0) - (id === shot.id ? 200 : 0);
    options.push({ id, start, score });
  }
  if (!options.length) return false;
  const {id,start} = options.sort((a,b) => b.score-a.score)[0];
  if (shot.id!==id) { delete shot.cues; delete shot.pauses; }
  Object.assign(shot, { id, start, reason: '等长换镜' });
  return true;
}

function compareRhythm(plan) {
  if (!plan.referenceShots?.length) return '';
  const target = plan.referenceShots.map(s => Math.round((s.end - s.start)*25));
  const actual = plan.clips.map(c => Math.round(c.duration*25));
  const sum = a => a.reduce((n,t) => n+t,0);
  const max = Math.max(sum(target),sum(actual));
  const track = (name,frames) => '<div><small>' + name + '</small><span>' +
    frames.map((n,i) => '<i class="' + (target[i] !== actual[i] ? 'off' : '') +
      '" style="width:' + (n/max*100) + '%" title="第 ' + (i+1) + ' 镜 · ' + n/25 + ' 秒"></i>').join('') +
    '</span><small>' + (sum(frames)/25).toFixed(2) + 's</small></div>';
  return '<div class="sync-tracks">' + track('参考',target) + track('初剪',actual) + '</div>';
}

function editLockedFields() {
  draft.clips.forEach((clip,i) => {
    if (!clip.locked) return;
    const row = $('shot'+i);
    if (!row) return;
    row.classList.add('fixed-shot');
    row.querySelectorAll('input,select,button:not([data-lock])').forEach(b => b.disabled = true);
  });
}
function setupRefine() {
  const feedback = dlg.querySelector('.feedback');
  $('saveTiming').onclick = () => sameCut.save(draft,feedback);
  dlg.querySelectorAll('[data-lock]').forEach(btn => btn.onclick = () => {
    const i = +btn.dataset.lock;
    alter(() => { draft.clips[i].locked = !draft.clips[i].locked; });
  });
  const replace = indices => {
    const next = structuredClone(draft);
    let changed = 0;
    for (const index of indices) if (swapSource(next,index)) changed++;
    if (changed) alter(() => { draft = next; }, '已替换 ' + changed + ' 镜，保留切点与锁定画面。');
    else feedback.textContent = '没有可替换的等长画面，请补充素材或解锁镜头。';
  };
  dlg.querySelectorAll('[data-swap]').forEach(btn => btn.onclick = () => replace([+btn.dataset.swap]));
  $('rematch').onclick = () => replace(draft.clips.map((_,i) => i));
  $('beatSnap').onclick = () => alignToMusic($('beatSnap'),feedback);
  $('beatSnap').title = '把切点移动到附近的配乐重音，最多移动 0.16 秒，保持总时长';
  editLockedFields();
}

// Snap to strong local onsets in the selected score. Only move a shared boundary,
// never the end of the film. Do not extend a video beyond its source interval.
async function alignToMusic(button, feedback) {
  if (!draft.musicEnabled) {
    $('editAudio').open = true;
    feedback.textContent = '请先打开背景音乐。卡点会微调相邻镜头时长，可撤销。';
    return;
  }
  const original = draft, version = JSON.stringify(draft);
  button.disabled = true;
  feedback.textContent = '正在分析配乐重音…';
  try {
    const key = 'bgm-' + original.musicTrack;
    const src = original.musicId ? soundDesk.audioURL(original.musicId) : pageEngine ? pageEngine.sampleURL(key) : key + '.mp3';
    const response = await fetch(src);
    if (!response.ok) throw Error();
    const ctx = new OfflineAudioContext(1, 1, 16000);
    const data = (await ctx.decodeAudioData(await response.arrayBuffer())).getChannelData(0);
    const next = structuredClone(original);
    if (draft !== original || !button.isConnected || version !== JSON.stringify(draft)) return;
    const peaks = [];
    let level = 0;
    for (let i = 0; i < Math.min(data.length,16000*60); i+=320) {
      let sum = 0;
      for (let j=i;j<i+320 && j<data.length;j++) sum += data[j]*data[j];
      const power = Math.sqrt(sum/320);
      peaks.push(power-level);
      level = level*.6 + power*.4;
    }
    let moved = 0, cursor = 0;
    for (let i=0; i<next.clips.length-1; i++) {
      const a = next.clips[i], b = next.clips[i+1];
      cursor += Math.round(a.duration*25);
      if (a.locked || b.locked) continue;
      let best = .01, shift = 0;
      for (let k=-8; k<=8; k++) {
        const score = peaks[cursor*2+k] - Math.abs(k)*.002;
        if (score > best) { best = score; shift = Math.round(k/2); }
      }
      if (!shift) continue;
      const fits = (clip, frames) => {
        const duration = frames / 25;
        const m = next.media.find(x => x.id === clip.id);
        if (frames < 3 || clip.start + duration > m.sourceDuration + .0001) return false;
        if (m.type === 'image' || duration <= clip.duration) return true;
        const window = next.alternatives?.find(w => w.id === clip.id && w.start <= clip.start && w.end > clip.start);
        return (!window || clip.start + duration <= window.end + .0001) &&
          !next.clips.some(x => x !== clip && x.id === clip.id && x.start >= clip.start && x.start < clip.start + duration - .0001);
      };
      const left = Math.round(a.duration*25)+shift, right = Math.round(b.duration*25)-shift;
      if (!fits(a,left) || !fits(b,right)) continue;
      a.duration = left/25; b.duration = right/25;
      cursor += shift;
      moved++;
    }
    if (moved) alter(() => { draft = next; }, '已将 ' + moved + ' 个切点对齐到配乐重音，总时长不变。可撤销。');
    else feedback.textContent = '附近没有更合适的重音，已保留原有切点。';
  } catch { feedback.textContent = '无法读取所选配乐，镜头未变动。'; }
  finally { button.disabled = false; }
}
