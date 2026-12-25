'use strict';

// The miniature covers, motion cues and game art all ship with the offline editor.
const flightThemes = [
  {
    id: 'race', name: '霓虹飞驰', action: '氮气加速', color: '#ff83b8',
    cover: '<circle cx="35" cy="18" r="14" fill="#ff8652"/><path fill="#f425a1" d="M0 13h64v2H0zm0 5h64v2H0z"/>' +
      '<path fill="#241040" d="M0 5l12 13 9-4 9 8h8l14-12 12 7v19H0"/><path stroke="#ff4abd" stroke-width="2" d="M0 35l30-13m4 0 30 13M0 26h64"/>' +
      '<path fill="#65fcff" d="M15 34l16-12-12 12m30 0L34 22l11 12"/>',
  },
  {
    id: 'space', name: '星际突击', action: '瞄准开火', color: '#65dbff',
    cover: '<path d="M4 23l8-4m39-11 8-4M39 30l14-7M20 9l7-4" stroke="#61efff"/>' +
      '<path fill="#f772ff" d="M20 21L3 34l25-8"/><path fill="#56bbff" d="M15 18l17-2 18-12-8 20-13 8 2-10"/>' +
      '<path fill="#eeffff" d="M17 23L52 4 32 22l-8 2"/><path fill="#4230a6" d="M33 16l11-7-6 7"/>',
  },
  {
    id: 'jump', name: '像素跑酷', action: '跳跃吃币', color: '#98ff99',
    cover: '<path fill="#138698" d="M0 14h10v5h9v8h11v-5h20v-6h7V9h7v27H0"/><path fill="#78fa86" d="M0 26h35v4H0zm46-5h18v4H46"/>' +
      '<path fill="#fffcbb" d="M16 11v-4h4v4h8V7h3v13h-3v5H17v-5h-2v-9"/><path fill="#0b2440" d="M21 13h10v5H21z"/>' +
      '<path fill="#ffcf3b" d="M40 10h5v7h-5zm11-5h5v7h-5z"/>',
  },
  {
    id: 'orbit', name: '星轨飞行', action: '释放光波', color: '#bc9bff',
    cover: '<circle cx="32" cy="18" r="11" fill="#8f5bde"/><g fill="none" stroke-width="1.8">' +
      '<ellipse cx="32" cy="18" rx="29" ry="7" transform="rotate(-25 32 18)" stroke="#7ef9ff"/>' +
      '<ellipse cx="32" cy="18" rx="29" ry="7" transform="rotate(21 32 18)" stroke="#ff92f3"/></g><circle cx="52" cy="4" r="2" fill="white"/>',
  },
  {
    id: 'blast', name: '熔核爆破', action: '引爆连锁', color: '#ff9b50',
    cover: '<path fill="#f45716" d="M2 5l21 8L18 0l15 9L47 1l-3 12 20-6-13 13 12 11-23-5-6 10-9-10-24 6 12-12z"/>' +
      '<circle cx="32" cy="18" r="12" stroke="#ffe25e" stroke-width="2" fill="#ff9019"/><path fill="#ffffdb" d="M10 15l17 1 3-13 5 12 19 1-17 5-3 10-6-10z"/>',
  },
  {
    id: 'storm', name: '雷霆风暴', action: '召唤闪电', color: '#7eceff',
    cover: '<path fill="#0d1132" d="M0 23h6v-5h4v7h7v-4h8v8h9v-6h7v-8h6v7h7v-5h6v8h4v11H0"/>' +
      '<path fill="#95ebff" d="M35 0h11L31 13h9L18 35l9-16H16z"/><path stroke="#fff" fill="none" d="M40 0L23 16h10L21 31 M34 7l9 2 5 7 11 4"/>',
  },
  {
    id: 'blade', name: '晶刃连斩', action: '挥刃碎晶', color: '#58ffbd',
    cover: '<path fill="#1affad" d="M14 6l13 1 10 14-16 8zM39 8l14 5-9 11z"/><path fill="#097e97" d="M14 6l14 11-7 12zM39 8l9 9-4 7z"/>' +
      '<path fill="white" d="M1 35Q24 9 62 2 32 13 1 35"/><path fill="#ff86ef" d="M4 1Q45 16 61 35 30 13 4 1"/>',
  },
  {
    id: 'bloom', name: '焰火派对', action: '发射烟花', color: '#ff9bed',
    cover: '<g fill="none" stroke="#ff85df" stroke-width="1.7"><circle cx="21" cy="14" r="12" stroke-dasharray="2 3"/><path d="M21 4v20M11 14h20M14 7l14 14m0-14L14 21"/></g>' +
      '<path stroke="#ffe284" stroke-width="2" d="M44 6v22M33 17h22M36 9l16 16m0-16L36 25"/><path stroke="#fff" d="M21 24l4 12m19-11-4 11"/>',
  },
];

