'use strict';

// No provider secret or signed download link crosses the localhost API.
function openGenerator(requested = 'muse', description = '') {
  if (pageEngine || hosted || publicDemo || jobID || loading || dlg.open) return;
  show(heading('AI 生成素材') +
    '<div class="video-columns">' +
      '<form class="video-compose">' +
        '<div class="generate-tabs"><button type="button" id="makeMovie">生成视频</button><button type="button" id="makeImage">生成图片</button><button type="button" id="makeAudio">生成音频</button></div>' +
        '<div class="video-types" role="group" aria-label="生成模型"></div>' +
        '<label>画面描述<textarea id="videoPrompt" maxlength="2000" required rows="4" placeholder="例如，清晨湖面泛起金色涟漪，一只白鹭掠过水面，镜头缓慢跟随…"></textarea></label>' +
        '<div class="video-size"><label>画面比例<select id="videoRatio"></select></label>' +
          '<label>分辨率<select id="videoQuality"></select></label>' +
          '<label>时长<select id="videoLength"></select></label></div>' +
        '<div class="video-size" id="mjFields" hidden>' +
          [['mjVersion','模型版本',['渠道默认','9','8.2','8.1','7']],['mjQuality','质量',['1','0.25','0.5','2']],
           ['mjStylize','风格化',['100','0','50','250','500','750','1000']],['mjChaos','变化度',['0','25','50','75','100']],
           ['mjStyle','风格',['默认','raw']]].map(([id,label,values])=>'<label>'+label+'<select id="'+id+'">'+
             values.map(v=>'<option value="'+(v.includes('默认')?'':v)+'">'+v+'</option>').join('')+'</select></label>').join('')+
        '</div>' +
        '<div class="video-size" id="imgFields" hidden>' +
          '<label>版本<select id="imageVersion"><option value="flare">标准版</option><option value="sunburst">增强版</option></select></label>' +
          '<label>画质<select id="renderQuality"><option value="auto">自动</option><option value="low">低</option><option value="medium">中</option><option value="high">高</option><option value="xhigh">超高</option><option value="max">极致</option></select></label>' +
          '<label>背景<select id="imageBg"><option value="auto">自动</option><option value="opaque">不透明</option><option value="transparent">透明</option></select></label>' +
          '<label class="modern">复杂度<select id="complexity"><option value="medium">中</option><option value="low">低</option><option value="high">高</option></select></label>' +
          '<label class="modern">格式<select id="outputFormat"><option value="png">PNG</option><option value="jpeg">JPEG</option><option value="webp">WebP</option><option value="svg">SVG</option><option value="gif">GIF</option></select></label>' +
          '<label class="gif-only">帧数<select id="gifCount"><option value="9">9</option><option value="4">4</option><option value="6">6</option><option value="12">12</option><option value="16">16</option></select></label>' +
          '<label class="gif-only">帧时长<select id="gifDelay"><option value="200">200ms</option><option value="100">100ms</option><option value="300">300ms</option><option value="500">500ms</option><option value="1000">1000ms</option></select></label>' +
          '<label>指定像素<input id="imageSize" maxlength="11" placeholder="1536x864"></label>' +
          '<label hidden>自定义比例<input id="customRatio" maxlength="11" placeholder="7:3"></label></div>' +
        '<div id="videoModes" class="video-modes" role="group" aria-label="生成模式"></div>' +
        '<div class="video-source"><b id="frameLabel"></b><div id="framesPicked"></div>' +
          '<div class="frame-actions"><button type="button" id="pickFrame">＋ 图片</button>' +
          '<select id="libraryFrame" aria-label="选择素材库图片"><option value="">从素材库选择</option></select>' +
          '<button type="button" id="linkFrame">图片直链</button></div>' +
          '<small id="frameSpec"></small><input hidden id="videoImage" multiple type="file" accept="image/png,image/jpeg,image/webp"></div>' +
        '<div id="otherRefs" hidden><label>参考视频 · 最多 3 条，输入时长另计费' +
          '<textarea id="videoLinks" rows="2" placeholder="仅支持公网视频直链，每行一条"></textarea></label>' +
          '<label>参考音频 · 最多 3 段<input type="file" id="audioFiles" accept="audio/*" multiple></label>' +
          '<textarea aria-label="参考音频直链" id="audioLinks" rows="1" placeholder="或粘贴公网音频直链，每行一条"></textarea></div>' +
        '<div class="video-route"><span id="videoHost">读取本机配置…</span><button id="videoSwitch" type="button" hidden></button></div>' +
        '<small id="generationPoints"></small>' +
        '<small id="chargeNote">提交后平台会收到描述与所选图片并按秒计费。关闭窗口不会取消任务。</small>' +
        '<button class="primary" id="createVideo" type="submit" disabled>' + icon('spark') + '确认生成视频</button>' +
        '<div id="videoNote" role="status"></div></form>' +
      '<aside class="video-jobs"><div class="video-heading">生成记录<button type="button" id="refreshVideos">' +
        '刷新</button></div><div id="videoTasks"></div></aside></div>', 'video-dialog');
  const view = dlg.querySelector('.video-columns'), form = view.querySelector('form');
  const byId = (id) => view.querySelector('#' + id);
  const prompt = byId('videoPrompt'), librarySelect = byId('libraryFrame');
  const submit = byId('createVideo'), picker = byId('videoImage'), route = byId('videoSwitch');
  const list = byId('videoTasks'), note = byId('videoNote'), types = view.querySelector('.video-types');
  const ratio = byId('videoRatio'), quality = byId('videoQuality'), duration = byId('videoLength');
  let model, profile, timer, previous, sending = false, switching = false, refreshVersion = 0;
  const importing = new Set();
  const alive = () => dlg.open && view.isConnected;
  prompt.value = description.slice(0, 2000);
  const inform = (message = '', problem = false) => {
    note.textContent = message;
    note.classList.toggle('problem', problem);
  };
  function points(draft) {
    if (!localUsage || !model) return;
    const { weights, daily, monthly, today, total } = localUsage;
    const remaining = Math.max(0, Math.min(daily - today, monthly - total));
    const needed = draft ? weights.video['kling-v4.5-preview']['1080p'] * draft.duration :
      model.image ? weights.images[model.id] : weights.video[model.id][quality.value] * +duration.value +
      Math.max(0, frames.length - 5) * weights.extraImage + links('videoLinks').length * (weights.referencePoints || 0);
    return { needed, remaining, label: '本次 ' + needed + ' 点 · 可用 ' + remaining + ' 点' };
  }
  function showPoints() {
    const quote = points();
    const display = byId('generationPoints');
    const low = quote && quote.needed > quote.remaining;
    display.textContent = quote ? '本机测试点 · ' + quote.label + (low ? ' · 额度不足' : '') : '等待核对本机额度';
    display.classList.toggle('warning', !!low);
    submit.disabled = !quote || low || !profile || sending || switching;
  }
  form.addEventListener('change', showPoints);
  byId('videoLinks').addEventListener('input', showPoints);
  function update() {
    const locked = sending || switching;
    showPoints();
    route.disabled = locked;
    form.querySelectorAll('select,input,textarea,button:not(#createVideo,#videoSwitch)').forEach((el) => {
      el.disabled = locked;
    });
  }
  let mode;
  const frames = [], modes = byId('videoModes');
  const links = (field) => byId(field).value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
  function drawFrames() {
    showPoints();
    const selection = byId('framesPicked');
    selection.replaceChildren();
    frames.forEach((ref, i) => {
      const label = mode.id === 'shouweizhen' ? ['首帧','尾帧'][i] : '图 ' + (i + 1);
      const cell = document.createElement('span');
      if (ref.thumb) {
        const image = new Image();
        image.src = ref.thumb;
        image.alt = label;
        cell.append(image);
      } else cell.title = ref.url;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = label + ' ×';
      remove.setAttribute('aria-label', '移除' + label);
      remove.onclick = () => {
        if (ref.file) URL.revokeObjectURL(ref.thumb);
        frames.splice(i,1);
        drawFrames();
      };
      cell.append(remove);
      selection.append(cell);
    });
    byId('frameLabel').textContent = (mode.min ? '必选' : '可选') +
      (mode.id === 'cankaosheng' ? '参考图' : mode.max === 2 ? '首帧 / 尾帧' : mode.min ? '首帧' : '参考图') +
      ' · ' + frames.length + ' / ' + mode.max;
  }
  function clearFiles() {
    for (const item of frames) if (item.file) URL.revokeObjectURL(item.thumb);
    frames.length = 0;
    for (const id of ['videoImage','audioFiles','videoLinks','audioLinks']) byId(id).value = '';
  }
  function chooseMode(item) {
    if (mode === item) return;
    clearFiles();
    mode = item;
    for (const button of modes.children) button.setAttribute('aria-pressed', String(button.dataset.mode === item.id));
    const multi = mode.id === 'cankaosheng';
    const follow = mode.id === 'shouweizhen' && model.id === 'kling-v4.5-preview';
    byId('otherRefs').hidden = !multi;
    const refPoints = localUsage?.weights.referencePoints;
    byId('videoLinks').parentElement.hidden = !refPoints;
    ratio.parentElement.hidden = follow;
    view.querySelector('.video-source').hidden = !mode.max;
    picker.accept = 'image/png,image/jpeg' + (follow ? '' : ',image/webp');
    picker.multiple = mode.max > 1;
    byId('frameSpec').textContent = follow ? '按顺序添加 JPG / PNG，短边 ≥ 300 px，比例 0.4–2.5，画幅跟随图片。' :
      '支持 JPG / PNG / WebP' + (mode.max === 2 ? '，第 1 张为首帧，第 2 张为尾帧。' : '。');
    byId('chargeNote').textContent = (mode.max ? '上传文件单个 ≤ 10 MB，合计 ≤ 30 MB。' : '') + '平台按秒计费' +
      (multi ? refPoints ? '。每条参考视频另占 ' + refPoints + ' 点，按输入时长额外计费' : '。无法核实参考视频时长，默认仅允许图片和音频参考' : '') + '。关闭窗口不会取消任务。';
    drawFrames();
    if (model.id === 'mj_imagine') imageOptions();
    inform();
  }
  const output = byId('outputFormat'), size = byId('imageSize'), background = byId('imageBg');
  function imageOptions() {
    if (model.id === 'mj_imagine') {
      quality.parentElement.hidden = true;
      ratio.parentElement.hidden = false;
      byId('mjVersion').parentElement.hidden = mode.id === 'NIJI_JOURNEY';
      byId('chargeNote').textContent = '最多 4 张参考图，单张 ≤ 10 MB，合计 ≤ 30 MB。按次计费，测试点仅为本地预估。';
      return;
    }
    const modern = model.id === 'gpt-image-2.6';
    const gif = modern && output.value === 'gif';
    for (const element of view.querySelectorAll('.modern')) element.hidden = !modern;
    for (const element of view.querySelectorAll('.gif-only')) element.hidden = !gif;
    size.parentElement.hidden = gif;
    ratio.parentElement.hidden = quality.parentElement.hidden = gif || !!size.value;
    byId('customRatio').parentElement.hidden = ratio.parentElement.hidden || ratio.value !== 'custom';
    const alpha = !modern || ['png','webp'].includes(output.value);
    background.querySelector('[value=transparent]').disabled = !alpha;
    if (!alpha && background.value === 'transparent') background.value = 'auto';
    byId('chargeNote').textContent = '单文件 ≤ 10 MB，合计 ≤ 30 MB。生成按次计费。' +
      (modern && ['gif','svg'].includes(output.value) ? '此格式可下载原件，不能直接剪辑。' : '完成后可导入素材库。');
  }
  let savedRatio, savedRes;
  function syncSize(changed) {
    if (!model?.image) return;
    if (changed.value === 'auto') ratio.value = quality.value = 'auto';
    else {
      if (ratio.value === 'auto') ratio.value = savedRatio;
      if (quality.value === 'auto') quality.value = savedRes;
      savedRatio = ratio.value;
      savedRes = quality.value;
    }
    imageOptions();
  }
  ratio.onchange = () => syncSize(ratio);
  quality.onchange = () => syncSize(quality);
  output.onchange = size.oninput = imageOptions;
  function choose(item) {
    if (model === item) return;
    model = item;
    byId('mjFields').hidden = item.id !== 'mj_imagine';
    byId('imgFields').hidden = !item.image || item.id === 'mj_imagine';
    duration.parentElement.hidden = !!item.image;
    quality.parentElement.hidden = false;
    byId('makeMovie').setAttribute('aria-pressed', String(!item.image));
    byId('makeImage').setAttribute('aria-pressed', String(!!item.image));
    submit.innerHTML = icon('spark') + (item.image ? '确认生成图片' : '确认生成视频');
    for (const button of types.children) button.hidden = button.dataset.type !== (item.image ? 'image' : 'video');
    for (const button of types.children) button.setAttribute('aria-pressed', String(button.dataset.model === item.id));
    const selected = item.id === 'minimax-h3' ? 'adaptive' : $('ratio').value;
    ratio.replaceChildren(...item.ratios.map((r) => new Option(['adaptive','auto'].includes(r) ? '自适应' : r,r)));
    if (item.id === 'gpt-image-2.5') ratio.add(new Option('自定义比例','custom'));
    if (item.ratios.includes(selected)) ratio.value = selected;
    quality.replaceChildren(...item.resolutions.map((v) => new Option(v === 'auto' ? '自适应' : v === '480p' && item.id.startsWith('kling') ? '480p 样片' : v,v)));
    duration.replaceChildren(...Array.from({ length: item.max - item.min + 1 },
      (_, i) => new Option((item.min + i) + ' 秒', String(item.min + i))));
    duration.value = item.id.startsWith('grok') ? '6' : '5';
    modes.replaceChildren();
    modes.hidden = item.modes.length < 2;
    for (const option of item.modes) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = option.name;
      button.dataset.mode = option.id || '';
      button.onclick = () => chooseMode(option);
      modes.append(button);
    }
    chooseMode(item.modes[0]);
    if (item.image) {
      size.value = '';
      savedRatio = ratio.value;
      savedRes = quality.value;
      background.value = item.id.endsWith('2.5') ? 'opaque' : 'auto';
      imageOptions();
    }
  }
  function addFrames(items) {
    if (frames.length + items.length > mode.max) return inform('这个模式最多可选 ' + mode.max + ' 张图片。', true);
    if (items.some(({ file }) => file && (!picker.accept.split(',').includes(file.type) ||
      !file.size || file.size > 10*1024**2))) return inform('请核对图片格式，单张最大 10 MB。', true);
    for (const ref of items) {
      if (ref.file) ref.thumb = URL.createObjectURL(ref.file);
      frames.push(ref);
    }
    drawFrames();
    inform();
  }
  for (const m of assets.filter((m) => m.type === 'image')) librarySelect.add(new Option(m.name, m.id));
  librarySelect.hidden = librarySelect.options.length === 1;
  librarySelect.onchange = () => {
    if (librarySelect.value) addFrames([{ id: librarySelect.value, thumb: poster(librarySelect.value) }]);
    librarySelect.value = '';
  };
  byId('pickFrame').onclick = () => picker.click();
  byId('linkFrame').onclick = () => {
    const url = window.prompt('粘贴可公开访问的图片直链')?.trim();
    if (url) addFrames([{ url }]);
  };
  picker.onchange = () => {
    addFrames([...picker.files].map((file) => ({ file })));
    picker.value = '';
  };
  function mountProfiles(data) {
    profile = data.profile;
    if (!model) {
      for (const item of data.models) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.model = item.id;
        button.dataset.type = item.image ? 'image' : 'video';
        button.innerHTML = '<strong>' + esc(item.name) + '</strong><small>' +
          (item.id.startsWith('kling') ? '样片 / 正片' : item.id === 'minimax-h3' ? '多模态参考' : item.modes[0].name) + (item.image ? '' : ' · ' + item.min + '–' + item.max + ' 秒') + '</small>';
        button.onclick = () => choose(item);
        types.append(button);
      }
      byId('makeMovie').onclick = () => { if (model.image) choose(data.models.find((m) => !m.image)); };
      byId('makeImage').onclick = () => { if (!model.image) choose(data.models.find((m) => m.image)); };
      choose(data.models.find((m) => m.id.startsWith(requested)) || data.models[0]);
    }
    const primary = profile?.origin === 'https://api.vv666.ai';
    byId('videoHost').textContent = profile ? (primary ? '主地址' : '备用地址') + ' · ' + new URL(profile.origin).host
      : '需要本机 VV 模型密钥';
    route.hidden = false;
    route.textContent = !profile ? '配置密钥' : primary ? '检测并切换备用' : '检测并切回主站';
    update();
  }
  route.onclick = async () => {
    if (!profile) {
      clearFiles();
      clearTimeout(timer);
      modelDialog();
      const provider = $('providerPicker');
      provider.selectedIndex = providerIndex('https://api.vv666.ai/v1beta', 'gemini');
      provider.onchange();
      return;
    }
    const next = profile.origin.includes('vv666') ? 'api.lk666.ai' : 'api.vv666.ai';
    if (!confirm('使用已保存的密钥检测 ' + next + ' 的模型列表？通过后会同时切换共用该密钥的剪辑和生成接口。')) return;
    switching = true;
    update();
    inform('正在检测目标地址…');
    try {
      await api('generation/switch', { id: profile.id, revision: profile.revision });
      await refreshProfiles(modelSelect.value);
      await refresh();
      inform('已切换服务地址。');
    } catch (e) { inform(e.message + '，已保留原地址。', true); }
    finally { switching = false; update(); }
  };
  const asData = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(Error('文件读取失败'));
    r.onload = () => resolve(r.result);
    r.readAsDataURL(file);
  });
  async function sendGeneration(draft) {
    if (!profile || sending || switching) return;
    const videos = links('videoLinks'), audio = links('audioLinks'), sounds = [...byId('audioFiles').files];
    if (!draft) {
      if (!prompt.value.trim()) return inform('请先填写画面描述。', true);
      if (frames.length < (mode.min || 0)) return inform('此模式需要一张首帧图片。', true);
      const files = [...frames.map((r) => r.file).filter(Boolean), ...sounds];
      if (videos.length > 3 || audio.length + sounds.length > 3) return inform('参考视频和音频各最多 3 条。', true);
      if (files.some((f) => f.size > 10*1024**2) || files.reduce((n,f) => n+f.size,0) > 30*1024**2)
        return inform('上传文件单个最多 10 MB，合计最多 30 MB。', true);
    }
    const image = model.image && !draft;
    const cost = draft ? '将可灵样片 ' + draft.taskId + ' 转成 1080p 正片，按 ' + draft.duration + ' 秒单独收费。' :
      model.name + ' · ' + (image ? '按次计费' : quality.value + ' · ' + duration.value + ' 秒，按秒计费') + '。' +
      (videos.length ? '参考视频按输入时长额外收费。' : '') +
      '将发送描述与所选参考素材（图片 ' + frames.length + '、视频 ' + videos.length + '、音频 ' + (sounds.length+audio.length) + '）。';
    const quote = points(draft);
    if (!quote || quote.needed > quote.remaining) return inform(quote?.label || '请先刷新额度', true);
    if (!confirm(cost + '\n本机测试点 · ' + quote.label + '，实际费用以平台为准。\n确认向 ' + new URL(profile.origin).host + ' 提交此付费任务？')) return;
    sending = true;
    update();
    inform('正在提交，请勿重复操作…');
    try {
      const body = { id: crypto.randomUUID(), confirmed: true, profileId: profile.id, revision: profile.revision };
      if (draft) body.draft = draft.id;
      else {
        Object.assign(body, {
          model: model.id, prompt: prompt.value.trim(), mode: mode.id,
          ratio: ratio.value === 'custom' ? byId('customRatio').value.trim() : ratio.value, resolution: quality.value,
          duration: +duration.value, videos, audio, images: [],
        });
        if (model.id === 'mj_imagine') Object.assign(body, {
          version: byId('mjVersion').value, quality: byId('mjQuality').value,
          stylize: byId('mjStylize').value, chaos: byId('mjChaos').value, style: byId('mjStyle').value,
        });
        else if (image) Object.assign(body, {
          version: byId('imageVersion').value, quality: byId('renderQuality').value, background: background.value,
          size: size.value.trim(), complexity: byId('complexity').value, format: output.value,
          frames: byId('gifCount').value, frameMs: byId('gifDelay').value,
        });
        for (const ref of frames) body.images.push(ref.file ? await asData(ref.file) : ref.url || { id: ref.id });
        for (const sound of sounds) body.audio.push(await asData(sound));
      }
      if (!alive()) return;
      const item = await api('generation/create', body);
      inform(item.message || '任务已提交，可以关闭窗口继续剪辑。', !!item.message);
      await refresh();
      if (alive() && innerWidth < 760) list.scrollIntoView({ block: 'nearest' });
    } catch (e) {
      inform(e.message + '。如提交时断线，请先刷新生成记录。', true);
      await refresh();
    } finally {
      sending = false;
      update();
    }
  }
  form.onsubmit = (event) => { event.preventDefault(); sendGeneration(); };
  const labels = { sending: '提交中', unknown: '待核对', pending: '等待中', running: '生成中',
    paused: '查询暂停', success: '已完成', failed: '未成功' };
  async function retrieve(item) {
    if (importing.has(item.id)) return;
    const fileOnly = ['svg','gif'].includes(item.format);
    if (!fileOnly && assets.length >= 24) return inform('素材库已满，请先移出部分素材。', true);
    importing.add(item.id);
    inform('正在下载到本机…');
    try {
      const m = await api('generation/import', { id: item.id });
      if (m.type !== 'file' && !assets.some((v) => v.id === m.id)) {
        if (assets.length >= 24 || loading || jobID) throw Error('素材已保存，请空闲后再加入素材库');
        assets.push(m);
        if (m.type === 'image') {
          librarySelect.add(new Option(m.name, m.id));
          librarySelect.hidden = false;
        }
        library();
      }
      inform(fileOnly ? '原件已就绪，请点下载。' : '已加入素材库，可以继续剪辑。');
      await refresh();
    } catch (e) { inform(e.message, true); }
    finally { importing.delete(item.id); }
  }
  function action(parent, title, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = title;
    b.onclick = async () => {
      b.disabled = true;
      try { await fn(); }
      catch (e) { inform(e.message, true); }
      finally { b.disabled = false; }
    };
    parent.append(b);
  }
  function paint(data) {
    const key = JSON.stringify(data.items);
    if (previous === key) return;
    previous = key;
    const pending = new Set([...list.children]);
    if (!data.items.length) {
      list.innerHTML = '<div class="generation-empty">' + icon('layers', 32) +
        '<b>还没有生成记录</b><small>生成后可将图片和视频加入素材库，直接参与剪辑。</small></div>';
      return;
    }
    for (const item of data.items) {
      const meta = data.models.find((m) => m.id === item.model);
      const row = list.querySelector('[data-id="' + item.id + '"]') || document.createElement('article');
      pending.delete(row);
      if (!row.isConnected) {
        row.dataset.id = item.id;
        const older = Array.from(list.children).find((el) => Number(el.dataset.created) < item.created);
        row.dataset.created = item.created;
        list.insertBefore(row, older || null);
      }
      const version = JSON.stringify(item);
      if (row.version === version) continue;
      row.version = version;
      const specs = [item.duration ? item.duration + ' 秒' : '',item.ratio,item.resolution,
        item.cost != null ? '结算 ' + item.cost : ''].filter(Boolean).join(' · ');
      row.innerHTML = '<div><strong>' + esc(meta?.name || item.model) + '</strong><b class="task-' +
        esc(item.state) + '">' + esc(labels[item.state]) + '</b></div><small>' + esc(specs) +
        '</small><small>' + new Date(item.created).toLocaleString() + (item.taskId ? ' · #' + esc(item.taskId) : '') + '</small>' +
        (['running','pending'].includes(item.state) ? '<div><progress max="100" value="' + Number(item.progress) +
          '"></progress><small>' + Number(item.progress) + '%</small></div>' : '') +
        (item.message ? '<p>' + esc(item.message) + '</p>' : '');
      const buttons = document.createElement('div');
      buttons.className = 'task-buttons';
      if (item.state === 'success') {
        const fileOnly = ['svg','gif'].includes(item.format);
        const url = './api/generation/file?id=' + item.id;
        if (item.mediaId) {
          if (!fileOnly) {
            const preview = document.createElement(meta.image ? 'img' : 'video');
            preview.controls = true;
            preview.preload = 'metadata';
            preview.src = url;
            preview.alt = meta.name;
            row.append(preview);
          }
          const link = document.createElement('a');
          link.href = url + '&download';
          link.textContent = '下载原件';
          buttons.append(link);
        }
        if (!fileOnly || !item.mediaId) action(buttons, fileOnly ? '获取原件' : '加入素材库', () => retrieve(item));
        if (item.canUpgrade) action(buttons, '转 1080p 正片', () => sendGeneration(item));
      }
      if (['unknown','paused'].includes(item.state)) action(buttons, item.taskId ? '继续查询' : '用任务号找回', async () => {
        const taskId = item.taskId || window.prompt('输入平台任务号，仅查询已有任务。');
        if (!taskId) return;
        await api('generation/resume', { id: item.id, taskId });
        await refresh();
      });
      if (buttons.children.length) row.append(buttons);
    }
    pending.forEach((el) => el.remove());
  }
  async function refresh() {
    const version = ++refreshVersion;
    clearTimeout(timer);
    try {
      const [data] = await Promise.all([api('generation'), refreshUsage()]);
      if (!alive() || version !== refreshVersion) return;
      mountProfiles(data);
      data.items = data.items.filter(item => !item.audio);
      paint(data);
      if (data.items.some((v) => ['sending','pending','running'].includes(v.state)))
        timer = setTimeout(refresh, 8000);
    } catch (e) { if (alive()) inform(e.message, true); }
  }
  byId('makeAudio').onclick = () => openAudioStudio();
  byId('refreshVideos').onclick = refresh;
  dlg.addEventListener('close', () => {
    clearTimeout(timer);
    clearFiles();
    list.querySelectorAll('video').forEach((v) => v.pause());
    if (view.isConnected && !dlg.open) dlg.replaceChildren();
  }, { once: true });
  refresh();
}
if (!pageEngine && !hosted && !publicDemo) {
  $('makeMedia').onclick = () => openGenerator();
  const entry = new URLSearchParams(location.search).get('generate');
  if (['image','video'].includes(entry)) {
    document.addEventListener('DOMContentLoaded', () => openGenerator(entry === 'image' ? 'gpt-image' : 'muse'), { once: true });
  }
}
