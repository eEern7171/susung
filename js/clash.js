'use strict';
// 영역 맞대결: 비스듬한 배너 두 개 → 5초 타이밍 바 → 이긴 쪽의 영역이 화면을 덮는다.
// 화면과 점수만 맡는다. 누가 맞서는지, 이기면 어떻게 되는지는 모른다. 자리는 0이 왼쪽, 1이 오른쪽이다.
const Clash = (() => {
  // 표시가 바를 한 번 지나가는 시간(ms). 점점 빨라지고, 모두 더하면 5초다.
  const PASSES = [820, 740, 680, 620, 580, 540, 520, 500];
  const TIME = PASSES.reduce((sum, ms) => sum + ms, 0);
  const PERFECT = 0.06, GOOD = 0.17; // 가운데에서 이만큼 안이면 완벽(3점), 좋아(1점). 바의 길이가 1
  // 시작하고 ms가 지났을 때 표시의 자리. pass: 몇 번째로 지나가는 중인지
  function place(ms) {
    let pass = 0;
    while (pass < PASSES.length - 1 && ms >= PASSES[pass]) ms -= PASSES[pass++];
    const x = Math.max(0, Math.min(1, ms / PASSES[pass]));
    return { pass, x: pass % 2 ? 1 - x : x };
  }
  // near: 가운데에 가까운 정도(0~1). 점수가 같을 때 더 정확한 쪽을 가린다.
  function grade(x) {
    const off = Math.abs(x - 0.5);
    return { gain: off <= PERFECT ? 3 : off <= GOOD ? 1 : 0, near: Math.max(0, 1 - off / GOOD) };
  }
  // 컴퓨터가 누를 자리를 미리 정해 둔다. 시각을 주면 그때까지의 점수를 알려 준다.
  function computer(rand = Math.random) {
    let from = 0;
    const presses = PASSES.map((ms, pass) => {
      const luck = rand(), off = (luck < 0.45 ? rand() * PERFECT : luck < 0.8 ? PERFECT + rand() * (GOOD - PERFECT) : GOOD + 0.02 + rand() * 0.12) * (rand() < 0.5 ? -1 : 1);
      const press = { when: from + ms * (0.5 + off), at: 0.5 + (pass % 2 ? -off : off) };
      from += ms;
      return press;
    });
    return (time) => {
      const past = presses.filter((p) => p.when <= time);
      return { points: past.reduce((sum, p) => sum + score(grade(p.at)), 0), at: past.at(-1)?.at, done: time >= TIME };
    };
  }
  const score = ({ gain, near }) => gain + near / 100;
  return { PASSES, TIME, PERFECT, GOOD, MOST: PASSES.length * 3.01, place, grade, score, computer };
})();

