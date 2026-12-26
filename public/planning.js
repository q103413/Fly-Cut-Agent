'use strict';

// This is a visualisation of the planner's events. Only completed plans have a shot order.
function planningProgress(media, options = {}, auto = false) {
  const started = performance.now();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const number = n => String(n).padStart(2, '0');
  const style = activeStyle()?.name || '自选参考';
  show(
    '<h2><img alt="" width="34" height="32"><span id="cutTitle">AI 正在剪辑</span>' +
      '<span class="cut-beat" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' +
      '<small>' + esc(style) + ' <em> / </em> ' + esc(options.ratio || $('ratio').value) + '</small>' +
      '<button type="button" id="motionToggle" class="right" aria-label="剪辑动效"></button></h2>' +
    '<div id="stage" class="cut-stage">' +
      '<div class="cut-sky" aria-hidden="true">' +
        '<canvas></canvas><div class="cut-deck"></div>' +
        '<div class="cut-readout"><span><i></i><b id="cutPhase">读取素材</b></span>' +
        '<span id="cutCount"></span></div>' +
        '<div class="cut-caption"></div>' +
      '</div>' +
      '<div class="cut-track" aria-hidden="true"><div class="cut-ruler"></div>' +
        '<div id="progressStrip"></div><i class="cut-needle"></i></div>' +
    '</div>' +
    '<div class="render-summary"><div><div class="render-status">' +
      '<span id="tasktext" role="status">准备剪辑</span><strong id="percent">0%</strong></div>' +
      '<progress id="meter" aria-label="剪辑进度" max="1" value="0"></progress></div>' +
      '<button id="canceljob" onclick="cancelJob()">取消任务</button>' +
      '<button id="skipCut" type="button" hidden>查看方案</button></div>',
    'progress',
  );
  dlg.classList.add('planning');
  dlg.querySelector('h2 img').src = document.querySelector('.brand-wing').src;
  const stage = $('stage'), strip = $('progressStrip'), toggle = $('motionToggle');
  const sky = stage.querySelector('.cut-sky'), deck = sky.querySelector('.cut-deck');
  const caption = sky.querySelector('.cut-caption'), phase = $('cutPhase');
  const source = media.map(m => {
    const img = new Image();
    img.alt = '';
    img.src = poster(m.id);
    return img;
  });
  const indices = new Map(media.map((m, i) => [m.id, i]));
  const moving = () => flightMotion && !motion.matches && !studioHidden();
  const lights = planningLights(sky.querySelector('canvas'));
  let selected = -1, position = 0, result, timer, endAnimation;
  const flights = new Set();

  function timeline(items) {
    strip.replaceChildren(...items.map((item, i) => {
      const cell = document.createElement('div');
      const label = document.createElement('span');
      label.textContent = number(i + 1);
      cell.append(source[indices.get(item.id)].cloneNode(), label);
      return cell;
    }));
  }
  function seek(index) {
    position = index;
    const cell = strip.children[index];
    const midpoint = cell.offsetLeft + cell.offsetWidth / 2;
    strip.scrollLeft = midpoint - strip.clientWidth / 2;
    stage.style.setProperty('--needle', midpoint - strip.scrollLeft + 'px');
    Array.from(strip.children).forEach((tile, i) => {
      tile.classList.toggle('processed', !!result || i < index);
      tile.classList.toggle('current', i === index);
    });
  }

  // Shift the same cards through perspective instead of rebuilding the deck on every poll.
  const cards = source.map((img, i) => {
    const card = document.createElement('div');
    card.className = 'cut-card';
    card.append(img);
    const corners = document.createElement('i');
    corners.className = 'cut-corners';
    card.append(corners);
    deck.append(card);
    return card;
  });
  function focus(index, slot = index) {
    if (!result && index === selected) return;
    selected = index;
    const n = cards.length;
    cards.forEach((card, i) => {
      let d = (i - index + n) % n;
      if (d > n / 2) d -= n;
      card.dataset.side = d < 0 ? 'left' : 'right';
      card.dataset.depth = Math.min(3, Math.abs(d));
      card.hidden = Math.abs(d) > 2;
    });
    caption.textContent = media[index].name;
    $('cutCount').textContent = result
      ? '镜头 ' + number(slot + 1) + ' / ' + number(result.clips.length)
      : '素材 ' + number(index + 1) + ' / ' + number(n);
    seek(slot);
    lights.pulse();
  }

  function settle() {
    clearTimeout(timer);
    for (const anim of flights) anim.cancel();
    flights.clear();
    endAnimation?.();
  }
  function syncMotion() {
    const enabled = flightMotion && !motion.matches;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = motion.matches ? '已减少动效' : enabled ? '关闭动效' : '开启动效';
    toggle.disabled = motion.matches;
    stage.classList.toggle('quiet', !moving());
    dlg.classList.toggle('cut-still', !moving());
    lights.sync(moving());
    if (!moving()) settle();
  }
  function resize() {
    lights.resize();
    seek(position);
  }
  timeline(media);
  focus(0);
  toggle.onclick = () => { flightMotion = !flightMotion; syncMotion(); };
  motion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  document.addEventListener('flycutvisibilitychange', syncMotion);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  syncMotion();

  // Cached plans may complete before the first poll. Present their actual shots at
  // 100% with a skip button, without inventing analysis steps or slowing longer jobs.
  function finish() {
    if (!moving() || !stage.animate) return;
    const { clips } = result;
    const skip = $('skipCut');
    $('canceljob').hidden = true;
    if (auto && result.planning?.mode !== 'fallback') skip.textContent = '开始合成';
    skip.hidden = false;
    skip.onclick = settle;
    const duration = Math.max(0, 1460 - (performance.now() - started));
    const count = Math.min(clips.length, Math.floor(duration / 450));
    phase.textContent = '入选镜头';
    timeline(clips);
    let slot = 0;
    function advance() {
      if (slot < count) {
        focus(indices.get(clips[slot].id), slot);
        slot++;
        timer = setTimeout(advance, Math.min(580, duration / count));
        return;
      }
      seek(0);
      stage.classList.add('locked');
      phase.textContent = '时间线就绪';
      $('cutCount').textContent = clips.length + ' 个镜头';
      caption.textContent = '';
      lights.pulse();
      timer = setTimeout(settle, 680);
      land();
    }
    return new Promise(resolve => {
      endAnimation = resolve;
      advance();
    });
  }

  // The landing positions come from the actual result, including repeated clips and cuts
  // that were skipped between two progress polls. Limit sprites on long projects.
  function land() {
    const origin = stage.getBoundingClientRect(), head = cards[selected].getBoundingClientRect();
    const bounds = strip.getBoundingClientRect();
    const cells = Array.from(strip.children).filter(tile => tile.offsetLeft + tile.offsetWidth <= bounds.width + 1).slice(0, 9);
    const count = cells.length;
    cells.forEach((tile, i) => {
      const sprite = tile.firstChild.cloneNode();
      sprite.className = 'cut-flight';
      const dest = tile.getBoundingClientRect();
      const x = dest.left - origin.left - stage.clientLeft, y = dest.top - origin.top - stage.clientTop;
      const fromX = head.left + head.width / 2 - origin.left - dest.width / 2;
      const fromY = head.top + head.height / 2 - origin.top - dest.height / 2;
      const turn = (i - (count - 1) / 2) * 5;
      const shift = (a, b) => 'translate(' + a + 'px,' + b + 'px)';
      sprite.style.width = dest.width + 'px';
      sprite.style.height = dest.height + 'px';
      stage.append(sprite);
      const delay = 28 + i * 190 / Math.max(1, count - 1);
      flights.add(sprite.animate([
        { transform: shift(fromX, fromY) + ' scale(1.85)', opacity: 0 },
        { transform: shift(fromX * .4 + x * .6, fromY - 15) + ' rotate(' + turn + 'deg) scale(1.45)', opacity: 1, offset: .36 },
        { transform: shift(x, y), opacity: 1 },
      ], { delay, duration: 370, easing: 'cubic-bezier(.2,.62,.45,1)', fill: 'both' }));
      flights.add(tile.animate([{ opacity: .22 }, { opacity: 1, filter: 'brightness(1.7)' }, { opacity: 1 }],
        { delay: delay + 310, duration: 150, fill: 'backwards' }));
    });
  }
  return {
    update(status) {
      const value = status.done ? 1 : Math.min(.99, Math.max(0, status.value));
      $('meter').value = value;
      $('percent').textContent = Math.round(value * 100) + '%';
      if (status.done) {
        result = status.result;
        $('tasktext').textContent = '已编排 ' + result.clips.length + ' 个镜头 · ' + total(result) + ' 秒';
        $('cutTitle').textContent = '剪辑方案已生成';
        return;
      }
      if ($('canceljob').disabled) return;
      if ($('tasktext').textContent !== status.label) $('tasktext').textContent = status.label;
      const step = value >= .9 ? '编排镜头' : value >= .2 ? '扫描素材' : value >= .1 ? '分析风格' : '准备剪辑';
      if (phase.textContent !== step) phase.textContent = step;
      const index = indices.get(status.focus);
      if (index !== undefined) focus(index);
    },
    finish,
    dispose() {
      observer.disconnect();
      motion.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', syncMotion);
      document.removeEventListener('flycutvisibilitychange', syncMotion);
      settle();
      lights.sync(false);
    },
  };
}

