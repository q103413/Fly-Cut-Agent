// One conversation travels with the active work surface, including modal dialogs.
(() => {
  const root = document.createElement('div');
  root.className = 'talk';
  root.innerHTML =
    '<div class="talk-history" role="log" aria-label="本页对话记录" hidden></div>' +
    '<div class="talk-answer" aria-live="polite" hidden></div>' +
    '<form class="talk-bar">' +
    '<button type="button" class="talk-title" aria-label="对话剪辑记录" aria-expanded="false" title="查看本页对话">' +
    icon('spark') + '<span>对话剪辑</span><span class="talk-arrow">⌃</span></button>' +
    '<input id="request" autocomplete="off" maxlength="500" aria-label="告诉飞剪你想怎么剪" placeholder="试试说「用示例素材剪一条竖屏旅行大片」">' +
    '<button type="button" id="listen" aria-label="切换连续语音" title="连续语音 · Alt + V · 浏览器可能联网识别" aria-pressed="false">' +
    '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.9" aria-hidden="true">' +
    '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6"/></svg><span>语音</span></button>' +
    '<button class="talk-go" aria-label="发送" title="发送"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4"><path d="M12 20V4M5 11l7-7 7 7"/></svg></button></form>' +
    '<div class="talk-tips" hidden></div>';
  const input = root.querySelector('input'), mic = root.querySelector('#listen'),
    transcript = root.querySelector('.talk-history'), toggle = root.querySelector('.talk-title'),
    status = root.querySelector('.talk-answer'), tips = root.querySelector('.talk-tips');
  let revision = 0, focus = 0, pending = null, listening = false, recognition, idleTimer, restartTimer;
  const editing = () => dlg.open && dlg.classList.contains('editor');
  const movie = () => dlg.open && dlg.classList.contains('movie');
  const summary = () => draft.clips.length + ' 个镜头，共 ' + total(draft) + ' 秒';
  function line(who, message) {
    const item = document.createElement('div');
    const label = document.createElement('b');
    label.textContent = who;
    item.append(label, document.createTextNode(message));
    transcript.append(item);
    while (transcript.children.length > 40) transcript.firstChild.remove();
    transcript.scrollTop = transcript.scrollHeight;
  }
  function say(text, action) {
    status.hidden = false;
    status.textContent = text;
    if (action) status.append(' ', action);
    line('飞剪', text);
  }
  function choices() {
    const prompts = jobID === 'preview' ? ['下一个动效', '停止预演'] : jobID ? ['当前进度', '取消任务'] : movie() ? ['播放', '继续精修', '下载成片'] :
      editing() ? ['增加炫酷特效', '第2镜加飞雪', '撤销', '合成'] :
        [assets.length ? '开始剪辑' : '使用示例素材', '选择竖屏', '上传素材', '帮助'];
    tips.replaceChildren();
    for (const prompt of prompts) {
      const button = document.createElement('button');
      button.textContent = prompt;
      button.onclick = () => send(prompt);
      tips.append(button);
    }
  }
  function expand(open) {
    toggle.setAttribute('aria-expanded', open);
    tips.hidden = !open;
    transcript.hidden = !open;
    if (open) {
      choices();
      transcript.scrollTop = transcript.scrollHeight;
    }
  }
  toggle.onclick = () => expand(transcript.hidden);
  line('飞剪', '我可以帮你选风格、排镜头和导出。点语音开始连续对话，浏览器可能联网识别语音。');
  const narrow = matchMedia('(max-width: 560px)');
  const example = () => narrow.matches ? '试试「用示例素材试剪」' : '试试说「用示例素材剪一条竖屏旅行大片」';
  narrow.addEventListener('change', () => {
    if (root.parentElement === $('talkHome')) input.placeholder = example();
  });
  function mount(view) {
    const home = !view && !jobID;
    if (!home && !['editor', 'movie', 'progress'].includes(view)) {
      stopListening();
      pending = null;
      $('talkHome').append(root);
      return;
    }
    const slot = home ? $('talkHome') : dlg.querySelector('.talk-slot') || dlg;
    slot.append(root);
    input.placeholder = jobID === 'preview' ? '说「下一个动效」或「停止预演」' :
      view === 'editor' ? '试试「锁定第一镜」或「第二镜换一个」' :
      view === 'movie' ? '说「播放」「继续精修」或「下载成片」' :
      view === 'progress' ? '可以问进度，或说「取消任务」' : example();
    if (view === 'progress') { pending = null; status.hidden = true; expand(false); }
    if (!transcript.hidden) choices();
  }
  dlg.addEventListener('close', () => {
    if (dlg.open) return;
    pending = null;
    mount();
  });
  function ask(message, action) {
    pending = { action, expires: Date.now() + 60000 };
    say(message + ' 说“确认”或“取消”。');
  }
  function render() {
    if (!editing()) return say('请先生成或打开要合成的剪辑方案。');
    say('正在合成，可以说“取消任务”。');
    run('render', draft);
  }
  function selectFiles(reference) {
    if (dlg.open) closeBox();
    if (reference) mode(2);
    const picker = $(reference ? 'reference' : 'files');
    const button = document.createElement('button');
    button.textContent = reference ? '选择参考片' : '选择素材';
    button.onclick = () => picker.click();
    say('请在系统窗口确认要导入的文件。', button);
    if (navigator.userActivation?.isActive) picker.click();
  }
  function configure(op, raw) {
    if (op.limit && !['15','30','60'].includes(op.limit))
      return say('初剪可选 15、30 或 60 秒以内。生成方案后还可以说“全片改成' + op.limit + '秒”。');
    if (op.sample && assets.length && !assets.every((x) => /^[pr]\d{1,2}$/.test(x.id)))
      return ask('示例将替换素材库中的选择，已保存的文件仍会保留。', () => {
        demo(); configure({ ...op, sample: false }, raw);
      });
    if (dlg.open) closeBox();
    if (op.sample) demo();
    if (op.reference) mode(2);
    else if (op.scene >= 0) {
      const n = hits.some(item => item.cover === op.scene) ? 1 : 0;
      indices[n] = (n ? hits : scenes).findIndex(item => item.cover === op.scene);
      if(!n) Desk.styleChanged();
      mode(n);
    }
    if (op.ratio) $('ratio').value = op.ratio;
    if (op.limit) $('lengths').value = op.limit;
    if (op.fx === 'match' && !tab) return say('请先选热门爆款或上传同款。');
    if (op.fx) {
      $('fx').value = op.fx;
      $('fx').onchange();
    }
    if (op.post) {
      $('post').value = op.post;
      refreshPost();
    }
    sameCut.summary();
    const style = activeStyle()?.name || sameCut.template()?.name || '上传同款';
    const note = style + ' · ' + sameCut.ratio() + ' · ' + assets.length + ' 个素材' +
      (op.post ? ' · ' + $('post').selectedOptions[0].text : '');
    if (tab === 2 && !ref && !sameCut.template()) return selectFiles(true);
    if (!op.start) return say(note + '。可以继续设置或说“开始剪辑”。');
    if (!assets.length) return ask('还没有素材。要用示例素材开始剪辑吗？', () => {
      demo(); configure(op, raw);
    });
    const model = Desk.manual()?null:currentProfile();
    const go = () => {
      say(note + '。正在生成方案。');
      focus = 0;
      begin(true);
    };
    if (!model) return go();
    if (!$('modelPrompt').value.trim()) $('modelPrompt').value = raw;
    const consent = $('sendFrames').checked, instruction = $('modelPrompt').value;
    ask('将向 ' + profileName(model) + ' 发送剪辑要求、镜头参数' +
      (consent ? '和已勾选的画面缩略图' : '') + '，可能计费。', () => {
        if (model !== currentProfile() || $('sendFrames').checked !== consent || $('modelPrompt').value !== instruction)
          return say('模型或发送内容有变，请重新说“开始剪辑”。');
        go();
      });
  }
  function workOnDraft(op) {
    if (!draft) return say('请先说“开始剪辑”，拿到方案后就可以逐镜修改了。');
    if (!editing()) edit();
    if (op.type === 'undo') {
      if (!undo.length) return say('还没有可撤销的修改。');
      focus = 0;
      Desk.history();
      return say('已撤销上一步。' + summary() + '。');
    }
    if (op.target && !draft.clips[op.target - 1]) return say('目前只有 ' + draft.clips.length + ' 个镜头，请换一个序号。');
    if (op.type === 'focus') {
      focus = op.target;
      Desk.selection(focus-1);
      return say('第 ' + focus + ' 镜长 ' + draft.clips[focus - 1].duration + ' 秒。可以说“短一点”或“换一个”。');
    }
    let next;
    if (op.type === 'replace') {
      next = structuredClone(draft);
      if (!swapSource(next,op.target - 1)) return say('这镜已锁定或没有可用的等长素材，已保留原画面。');
    } else next = changePlan(draft, op.text);
    const sameShots = op.type === 'edit' && next.clips.length === draft.clips.length &&
      next.clips.every((c, i) => c.id === draft.clips[i].id);
    const postChanged = sameShots && next.clips.some((c,i) => c.post !== draft.clips[i].post);
    const fxEdit = postChanged || (sameShots && next.clips.some((c,i) => c.effect !== draft.clips[i].effect));
    if (!alter(() => { draft = next; })) return say('有镜头已锁定，修改未应用。');
    focus = op.target || 0;
    const clip = draft.clips[focus - 1];
    if (clip) Desk.selection(focus-1);
    if (op.type === 'edit' && /解锁|锁定|固定/.test(op.text) && clip)
      return say('第 ' + focus + ' 镜已' + (clip.locked ? '锁定' : '解锁') + '。');
    if (op.type === 'edit' && soundChange(op.text))
      return say('已调整声音。' + soundDesk.summary(draft) + '。可说“撤销”。');
    if (fxEdit) {
      const list = clip ? [clip] : draft.clips;
      const names = postChanged ? [...new Set(list.map(c => posts[c.post || 'none']))] : [];
      const transitions = [...new Set(list.map(c => fxLabels[presets.indexOf(c.effect)]))];
      return say((clip ? '第 ' + focus + ' 镜' : '全片') + '已更新 · ' + (names.length ? names : transitions).join('、') +
        '。' + summary() + '。可说“撤销”。');
    }
    say((clip ? '第 ' + focus + ' 镜已更新，时长 ' + clip.duration + ' 秒。' : '方案已更新。') + summary() + '。可说“撤销”。');
  }
  function modelSuggestion(raw) {
    const model = currentProfile();
    if (!editing() || !model || hosted || publicDemo || pageEngine)
      return say('可说“第2镜短一点”“全部淡入”或“撤销”。本地选用外部模型后，还可以请求精修建议。');
    const version = JSON.stringify(draft.clips);
    const original = draft;
    const fresh = () => editing() && draft === original && model === currentProfile() &&
      JSON.stringify(draft.clips) === version && !jobID;
    const shots = draft.clips.map(({ duration, effect }) => ({ duration, effect }));
    const turn = ++revision;
    ask('向 ' + profileName(model) + ' 发送这条要求、镜号、时长和转场来获取建议？不发画面，可能计费。' +
      (localUsage ? '本次使用 ' + localUsage.weights.text + ' 个本机测试点。' : ''), async () => {
      if (!fresh()) return say('当前方案或模型已变更，请重新提出要求。');
      say('正在获取建议。继续修改或说“取消”会放弃这次建议。');
      const response = await api('models/refine', { id: model.id, revision: model.revision, focus, shots, prompt: raw });
      if (turn !== revision || !fresh()) return;
      const next = structuredClone(draft);
      const preview = response.changes.map(({ index, duration, effect }) => {
        Object.assign(next.clips[index - 1], { duration, effect });
        return '第' + index + '镜 ' + duration + '秒、' + fxLabels[presets.indexOf(effect)];
      });
      ask('建议调整 ' + preview.length + ' 镜。' + preview.slice(0, 4).join('，') +
        (preview.length > 4 ? ' 等。' : '。') + '应用后共 ' + total(next) + ' 秒。', () => {
        if (!fresh()) return say('方案或模型已变更，已忽略上次建议。');
        if (!alter(() => { draft = next; })) return say('有镜头已锁定，修改未应用。');
        focus = response.changes.length === 1 ? response.changes[0].index : 0;
        say('已应用精修建议。' + summary() + '。可以说“撤销”。');
      });
    });
  }
  async function send(raw) {
    raw = raw.trim().slice(0, 500);
    if (!raw) return;
    input.value = '';
    if (/sk-[A-Za-z0-9_-]{12,}|(?:api[ _-]?key|密钥|密码)\s*[=:：]/i.test(raw))
      return say('请勿在对话中输入密码或密钥。');
    line('你', raw);
    const op = dialogueIntent(raw, { editing: editing() || movie(), focus, count: draft?.clips.length });
    const before = pending;
    pending = null;
    if (op.type !== 'yes') revision++;
    try {
      if (!jobID) {
        const note=Desk.command(raw);
        if (note) return say(note);
      }
      if (op.type === 'stop') { stopListening(); return say('已关闭语音。'); }
      if (!dlg.open && !jobID && !loading && !hosted && !pageEngine && !publicDemo) {
        const chosen = raw.match(/^(?:切换到|切换|选择|使用|换成|用)\s*(gemini(?:\s*3\.8(?:[- ]flash)?)?|sonnet(?:\s*5\.6)?|claude|gpt[- ]?6\.[12](?:[- ]sol)?)\s*[。！!]?$/i);
        if (chosen) {
          const key = chosen[1].toLowerCase();
          const id = key.startsWith('gemini') ? 'gemini-3.8-flash' : key.startsWith('gpt') ?
            'gpt-' + key.match(/6\.[12]/)[0] + '-sol' : 'claude-sonnet-5-6';
          const profile = modelProfiles.find((item) => item.model === id);
          if (!profile) return say('请先在模型设置中添加此模型。');
          modelSelect.value = profile.id;
          displaySelection();
          return say('下次试剪使用 ' + profileName(profile) + '，调用可能计费。');
        }
        const request = raw.match(/^(?:打开|我要|帮我)?(?:AI\s*)?(生成视频|文生视频|图生视频|生成图片|文生图|图生图|可灵|MiniMax|Grok|Muse|GPT Image 2\.[56])(?:[\s，,：:]+(.*))?$/i);
        if (request) {
          const key = request[1].toLowerCase();
          const choice = key === '可灵' ? 'kling' : key === '图生视频' ? 'grok' :
            key.startsWith('gpt') ? key.replace(' ', '-').replace(' ', '-') :
            ['文生图','图生图','生成图片'].includes(key) ? 'gpt-image' : key.includes('视频') ? 'muse' : key;
          return openGenerator(choice, request[2] || '');
        }
      }
      if (!dlg.open || editing() || dlg.classList.contains('composition')) {
        const text = spokenText(raw);
        const name = text.replace(/^(?:切换到|切换|换成|预演|预览)/, '').replace(/动效$/, '');
        const aliases = { 爆炸: 'blast', 爆破: 'blast', 闪电: 'storm', 雷电: 'storm', 连斩: 'blade', 烟花: 'bloom' };
        const theme = flightThemes.find((item) => item.name === name || item.id === aliases[name]);
        if ((!dlg.open || editing()) && (theme || /^(?:预演动效|动效预演|动效试玩|预览动效|预演合成)$/.test(text)))
          return previewComposition(theme);
        if (dlg.open && !editing() && (theme || /^(?:下1个动效|换个动效)$/.test(text))) {
          const next = theme || flightThemes[(flightThemes.indexOf(flightTheme) + 1) % flightThemes.length];
          dlg.querySelector('[data-game="' + next.id + '"]').click();
          return;
        }
      }
      if (stopFlightPreview && (op.type === 'cancel' || op.type === 'no' || /^(?:返回编辑|返回工作台|停止预演|退出预演)$/.test(spokenText(raw)))) {
        stopFlightPreview();
        return say('已结束预演。');
      }
      if (op.type === 'cancel' || (op.type === 'no' && jobID)) {
        if (!jobID || $('canceljob')?.disabled) return say('当前没有可取消的任务。');
        await cancelJob();
        return say('正在停止任务。');
      }
      if (op.type === 'status' || jobID) return say(jobID
        ? $('tasktext').textContent + ' · ' + $('percent').textContent
        : draft ? summary() + '。' : '已导入 ' + assets.length + ' 个素材。');
      if (loading) return say('正在导入，请稍候再说。');
      if (op.type === 'sound' && !dlg.open) {
        soundDesk.choose(op.sound);
        return say('声音设置已更新。' + $('homeSound').querySelector('small').textContent);
      }
      if (movie() && /^(?:静音|关闭声音|打开声音|恢复声音|取消静音)$/.test(spokenText(raw))) {
        const video = dlg.querySelector('video');
        video.muted = /^(?:静音|关闭声音)$/.test(spokenText(raw));
        if (video.muted) return say('播放器已静音。');
        if (dlg.querySelector('.audio-result').textContent.includes('成片无音轨'))
          return say('这条成片无音轨，可说“开启背景音乐”并重新合成。');
        if (!video.volume) video.volume = 1;
        await video.play();
        return say('已开启播放声音。');
      }
      if (op.type === 'no') return say('好的，没有继续操作。');
      if (op.type === 'yes') {
        if (!before?.action || Date.now() > before.expires) return say('没有待确认的操作，请重新告诉我你的要求。');
        return await before.action();
      }
      if (before?.shot && Date.now() <= before.expires && /^(?:第)?\d+(?:个|段|镜|镜头)?$/.test(spokenText(raw))) {
        const target = +spokenText(raw).match(/\d+/)[0];
        if (!target) return say('请从第一镜开始选择。');
        return workOnDraft({ type: before.shot === '删除' ? 'edit' : 'replace', target, text: '删除第' + target + '段' });
      }
      if (op.type === 'askShot') {
        pending = { shot: op.action, expires: Date.now() + 60000 };
        return say('要' + (op.action === '删除' ? '删除' : '替换') + '哪一镜？可以直接说序号。');
      }
      if (op.type === 'home') { closeBox(); return say('已回到工作台。'); }
      if (op.type === 'works') { stopListening(); return await works(); }
      if (op.type === 'review') {
        if (!draft) return say('还没有剪辑方案，可以先用示例试剪。');
        edit();
        return say('已打开方案。' + summary() + '。');
      }
      if (op.type === 'upload') return selectFiles(op.reference);
      if (op.type === 'model') {
        if (!modelSelect.options[op.index]) return say('目前可用的第三方模型有 ' + modelProfiles.length + ' 个。');
        modelSelect.selectedIndex = op.index;
        displaySelection();
        return say('下次试剪将使用 ' + modelSelect.selectedOptions[0].text + '。');
      }
      if (op.type === 'render') {
        if (!editing()) return say('请先生成或打开剪辑方案。');
        if (op.confirm) return render();
        const version = JSON.stringify(draft.clips);
        return ask(summary() + '。要合成这版吗？', () => {
          if (JSON.stringify(draft.clips) !== version) return say('镜头已修改，请重新发起合成。');
          render();
        });
      }
      if (op.type === 'download') {
        if (!movie()) return say('请先合成影片，再说“下载成片”。');
        dlg.querySelector('a.primary').click();
        return say('已请求下载成片。');
      }
      if (op.type === 'project') {
        if (!draft) return say('请先生成方案。');
        if (movie()) dlg.querySelector('a[download]').click();
        else if (!await saveEdit()) return say('工程导出失败，请查看方案提示。');
        return say('已请求下载 OpenReel 时间线 JSON，请一并保留原始素材。要播放视频请下载成片。');
      }
      if (op.type === 'video') {
        const video = movie() ? dlg.querySelector('video') : !dlg.open && $('styles').querySelector('video');
        if (!video) return say('合成后可以播放成片，也可以在工作台预览参考片。');
        if (op.reset) video.currentTime = 0;
        if (op.pause) video.pause(); else await video.play();
        return say(op.pause ? '已暂停。' : '正在播放。');
      }
      if (op.type === 'setup') return configure(op, raw);
      if (op.type === 'edit' && /^(?:让模型|请模型|模型精修|智能精修|精修建议|帮我优化)/.test(raw.trim()))
        return modelSuggestion(raw);
      if (['edit', 'replace', 'focus', 'undo'].includes(op.type)) return workOnDraft(op);
      if (op.type === 'unknown' && currentProfile() && !dlg.open) {
        $('modelPrompt').value = raw;
        return say('已记下剪辑要求。说“开始剪辑”后会先确认发送内容。');
      }
      say(editing() ? '可以说“增加炫酷特效”“第2镜加飞雪”“第三镜短一点”“撤销”或“合成”。' :
        '可以说“用示例素材剪一条竖屏旅行大片”，也可以先上传素材，再说“按追浪假期试剪”。');
    } catch (error) {
      if (op.type === 'edit' && error.message.startsWith('未识别') && currentProfile()) return modelSuggestion(raw);
      say(error.name === 'NotAllowedError' ? '浏览器需要你手动允许这次操作。' : error.message);
    } finally {
      if (!tips.hidden) choices();
    }
  }
  root.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const text = input.value;
    send(text).finally(() => { if (root.isConnected && !jobID) input.focus({ preventScroll: true }); });
  };
  function stopListening() {
    listening = false;
    clearTimeout(idleTimer);
    clearTimeout(restartTimer);
    const previous = recognition;
    recognition = null;
    previous?.abort();
    mic.setAttribute('aria-pressed', 'false');
    mic.querySelector('span').textContent = '语音';
    mic.title = '连续语音 · Alt + V · 浏览器可能联网识别';
  }
  function resetIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      stopListening();
      say('一段时间没有对话，已关闭麦克风。');
    }, 90000);
  }
  function toggleVoice() {
    if (listening) { stopListening(); return say('已关闭语音。'); }
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech || !window.isSecureContext) {
      input.focus();
      return say('当前页面无法直接使用麦克风。可用系统听写（Windows 按 Win + H），说完按回车。连续语音请用支持语音识别的浏览器打开本地版。');
    }
    const session = new Speech();
    recognition = session;
    listening = true;
    session.lang = 'zh-CN';
    session.continuous = true;
    session.interimResults = true;
    session.maxAlternatives = 1;
    session.onresult = (event) => {
      if (recognition !== session) return;
      resetIdle();
      let final = '', partial = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) final += event.results[i][0].transcript;
        else partial += event.results[i][0].transcript;
      }
      if (final.trim()) send(final);
      else if (partial) { status.hidden = false; status.textContent = '听到 · ' + partial; }
    };
    session.onerror = (e) => {
      if (recognition !== session || e.error === 'no-speech') return;
      stopListening();
      const reason = { 'not-allowed': '请允许浏览器访问麦克风', 'audio-capture': '没有可用的麦克风',
        network: '语音识别服务连接失败', 'service-not-allowed': '当前浏览器未开放语音识别' }[e.error];
      say((reason || '语音识别未能启动') + '。可用系统听写或输入指令。');
    };
    function start() {
      if (recognition !== session || document.hidden) return;
      try { session.start(); } catch { stopListening(); say('语音未启动，请检查浏览器权限。'); }
    }
    session.onend = () => {
      if (recognition === session && listening) restartTimer = setTimeout(start, 500);
    };
    mic.setAttribute('aria-pressed', 'true');
    mic.querySelector('span').textContent = '停止';
    mic.title = '停止语音 · Alt + V';
    say('正在听，浏览器可能联网识别语音。说“停止监听”可关闭麦克风。');
    resetIdle();
    start();
  }
  mic.onclick = toggleVoice;
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopListening(); });
  document.addEventListener('flycutvisibilitychange', () => { if (studioHidden()) stopListening(); });
  window.addEventListener('pagehide', stopListening);
  document.addEventListener('keydown', (event) => {
    if (event.altKey && event.code === 'KeyV' && !event.repeat && (!dlg.open || dlg.contains(root))) {
      event.preventDefault();
      toggleVoice();
    }
  });
  window.FlyCutTalk = {
    mount, send, notice: say,
    newDraft() {
      focus = 0;
      pending = null;
      say('方案已生成。' + summary() + '。可以说“第二镜短一点”或“合成”。');
    },
  };
  mount();
})();
