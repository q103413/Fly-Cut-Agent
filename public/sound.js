// The workbench keeps explicit choices. An untouched setting follows the current assets and style.
const soundDesk = (() => {
  const { music, soundSettings, recommendMusic } = globalThis.FlyCutCatalog;
  const choices = {};
  let listening;
  function home() {
    const original = assets.some((m) => m.hasAudio);
    return soundSettings({
      musicTrack: recommendMusic(activeStyle()),
      musicEnabled: !original,
      musicVolume: original ? 25 : 70,
      ...choices,
    });
  }
  function count(plan) {
    const has = new Set(plan.media.filter(m => m.hasAudio).map(m => m.id));
    return (plan.clips || plan.media).filter(c => has.has(c.id)).length;
  }
  function summary(plan, finished = false) {
    const tracks = count(plan);
    const sound = soundSettings(plan);
    const original = !sound.muted && tracks;
    const bg = sound.musicEnabled ? music[sound.musicTrack].split(' · ')[0] + ' ' + sound.musicVolume + '%' : '';
    if (finished) {
      if (!original && !bg) return '成片无音轨 · 可继续精修添加配乐';
      return [original && '素材原声', bg && '配乐「' + bg + '」'].filter(Boolean).join(' ＋ ');
    }
    if (!plan.media.length) return '按场景推荐';
    if (!original && !bg) return tracks ? '将静音导出' : '素材无音轨，将静音导出';
    if (!tracks) return '素材无音轨 · 仅配乐';
    if (!original) return '仅配乐';
    return tracks + (plan.clips ? ' 段' : ' 个素材') + '原声' + (bg ? ' ＋ 配乐' : '');
  }
  function stop() {
    if (!listening) return;
    listening.audio.pause();
    if (listening.button) listening.button.textContent = '试听';
    listening = null;
  }
  function play(sound, button, video) {
    stop();
    const id = 'bgm-' + sound.musicTrack;
    const audio = new Audio(pageEngine ? pageEngine.sampleURL(id) : id + '.mp3');
    listening = { audio, button, video };
    audio.volume = sound.musicVolume / 100 * (video ? video.volume : 1);
    if (video) {
      audio.currentTime = video.currentTime;
      audio.muted = video.muted;
      audio.playbackRate = video.playbackRate;
    } else button.textContent = '停止';
    audio.onended = () => { if (listening?.audio === audio) stop(); };
    audio.play().catch(() => {
      if (listening?.audio !== audio) return;
      stop();
      const hint = (button || video).closest('.sound-desk, section')?.querySelector('[data-hint], .with-video small');
      if (hint) hint.textContent = '配乐播放失败，请点击试听重试';
    });
  }
  // Built-in samples have no audio stream. The separate score follows the preview controls.
  function sample(video) {
    function sync() {
      if (!video.paused && home().musicEnabled) play(home(), null, video);
      else if (listening?.video === video) stop();
    }
    video.onplay = video.onpause = video.onseeked = sync;
    video.onvolumechange = video.onratechange = () => {
      if (listening?.video !== video) return;
      const audio = listening.audio;
      audio.muted = video.muted;
      audio.volume = video.volume * home().musicVolume / 100;
      audio.playbackRate = video.playbackRate;
    };
  }
  function mount(el, plan) {
    const sound = plan ? soundSettings(plan) : home();
    const follows = !plan && !choices.musicTrack;
    const options = Object.entries(music).map(([key, name]) =>
      '<option value="' + key + '"' + (!follows && sound.musicTrack === key ? ' selected' : '') + '>' + name + '</option>');
    if (!plan) options.unshift('<option value="">跟随场景 · ' + music[recommendMusic(activeStyle())].split(' · ')[0] + '</option>');
    el.innerHTML =
      '<label><input type="checkbox" data-original>保留原声</label>' +
      '<label><input type="checkbox" data-music>背景音乐</label>' +
      '<select aria-label="背景音乐曲目">' + options.join('') + '</select>' +
      '<button type="button" data-listen>试听</button>' +
      '<label class="sound-gain">音量<input aria-label="背景音乐音量" type="range" min="1" max="100"><output></output></label>' +
      '<small aria-live="polite" data-hint></small>';
    const pick = el.querySelector('select'), original = el.querySelector('[data-original]');
    const enabled = el.querySelector('[data-music]'), range = el.querySelector('input[type=range]');
    const listen = el.querySelector('[data-listen]');
    const update = (patch) => {
      stop();
      if (plan) return alter(() => Object.assign(plan, patch));
      choose(patch);
    };
    original.checked = !sound.muted;
    original.onchange = () => update({ muted: !original.checked });
    enabled.checked = sound.musicEnabled;
    enabled.onchange = () => update({ musicEnabled: enabled.checked });
    pick.onchange = () => update({ musicEnabled: true, musicTrack: pick.value });
    range.disabled = !sound.musicEnabled;
    range.value = sound.musicVolume;
    range.oninput = () => {
      el.querySelector('output').textContent = range.value + '%';
      if (listening?.button === listen) listening.audio.volume = +range.value / 100;
      if (!plan && listening?.video) listening.audio.volume = listening.video.volume * +range.value / 100;
    };
    range.oninput();
    range.onchange = () => {
      sound.musicVolume = +range.value;
      if (!plan) {
        choices.musicVolume = sound.musicVolume;
        return;
      }
      // Keep the playing audio and its current position while the editor refreshes for Undo.
      const preview = listening?.button === listen ? listening : null;
      if (preview) listening = null;
      update({ musicVolume: sound.musicVolume });
      if (preview) {
        listening = preview;
        preview.button = el.ownerDocument.querySelector('#editSound [data-listen]');
        preview.button.textContent = '停止';
      }
      $('editSound').querySelector('input[type=range]').focus({ preventScroll: true });
    };
    el.querySelector('[data-hint]').textContent = summary(plan || { ...sound, media: assets });
    listen.onclick = () => {
      if (listening?.button === listen) return stop();
      $('styles').querySelector('video')?.pause();
      play(sound, listen);
    };
  }
  function refresh() {
    stop();
    mount($('homeSound'));
    const video = $('styles').querySelector('.with-video video');
    if (video) {
      const sound = home();
      video.parentElement.querySelector('small').textContent = sound.musicEnabled
        ? '样片配乐 · ' + music[sound.musicTrack].split(' · ')[0] : '内置样片无原声 · 可开启配乐';
      if (!video.paused && sound.musicEnabled) play(sound, null, video);
    }
  }
  function choose(patch) {
    Object.assign(choices, patch);
    if (!choices.musicTrack) delete choices.musicTrack;
    refresh();
  }
  return { mount, refresh, sample, home, choose, stop, summary };
})();
