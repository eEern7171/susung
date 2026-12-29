'use strict';
// 영역 맞대결: 비스듬한 배너 두 개 → 5초 타이밍 바 → 하얗게 덮인 화면.
// 화면과 점수만 맡는다. 누가 맞서는지, 이기면 어떻게 되는지는 모른다. 자리는 0이 왼쪽, 1이 오른쪽이다.
const Clash = (() => {
  // 표시가 바를 한 번 지나가는 시간(ms). 점점 빨라지고, 모두 더하면 5초다.
  const PASSES = [820, 740, 680, 620, 580, 540, 520, 500];
  const TIME = PASSES.reduce((sum, ms) => sum + ms, 0);
  const LEAST = 480; // 다음 칸까지 걸리는 가장 짧은 시간
  const PERFECT = 0.06, GOOD = 0.17; // 칸의 가운데에서 이만큼 안이면 완벽(3점), 좋아(1점). 바의 길이가 1
  const LAST = 0.45; // 끝날 때 칸의 크기. 처음은 1이고 5초 동안 고르게 작아진다
  const size = (ms) => 1 - (1 - LAST) * Math.max(0, Math.min(1, ms / TIME));
  // 시작하고 ms가 지났을 때 표시의 자리. pass: 몇 번째로 지나가는 중인지
  function place(ms) {
    let pass = 0;
    while (pass < PASSES.length - 1 && ms >= PASSES[pass]) ms -= PASSES[pass++];
    const x = Math.max(0, Math.min(1, ms / PASSES[pass]));
    return { pass, x: pass % 2 ? 1 - x : x };
  }
  // 파란 칸은 제자리에서 왔다갔다하다가, 표시가 지나가면 다른 곳으로 옮겨 간다.
  // 칸 하나: { base, reach, beat, phase, from, enter, when, until }. from: 나타나는 시각, enter~until: 표시가 칸 안에 있는 동안, when: 한가운데를 지나는 시각
  const spot = (aim, ms) => aim.base + aim.reach * Math.sin(aim.beat * ms + aim.phase); // 그때 칸의 가운데
  // seed가 같으면 늘 같다. 이어 놓다가 막히면 처음부터 다시 놓아서 칸이 7개보다 적지 않게 한다.
  function aims(seed) {
    let n = seed >>> 0;
    const rand = () => { n = (n + 0x6d2b79f5) >>> 0; let t = Math.imul(n ^ (n >>> 15), n | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let best = [];
    for (let i = 0; i < 40 && best.length < 7; i++) {
      const list = line(rand);
      if (list.length > best.length) best = list;
    }
    return best;
  }
  function line(rand) {
    const list = [];
    for (let before = { when: 0, until: 0, x: -1 }; ;) {
      let next = null;
      for (let i = 0; i < 200 && !next; i++) {
        const reach = 0.08 + rand() * 0.07, room = GOOD + reach;
        const aim = { reach, base: room + rand() * (1 - 2 * room), beat: Math.PI * 2 / (600 + rand() * 280), phase: rand() * Math.PI * 2, from: before.until };
        if (Math.abs(spot(aim, aim.from) - before.x) < 0.16) continue;
        const gap = (ms) => place(ms).x - spot(aim, ms);
        let t = aim.from;
        while (t < TIME && Math.abs(gap(t)) > GOOD * size(t)) t += 4;
        const side = Math.sign(gap(t));
        aim.enter = t;
        while (t < TIME && Math.abs(gap(t)) <= GOOD * size(t)) { t += 4; if (!aim.when && Math.sign(gap(t)) !== side) aim.when = t; }
        aim.until = t;
        // 알아보고 누를 틈이 있고, 표시가 칸을 제대로 가로질러야 한다
        const wait = aim.when - before.when, inside = aim.until - aim.enter;
        if (t < TIME && aim.when && Math.sign(gap(t)) !== side && aim.enter - aim.from >= 200 && inside >= 110 * size(aim.when) && inside <= 380 * size(aim.when) && wait >= LEAST && wait <= LEAST + 260 + i * 5) next = aim;
      }
      if (!next) return list;
      list.push(next);
      before = { when: next.when, until: next.until, x: spot(next, next.until) };
    }
  }
  // 표시가 x, 칸의 가운데가 middle일 때 ms에 누르면 얻는 점수
  function grade(x, middle, ms) {
    const off = Math.abs(x - middle) / size(ms);
    return off <= PERFECT ? 3 : off <= GOOD ? 1 : 0;
  }
  // 컴퓨터가 누를 자리를 미리 정해 둔다. 칸이 작아질수록 컴퓨터도 더 자주 빗나간다. 시각을 주면 그때까지의 점수를 알려 준다.
  function computer(list, rand = Math.random) {
    const presses = list.map((aim) => {
      const luck = rand() / size(aim.when), off = (luck < 0.36 ? rand() * PERFECT : luck < 0.75 ? PERFECT + rand() * (GOOD - PERFECT) : GOOD + 0.01 + rand() * 0.06) * (rand() < 0.5 ? -1 : 1);
      const time = Math.min(TIME - 1, aim.when + (off < 0 ? aim.when - aim.enter : aim.until - aim.when) * off / GOOD), at = place(time).x;
      return { when: time, at, points: grade(at, spot(aim, time), time) };
    });
    return (time) => {
      const past = presses.filter((p) => p.when <= time);
      return { points: past.reduce((sum, p) => sum + p.points, 0), at: past.at(-1)?.at, done: time >= TIME };
    };
  }
  return { PASSES, TIME, PERFECT, GOOD, MOST: Math.ceil(TIME / LEAST) * 3, place, spot, size, aims, grade, computer };
})();

// stage: 전투 화면, onHit(gain): 누군가 눌렀을 때
function buildClash(root, { stage, onHit, calm }) {
  const IN = 300, OUT = 1800, READY = 3050, LATE = 130; // 배너가 들어오고, 나가고, 바가 움직이기 시작하는 시각(ms), 칸이 옮겨 간 뒤에도 앞 칸으로 치는 시간
  const WIDE = 1696, SLOPE = 0.121; // 배너 그림의 너비와 기울기. 영역 전개 배너와 같다
  const make = (tag, name, ...inside) => { const el = document.createElement(tag); el.className = name; el.append(...inside); return el; };
  const clamp = (x) => Math.max(0, Math.min(1, x));

  const bands = make('div', 'bands'), white = make('div', 'clash-white'), base = make('div', 'base'), seamLine = make('canvas', 'seam');
  const sides = [0, 1].map((i) => { const name = make('b', ''), points = make('strong', ''); return { name, points, box: make('div', `side s${i}`, name, points) }; });
  const timer = make('div', 'timer'), top = make('div', 'top', sides[0].box, timer, sides[1].box);
  const cursor = make('i', 'cursor'), zone = make('div', 'zone', make('i', 'good'), make('i', 'perfect')), track = make('div', 'track', zone, cursor), note = make('p', 'note');
  const pads = [0, 1].map((i) => { const pad = make('button', `pad p${i}`, make('span', '')); pad.type = 'button'; return pad; });
  const board = make('div', 'board', top, track, note);
  root.append(base, seamLine, board, bands, ...pads);
  stage.append(white); // 맞대결 화면이 닫힌 뒤에도 하얀 빛이 남아서 사라진다

  let now = null; // 지금 맞대결 { start, ... }
  const flashWhite = (ms, from = 0.9) => { if (!calm) white.animate([{ opacity: from }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); };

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
    const { x } = Clash.place(time);
    let k = now.aims.findIndex((aim) => time <= aim.until);
    if (k < 0) k = now.aims.length;
    if (k > 0 && time < now.aims[k - 1].until + LATE) k--; // 조금 늦게 누른 것이 다음 칸까지 날리지 않게 한다
    if (k >= now.aims.length || now.used[side] >= k) return; // 칸마다 한 번만. 마구 눌러도 소용없다
    now.used[side] = k;
    const gain = Clash.grade(x, Clash.spot(now.aims[k], time), time);
    now.points[side] += gain;
    mark(side, x);
    tell(side, gain);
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

  // k번째 파란 칸을 그 시각의 자리와 크기로 놓는다. 더 없으면 숨긴다.
  function moveZone(k, time) {
    const aim = now.aims[k];
    if (aim) {
      zone.style.left = Clash.spot(aim, time) * 100 + '%';
      zone.style.setProperty('--good', Clash.GOOD * 200 * Clash.size(time) + '%');
      zone.style.setProperty('--perfect', Clash.PERFECT * 200 * Clash.size(time) + '%');
    }
    if (now.zone === k) return;
    now.zone = k;
    zone.hidden = !aim;
    if (!aim) return;
    if (!calm && k > 0) zone.animate([{ transform: 'scale(.55, 1.35)', filter: 'brightness(2.2)' }, { transform: 'none', filter: 'none' }], { duration: 150, easing: 'ease-out' });
  }

  function close() {
    if (now?.win) flashWhite(500, 1);
    white.style.opacity = '';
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
    // seed: 칸의 자리를 정한다. 같은 값이면 두 기기에서 같은 자리에 나온다
    // patient: 상대가 끝날 때까지 기다린다, onPress(점수, 자리), onOver(점수)
    // 끝나면 [왼쪽 점수, 오른쪽 점수], 그만두면 null
    start(options) {
      close();
      root.hidden = false;
      root.classList.toggle('two', options.two);
      root.classList.remove('playing', 'over');
      root.style.setProperty('--stage', stage.clientHeight + 'px');
      root.style.setProperty('--from', stage.offsetLeft + 'px');
      root.style.setProperty('--wide', stage.clientWidth + 'px');
      now = { ...options, aims: Clash.aims(options.seed), zone: -1, start: performance.now(), points: [0, 0], used: [-1, -1], seam: 0.5, over: false, last: performance.now() };
      sides.forEach(({ name, box }, i) => { name.textContent = options.names[i]; box.querySelectorAll('em').forEach((el) => el.remove()); });
      pads.forEach((pad, i) => {
        pad.hidden = !options.two && i === 1;
        pad.firstChild.textContent = !options.two ? '지금! 누르기' : `${options.names[i]} 누르기 (${i ? 'L' : 'A'})`;
      });
      note.textContent = '표시가 하늘색 칸에 올 때 누르세요!';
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
          const gain = news.points - now.points[1];
          now.points[1] = news.points;
          if (Number.isFinite(news.at)) mark(1, news.at);
          tell(1, gain >= 3 ? 3 : gain > 0 ? 1 : 0);
        }
        now.rivalDone = !!news?.done;
      }
      sides.forEach(({ points }, i) => { points.textContent = now.points[i]; });
      cursor.style.left = Clash.place(Math.max(0, Math.min(Clash.TIME - 1, time))).x * 100 + '%';
      const next = now.aims.findIndex((aim) => time <= aim.until);
      moveZone(next < 0 ? now.aims.length : next, time);
      if (time >= 0 && !now.over) timer.textContent = (Math.max(0, Clash.TIME - time) / 1000).toFixed(1);
      if (now.win) { // 이긴 쪽으로 밀리면서 화면이 하얘진다
        const k = clamp((clock - now.win.start) / 480), to = now.win.side === 0 ? 0.95 : 0.05;
        now.seam = now.win.from + (to - now.win.from) * k * k;
        white.style.opacity = k * k * (3 - 2 * k);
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
    // 결과가 나왔다. scores: 확정된 [왼쪽, 오른쪽] 점수, tie: 동점이면 승부를 가른 [왼쪽, 오른쪽] 체력+주력
    finish(side, scores, tie) {
      if (!now) return Promise.resolve();
      now.points = [...scores];
      now.over = true;
      timer.textContent = '끝!';
      note.textContent = tie ? `동점! 남은 체력+주력 ${tie[0]} : ${tie[1]}` : '';
      root.classList.add('over');
      return new Promise((done) => { now.win = { side, from: now.seam, start: performance.now() + (tie ? 1700 : 450), done }; });
    },
    stop() {
      const resolve = now?.resolve, done = now?.win?.done;
      close();
      resolve?.(null);
      done?.();
    },
  };
}
