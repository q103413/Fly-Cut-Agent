'use strict';

// All paid requests are explicit. Only timing and a built-in style ID go to the music selector.
async function scoreTimeline(plan, button) {
  const profile = currentProfile() || modelProfiles.find(p => p.model === 'gemini-3.8-flash') || modelProfiles[0];
  const message = text => { button.closest('.sound-desk').querySelector('[data-hint]').textContent = text; };
  if (!profile) return message('请先在合成设置中配置对话模型');
  button.disabled = true;
  try {
    await refreshUsage();
    const fee = localUsage?.weights.text;
    if (!fee || Math.min(localUsage.daily - localUsage.today, localUsage.monthly - localUsage.total) < fee)
      return message('可用测试点不足或额度无法核对');
    if (!button.isConnected || !confirm('向 ' + profile.model + ' 发送场景、镜头时长与原声开关，使用 ' + fee +
        ' 个本机测试点。将应用推荐的内置曲目和音量，可撤销。继续吗？')) return;
    button.textContent = '正在选曲…';
    const [pick] = await api('models/score', { id: profile.id, revision: profile.revision, confirmed: true,
      cover: plan.musicCover ?? -1, durations: plan.clips.map(c => c.duration),
      original: !!plan.voiceId || (!plan.muted && plan.media.some(m => m.hasAudio)) });
    if (button.isConnected && dlg.open && draft === plan) {
      alter(() => Object.assign(plan, { scorePick: pick, musicId: null, musicEnabled: true,
        musicTrack: pick.track, musicVolume: pick.volume }), pick.reason);
    }
  } catch (e) { message(e.message); }
  finally {
    button.disabled = false;
    button.textContent = '按镜头 AI 选曲';
    refreshUsage();
  }
}