// A bounded, non-interactive light field. The UI and the export never share a canvas.
function planningLights(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { sync() {}, pulse() {}, resize() {} };
  const tau = Math.PI * 2;
  let w = 0, h = 0, frame = 0, running = false, last = 0, time = 0, flash = 0;
  const connect = Magnet.deck(canvas);
  const stars = Array.from({ length: 126 }, () => ({
    t: Math.random(), y: Math.random() * 2 - 1, speed: .08 + Math.random() * .32,
  }));
  function draw() {
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h * .49);
    ctx.globalCompositeOperation = 'lighter';
    const radius = Math.min(w * .268, h * .64);
    // Broken concentric arcs turn in opposite directions around the scanning frame.
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i % 2 ? -1 : 1) * time * (.12 + i * .1));
      ctx.lineWidth = i === 1 ? 3 : 1;
      ctx.strokeStyle = ['#ff764242', '#ffda8c55', '#ffb56333'][i];
      ctx.setLineDash([[72, 8, 7, 10], [1, 8], [5, 3, 37, 90]][i]);
      ctx.beginPath();
      ctx.arc(0, 0, radius * (.76 + i * .105), 0, tau);
      ctx.stroke();
      ctx.restore();
    }
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      const tint = side < 0 ? '#ff4c36' : '#ffa12d';
      const bright = side < 0 ? '#ffd5b1' : '#fff2bb';
      const path = (t, n) => h * (.09 + .33 * Math.sin(t * 4.65 + .44 * Math.sin(time * .65) + n * .054) +
        t * .014 * n + .043 * Math.cos(1.8 * time + t * 4 + side)) * side;
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath();
        for (let j = 0; j <= 54; j++) ctx.lineTo(j / 54 * w * .51, path(j / 54, i));
        ctx.lineWidth = i % 3 === 0 ? 1.4 : .7;
        ctx.globalAlpha = i === 0 ? .82 : .14 + .14 * Math.sin(i * 1.1 + time * 2);
        ctx.strokeStyle = i % 3 ? tint : bright;
        ctx.stroke();
        if (!i) {
          ctx.lineWidth = 6;
          ctx.strokeStyle = tint;
          ctx.globalAlpha = .09;
          ctx.stroke();
        }
      }
      for (let i = 0; i < 15; i++) {
        const n = i % 9 - 4;
        const t = 1 - (time * (.28 + (i % 4) * .065) + i * .381) % 1;
        const x = t * w * .51, y = path(t, n);
        ctx.globalAlpha = .75;
        ctx.fillStyle = bright;
        ctx.fillRect(x - 1, y - 1, 2.5, 2.5);
        ctx.strokeStyle = tint;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w * .014, path(t + .028, n));
        ctx.stroke();
      }
      ctx.restore();
    }
    // Speed streaks accelerate briefly when the real task changes focus.
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i], t = (star.t + time * star.speed) % 1;
      const x = (i % 2 ? -1 : 1) * w * (.08 + t * .46);
      const y = star.y * h * (.14 + t * .51);
      const stretch = .004 + (i % 5 ? .009 : .035) * t + .085 * flash;
      ctx.globalAlpha = Math.min(1, 4 * t, 4 * (1 - t)) * (.26 + .45 * star.speed + flash * .45);
      ctx.strokeStyle = i % 3 === 0 ? '#fff8ef' : i % 2 ? '#ff8863' : '#ffd797';
      ctx.lineWidth = i % 4 ? .9 : 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x * (1 + stretch), y * (1 + stretch));
      ctx.stroke();
    }
    ctx.restore();
    connect(w,h,time,flash);
  }
  function loop(now) {
    frame = requestAnimationFrame(loop);
    if (now - last < 31) return;
    const delta = Math.min(64, now - last) / 1000;
    last = now;
    time += delta * (1 + flash * 1.65);
    flash = Math.max(0, flash - delta * 2.2);
    draw();
  }
  return {
    pulse() { flash = 1; },
    resize() {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const scale = Math.min(1.5, devicePixelRatio);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw();
    },
    sync(on) {
      if (running === on) return;
      running = on;
      if (on) frame = requestAnimationFrame(loop);
      else cancelAnimationFrame(frame);
    },
  };
}
