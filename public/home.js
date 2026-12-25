// Decorative lighting is confined to the workbench. The renderer never reads it.
(() => {
  const root = document.documentElement;
  const button = document.getElementById('homeMotion');
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('lightTrails');
  const ctx = canvas.getContext('2d');
  const dialog = document.getElementById('modal');
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const key = 'flycut.home-motion';
  let enabled, visible = true, frame = 0, last = 0, time = 0, boost = 0;
  let pointer = null;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch { enabled = true; }

  // Sample the upper and lower edges of studio.jpg in the artwork's coordinates.
  const width = 2172, height = 724;
  const edges = [
    [487,487,487,487,487,487,467,395,318,248,181,119,86,70,70,83,91,95,77,46,23,18,40],
    [560,560,560,560,560,550,525,506,478,449,425,411,398,373,342,310,293,285,268,223,184,146,114],
  ];
  function edge(side, x) {
    const n = Math.max(0, Math.min(21.99, x / 100)), i = Math.floor(n);
    const row = edges[side];
    return row[i] + (row[i + 1] - row[i]) * (n - i);
  }

  // Pre-render soft lights so each pass only draws sprites and short strokes.
  const colors = ['#ffad4a', '#ff7936', '#ffd589'];
  const lights = colors.map(color => {
    const light = document.createElement('canvas');
    light.width = light.height = 128;
    const c = light.getContext('2d');
    const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(.08, color);
    glow.addColorStop(.29, color + '65');
    glow.addColorStop(1, color + '00');
    c.fillStyle = glow;
    c.fillRect(0, 0, 128, 128);
    return light;
  });
  function flare(x, y, r, color) {
    const light = lights[color];
    ctx.drawImage(light, x-r, y-r, r*2, r*2);
    ctx.drawImage(light, x-r*2.5, y-r*.12, r*5, r*.24);
    ctx.drawImage(light, x-r*.09, y-r*.63, r*.18, r*1.26);
  }
  function comet(side, x, size) {
    const from = Math.max(0, x - 380 * size);
    const line = ctx.createLinearGradient(from, 0, x, 0);
    line.addColorStop(0, colors[side] + '00');
    line.addColorStop(.65, colors[side]);
    line.addColorStop(1, '#fff');
    ctx.beginPath();
    ctx.moveTo(from, edge(side, from));
    for (let a = from + 20; a < x; a += 20) ctx.lineTo(a, edge(side, a));
    ctx.lineTo(x, edge(side, x));
    ctx.strokeStyle = line;
    ctx.lineWidth = 4 * size;
    ctx.stroke();
    flare(x, edge(side, x), 79 * size, side);
  }

  const sparks = Array.from({ length: 106 }, () => ({
    start: Math.random(), speed: .016 + Math.random() * .049, radius: Math.random() ** 2,
    offset: (Math.random() < .5 ? 1 : -1) * (.68 + Math.random() * 2.7),
  }));
  function paint(dt) {
    time += dt * (1 + boost * 3);
    boost = Math.max(0, boost - dt * 1.8);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      const t = (s.start + time*s.speed) % 1;
      const x = 380 + s.start * 1780 + Math.sin(time * .8 + s.offset) * 26;
      const y = height * (1 - t);
      ctx.globalAlpha = (.25 + .7*s.radius) * Math.sin(t * Math.PI);
      flare(x, y, (3 + s.radius * 12) * (1 + boost), s.offset < 0 ? 0 : 2);
    }
    ctx.globalAlpha = .50;
    comet(0, 715 + 1810 * ((time*.135 + .28) % 1), .72 + boost*.5);
    comet(1, 715 + 1810 * ((time*.105 + .79) % 1), .68 + boost*.5);
    ctx.globalAlpha = .35 + .22*Math.sin(time*2);
    flare(1105, 342, 95, 0);
    flare(1668, 100, 57, 1);
    if (pointer) {
      ctx.globalAlpha = .65;
      flare(pointer.x, pointer.y, 81, 2);
      const side = pointer.y < height*.5 ? 0 : 1;
      flare(pointer.x, edge(side, pointer.x), 90, side);
    }
    ctx.globalAlpha = 1;
  }
  function draw(now) {
    const elapsed = now - last;
    if (elapsed >= 32) {
      paint(Math.min(.066, elapsed * .001));
      last = now;
    }
    frame = requestAnimationFrame(draw);
  }
  function update() {
    const on = enabled && !system.matches;
    const running = on && !studioHidden() && !dialog.open;
    root.classList.toggle('home-live', running);
    button.hidden = system.matches;
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? '暂停首页动效' : '开启首页动效';
    if (running && visible && ctx) {
      if (!frame) frame = requestAnimationFrame(draw);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      pointer = null;
      ctx?.clearRect(0, 0, width, height);
    }
  }
  function resize() {
    if (!ctx) return;
    const w = Math.min(1920, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio)));
    if (w < 1 || w === canvas.width) return;
    canvas.width = w;
    canvas.height = Math.round(w / 3);
    ctx.setTransform(w / width, 0, 0, canvas.height / height, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(hero);
  new MutationObserver(update).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', update);
  document.addEventListener('flycutvisibilitychange', update);
  system.addEventListener('change', update);
  button.onclick = () => {
    enabled = !enabled;
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
    update();
  };
  hero.addEventListener('pointermove', e => {
    if (!frame || e.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.max(rect.width / width, rect.height / height);
    const x = (e.clientX - rect.left + (width * scale - rect.width) * .66) / scale;
    const y = (e.clientY - rect.top + (height * scale - rect.height) * .52) / scale;
    pointer = x < 730 ? null : { x, y };
  });
  hero.addEventListener('pointerleave', () => { pointer = null; });

  // Rebuild the small particle field only when the empty upload tray returns.
  const library = document.getElementById('library');
  function lightTray() {
    const field = library.querySelector('.rising:empty');
    if (!field) return;
    for (let i = 0; i < 26; i++) {
      const p = document.createElement('i');
      const side = i % 2 === 0 ? 1 : -1;
      p.style.left = 50 + side * (8 + Math.random()*45) + '%';
      p.style.top = (89 + Math.random()*8) + '%';
      p.style.setProperty('--span', 1.65 + Math.random()*2.1 + 's');
      p.style.setProperty('--delay', -Math.random()*4 + 's');
      p.style.setProperty('--drift', side * (5 + Math.random()*60) + 'px');
      field.append(p);
    }
  }
  new MutationObserver(lightTray).observe(library, { childList: true });
  lightTray();

  // Clicks are captured before a style change replaces its own card.
  function burst(e) {
    if (!root.classList.contains('home-live')) return;
    const action = e.target.closest('.hero, .style-grid .card, .tabs button, .demo, .talk-go, #dropzone');
    if (!action || !action.animate) return;
    boost = 1;
    const rect = action.getBoundingClientRect();
    const wave = document.createElement('div');
    wave.className = 'home-burst';
    wave.setAttribute('aria-hidden', 'true');
    wave.style.left = (e.detail ? e.clientX : rect.x + rect.width / 2) + 'px';
    wave.style.top = (e.detail ? e.clientY : rect.y + rect.height / 2) + 'px';
    document.body.append(wave);
    const ring = wave.animate([{ transform: 'scale(.07)' }, { transform: 'scale(1)', opacity: 0 }],
      { duration: 540, easing: 'cubic-bezier(.12,.66,.19,1)', fill: 'forwards' });
    ring.onfinish = ring.oncancel = () => wave.remove();
  }
  document.querySelector('main').addEventListener('click', burst, true);
  resize();
  update();
})();