function openAudioStudio(plan) {
  if (hosted || publicDemo || pageEngine || loading || jobID || document.querySelector('.audio-studio')) return;
  soundDesk.stop();
  document.querySelectorAll('.voice-mix audio, #styles video, #videoTasks video').forEach(p => p.pause());
  const panel = document.createElement('dialog');
  panel.className = 'video-dialog audio-studio';
  panel.setAttribute('aria-label', 'AI 音频');
  panel.innerHTML = '<h2>AI 音频<button type="button" class="right close" aria-label="关闭音频面板">×</button></h2>' +
    '<div class="video-columns"><form class="video-compose">' +
    '<div class="generate-tabs" data-models></div><div data-options></div>' +
    '<div class="audio-budget"></div><small data-host></small><div data-note role="status"></div>' +
    '<button class="primary" type="submit" disabled>确认付费生成</button></form>' +
    '<aside class="video-jobs"><div class="video-heading">我的音频<button type="button">刷新</button></div>' +
    '<small>试听后选用。音乐循环铺满全片，配音从开头播放一次，超出片长会截断。</small>' +
    '<div class="audio-jobs"></div></aside></div>';
  document.body.append(panel);
  const get = s => panel.querySelector(s);
  const form = get('form'), fields = get('[data-options]'), jobs = get('.audio-jobs'), submit = get('[type=submit]');
  const note = t => { get('[data-note]').textContent = t; };
  let model, profile, timer, sending = false, version = 0, models;
  const last = new Map();
  const suggested = soundDesk.suggestion(plan)?.style || '';
  const values = () => Object.fromEntries(new FormData(form));
  const selected = (name, label, entries, preset) => {
    const items = Array.isArray(entries) ? entries.map(k => [k, k]) : Object.entries(entries);
    return '<label>' + label + '<select name="' + name + '">' +
      items.map(([k, s]) => '<option value="' + esc(k) + '"' + (k === preset ? ' selected' : '') + '>' + esc(s) + '</option>').join('') +
      '</select></label>';
  };
  function cost() {
    if (!localUsage?.audio || !model) return;
    const { audio, today, daily, monthly, total, weights } = localUsage;
    const needed = weights.audio[model.id] * (model.audio === 'voice' ?
      Math.max(1, Math.ceil(form.elements.prompt.value.trim().length / 100)) : 1);
    const remaining = Math.max(0, Math.min(daily - today, monthly - total, audio.daily - audio.today, audio.monthly - audio.total));
    return { needed, remaining, label: '本次 ' + needed + ' 点 · 可用 ' + remaining + ' 点 · 音频今日 ' +
      audio.today + '/' + audio.daily + ' · 本月 ' + audio.total + '/' + audio.monthly };
  }
  function update() {
    if (!model) return;
    const voice = model.audio === 'voice', quote = cost();
    if (!voice) {
      const song = form.elements.mode.value === 'song';
      get('[data-song]').hidden = !song;
      for (const input of get('[data-song]').querySelectorAll('textarea,select')) input.disabled = !song;
      form.elements.lyrics.required = song && !model.versions;
      form.elements.prompt.required = !song || !form.elements.lyrics.value.trim();
    } else {
      form.elements.sample_rate.disabled = form.elements.format.value === 'ogg_opus';
      if (form.elements.sample_rate.disabled) form.elements.sample_rate.value = '48000';
    }
    get('.audio-budget').textContent = quote?.label || '暂时无法核对额度';
    get('[data-host]').textContent = profile ? new URL(profile.origin).host + ' · 本机测试点仅用于限额，实际费用以平台为准。' :
      '请先在「合成设置 → 模型设置」配置 VV 接口密钥。';
    const blocked = quote && quote.needed > quote.remaining;
    submit.disabled = sending || !profile || !quote || blocked;
    submit.textContent = sending ? '提交中…' : blocked ? '额度不足' : '确认付费生成';
  }
  function select(item) {
    if (model) last.set(model.id, values());
    model = item;
    for (const b of get('[data-models]').children) b.setAttribute('aria-pressed', String(b.dataset.id === item.id));
    if (model.audio === 'voice') {
      fields.innerHTML = '<label>配音文案<textarea name="prompt" rows="4" maxlength="1000" required placeholder="输入旁白，可加入 [happy] 等情感标签"></textarea></label>' +
        '<label>音色 ID<input name="voice_id" maxlength="128" placeholder="默认团子 3.0，也可填其他 3.0 音色 ID"></label>' +
        '<label>表达指令<input name="instructions" maxlength="120" placeholder="例如，语气自然，像在和朋友分享"></label>' +
        '<div class="video-size">' + selected('language_code','语种',model.languages,'auto') + selected('speed','语速',model.scales,'1.0') +
        selected('volume','音量',model.scales,'1.0') + selected('pitch','音调',model.pitches,'0') +
        selected('format','格式',['mp3','wav','ogg_opus'],'mp3') + selected('sample_rate','采样率',model.rates,'24000') + '</div>';
    } else {
      fields.innerHTML = '<div class="video-size">' + selected('mode','生成模式',{instrumental:'纯音乐', song:'人声歌曲'}) +
        (model.versions ? selected('mv','版本',model.versions,'v6') : selected('sample_rate','采样率',model.rates,'44100') +
        selected('bitrate','比特率',model.bitrates,'256000')) + '</div>' +
        '<label>音乐风格<textarea name="prompt" rows="4" maxlength="1000" placeholder="例如，轻快律动，开头有清脆鼓点"></textarea></label>' +
        '<div data-song><label>原创歌词' + (model.versions ? '（可选）' : '') +
        '<textarea rows="4" name="lyrics" maxlength="5000"></textarea></label>' +
        (model.versions ? selected('vocal_gender','演唱声音',{auto:'自动',m:'男声',f:'女声'}) : '') + '</div>' +
        '<small>' + (model.versions ? '一次提交，可从平台返回的曲目中挑选。' : '歌曲模式需填写歌词。') +
        (suggested ? '已按当前剪辑风格预填编曲建议，可修改。' : '') + '</small>';
      form.elements.prompt.value = suggested;
    }
    for (const [key,value] of Object.entries(last.get(model.id) || {})) if (form.elements[key]) form.elements[key].value = value;
    update();
  }
  function action(target, label, fn) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = async () => {
      button.disabled = true;
      try { await fn(); } catch (e) { note(e.message); }
      finally { button.disabled = false; }
    };
    target.append(button);
  }
  function paint(items) {
    // Keep active players mounted while other tasks are polling.
    const seen = new Set();
    for (const task of items) {
      seen.add(task.id);
      let row = Array.from(jobs.children).find(el => el.dataset.id === task.id);
      if (!row) {
        row = document.createElement('article');
        row.dataset.id = task.id;
        jobs.append(row);
      }
      const state = JSON.stringify(task);
      if (row.dataset.state === state) continue;
      row.dataset.state = state;
      const status = { sending: '提交中', pending: '等待中', running: '生成中', success: '已完成',
        paused: '已暂停', failed: '失败', unknown: '待核对' };
      row.innerHTML = '<strong>' + esc(models.find(m => m.id === task.model)?.name || task.model) +
        ' · ' + esc(status[task.state] || '待核对') + '</strong><small>' + new Date(task.created).toLocaleString() +
        (task.taskId ? ' · #' + esc(task.taskId) : '') + (task.cost != null ? ' · 平台用量 ' + esc(task.cost) : '') + '</small>';
      if (task.message) row.innerHTML += '<p>' + esc(task.message) + '</p>';
      if (['running','pending'].includes(task.state)) row.innerHTML += '<progress max="100" value="' + Number(task.progress) + '"></progress>';
      if (['paused','unknown'].includes(task.state)) action(row, task.taskId ? '继续查询' : '用任务号找回', async () => {
        const taskId = task.taskId || window.prompt('输入平台任务号，仅查询原任务');
        if (taskId) {
          await api('generation/resume', { id: task.id, taskId });
          await refresh();
        }
      });
      for (const { index, mediaId } of task.tracks) {
        const group = document.createElement('div');
        group.className = 'task-buttons';
        row.append(group);
        const label = (task.audio === 'voice' ? '配音' : '曲目') + ' ' + (index + 1);
        if (!mediaId) {
          action(group, '获取' + label + '试听', async () => {
            note('正在获取音频…');
            await api('generation/import', { id: task.id, index });
            note('已获取，点击播放试听。');
            await refresh();
          });
          continue;
        }
        const player = document.createElement('audio');
        player.controls = true;
        player.preload = 'metadata';
        player.src = soundDesk.audioURL(mediaId);
        player.onplay = () => { for (const a of jobs.querySelectorAll('audio')) if (a !== player) a.pause(); };
        group.append(player);
        action(group, '使用' + label, () => {
          const current = plan || soundDesk.home();
          const patch = task.audio === 'voice' ? { voiceId: mediaId, voiceVolume: 85,
            musicVolume: Math.min(25, current.musicVolume) } :
            { musicId: mediaId, musicEnabled: true, musicVolume: current.voiceId ? 25 : current.musicVolume };
          panel.close();
          if (plan) alter(() => Object.assign(plan, patch), '已选用 AI ' + label);
          else {
            soundDesk.choose(patch);
            if (dlg.open) closeBox();
            $('homeSound').scrollIntoView({block:'center'});
          }
        });
        const link = document.createElement('a');
        link.href = player.src + '&download';
        link.download = '';
        link.textContent = '下载';
        group.append(link);
      }
    }
    for (const row of [...jobs.children]) if (!seen.has(row.dataset.id)) row.remove();
    if (!items.length) jobs.innerHTML = '<div class="generation-empty">生成的音乐和配音会保存在这里</div>';
    if (items.length && jobs.firstElementChild?.dataset.id !== items[0].id)
      jobs.prepend(...items.map(item => Array.from(jobs.children).find(el => el.dataset.id === item.id)));
  }
  async function refresh() {
    const rev = ++version;
    clearTimeout(timer);
    try {
      const [data] = await Promise.all([api('generation'), refreshUsage()]);
      if (!panel.open || rev !== version) return;
      profile = data.profile;
      models = data.audioModels;
      if (!models?.length) return note('请重新启动本机服务以启用音频生成。');
      if (!model) {
        for (const item of models) {
          action(get('[data-models]'), item.name, () => select(item));
          get('[data-models]').lastChild.dataset.id = item.id;
        }
        select(models[0]);
      }
      update();
      const items = data.items.filter(t => t.audio);
      paint(items);
      if (items.some(t => ['sending','pending','running'].includes(t.state))) timer = setTimeout(refresh, 8000);
    } catch (e) { note(e.message); }
  }
  form.oninput = update;
  form.onsubmit = async event => {
    event.preventDefault();
    if (!model || sending || submit.disabled) return;
    const quote = cost();
    if (!quote || quote.needed > quote.remaining) return update();
    const body = { ...values(), model: model.id, profileId: profile.id, revision: profile.revision,
      confirmed: true, id: crypto.randomUUID() };
    if (!confirm(model.name + ' · ' + quote.label + '\n将向 ' + new URL(profile.origin).host +
      ' 发送本次填写的内容。关闭面板不会取消平台任务。确认付费生成？')) return;
    sending = true;
    update();
    try {
      await api('generation/create', body);
      note('已记录提交结果，请查看「我的音频」。');
    } catch (e) { note(e.message); }
    finally {
      sending = false;
      if (panel.open) await refresh();
      else refreshUsage();
      update();
    }
  };
  get('.close').onclick = () => panel.close();
  get('.video-heading button').onclick = refresh;
  panel.onclose = () => {
    clearTimeout(timer);
    jobs.querySelectorAll('audio').forEach(a => a.pause());
    panel.remove();
  };
  panel.showModal();
  refresh();
}
