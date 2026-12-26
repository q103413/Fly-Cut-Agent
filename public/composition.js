'use strict';

// This scene consumes poster images and existing render progress. It never touches the encoder.
let flightMotion = true;
function compositionProgress(plan, previewing = false) {
  const clips = plan.clips, count = clips.length;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const number = (n) => String(n).padStart(2, '0');
  const film = document.createDocumentFragment();
  const frames = clips.map((clip, index) => {
    const tile = document.createElement('div');
    tile.className = 'film-cell';
    const img = new Image();
    img.alt = '';
    img.src = poster(clip.id);
    const label = document.createElement('span');
    label.textContent = number(index + 1);
    tile.append(img, label);
    film.append(tile);
    return tile;
  });
  show(
    '<h2><span class="flight-logo">' + icon('spark', 22) + '</span><span id="flightTitle">正在合成影片</span>' +
    '<small>' + Number(plan.width) + ' × ' + Number(plan.height) + '</small>' +
    '<button id="motionToggle" class="right" type="button" aria-label="合成动效"></button></h2>' +
    flightSelector() +
    '<div id="stage" class="flight-board">' +
      '<div class="flight-space">' +
        '<button class="arcade-hit" type="button"></button><div class="flight-grid"></div>' +
        '<canvas class="light-field"></canvas><div class="satellites"></div>' +
        '<div class="flight-check">' + icon('check', 42) + '</div>' +
        '<div class="flight-hud"><span>镜头 <b id="flightIndex">01</b> / ' + number(count) +
        '</span><span id="flightTime"></span></div>' +
      '</div>' +
      '<div class="film-gate"><div id="progressStrip"></div></div><canvas class="light-trails"></canvas>' +
    '</div>' +
    '<div class="render-summary"><div><div class="render-status"><span id="tasktext" role="status">准备合成</span>' +
    '<strong id="percent">0%</strong></div><progress id="meter" aria-label="合成进度" max="1" value="0"></progress></div>' +
    '<button id="canceljob" onclick="cancelJob()">取消任务</button></div>',
    'progress',
  );
  dlg.classList.add('composition');
  if (previewing) {
    $('flightTitle').textContent = '合成动效预演';
    $('canceljob').textContent = '返回编辑';
  }
  const board = $('stage'), sky = board.querySelector('.flight-space'), strip = $('progressStrip');
  const toggle = $('motionToggle');
  strip.append(film);
  const picture = (i) => frames[i].firstChild.cloneNode();
  // Different clips can refer to the same source. The strip is indexed by cut, not by media ID.
  const satellites = board.querySelector('.satellites');
  const unique = [...new Map(clips.map((clip, i) => [clip.id, i])).values()];
  const wings = [];
  if (unique.length > 1) {
    for (let i = 0; i < Math.min(6, unique.length - 1); i++) {
      const wing = document.createElement('div');
      wing.className = 'wing';
      satellites.append(wing);
      wings.push(wing);
    }
  }
  let current = -1, target = 0, active, timer, entered = 0, completed = false, disposed = false;
  let readyToClose, finishBy = 0;
  const moving = () => flightMotion && !motion.matches && !studioHidden();
  const lights = flightLights(board, sky, moving);
  const rect = (element) => element.getBoundingClientRect();
  const controls = dlg.querySelector('.arcade-controls');
  const hint = controls.querySelector('.arcade-hint');
  const hit = board.querySelector('.arcade-hit');
  const options = Array.from(controls.querySelectorAll('[data-game]'));
  function describeTheme() {
    const enabled = moving();
    hit.disabled = !enabled;
    hit.setAttribute('aria-label', flightTheme.action);
    const bonus = ['blast','storm','blade','bloom'].includes(flightTheme.id);
    hint.textContent = enabled ? (bonus && flightTheme.id !== 'bloom' ? '点击目标' : '点击画面') +
      ' · ' + flightTheme.action + (bonus ? ' · 5 连击全场爆发' : '') : '动效已关闭';
  }
  function selectTheme(theme) {
    if (board.dataset.theme === theme.id) return;
    if (flightTheme !== theme) rememberTheme(theme);
    board.dataset.theme = theme.id;
    for (const b of options) b.setAttribute('aria-pressed', String(b.dataset.game === theme.id));
    lights.theme(theme.id);
    describeTheme();
    if (current < 0) return;
    if (!active || !moving()) return;
    for (const echo of sky.querySelectorAll('.frame-echo')) echo.remove();
    for (const animation of active.getAnimations()) animation.cancel();
    arrival(active, current, 470);
  }
  selectTheme(flightTheme);
  options.forEach((button, i) => { button.onclick = () => selectTheme(flightThemes[i]); });
  hit.onclick = (event) => {
    const bounds = rect(hit);
    lights.trigger(event.detail ? (event.clientX - bounds.left) / bounds.width : .5,
      event.detail ? (event.clientY - bounds.top) / bounds.height : .5);
  };
  function shortcut(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        event.target.closest('input,textarea,select,[contenteditable]')) return;
    const theme = flightThemes[Number(event.key) - 1];
    if (theme) selectTheme(theme);
  }
  dlg.addEventListener('keydown', shortcut);
  function centerFilm(index) {
    const tile = frames[index];
    strip.scrollLeft = tile.offsetLeft + tile.offsetWidth / 2 - strip.clientWidth / 2;
  }
  function land(card, index, duration) {
    const tile = frames[index];
    tile.classList.add('assembled');
    if (!moving()) { card.remove(); return; }
    const dest = rect(tile), src = rect(sky);
    const x = dest.left + dest.width / 2 - src.left - src.width / 2;
    const y = dest.top + dest.height / 2 - src.top - card.offsetTop;
    const drift = (index % 2 ? 1 : -1) * src.width * .165;
    const scale = dest.width / card.offsetWidth;
    card.classList.add('landing');
    const flight = card.animate([
      { transform: getComputedStyle(card).transform, opacity: 1 },
      { transform: 'translate(' + (x * .28 + drift) + 'px,' + y * .24 + 'px) rotateZ(' +
          (index % 2 ? -13 : 13) + 'deg) scale(.72)', opacity: 1, offset: .42 },
      { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')', opacity: 1 },
    ], { duration, easing: 'cubic-bezier(.37,0,.41,1)', fill: 'forwards' });
    flight.onfinish = () => {
      card.remove();
      lights.land(tile);
      if (!disposed && moving()) tile.animate([
        { transform: 'scale(.88)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' },
      ], { duration: 230, easing: 'ease-out' });
    };
  }
  function arrival(card, index, duration) {
    const effect = clips[index].effect;
    // Keep a single-transition edit lively without changing its actual transition.
    const variation = index && effect === clips[index - 1].effect ? presets[index % presets.length] : effect;
    const side = index % 2 ? 1 : -1, rise = index % 4 < 2 ? 1 : -1;
    const dx = side * sky.clientWidth, dy = rise * sky.clientHeight;
    const pose = (x, y, yaw, pitch, roll, scale, offset, opacity = 1) => ({
      transform: 'perspective(950px) translate3d(' + dx*x + 'px,' + dy*y + 'px,0) rotateY(' +
        side*yaw + 'deg) rotateX(' + rise*pitch + 'deg) rotateZ(' + side*rise*roll + 'deg) scale(' + scale + ')',
      opacity, offset,
    });
    let path;
    // Bring each game in with its own signature move. The film's actual
    // transitions remain the ones configured on the clips.
    const entrances = { race: ['whip', 'zoom'], space: ['spin', 'fly'], jump: ['cut', 'fade'],
      blast: ['detonate','zoom'], storm: ['cut','detonate'], blade: ['whip','slash'], bloom: ['spin','detonate'] };
    const custom = effect === 'magnet' || effect === 'vortex';
    switch (custom ? effect : entrances[flightTheme.id]?.[index % 2] || variation) {
      case 'detonate':
        path = [pose(0,.23,68,45,88,.04,0,0), pose(.006,.06,8,5,3,.5,.28),
          pose(0,-.03,-4,-8,-6,1.35,.52), pose(0,.01,2,4,2,.94,.78)];
        break;
      case 'slash':
        path = [pose(-.7,.45,54,28,-60,.8,0,0), pose(-.16,.14,-12,6,-26,1.15,.35),
          pose(.06,-.06,4,0,5,1.05,.61)];
        break;
      case 'spin':
        path = [pose(.44,-.49,48,22,226,.22,0,0), pose(.16,-.22,25,-8,70,.62,.36),
          pose(-.035,.044,-7,5,-8,1.08,.73)];
        break;
      case 'zoom':
        path = [pose(.09,-.04,18,12,-13,.045,0,0), pose(.025,.02,4,-10,-4,.57,.31),
          pose(-.01,0,-4,0,1,1.24,.63)];
        break;
      case 'fade':
        path = [pose(-.16,.3,-43,38,-18,1.24,0,0), pose(-.08,.11,-16,32,-10,.89,.38,.82),
          pose(.012,-.023,6,-6,2,1.025,.76)];
        break;
      case 'magnet':
        path = [pose(-.72,-.32,76,57,32,.32,0,0),pose(-.25,.16,35,-12,-16,.74,.38),
          pose(.04,-.02,-12,5,3,1.1,.64),pose(-.012,.02,2,0,-1,.98,.81)];
        break;
      case 'vortex':
        path = [pose(.72,.23,-52,25,-114,.2,0,0),pose(.11,-.32,24,39,-61,.62,.29),
          pose(-.1,.06,21,-28,17,1.08,.61),pose(.03,-.02,0,9,-4,.97,.79)];
        break;
      case 'whip':
        path = [pose(.76,.02,-72,0,-9,1.26,0,0), pose(.24,-.025,-34,-6,-11,1.11,.32),
          pose(-.085,.018,19,2,4,1.04,.64)];
        break;
      case 'cut':
        path = [pose(.025,-.62,6,-72,5,.8,0,0), pose(.012,-.13,-10,-26,-3,1,.36),
          pose(0,.046,4,8,0,1.03,.64)];
        break;
      default:
        path = [pose(.65,.29,-68,0,26,.3,0,0), pose(.25,-.17,-36,-16,-16,.77,.37),
          pose(-.022,-.018,6,4,2,1.065,.75)];
    }
    path.push(pose(0,0,0,0,0,1,1));
    card.animate(path, { duration, easing: 'cubic-bezier(.25,.48,.35,1)' });
    // Two offset luminous frame echoes. They follow the same camera, with no image copies.
    for (let i = 1; i <= 2; i++) {
      const echo = document.createElement('div');
      echo.className = 'frame-echo';
      sky.insertBefore(echo, card);
      const pass = echo.animate(path.map((p, n) => ({
        ...p, opacity: n === 1 ? .85 / i : n === 2 ? .38 / i : 0,
      })), { duration, delay: duration * .09 * i, easing: 'cubic-bezier(.25,.48,.35,1)' });
      pass.onfinish = () => echo.remove();
    }
    satellites.animate([
      { transform: 'scale(.85) rotate(' + side * 6 + 'deg)', opacity: .32 },
      { transform: 'scale(1.12) rotate(' + -side * 3 + 'deg)', opacity: .9, offset: .6 },
      { transform: 'scale(1) rotate(0)', opacity: 1 },
    ], { duration: duration * 1.23, easing: 'ease-out' });
  }
  function flyIn(index, duration) {
    const clip = clips[index];
    const card = document.createElement('div');
    card.className = 'shot-flight';
    const face = document.createElement('div');
    face.className = 'flight-face';
    const badge = document.createElement('span');
    badge.textContent = fxLabels[presets.indexOf(clip.effect)] || '镜头合成';
    face.append(picture(index));
    face.insertAdjacentHTML('beforeend', lightPass(clip.post));
    face.append(badge);
    card.append(face);
    sky.append(card);
    if (moving()) arrival(card, index, duration);
    lights.launch(card, index, duration);
    return card;
  }
  function present(index, pace) {
    centerFilm(index);
    if (active) {
      frames[current].classList.remove('on-air');
      land(active, current, Math.min(410, pace * .73));
    }
    for (let i = current + 1; i < index; i++) frames[i].classList.add('assembled');
    current = index;
    entered = performance.now();
    frames[index].classList.add('on-air');
    $('flightIndex').textContent = number(index + 1);
    $('flightTime').textContent = Number(clips[index].duration).toFixed(2) + ' s';
    const alternatives = unique.filter((i) => clips[i].id !== clips[index].id);
    wings.forEach((wing, i) => {
      const other = alternatives[(index + i) % alternatives.length];
      if (wing.dataset.clip !== String(other)) {
        wing.dataset.clip = other;
        wing.replaceChildren(picture(other));
      }
    });
    active = flyIn(index, Math.min(620, pace * .9));
  }

  // If polling missed fast cuts, accelerate only the visuals. Bound the last
  // flourish so a long edit cannot create a backlog before the download.
  function advance() {
    clearTimeout(timer);
    if (disposed) return;
    if (!moving()) {
      if (target > current) present(target, 0);
      if (completed) readyToClose();
      return;
    }
    const now = performance.now();
    const left = target - current;
    if (left === 0 && !completed) return;
    const remaining = completed ? finishBy - now - 550 : Infinity;
    const pace = Math.min(640, Math.max(180, 800 / Math.max(1, left)), Math.max(140, (remaining + now - entered) / (left + 1)));
    const untilNext = Math.min(remaining, entered + pace - now);
    if (untilNext > 8) {
      timer = setTimeout(advance, untilNext);
      return;
    }
    if (left > 0) {
      const skip = completed ? Math.max(1, left - Math.floor(remaining / 155)) : Math.max(1, left - 4);
      present(Math.min(target, current + skip), pace);
      if (completed || current < target) timer = setTimeout(advance, 16);
    } else {
      board.classList.add('assembled');
      lights.finish();
      frames[current].classList.remove('on-air');
      land(active, current, 340);
      active = null;
      timer = setTimeout(readyToClose, 550);
    }
  }
  function motionChanged() {
    board.classList.toggle('still', !moving());
    lights.sync();
    describeTheme();
    const enabled = flightMotion && !motion.matches;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = motion.matches ? '已减少动态效果' : enabled ? '关闭动效' : '开启动效';
    toggle.disabled = motion.matches;
    if (!moving()) {
      for (const echo of sky.querySelectorAll('.frame-echo')) echo.remove();
      for (const anim of satellites.getAnimations()) anim.cancel();
      for (const card of sky.querySelectorAll('.shot-flight')) {
        for (const anim of card.getAnimations()) anim.cancel();
        if (card !== active) card.remove();
      }
      for (const anim of strip.getAnimations({ subtree: true })) anim.cancel();
    }
    if (current >= 0 && active) advance();
    else if (completed) readyToClose();
  }
  toggle.onclick = () => { flightMotion = !flightMotion; motionChanged(); };
  motion.addEventListener('change', motionChanged);
  document.addEventListener('visibilitychange', motionChanged);
  document.addEventListener('flycutvisibilitychange', motionChanged);
  const resize = new ResizeObserver(() => {
    lights.resize();
    if (current >= 0) centerFilm(current);
  });
  resize.observe(board);
  lights.resize();
  motionChanged();
  present(0, 680);
  if (previewing) hit.focus({ preventScroll: true });
  return {
    replay() {
      clearTimeout(timer);
      completed = false;
      readyToClose = null;
      current = -1;
      target = 0;
      board.classList.remove('assembled');
      for (const el of sky.querySelectorAll('.shot-flight,.frame-echo')) el.remove();
      active = null;
      for (const frame of frames) frame.classList.remove('assembled', 'on-air');
      lights.replay();
      present(0, 680);
    },
    update(status) {
      const n = status.done ? 1 : Math.min(.99, Math.max(0, status.value));
      $('meter').value = n;
      $('percent').textContent = Math.round(n * 100) + '%';
      const label = status.value >= .95 ? '正在封装影片' :
        Number.isInteger(status.index) ? '正在渲染镜头与转场' : status.label;
      $('tasktext').textContent = previewing ? '循环预演 · 不生成文件' : status.done ? '影片已合成' : label;
      if (Number.isInteger(status.index) && status.index > target) {
        target = Math.min(count - 1, status.index);
        advance();
      }
    },
    finish() {
      if (!previewing) {
        $('flightTitle').textContent = '合成完成';
        $('canceljob').disabled = true;
      }
      target = count - 1;
      completed = true;
      finishBy = performance.now() + 1350;
      return new Promise((resolve) => { readyToClose = resolve; advance(); });
    },
    dispose() {
      disposed = true;
      lights.dispose();
      clearTimeout(timer);
      resize.disconnect();
      dlg.removeEventListener('keydown', shortcut);
      motion.removeEventListener('change', motionChanged);
      document.removeEventListener('visibilitychange', motionChanged);
      document.removeEventListener('flycutvisibilitychange', motionChanged);
      for (const anim of board.getAnimations({ subtree: true })) anim.cancel();
      readyToClose?.();
    },
  };
}

