// 매콤 펀치 치명타의 검은 번개. T는 맞은 뒤 지난 시간(ms).
(function (root) {
  'use strict';

  const RED = '#ff1524';
  let fine = 1; // 그림판이 작을 때 빛 번짐도 같이 줄인다
  const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // 검은 속, 붉은 테두리, 붉은 빛
  function ink(c, path, edge, glow, fill = '#050203') {
    c.save(); c.lineJoin = 'miter'; c.miterLimit = 4;
    c.shadowColor = RED; c.shadowBlur = glow * fine; c.strokeStyle = RED; c.lineWidth = edge * 2; c.stroke(path);
    c.shadowBlur = glow * 0.4 * fine; c.stroke(path);
    c.shadowBlur = 0; c.fillStyle = fill; c.fill(path); c.restore();
  }
  // 꺾인 번개 한 줄기. shape(s)는 0~1 자리의 굵기
  function bolt(x0, y0, x1, y1, width, jag, n, r, shape) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, a = [], b = [];
    for (let i = 0; i <= n; i++) {
      const s = i === 0 || i === n ? i / n : (i + (r() - 0.5) * 0.7) / n;
      const off = i === 0 || i === n ? 0 : (r() - 0.5) * 2 * jag, w = width * shape(s) * (0.6 + r() * 0.7), lean = (r() - 0.5) * w * 1.2;
      const x = x0 + dx * s + nx * off, y = y0 + dy * s + ny * off;
      a.push([x + nx * w + dx / L * lean, y + ny * w + dy / L * lean]); b.unshift([x - nx * w, y - ny * w]);
    }
    const path = new Path2D(); [...a, ...b].forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath();
    return path;
  }
  // 지그재그로 날카롭게 꺾이는 번개. 끝으로 갈수록 뾰족하고, 꺾인 곳에서 가지가 갈라진다.
  function zigzag(c, x, y, angle, length, width, r, edge, glow, forks = 2) {
    const n = forks ? 4 + (r() * 2 | 0) : 3, ux = Math.cos(angle), uy = Math.sin(angle), pts = [[x, y]], kids = []; let side = r() < 0.5 ? 1 : -1, d = 0;
    const parts = Array.from({ length: n }, () => 0.35 + r()), sum = parts.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      d += parts[i] / sum * length; const o = i === n - 1 ? 0 : side * length * (0.07 + r() * 0.13); side = -side;
      pts.push([x + ux * d - uy * o, y + uy * d + ux * o]);
      if (i < n - 1 && kids.length < forks && r() < 0.6) kids.push([pts[i + 1], angle - side * (0.5 + r() * 0.6), length * (0.25 + r() * 0.25), width * 0.55]);
    }
    const a = [], b = [];
    pts.forEach(([X, Y], i) => {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n, i + 1)], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const w = i === n ? 0 : i === 0 ? width * 0.35 : width * (1 - i / n * 0.75) * (0.45 + r() * 1.1);
      const nx = -(q[1] - p[1]) / L * w, ny = (q[0] - p[0]) / L * w; a.push([X + nx, Y + ny]); b.unshift([X - nx, Y - ny]);
    });
    for (const [[X, Y], g, l, w] of kids) zigzag(c, X, Y, g, l, w, r, edge * 0.8, glow, 0);
    const path = new Path2D(); [...a, ...b].forEach(([X, Y], i) => (i ? path.lineTo(X, Y) : path.moveTo(X, Y))); path.closePath();
    ink(c, path, edge, glow);
  }
  const lens = (s) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, s))), 0.7);
  const spear = (s) => Math.pow(s, 0.65);
  const HOLD = 450; // 이만큼은 화면이 그림으로 바뀌고 시간이 멈춘다
  function paint(c, W, H, T, p, scene, tilt, layers, salt) {
    const [px, py] = p, ux = Math.cos(tilt), uy = Math.sin(tilt), far = Math.hypot(W, H) * 1.05;
    const fill = (color) => { c.fillStyle = color; c.fillRect(0, 0, W, H); };
    const white = () => { fill('#fbfafa'); };
    const across = (w, jag, n, seed, shape, color) => ink(c, bolt(px - ux * far, py - uy * far, px + ux * far, py + uy * far, w, jag, n, seeded(seed), shape), 5, 34, color);
    if (T < 60) { fill('#050102'); across(5 + T / 12, 0, 2, 1, () => 1, '#ff9a9c'); }
    else if (T < 130) { fill('#050102'); const w = 40 + (T - 60) * 1.5, e = new Path2D(), at = (d, o) => [px + ux * d - uy * o, py + uy * d + ux * o]; e.moveTo(...at(-far, w * 0.35)); e.quadraticCurveTo(...at(0, w * 1.6), ...at(far, w * 0.35)); e.lineTo(...at(far, -w * 0.35)); e.quadraticCurveTo(...at(0, -w * 1.6), ...at(-far, -w * 0.35)); e.closePath(); ink(c, e, 6, 34, '#fffafa'); }
    else if (T < 210) { // 하얀 빛이 화면을 찢으며 번진다
      fill('#050102');
      const R = far * (0.35 + (T - 130) / 80 * 0.42), r = seeded(3 + (T / 40 | 0)), path = new Path2D();
      for (let i = 0; i < 220; i++) { const a = i / 220 * Math.PI * 2, q = R + (r() - 0.5) * 22; path.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); }
      path.closePath(); ink(c, path, 5, 40, '#fbfafa');
      for (let i = 0; i < 90; i++) { const a = r() * 6.3, q = 30 + r() * 240 * (T - 100) / 80; c.fillStyle = i % 3 ? '#5a0a10' : RED; c.fillRect(px + Math.cos(a) * q, py + Math.sin(a) * q, 5, 2); }
    } else if (T < 290) {
      white(); const r = seeded(11);
      ink(c, bolt(px, py, px + ux * far, py + uy * far, 88, 26, 7, r, spear), 5, 30);
      ink(c, bolt(px + ux * 150, py + uy * 150 + 40, px + ux * far, py + uy * far + 330, 7, 24, 8, r, () => 1), 3, 14);
      ink(c, bolt(px + ux * 120, py + uy * 120 - 40, px + ux * 700, py + uy * 700 - 260, 12, 20, 6, r, () => 1), 3, 14);
      ink(c, bolt(px - ux * 60, py - uy * 60, px - ux * 330, py - uy * 330, 10, 3, 4, r, lens), 3, 16);
    } else if (T < 370) {
      white(); across(30, 24, 13, 17, () => 1); const r = seeded(23);
      for (let i = 0; i < 16; i++) { const d = (r() - 0.5) * W, o = (r() < 0.5 ? -1 : 1) * (62 + r() * 90), x = px + ux * d - uy * o, y = py + uy * d + ux * o, l = 10 + r() * 26; ink(c, bolt(x, y, x + ux * l, y + uy * l, 3, 0, 4, r, lens), 1.5, 5); }
    } else if (T < HOLD) { // 집중선: 흑백으로 뒤집힌 장면
      white(); c.save(); c.globalAlpha = 0.85;
      if ('filter' in c) { c.filter = 'grayscale(1) contrast(3.2) brightness(1.7)'; c.drawImage(scene, 0, 0, W, H); }
      else { // 아이폰에는 filter가 없어서 색을 겹쳐 흑백으로 만든다
        c.drawImage(scene, 0, 0, W, H); c.globalAlpha = 1;
        for (const [mix, color] of [['saturation', '#808080'], ['color-burn', '#777'], ['color-dodge', '#999']]) { c.globalCompositeOperation = mix; fill(color); }
      }
      c.restore();
      const r = seeded(31 + (T / 40 | 0)); c.fillStyle = '#080506';
      for (let i = 0; i < 170; i++) { const a = r() * 6.283, q = 190 + r() * 300, w = 0.003 + r() * 0.011; c.beginPath(); c.moveTo(px + Math.cos(a) * q, py + Math.sin(a) * q); c.lineTo(px + Math.cos(a - w) * 2600, py + Math.sin(a - w) * 2600); c.lineTo(px + Math.cos(a + w) * 2600, py + Math.sin(a + w) * 2600); c.fill(); }
      for (let i = 0; i < 7; i++) { const a = tilt + (i - 3) * 0.17 + (r() - 0.5) * 0.1, l = 260 + r() * 420; ink(c, bolt(px, py, px + Math.cos(a) * l, py + Math.sin(a) * l, 20, 8, 4, r, lens), 4, 22); }
    } else {
      const t = T - HOLD, k = t / 80 | 0; // 번개는 80ms마다 새 모양으로 꺾인다
      if (t < 130 && layers) { // 맞은 자리에서 확 퍼지는 화면
        const f = 1 - t / 130; c.save();
        for (let i = 1; i <= layers; i++) { const z = 1 + i * 0.315 / layers * f; c.globalAlpha = (0.3 * f + 0.05) * (layers < 9 ? 1.4 : 1); c.drawImage(scene, px - px * z, py - py * z, W * z, H * z); }
        c.globalAlpha = 0.5 * f; fill('#fff'); c.restore();
      }
      if (t < 520) { // 먼지 고리
        const q = 1 - Math.pow(1 - t / 520, 3); c.save(); c.globalAlpha = 0.55 * (1 - t / 520); c.strokeStyle = '#fff3ea'; c.shadowColor = '#fff'; c.shadowBlur = 30 * fine; c.lineWidth = 60 * (1 - q) + 6;
        c.beginPath(); c.ellipse(px, py + 30, 90 + q * 620, 60 + q * 380, tilt > -1.5 ? -0.22 : 0.22, 0, 7); c.stroke(); c.restore();
      }
      const dim = 0.34 * (1 - step(500, 900, t)); if (dim > 0) { c.save(); c.globalAlpha = dim; fill('#12030a'); c.restore(); }
      const power = 1 - step(480, 800, t), r = seeded(100 + k * 7 + salt);
      if (power > 0.03) {
        // 큰 줄기: 처음에는 곧게 꽂히고, 뒤로 갈수록 마구 꺾인다
        const wild = Math.min(1, k / 3), a = tilt + (r() - 0.5) * 0.9 * wild, l = far * (0.62 + 0.25 * power);
        ink(c, bolt(px, py, px + Math.cos(a) * l, py + Math.sin(a) * l, 37 * power * (0.8 + r() * 0.5), 18 + 85 * wild, 5 + (k % 3), r, (s) => 0.12 + spear(s)), 5, 30);
        if (k > 0) for (let i = 0; i < 2; i++) { const b = tilt + Math.PI + (i - 0.5) * 1.1 + (r() - 0.5) * 0.6, g = i === k % 2 ? 0 : 110 + r() * 150; zigzag(c, px + Math.cos(b) * g, py + Math.sin(b) * g, b, 300 + r() * 340, (16 + r() * 13) * power, r, 4, 24, 1); }
        if (k % 3 === 2) zigzag(c, px, py, -1.35 + (r() - 0.5) * 0.8, 500, 22 * power, r, 4, 26, 1);
      }
      const thin = 1 - step(560, 980, t), n = t < 80 ? 0 : 1;
      if (thin > 0.03) for (let i = 0; i < n; i++) zigzag(c, px + (r() - 0.5) * (i ? 420 : 40), py + (r() - 0.5) * (i ? 300 : 40), r() * 6.283, 190 + r() * 270, (8 + r() * 5) * thin, r, 1 + 2.2 * thin, 18 * thin, 1);
      const q = seeded(77 + salt); // 튀는 조각
      for (let i = 0; i < 85; i++) {
        const a = q() < 0.6 ? tilt + (q() - 0.5) * 1.3 : q() * 6.283, v = 150 + q() * 850, life = 500 + q() * 750, size = 3 + q() * 11, spin = q() * 6;
        if (t > life) continue;
        const m = v * (1 - Math.exp(-t / 330)), x = px + Math.cos(a) * m, y = py + Math.sin(a) * m + t * t * 0.00016, z = size * (1 - t / life), e = a + spin * t / 900;
        const path = new Path2D(); path.moveTo(x + Math.cos(e) * z * 1.9, y + Math.sin(e) * z * 1.9); path.lineTo(x - Math.sin(e) * z * 0.7, y + Math.cos(e) * z * 0.7); path.lineTo(x - Math.cos(e) * z, y - Math.sin(e) * z); path.lineTo(x + Math.sin(e) * z * 0.5, y - Math.cos(e) * z * 0.5); path.closePath();
        c.strokeStyle = RED; c.lineWidth = 3.5; c.stroke(path); c.fillStyle = '#0a0203'; c.fill(path);
      }
    }
  }
  // 맞은 뒤 게임 시간의 빠르기: 멈춤 → 느리게 → 원래대로
  const paceAt = (T) => (T < HOLD ? 0 : 0.16 + 0.84 * step(HOLD + 380, HOLD + 800, T));
  const END = 1750;
  // 센 화면 흔들림. 화면을 가리는 동안에도 흔들리고, 교실이 다시 보이는 순간 가장 크게 흔들린다. [가로, 세로, 기울기]
  function quake(T) {
    const s = T - HOLD; if (s < 0 || s > 1100) return [0, 0, 0];
    const f = Math.pow(1 - s / 1100, 1.5), t = s / 1000;
    return [f * (Math.sin(t * 112 + 1.2) * 0.31 + Math.sin(t * 71 + 1) * 0.16), f * (Math.cos(t * 97) * 0.28 + Math.sin(t * 59 + 2) * 0.14), f * Math.sin(t * 83 + 0.9) * 0.055];
  }// 그림판에 한 장면을 그린다. at: 맞은 자리(0~1), right: 주먹이 화면 오른쪽으로 뻗는지, layers: 번지는 화면을 몇 겹 겹칠지(0이면 안 함)
  // again: 잇달아 터지는 두 번째. 번개가 다른 쪽으로 뻗고 모양도 다르다
  function draw(c, T, at, right, scene, layers, again = false) {
    const { width, height } = c.canvas, W = Math.max(800, 720 * width / height), H = W * height / width;
    const p = [at[0] * W, at[1] * H], rise = again ? -0.5 : 0.44, tilt = right ? -rise : rise - Math.PI;
    fine = width / W;
    c.setTransform(fine, 0, 0, fine, 0, 0);
    c.clearRect(0, 0, W, H);
    if (T < 0 || T > END) return;
    if (T < HOLD) { // 화면을 가린 그림도 같이 흔들린다
      const t = T / 1000;
      c.translate(W / 2 + Math.sin(t * 120) * 34, H / 2 + Math.cos(t * 101) * 24); c.rotate(Math.sin(t * 87) * 0.022); c.scale(1.16, 1.16); c.translate(-W / 2, -H / 2);
    }
    paint(c, W, H, T, p, scene, tilt, layers, again ? 1000 : 0);
  }

  root.BlackFlash = { draw, quake, paceAt, HOLD, END };
})(window);