// stage: 전투 화면, onHit(gain): 누군가 눌렀을 때
function buildClash(root, { stage, onHit, calm }) {
  const IN = 300, OUT = 1800, READY = 3050; // 배너가 들어오고, 나가고, 바가 움직이기 시작하는 시각(ms)
  const WIDE = 1696, SLOPE = 0.121; // 배너 그림의 너비와 기울기. 영역 전개 배너와 같다
  const make = (tag, name, ...inside) => { const el = document.createElement(tag); el.className = name; el.append(...inside); return el; };
  const clamp = (x) => Math.max(0, Math.min(1, x));

  const bands = make('div', 'bands'), white = make('div', 'clash-white'), base = make('div', 'base'), seamLine = make('canvas', 'seam');
  const sides = [0, 1].map((i) => { const name = make('b', ''), points = make('strong', ''); return { name, points, box: make('div', `side s${i}`, name, points) }; });
  const timer = make('div', 'timer'), top = make('div', 'top', sides[0].box, timer, sides[1].box);
  const cursor = make('i', 'cursor'), track = make('div', 'track', make('i', 'good'), make('i', 'perfect'), cursor), note = make('p', 'note');
  const pads = [0, 1].map((i) => { const pad = make('button', `pad p${i}`, make('span', '')); pad.type = 'button'; return pad; });
  track.style.setProperty('--good', Clash.GOOD * 200 + '%');
  track.style.setProperty('--perfect', Clash.PERFECT * 200 + '%');
  const board = make('div', 'board', top, track, note);
  root.append(base, seamLine, board, bands, ...pads);
  stage.append(white); // 맞대결 화면이 닫힌 뒤에도 하얀 빛이 남아서 사라진다

  let now = null; // 지금 맞대결 { start, ... }
  const flashWhite = (ms) => { if (!calm) white.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); };

  // ── 배너 ──
  // art: 띠 안에 넣을 그림, 단위는 원래 그림의 점
  function layBands(arts) {
    const w = root.clientWidth, h = root.clientHeight, unit = w / WIDE, half = Math.min(201, 0.215 * h / unit), edge = 10;
    const middle = (x) => WIDE * 0.2 - SLOPE * (x - WIDE / 2);
    const strip = (r) => 'polygon(' + [[0, -r], [WIDE, -r], [WIDE, r], [0, r]].map(([x, dy]) => `${x / WIDE * 100}% ${(middle(x) + dy) / WIDE * 250}%`).join(',') + ')';
    bands.replaceChildren(...arts.map((art, i) => {
      const inner = make('div', 'inner', ...art), outer = make('div', 'edge', inner), x = i ? 1128 : 565;
      outer.style.clipPath = strip(half);
      inner.style.clipPath = strip(half - edge);
      const svg = `<svg viewBox="0 0 ${WIDE} ${WIDE * 0.4}" aria-hidden="true">${[-1, 1].map((k) => `<line x2="${WIDE}" y1="${middle(0) + k * (half - edge)}" y2="${middle(WIDE) + k * (half - edge)}"/>`).join('')}<text x="${x}" y="${middle(x) + half}">${i ? '전개' : '영역'}</text></svg>`;
      const band = make('div', `band b${i}`, outer);
      band.insertAdjacentHTML('beforeend', svg);
      band.style.top = h / 2 + (i ? 1 : -1) * (half - edge / 2) * unit + 'px';
      return band;
    }));
    [...bands.children].forEach((band, i) => {
      const far = (k) => `translate(${k * 112}%, calc(-50% + ${-k * 112 * SLOPE * 2.5}%))`, rest = 'translate(0, -50%)', way = i ? 1 : -1;
      const total = OUT + 300;
      band.animate(calm ? [{ transform: rest, opacity: 0 }, { transform: rest, opacity: 1, offset: 0.1 }, { transform: rest, opacity: 1, offset: 0.86 }, { transform: rest, opacity: 0 }] : [
        { transform: far(way), easing: 'cubic-bezier(.1, .8, .3, 1)' }, { transform: rest, offset: IN / total },
        { transform: rest, offset: OUT / total, easing: 'cubic-bezier(.7, 0, .9, .4)' }, { transform: far(-way) },
      ], { duration: total, fill: 'forwards' });
      if (!calm) {
        band.querySelector('.inner').animate([{ scale: 1 }, { scale: 1.05 }], { duration: total, fill: 'forwards' });
        band.querySelector('text').animate([{ opacity: 0, transform: 'scale(1.7)' }, { opacity: 1, transform: 'none' }], { duration: 170, delay: IN + 40 + i * 150, fill: 'both', easing: 'cubic-bezier(.2, .8, .3, 1.2)' });
      }
    });
  }

  // ── 두 영역의 경계: 하얗게 튀는 번개 ──
  const ink = seamLine.getContext('2d');
  function drawSeam(force) {
    const w = seamLine.width = 160, h = seamLine.height = 360;
    ink.lineJoin = 'round';
    ink.fillStyle = '#fff';
    const glow = ink.createLinearGradient(0, 0, w, 0);
    [[0, 0], [0.42, 0.25], [0.5, 0.95], [0.58, 0.25], [1, 0]].forEach(([at, a]) => glow.addColorStop(at, `rgba(255, 255, 255, ${a})`));
    ink.fillStyle = glow;
    ink.fillRect(0, 0, w, h);
    ink.shadowColor = '#bfe9ff';
    ink.shadowBlur = 12;
    for (let k = 0; k < (calm ? 1 : 4); k++) {
      ink.beginPath();
      const reach = k ? 14 + 26 * force : 5;
      for (let y = -10; y <= h + 24; y += 12 + Math.random() * 16) ink.lineTo(w / 2 + (calm ? 0 : (Math.random() - 0.5) * 2 * reach), y);
      ink.lineWidth = k ? 1.5 : 6;
      ink.strokeStyle = k > 2 ? '#10142a' : '#fff';
      ink.stroke();
    }
  }

  // ── 누르기 ──
  function mark(side, x) {
    const line = make('i', `mark m${side}`);
    line.style.left = x * 100 + '%';
    track.append(line);
    setTimeout(() => line.remove(), 700);
  }
  function tell(side, gain) {
    const word = make('em', gain === 3 ? 'best' : gain ? 'nice' : 'miss', gain === 3 ? '완벽! +3' : gain ? '좋아! +1' : '빗나감');
    sides[side].box.append(word);
    setTimeout(() => word.remove(), 600);
    onHit(gain);
  }
  function press(side) {
    if (!now || now.over) return;
    const time = performance.now() - now.start - READY;
    if (time < 0 || time >= Clash.TIME) return;
    const { pass, x } = Clash.place(time);
    if (now.used[side] === pass) return; // 한 번 지나갈 때 한 번만. 마구 눌러도 소용없다
    now.used[side] = pass;
    const result = Clash.grade(x);
    now.points[side] += Clash.score(result);
    mark(side, x);
    tell(side, result.gain);
    if (!now.two) now.onPress(now.points[0], x);
  }
  pads.forEach((pad, side) => pad.addEventListener('pointerdown', (event) => { event.preventDefault(); press(side); }));
  window.addEventListener('keydown', (event) => {
    if (!now) return;
    const side = now.two ? { KeyA: 0, KeyL: 1 }[event.code] : ['Space', 'Enter', 'KeyA'].includes(event.code) ? 0 : undefined;
    if (side === undefined) return;
    event.preventDefault();
    if (!event.repeat) press(side);
  });

  function close() {
    if (now?.win) flashWhite(450);
    root.hidden = true;
    bands.replaceChildren();
    now = null;
  }
  return {
    get active() { return !!now; },
    // 두 영역으로 나눠서 그려야 하는지. 배너가 다 들어온 다음부터
    get split() { return !!now && performance.now() - now.start > IN; },
    get kinds() { return now.kinds; },
    get seam() { return now.seam; },
    get age() { return performance.now() - now.start; },
    // names, kinds(영역의 종류): [왼쪽, 오른쪽], arts: [위, 아래] 띠에 넣을 그림들, two: 두 사람이 한 화면에서 누른다, rival(ms): 아니면 상대의 { points, at, done }
    // patient: 상대가 끝날 때까지 기다린다, onPress(점수, 자리), onOver(점수)
    // 끝나면 [왼쪽 점수, 오른쪽 점수], 그만두면 null
    start(options) {
      close();
      root.hidden = false;
      root.classList.toggle('two', options.two);
      root.classList.remove('playing', 'won');
      root.style.setProperty('--stage', stage.clientHeight + 'px');
      root.style.setProperty('--from', stage.offsetLeft + 'px');
      root.style.setProperty('--wide', stage.clientWidth + 'px');
      now = { ...options, start: performance.now(), points: [0, 0], used: [-1, -1], seam: 0.5, over: false, last: performance.now() };
      sides.forEach(({ name, box }, i) => { name.textContent = options.names[i]; box.querySelectorAll('em').forEach((el) => el.remove()); });
      pads.forEach((pad, i) => {
        pad.hidden = !options.two && i === 1;
        pad.firstChild.textContent = !options.two ? '지금! 누르기' : `${options.names[i]} 누르기 (${i ? 'L' : 'A'})`;
      });
      note.textContent = '표시가 가운데에 올 때 누르세요!';
      timer.textContent = '준비';
      layBands(options.arts);
      flashWhite(350);
      return new Promise((resolve) => { now.resolve = resolve; });
    },
    // 화면을 그릴 때마다 부른다.
    frame() {
      if (!now) return;
      const clock = performance.now(), time = clock - now.start - READY, gap = clock - now.last;
      now.last = clock;
      root.classList.toggle('playing', clock - now.start > OUT);
      if (!now.two && time >= 0) {
        const news = now.rival(time);
        if (news && news.points !== now.points[1]) {
          const gain = Math.round(news.points - now.points[1]);
          now.points[1] = news.points;
          if (Number.isFinite(news.at)) mark(1, news.at);
          tell(1, gain >= 3 ? 3 : gain > 0 ? 1 : 0);
        }
        now.rivalDone = !!news?.done;
      }
      sides.forEach(({ points }, i) => { points.textContent = Math.floor(now.points[i] + 1e-6); });
      cursor.style.left = Clash.place(Math.max(0, Math.min(Clash.TIME - 1, time))).x * 100 + '%';
      if (time >= 0 && !now.over) timer.textContent = (Math.max(0, Clash.TIME - time) / 1000).toFixed(1);
      if (now.win) { // 이긴 쪽의 영역이 화면을 덮는다
        const k = clamp((clock - now.win.start) / 620), to = now.win.side === 0 ? 1.12 : -0.12;
        now.seam = now.win.from + (to - now.win.from) * k * k * k;
        if (k === 1) now.win.done(); // 닫는 것은 게임이 화면을 이어받을 때(stop)
      } else {
        const goal = 0.5 + 0.34 * Math.tanh((now.points[0] - now.points[1]) / 7);
        now.seam += (goal - now.seam) * (1 - Math.exp(-gap / 160));
      }
      seamLine.style.left = stage.offsetLeft + now.seam * stage.clientWidth + 'px';
      if (clock - now.start > IN) drawSeam(now.win ? 1 : clamp(time / Clash.TIME));
      if (time >= Clash.TIME && !now.over) {
        now.over = true;
        timer.textContent = '끝!';
        note.textContent = now.patient ? '' : '결과를 기다리는 중…';
        now.onOver(now.points[0]);
      }
      if (now.over && now.resolve && (now.two || !now.patient || now.rivalDone || time > Clash.TIME + 15000)) {
        const { resolve } = now;
        now.resolve = null;
        resolve([...now.points]);
      }
    },
    // 결과가 나왔다. scores: 확정된 [왼쪽, 오른쪽] 점수
    finish(side, scores) {
      if (!now) return Promise.resolve();
      now.points = [...scores];
      now.over = true;
      timer.textContent = '끝!';
      note.textContent = `${now.names[side]}의 영역이 이겼다!`;
      root.classList.add('won');
      return new Promise((done) => { now.win = { side, from: now.seam, start: performance.now() + 550, done }; });
    },
    stop() {
      const resolve = now?.resolve, done = now?.win?.done;
      close();
      resolve?.(null);
      done?.();
    },
  };
}
