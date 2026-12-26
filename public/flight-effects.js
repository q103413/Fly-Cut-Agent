'use strict';

// Procedural lights on either side of the DOM cards. Nothing here samples a video,
// reads pixels back, or creates another WebGL / encoding context.
function flightLights(board, sky, isMoving) {
  const back = sky.querySelector('canvas'), front = board.querySelector('.light-trails');
  const field = back.getContext('2d'), sparks = front.getContext('2d');
  if (!field || !sparks) return { resize() {}, launch() {}, land() {}, finish() {}, sync() {}, dispose() {}, theme() {}, trigger() {}, replay() {} };

  const tau = Math.PI * 2;
  const tint = ['#49f9fb', '#e766ff', '#9279ff', '#48ffc7', '#80bfff', '#ff80bc'];
  const traces = new Map();
  let w, h, floor, cx, cy, light, animation = 0, last = -1, stopped = false;
  let shot = 0, launchTime = -5000, travel = 500, finale = 0, beat = 0, push = 0;
  let seed = 617;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const stars = Array.from({ length: 186 }, (_, i) => ({
    angle: random() * tau, anchor: random(), speed: .12 + random() * .32, size: .4 + random() * 1.4,
    color: i % 5 ? tint[i % tint.length] : '#ffffff',
  }));
  const flares = [];
  let game;
  // Pre-paint the soft core once, instead of applying a blur to every particle.
  const stamps = new Map();
  function glow(ctx, x, y, r, color, opacity, ry = r) {
    if (opacity < .005) return;
    if (!stamps.has(color)) {
      const s = document.createElement('canvas');
      s.width = s.height = 128;
      const pen = s.getContext('2d');
      const bloom = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [pos, alpha] of [[0, 'ff'], [.14, 'af'], [.38, '4d'], [.72, '11'], [1, '00']])
        bloom.addColorStop(pos, color + alpha);
      pen.fillStyle = bloom;
      pen.fillRect(0, 0, 128, 128);
      stamps.set(color, s);
    }
    ctx.globalAlpha = Math.min(1, opacity);
    ctx.drawImage(stamps.get(color), x - r, y - ry, 2 * r, 2 * ry);
  }
  function resize() {
    w = sky.clientWidth;
    h = sky.clientHeight;
    if (!w || !h) return;
    floor = board.clientHeight;
    cx = w / 2;
    cy = h * .5;
    const density = Math.min(devicePixelRatio || 1, 1.6, Math.sqrt(860000 / (w * floor)));
    for (const ctx of [field, sparks]) {
      const height = ctx === field ? h : floor;
      ctx.canvas.width = Math.round(w * density);
      ctx.canvas.height = Math.round(height * density);
      ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / height, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
    }
    light = field.createLinearGradient(0, 0, w, 0);
    ['#fb47db', '#7d51ff', '#5396ff', '#10efff', '#64ffc8'].forEach((c, i) => light.addColorStop(i / 4, c));
    traces.forEach(({ path }) => { path.length = 0; });
    flares.length = 0;
  }
  function stroke(ctx, color, width, alpha) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.globalAlpha = Math.min(1, Math.max(0, alpha));
    ctx.stroke();
  }
  function tunnel(t, velocity) {
    const depth = Math.min(w, 2.5 * h);
    const n = w < 560 ? 85 : stars.length;
    for (let i = 0; i < n; i++) {
      const s = stars[i];
      const f = (s.anchor + t * s.speed + velocity) % 1;
      const a = s.angle + t * .16 + .17 * f;
      const r = .09 + .66 * f * f;
      const length = (.0015 + f * f * (.012 + beat * .083)) * s.size;
      const dx = Math.cos(a) * w, dy = Math.sin(a) * depth * .66;
      const x = cx + dx * r, y = cy + dy * r;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const opacity = Math.min(1, f * 2.2) * (.36 + beat * .6);
      field.beginPath();
      field.moveTo(x - dx * length, y - dy * length);
      field.lineTo(x, y);
      stroke(field, s.color, s.size * .82, opacity);
      if (i % 6 === 0) glow(field, x, y, s.size * 6, s.color, opacity);
    }
  }
  function ribbon(t, sign) {
    // Fan the filaments across the depth axis, then pull them tight at the crossover.
    const count = w < 560 ? 7 : 12;
    const sweep = Math.sin(t * 1.26 + sign) * .2;
    for (let i = -1; i < count; i++) {
      const phase = i < 0 ? 0 : (i / (count - 1) - .5);
      const freq = t * 1.75 + sign * 2 + phase * 2.7;
      const amp = .19 + .046 * Math.sin(freq) + phase * .135 + beat * .042;
      field.beginPath();
      for (let j = 0; j <= 80; j++) {
        const u = j / 80;
        const y = cy + h * (sign * amp * Math.sin((u - .5) * 6.6 + sweep + phase * .84) +
          .048 * Math.sin(9.6 * u + freq) + .07 * sign * Math.cos(t + u * 3));
        field.lineTo(u * w, y);
      }
      if (i === -1) {
        stroke(field, light, 32, .04);
        stroke(field, light, 12, .12);
        stroke(field, light, 4, .33);
        stroke(field, light, 1.25, .92);
      } else stroke(field, light, .6 + (i % 3) * .26, .06 + .24 * (1 - Math.abs(phase) * 2));
    }
  }
  function orbit(t, ending) {
    const rx = Math.min(w * .355, h * .96), ry = h * .407;
    const tilt = -.135 + .17 * Math.sin(t * 1.28);
    field.save();
    field.translate(cx, cy);
    field.rotate(tilt);
    for (let k = 0; k < 3; k++) {
      const angle = (k === 1 ? -1 : 1) * t * (.75 + k * .65) + k * 2;
      const r = (1 + k * .075 + beat * .03) * (1 + ending * .5);
      if (k === 0) {
        field.beginPath();
        for (let i = 0; i < 96; i++) {
          const pos = angle + i / 96 * tau;
          const x = rx * Math.cos(pos), y = ry * Math.sin(pos);
          const outer = r + (i % 4 === 0 ? .042 : .012);
          field.moveTo(x * r, y * r);
          field.lineTo(x * outer, y * outer);
        }
        stroke(field, '#8bfcff', 1.2, .54);
      }
      for (let j = 0; j < 3; j++) {
        const start = angle + j * tau / 3;
        field.beginPath();
        field.ellipse(0, 0, rx*r, ry*r, 0, start, start + .91);
        const color = tint[(k * 2 + j) % 6];
        stroke(field, color, 6, .06);
        stroke(field, color, 1.3, .58);
        glow(field, rx*r*Math.cos(start), ry*r*Math.sin(start), k === 0 ? 13 : 7, color, .88);
      }
    }
    field.restore();
  }
  function burst(x, y, n, range, time, kind) {
    for (let i = 0; i < n; i++) {
      const a = tau * (i + random()) / n;
      const r = range * (.3 + .8 * random());
      flares.push({
        x, y, start: time, duration: 275 + random() * 380,
        dx: Math.cos(a) * r,
        dy: Math.sin(a) * r * .68 - (kind === 'tile' ? r * .41 : 0),
        size: 1 + random() * 2.6,
        tint: tint[(i + shot) % 6], shape: i % 4,
      });
    }
    if (flares.length > 160) flares.splice(0, flares.length - 160);
  }
  function emit(now) {
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i], age = (now - f.start) / f.duration;
      if (age < 0) continue;
      if (age >= 1) { flares.splice(i, 1); continue; }
      const d = 1 - (1 - age) ** 3;
      const x = f.x + f.dx * d, y = f.y + f.dy * d + 34 * age * age;
      const alpha = (1 - age) ** 1.25;
      const size = f.size * (1 - age * .72);
      if (f.shape === 0) {
        sparks.save();
        sparks.translate(x, y);
        sparks.rotate(age * 7 + f.x);
        sparks.fillStyle = f.tint;
        sparks.globalAlpha = alpha;
        sparks.fillRect(-size, -size, size * 2, size * 1.4);
        sparks.restore();
      } else {
        const trail = .1 * (1 - age) ** 2;
        sparks.beginPath();
        sparks.moveTo(x - f.dx * trail, y - f.dy * trail);
        sparks.lineTo(x, y);
        stroke(sparks, f.tint, size * .72, alpha);
        glow(sparks, x, y, size * 3.5, f.tint, alpha * .86);
      }
    }
  }
  function cardTrails(now) {
    if (!traces.size) return;
    const bounds = back.getBoundingClientRect();
    for (const [card, { anchors, path }] of traces) {
      if (!card.isConnected) { traces.delete(card); continue; }
      // A bounding rectangle alone doesn't rotate with the card. Sample the four
      // transformed corner pins, including perspective, camera sway and roll.
      const tips = anchors.map((pin) => {
        const rect = pin.getBoundingClientRect();
        return { x: rect.left - bounds.left, y: rect.top - bounds.top };
      });
      const progress=(now-launchTime)/travel;
      if(progress<1.1 && traces.size<=5) {
        const amount=Math.max(0,1-progress*.7);
        for(const side of [-1,1]) {
          const tip=tips[side<0?0:3];
          Magnet.link(sparks,{x:side<0?w*.03:w*.97,y:h*(.5+side*.26*Math.sin(now/390))},
            tip,now/1000,amount,side<0?'#53e7ff':'#f28aff');
        }
      }
      path.push({ tips, t: now });
      while (path.length > 1 && now - path[0].t > 158) path.shift();
      if (path.length < 2) continue;
      for (let i = 0; i < 4; i++) {
        const start = path[0].tips[i], tip = tips[i];
        const speed = Math.min(1, Math.hypot(tip.x - start.x, tip.y - start.y) / 90);
        if (speed < .09) continue;
        const color = i % 2 ? '#62fff6' : '#d177ff';
        const streak = sparks.createLinearGradient(start.x, start.y, tip.x, tip.y);
        streak.addColorStop(0, color + '00');
        streak.addColorStop(.72, color);
        streak.addColorStop(1, '#eeffff');
        sparks.beginPath();
        sparks.moveTo(start.x, start.y);
        for (let j = 1; j < path.length - 1; j++) {
          const a = path[j].tips[i], b = path[j+1].tips[i];
          sparks.quadraticCurveTo(a.x, a.y, (a.x + b.x) * .5, (a.y + b.y) * .5);
        }
        sparks.lineTo(tip.x, tip.y);
        stroke(sparks, streak, 15, .1 * speed);
        stroke(sparks, streak, 5, .44 * speed);
        stroke(sparks, streak, 1.65, .97 * speed);
        glow(sparks, tip.x, tip.y, 21, color, speed);
        glow(sparks, tip.x, tip.y, 28, '#ffffff', speed * .82, 2);
      }
    }
  }
  function frame() {
    if (stopped || !isMoving()) return;
    const now = performance.now();
    // Leave room for encoding, especially on touch devices.
    if (!w || !h || now - last < (w < 560 ? 30 : 15)) {
      animation = requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min(50, now - last);
    last = now;
    const age = Math.max(0, now - launchTime) / travel;
    const ending = finale ? Math.min(1, (now - finale) / 560) : 0;
    beat = Math.exp(-age * 2.25) + .52 * Math.exp(-((age - .67) ** 2) * 40);
    push += dt * .00062 * (beat + ending * 1.25);
    const t = now / 1000;
    field.clearRect(0, 0, w, h);
    sparks.clearRect(0, 0, w, floor);
    if (board.dataset.theme === 'orbit') {
      glow(field, w * .32, cy, w * .36, tint[(shot + 1) % 6], .24 + beat * .3, h * .72);
      glow(field, w * .69, cy, w * .35, tint[(shot + 3) % 6], .24 + beat * .25, h * .76);
      tunnel(t, push);
      ribbon(t, 1);
      ribbon(t, -1);
      orbit(t, ending);
    }
    game.draw(w, h, dt / 1000, beat);
    cardTrails(now);
    emit(now);
    if (ending > 0) {
      const r = Math.max(1, h * (1 - (1 - ending) ** 3));
      field.beginPath();
      field.arc(cx, cy, r, 0, tau);
      stroke(field, '#69fffc', 12, (1 - ending) * .15);
      stroke(field, '#e6fff4', 1.8, 1 - ending);
      glow(field, cx, cy, w * .42, '#34ffd1', (1 - ending) * .85, 5 + 60 * ending);
    }
    animation = requestAnimationFrame(frame);
  }
  function sync() {
    cancelAnimationFrame(animation);
    if (!isMoving() || stopped) {
      traces.clear();
      flares.length = 0;
      field.clearRect(0, 0, w, h);
      sparks.clearRect(0, 0, w, floor);
      return;
    }
    last = -100;
    animation = requestAnimationFrame(frame);
  }
  return {
    resize, sync,
    theme(id) {
      game = arcadeScene(id, field, sparks, glow, stroke, burst);
      flares.length = 0;
      traces.forEach(({ path }) => { path.length = 0; });
    },
    trigger(x, y) {
      if (isMoving() && !stopped) game.trigger(x, y);
    },
    replay() { finale = 0; traces.clear(); },
    launch(card, index, duration) {
      shot = index;
      if (!isMoving()) return;
      launchTime = performance.now();
      travel = Math.max(145, duration);
      game.cue?.(index, travel / 1000);
      const face = card.querySelector('.flight-face');
      const anchors = Array.from({ length: 4 }, (_, i) => {
        const pin = document.createElement('i');
        Object.assign(pin.style, { position: 'absolute', left: i % 2 ? '99%' : '1%', top: i > 1 ? '98%' : '2%' });
        face.append(pin);
        return pin;
      });
      traces.set(card, { anchors, path: [] });
      // Sparks split out of the two opposing frame corners at the braking point.
      for (const side of [-1, 1]) {
        burst(cx + side * card.offsetWidth * .48, card.offsetTop + (index % 2 ? side : -side) * card.offsetHeight * .46,
          w > 560 ? 20 : 10, Math.min(h * .45, 162), launchTime + travel * .57, 'corner');
      }
    },
    land(tile) {
      if (!isMoving() || stopped) return;
      const a = tile.getBoundingClientRect(), b = back.getBoundingClientRect();
      burst(a.left + a.width / 2 - b.left, a.top - b.top, 17, a.width * .97, performance.now(), 'tile');
    },
    finish() {
      if (!isMoving()) return;
      finale = performance.now();
      game.finale?.();
      burst(cx, cy, w > 560 ? 112 : 58, Math.min(w * .6, h), finale + 95, 'finale');
    },
    dispose() {
      stopped = true;
      cancelAnimationFrame(animation);
      flares.length = 0;
      traces.clear();
      stamps.clear();
    },
  };
}