// The workspace demo uses posters only. Never create a draft, render job or history entry.
let stopFlightPreview;
async function previewComposition(theme) {
  if (jobID || loading) return;
  const inEditor = dlg.open && dlg.classList.contains('editor');
  if (dlg.open && !inEditor) return;
  if (theme) rememberTheme(theme);
  const snapshot = inEditor ? draft : {
    width: 1280, height: 720,
    clips: (assets.length ? assets.map((m) => m.id) : ['p6','p0','p1','p2','p4','p7','p8','p3'])
      .map((id, i) => ({ id, duration: 1.5, effect: presets[i % presets.length] })),
  };
  const top = dlg.querySelector('.shotlist')?.scrollTop || 0;
  const duration = Math.max(6000, Math.min(21000, snapshot.clips.length * 1500));
  jobID = 'preview';
  let scene, timer, stopped = false;
  try {
    scene = compositionProgress(snapshot, true);
    if (!inEditor) $('canceljob').textContent = '返回工作台';
    await new Promise((resolve) => {
      stopFlightPreview = () => { stopped = true; resolve(); };
      let start = performance.now();
      function tick() {
        if (stopped) return;
        const value = Math.min(1, (performance.now() - start) / duration);
        scene.update({
          value, index: Math.min(snapshot.clips.length - 1, Math.floor(value * snapshot.clips.length)),
          done: value === 1,
        });
        if (value < 1) {
          timer = setTimeout(tick, 50);
        } else {
          scene.finish().then(() => {
            if (stopped) return;
            scene.replay();
            start = performance.now();
            tick();
          });
        }
      }
      tick();
    });
  } finally {
    stopped = true;
    clearTimeout(timer);
    scene?.dispose();
    stopFlightPreview = null;
    jobID = null;
    if (inEditor) {
      edit();
      dlg.querySelector('.shotlist').scrollTop = top;
      $('previewFlight')?.focus({ preventScroll: true });
    } else {
      closeBox();
      // The conversation moves back to the workspace on the dialog close event.
      // Detach the canvases and listeners instead of retaining a hidden game.
      dlg.replaceChildren();
    }
  }
}