const flightKey = 'flycut.flight.theme';
function currentFlightTheme() {
  try {
    const saved = localStorage.getItem(flightKey);
    return flightThemes.find((theme) => theme.id === saved) || flightThemes[0];
  } catch { return flightThemes[0]; }
}
let flightTheme = currentFlightTheme();
function rememberTheme(theme) {
  flightTheme = theme;
  try { localStorage.setItem(flightKey, theme.id); } catch { /* Memory-only preference. */ }
}

function flightSelector() {
  return '<div class="arcade-controls"><div class="arcade-choices" role="group" aria-label="选择合成动效">' +
    flightThemes.map(({ id, name, color, cover }, i) =>
      '<button type="button" data-game="' + id + '" style="--accent:' + color + '" aria-keyshortcuts="' + (i + 1) +
      '" title="' + name + ' · 快捷键 ' + (i + 1) + '"><svg viewBox="0 0 64 36" aria-hidden="true">' +
      cover + '</svg>' + name + '</button>').join('') +
    '</div><span class="arcade-hint"></span></div>';
}

// One shared animation clock drives the scene and card effects. A switch replaces
// only scene state and keeps the editor, timeline and current encoder job intact.
function arcadeScene(mode, ctx, front, glow, stroke, burst) {
  if (['blast','storm','blade','bloom'].includes(mode)) return blastScene(mode, ctx, front, glow, stroke);
  const tau = Math.PI * 2;
  let w, h, scale, t = 0, distance = 0, hitTime = -10, score = 0;
  let aimX = .5, aimY = .5, steer = 0, jumpStart = -1, nextShot = .3;
  const beams = [], pickups = new Set();
  const enemies = Array.from({ length: 12 }, (_, i) => ({ i, hidden: 0, x: 0, y: 0 }));
  const frac = (v) => v - Math.floor(v);
  const noise = (n) => frac(Math.sin(n * 93.71 + .3) * 23758.13);
  const stars = Array.from({ length: 132 }, (_, i) => [noise(i), noise(i + 120), noise(i + 300)]);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  function box(color, x, y, width, height) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }
  function polygon(color, ...points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function line(color, width, ...points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function disc(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  function gradient(y, end, ...colors) {
    const g = ctx.createLinearGradient(0, y, 0, end);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function halo(x, y, size, color, alpha, ry = size) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, size, color, alpha, ry);
    ctx.restore();
  }
  function skyStars(speed, pixel) {
    for (const [x, y, z] of stars) {
      const a = frac(x - t * z * speed) * w, b = frac(y + (pixel ? 0 : t * .05 * z)) * h;
      const r = (1 + 1.25 * z) * scale;
      ctx.globalAlpha = .54 + .4 * Math.sin(t * 4 + x * 107);
      box('#fffeda', a, b, r, r);
      if (z > .91) {
        box('#fffbfd', a - r, b, r * 3, r);
        box('#fffbfd', a, b - r * 1.5, r, r * 4);
      }
    }
    ctx.globalAlpha = 1;
  }
  function meter(value, unit, color) {
    const font = clamp(w * .016, 12, 19);
    ctx.save();
    ctx.translate(clamp(w * .018, 10, 20), h - font * .9);
    ctx.shadowColor = '#02091c';
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 900 ' + font * 1.48 + 'px Consolas, monospace';
    const number = String(value).padStart(3, '0');
    ctx.fillText(number, 0, 0);
    const width = ctx.measureText(number).width;
    ctx.fillStyle = color;
    ctx.font = 'italic bold ' + font * .75 + 'px Consolas, monospace';
    ctx.fillText(unit, width + 6, 0);
    ctx.restore();
  }

  // Perspective is parameterised by projected depth. Markers speed up near the
  // viewer and share exactly the same bend as the asphalt and the guardrails.
  function freeway(dt, beat, boost) {
    const horizon = .55 * h, depth = h - horizon;
    distance += dt * (1.16 + beat * .46 + boost * 2);
    steer += ((aimX - .5) * Math.exp(-(t - hitTime) * .7) - steer) * (1 - Math.exp(-dt * 6));
    const turn = Math.sin(distance * .68) * .13;
    const center = (z) => w * (.5 + turn * (1 - z) ** 2);
    const width = (z) => w * (.017 + z * .62);
    box(gradient(0, horizon, '#100833', '#492084', '#c23496', '#ff8354'), 0, 0, w, horizon + 2);
    skyStars(.004, true);
    const sunX = w * .19 - w * turn * .21, sunR = Math.min(w * .138, h * .265), sunY = h * .37;
    halo(sunX, sunY, sunR * 1.95, '#ff6644', .95);
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, tau);
    ctx.clip();
    const sunset = gradient(sunY - sunR, sunY + sunR, '#fffaa0', '#ff9144', '#ff1883');
    for (let i = 0; i < 16; i++) {
      const band = sunR / 8;
      box(sunset, sunX - sunR, sunY - sunR + i * band, 2 * sunR, band * (1 - Math.max(0, i - 4) * .061) + .22);
    }
    ctx.restore();
    for (let layer = 0; layer < 2; layer++) {
      const size = Math.max(12, w / (layer ? 31 : 49));
      for (let i = -2; i < w / size + 2; i++) {
        const x = i * size - turn * size * (layer + 1) * 3;
        const z = (x + size / 2) / w;
        const y = horizon - h * (.025 + noise(i + 20 * layer) * (.11 + .27 * Math.abs(2 * z - 1)) *
          (z < .55 ? .52 : 1) * (layer ? .75 : 1));
        const tone = layer ? '#210e42' : '#54206b';
        box(tone, x, y, size + 1, horizon - y);
        box(tone, x + size * .32, y - size * .3, size * .45, size);
        box('#fa72b5', x + size * .32, y - size * .31, 1, size * .31);
        if (i % 4 === 0) {
          line('#321043', 1.5, x + 6, y, x + 6, y - 22 * scale);
          disc(x + 6, y - 22 * scale, 1.7, '#fff299');
        }
        if (!layer) continue;
        for (let j = 1; j < 7; j++) {
          if (y + 8 * j > horizon) break;
          box(i % 3 ? '#bb449a' : '#5a80dc', x + 4, y + 8 * j, size * .21, 2);
          if ((i + j) % 3 === 0) box('#ffad82', x + size * .55, y + 8 * j, size * .22, 2);
        }
      }
    }
    box(gradient(horizon, h, '#73145f', '#190d38', '#130a29'), 0, horizon, w, depth);
    for (let i = 0; i < 19; i++) {
      const z = frac((i + distance * 6) / 19) ** 2;
      box('#f555be99', 0, horizon + depth * z, w, .8 + z);
    }
    for (let i = -9; i <= 9; i++)
      line('#ff45cda1', 1.4, center(0), horizon, center(1) + w * i * .22, h);
    // Each edge is a quadratic curve. Trace continuous ribbons between two
    // offsets so lane dashes glide smoothly even at low refresh rates.
    function ribbon(left, right, from, to, color) {
      const x = (z, lane) => center(z) + width(z) * lane;
      const y = (z) => horizon + depth * z;
      const mid = (from + to) / 2;
      const handle = (lane) => 2*x(mid,lane) - (x(from,lane) + x(to,lane)) / 2;
      ctx.beginPath();
      ctx.moveTo(x(from,left), y(from));
      ctx.quadraticCurveTo(handle(left), y(mid), x(to,left), y(to));
      ctx.lineTo(x(to,right), y(to));
      ctx.quadraticCurveTo(handle(right), y(mid), x(from,right), y(from));
      ctx.fillStyle = color;
      ctx.fill();
    }
    ribbon(-1,1,0,1,gradient(horizon,h,'#9c356d','#301341','#140b2c','#29143c'));
    for (const side of [-1,1]) {
      const color = side < 0 ? '#ff64c3' : '#79faff';
      ribbon(.977*side,1.023*side,0,1,color + '55');
      ribbon(.991*side,1.009*side,0,1,color);
      ribbon(.92*side,.928*side,0,1,'#fff4fa');
      for (let i = -1; i < 5; i++) {
        const z = (i + frac(distance*2.4))/5;
        ribbon(.323*side,.337*side,Math.max(0,z)**2,Math.min(1,Math.max(0,z+.105))**2,'#ffdcf5');
      }
    }
    for (const side of [-1, 1]) {
      const color = side < 0 ? '#ff479d' : '#28fbff';
      for (let j = 0; j < 9; j++) {
        const z = frac((j + distance * 2.2) / 9) ** 3;
        const x = center(z) + side * width(z) * 1.09, y = horizon + depth * z;
        const pole = (z + .036) * h * .78;
        line(color, .9 + z * 6, x, y, x, y - pole, x - side * pole * .16, y - pole * 1.1);
        halo(x, y - pole, z * h * .23 + 4, color, .85);
        halo(x, y, z * h * .15 + 6, color, .7, z * h * .045 + 2);
      }
    }
    halo(center(0), horizon, w * .46, '#ff6e62', .83, h * .12);
    // Light streaks and a steerable, low-poly rear view.
    for (let i = 0; i < 42; i++) {
      const [u, v, k] = stars[i];
      const z = frac(v + distance * (.64 + k));
      const x = (i % 2 ? 1 : -1) * w * (.23 + u * .34), y = h * (k - .5);
      const r = z + .20, len = .01 + boost * .42 + .09 * beat;
      ctx.globalAlpha = .18 + .6 * boost;
      line(i % 3 ? '#ffb4df' : '#82fafa', 1 + z, w/2 + x*r, horizon + y*r, w/2 + x*(r+len), horizon + y*(r+len));
    }
    ctx.globalAlpha = 1;
    const car = Math.min(w / 790, h / 370);
    ctx.save();
    ctx.translate(w * (.5 + steer * .52 + .045 * Math.sin(distance * 1.7)), h * .824 + Math.cos(t * 64) * .7);
    ctx.scale(car, car);
    ctx.rotate(-turn * .22 - steer * .05);
    halo(0, 22, 130, '#ff168b', .88, 29);
    for (const s of [-1,1]) {
      box('#090819', s * 64 - 12, -2, 24, 34);
      const flame = 38 + beat * 29 + boost * 98 + Math.sin(t * 52) * 9;
      polygon('#13beff9e', 37*s,17, 53*s,17, 68*s,flame);
      polygon('#bcffff', 41*s,18, 49*s,18, 58*s,flame * .84);
      halo(45*s, 26, 21, '#16daff', .8, flame * .77);
    }
    polygon('#10102c', -82,-4,-49,-32,49,-32,82,-4,74,23,-74,23);
    polygon('#f939aa', -84,0,-47,-33,47,-33,84,0,79,12,-79,12);
    polygon('#ffe6f4', -49,-30,-42,-35,42,-35,49,-30);
    polygon('#2b164d', -58,-14,-42,-30,42,-30,58,-14);
    for (let i = 0; i < 4; i++) box('#9360d4', -42-4*i, -28+4*i, 84+i*8, 1.5);
    polygon('#461352', -79,-7,79,-7,73,14,51,19,-51,19,-73,14);
    box('#0b0d22', -87,-16,174,6);
    box('#75f7ff', -87,-16,174,1.6);
    for (const s of [-1,1]) {
      line('#ff2472', 8, 72*s,-1,64*s,6,25*s,6);
      line('#fff2d3', 3, 72*s,-1,64*s,6,25*s,6);
      halo(50*s, 5, 47, '#ff1745', .78, 14);
      line('#6556c5', 3, 70*s,15,45*s,15,38*s,20);
    }
    box('#9fefff', -13, 5, 26, 9);
    box('#251253', -10, 8, 20, 3);
    ctx.restore();
    meter(Math.floor(206 + 21 * Math.sin(distance) + 42 * beat + 110 * boost), 'KM/H', '#ffe293');
  }

  function fire(x, y, manual) {
    const target = enemies.find((e) => e.hidden <= t && Math.hypot(x - e.x, y - e.y) < 30 * scale + 9);
    if (target) {
      x = target.x;
      y = target.y;
      target.hidden = t + 1.2;
      score += manual ? 250 : 50;
    }
    beams.push({ x, y, start: t, hit: !!target, manual });
    if (beams.length > 9) beams.shift();
    burst(x, y, target ? 29 : 14, 85 * scale, performance.now(), 'laser');
  }
  function space(beat, boost) {
    box(gradient(0,h,'#080620','#20114e','#080f36','#030a21'),0,0,w,h);
    halo(.15*w, .56*h, w*.4, '#8037ff', .6, h*.57);
    halo(.78*w, .24*h, w*.32, '#00baff', .6, .56*h);
    skyStars(.016, false);
    // The back and front halves of the planet rings bracket the sphere.
    ctx.save();
    ctx.translate(w*.795, h*.32);
    ctx.rotate(-.4);
    const radius = Math.min(w*.108, h*.236);
    for (let k = 0; k < 2; k++) {
      if (k) {
        const surface = ctx.createRadialGradient(-radius*.55, -radius*.68, 0, 0,0,radius);
        ['#fff8cf','#ffa1ba','#a44ad8','#48146b','#251854','#a05ce9'].forEach((c,i) =>
          surface.addColorStop([0,.22,.45,.76,.96,1][i], c));
        disc(0,0,radius,surface);
        ctx.save();
        ctx.clip();
        for (let i = 0; i < 13; i++) {
          box(i % 2 ? '#c055c335' : '#ffcfef29', -radius, (.6 - i*.12)*radius, radius*2, radius*.056);
        }
        ctx.restore();
      }
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(0,0,radius*(1.43+.112*i),radius*(.225+.026*i),0,k ? 0 : Math.PI,k ? Math.PI : tau);
        stroke(ctx, i % 2 ? '#7ae1ff' : '#ffbdf9', i === 1 ? radius*.13 : 1.6, i === 1 ? .54 : .71);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    for (let i = 0; i < 44; i++) {
      const [u,v,z] = stars[i];
      const y = frac(v + t * (.21 + .83*z)) * h;
      line('#abdeff84', .6 + z, u*w, y, u*w - z*4, y + z*z*(16 + 63*beat));
    }
    const shipX = w*(.5 + .14*Math.sin(2.6*t) + (aimX - .5)*boost*.5);
    const shipY = h*(.808+.022*Math.cos(5*t));
    for (const e of enemies) {
      if (e.hidden > t) continue;
      const { i } = e;
      const sign = i % 2 ? -1 : 1;
      const wave = frac(i * .427 + t*.26);
      e.x = w*(.5 + sign*(.355 + .091*Math.sin(i*2.3 + t*2.9)));
      e.y = h*(.06 + .8*wave);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(Math.sin(t*5 + i)*.34);
      const k = scale*(.54 + .67*wave);
      ctx.scale(k, k);
      const color = i % 3 ? '#ff50ae' : '#ffb54a';
      halo(0,0,44,color,.58);
      for (const s of [-1,1]) {
        polygon(color, 0,-9,23*s,-15,17*s,3,11*s,12,11*s,2,1*s,6);
        line('#fff6d3', 1.6, 7*s,-4,19*s,-12,17*s,-5);
      }
      disc(0,0,10,'#331559');
      disc(0,0,6,color);
      disc(1,2,3.5,'#fffbdf');
      ctx.restore();
    }
    if (t >= nextShot) {
      const target = enemies.find((e) => e.hidden <= t && e.y > .36*h && e.y < .72*h);
      if (target) fire(target.x, target.y, false);
      nextShot = t + .43;
    }
    // Draw the laser on the front layer so that tapping the clip itself works.
    front.save();
    for (let i = beams.length - 1; i >= 0; i--) {
      const beam = beams[i], age = (t - beam.start) / .37;
      if (age > 1) { beams.splice(i,1); continue; }
      const color = beam.manual ? '#ffe567' : '#40feff';
      front.beginPath();
      front.moveTo(shipX, shipY - scale * 26);
      front.lineTo(beam.x,beam.y);
      stroke(front,color,13*scale,(1-age)**3 * .46);
      stroke(front,color,4*scale,(1-age)**2);
      stroke(front,'#ffffff',1.6,1-age*1.5);
      front.beginPath();
      front.arc(beam.x,beam.y,(10+age*38)*scale,0,tau);
      stroke(front,color,2,1-age);
      glow(front,beam.x,beam.y,64*scale,color,(1-age)**3);
      if (beam.hit) {
        front.fillStyle = '#fff9da';
        front.globalAlpha = 1 - age**2;
        front.font = 'italic bold ' + Math.max(12,17*scale) + 'px Consolas, monospace';
        front.fillText(beam.manual ? '+250' : '+50', beam.x, beam.y - age * 42 * scale);
      }
    }
    front.restore();
    ctx.save();
    ctx.translate(shipX,shipY);
    ctx.rotate(.16*Math.cos(t*2.6));
    ctx.scale(scale,scale);
    halo(0,22,84,'#129bff',.92);
    for (const s of [-1,1]) {
      const flame = 75 + Math.cos(43*t)*9 + 34*beat + boost*43;
      polygon('#067cff', 9*s,13,21*s,13,16*s,flame);
      polygon('#afffff', 12*s,12,19*s,12,16*s,flame*.73);
      polygon('#7776ff', 0,-24,46*s,17,48*s,29,15*s,18,10*s,29,0,24);
      polygon('#d7fdff', 9*s,-13,42*s,17,12*s,8);
      polygon('#0edbff', 28*s,9,42*s,17,42*s,24,34*s,23);
      line('#fff',2,18*s,-3,46*s,17);
      polygon('#ef74ff', 16*s,-20,19*s,20,10*s,18);
    }
    polygon('#e5fbff', 0,-48,12,9,0,23,-12,9);
    polygon('#0d2e88', 0,-32,7,6,0,0,-7,6);
    polygon('#00efff', 0,-27,4,-4,-4,-4);
    halo(0,-39,34,'#4aedff',.9);
    ctx.restore();
    meter(score,'PTS','#66fafa');
  }

  function runner(dt, beat) {
    // Pixel coordinates keep the runner and pickups on the same scrolling grid.
    const p = Math.min(w/186,h/154), width = w/p, height = h/p, ground = Math.round(height*.865);
    const player = Math.round(width * .235);
    const age = clamp((t - jumpStart) / .74, 0, 1);
    const lift = Math.round(4 * age * (1-age) * 32);
    distance += dt * (112 + beat*31);
    box(gradient(0,h,'#101444','#4849c8','#f497d1','#ffe093','#69f6cd'),0,0,w,h);
    skyStars(.006, true);
    ctx.save();
    ctx.scale(p,p);
    const moon = width * .157;
    halo(moon, ground*.36, 58, '#ffc697', .72);
    for (let j = -18; j <= 18; j += 2) {
      const half = Math.round(Math.sqrt(350-j*j));
      box(j < 6 ? '#ffefb3' : '#ffcb93', Math.round(moon)-half, ground*.36 + j, half*2, 2.1);
    }
    for (let layer = 0; layer < 2; layer++) {
      const scroll = distance * (layer ? .27 : .08);
      for (let j = 0; j < width/30 + 2; j++) {
        const n = Math.floor(scroll/30) + j;
        const x = Math.floor(j*30 - scroll%30);
        const y = Math.round((.24 + noise(n+18)*.32)*ground);
        if (!layer && n % 2) {
          box('#ffd4edaf', x-20,y,54,4);
          box('#ffefffbc', x+4,y-6,20,6);
          box('#d89edb', x-34,y+4,38,2);
        }
        const peak = ground - Math.floor((layer ? 12 : 19) + noise(n+layer*16)*(layer ? 24 : 43));
        const shade = layer ? '#265a91' : '#5a51a9', edge = layer ? '#3875a4' : '#8c6cca';
        box(shade,x-7,peak+12,36,ground-peak);
        box(shade,x,peak+5,21,11);
        box(shade,x+5,peak,12,6);
        box(edge,x+5,peak,7,5);
        box(edge,x,peak+5,7,8);
        box(edge,x-7,peak+12,8,ground-peak);
        if (layer && n % 3 === 0) {
          box('#29dacc',x-2,peak+12,5,ground-peak);
          box('#9effee',x-1,peak+12,1,ground-peak);
          for (let k = 0; k < 3; k++) box('#fff1dd',x+1,peak+13+frac(t*1.65+k*.35)*(ground-peak-14),2,4);
        }
      }
    }
    for (let j = 0; j < width/20 + 3; j++) {
      const n = j + Math.floor(distance*.6/20), x = Math.floor(20*j - distance*.6%20);
      const size = 11 + Math.round(noise(n) * 24);
      box('#132f65',x,ground-size,4,size+1);
      for (let k = 0; k < 4; k++) {
        box('#154264',x-k*3,ground-size-3+k*5,4+6*k,6);
        box('#1cb49b',x-k*3,ground-size-3+k*5,3+3*k,2);
      }
    }
    box('#152449',0,ground,width,height-ground);
    box('#85ff8b',0,ground,width,3);
    box('#1dc29b',0,ground+3,width,3);
    for (let j = -1; j < width/12+1; j++) {
      const x = Math.round(12*j-distance%12), n = j + Math.floor(distance/12);
      box('#236079',x,ground+6,9,4);
      box('#223562',x+4,ground+12,8,5);
      box('#dcffae',x+5,ground,4,1);
      box('#9aff92',x+5,ground-2,1,3);
      if (n % 7 === 0) {
        box('#41ff97',x,ground-4,1,4);
        box('#ff8bc1',x-2,ground-7,5,3);
        box('#ffe158',x,ground-6,1,2);
      }
    }
    for (let j = 0; j < width/22 + 2; j++) {
      const n = j + Math.floor(distance/22);
      if (n % 6 > 3 || pickups.has(n)) continue;
      const x = Math.round(j*22 - distance%22);
      const y = ground - (Math.floor(n/6)%2 ? 8 : 30) - Math.round(Math.sin(t*6+n)*2);
      if (Math.abs(player-x) < 10 && Math.abs(ground-lift-9-y) < 12) {
        pickups.add(n);
        score++;
        burst(x*p,y*p,13,p*22,performance.now(),'coin');
        continue;
      }
      const half = 1+Math.round(Math.abs(Math.cos(t*7+n))*3);
      halo(x,y,11,'#ffcd27',.6);
      box('#bd5809',x-half-1,y-3,2*half+2,7);
      box('#ffb11c',x-half,y-5,2*half,10);
      box('#fff583',x-half,y-4,2*half,7);
      box('#ffb914',x-half+1,y-3,half,6);
      box('#ffffff',x,y-4,1,4);
    }
    for (const n of pickups) if (n < distance/22 - 2) pickups.delete(n);
    // A little courier with a striped scarf and a two-frame running cycle.
    const step = Math.sin(t*23) > 0 ? 1 : -1;
    box('#05093490',player-10,ground-1,20,2);
    ctx.translate(player, ground-lift-(lift ? 0 : Math.max(0,step)));
    for (let i = 0; i < 6; i++) {
      box(i % 2 ? '#ffd23b' : '#ff6534',-6-i*3,-10+Math.round(Math.sin(t*12+i)*1.6),4,3);
    }
    box('#112245',-7,-25,4,7);
    box('#112245',4,-25,4,7);
    box('#112245',-8,-21,17,12);
    box('#112245',-6,-10,11,8);
    box('#fffcd4',-6,-24,2,6);
    box('#fffcd4',5,-24,2,6);
    box('#fffcd4',-7,-20,15,10);
    box('#1d3361',-3,-18,12,6);
    box('#59ffdc',0,-17,2,3);
    box('#59ffdc',6,-17,2,3);
    box('#ff9a8d',-6,-14,3,2);
    box('#e6f7ff',-5,-9,9,6);
    box('#ff5039',-7,-10,14,3);
    box('#ffb941',-3,-9,6,1);
    box('#fff2b6',-5+step*3,-4,5,4);
    box('#81ecf4',3-step*2,-4,4,3);
    box('#ffb529',lift ? 4 : -8,-7,5,4);
    ctx.restore();
    meter(score, 'COIN', '#ffdf67');
  }

  function trigger(x, y) {
    if (t - hitTime < .075) return;
    aimX = x;
    aimY = y;
    hitTime = t;
    if (mode === 'space') fire(aimX*w, aimY*h, true);
    if (mode === 'jump' && t-jumpStart >= .64) jumpStart = t;
    if (mode === 'orbit') burst(x*w, y*h, 62, Math.min(h, w)*.58, performance.now(), 'wave');
  }
  function draw(width, height, dt, beat) {
    w = width;
    h = height;
    scale = Math.max(.52, Math.min(h/402, w/860));
    t += dt;
    const pulse = Math.exp(-2.5*(t-hitTime));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (mode === 'race') freeway(dt, beat, pulse);
    if (mode === 'space') space(beat, pulse);
    if (mode === 'jump') runner(dt, beat);
    ctx.restore();
    if (mode === 'orbit' && pulse > .08) {
      front.save();
      for (let i = 0; i < 3; i++) {
        const r = Math.max(1,(1-pulse)*h*.72 - i*h*.08);
        front.beginPath();
        front.arc(w*aimX, h*aimY, r, 0, tau);
        stroke(front,i === 1 ? '#ff7fff' : '#79ffff', 4-i, pulse);
      }
      glow(front,w*aimX,h*aimY,w*.28,'#bf68ff',pulse,7);
      front.restore();
    }
  }
  return { draw, trigger: (x, y) => { if (w && h) trigger(x, y); } };
}
