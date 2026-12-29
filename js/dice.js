'use strict';
// 주사위 영역에서 화면 위에 뜨는 주사위 3개. 규칙은 모르고, 보여 주기와 굴릴 주사위 고르기만 맡는다.
function buildDice(box) {
  const make = (tag, className, text) => Object.assign(document.createElement(tag), { className: className ?? '', textContent: text ?? '' });
  // 눈이 찍히는 자리 (3x3 칸의 번호)
  const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  // n이 앞에 오게 돌리는 각도 [X, Y]
  const TURN = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
  const row = make('div', 'row');
  box.append(row);
  const chosen = new Set();
  let picking = false;

  const dice = [0, 1, 2].map((i) => {
    const button = make('button', 'die'), hop = make('span', 'hop'), cube = make('span', 'cube'), label = make('small');
    button.type = 'button';
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const side = make('span', `side s${n}`);
      for (let k = 0; k < 9; k++) side.append(make('i', PIPS[n].includes(k) ? 'pip' : ''));
      cube.append(side);
    }
    hop.append(cube, make('span', 'empty', '?'));
    button.append(hop, label);
    button.onclick = () => {
      if (!picking || !die.value) return; // 아직 던지지 않은 주사위는 늘 굴린다
      if (chosen.has(i)) chosen.delete(i);
      else chosen.add(i);
      draw();
    };
    row.append(button);
    const die = { button, hop, cube, label, value: 0, spins: 0 };
    return die;
  });

  function draw() {
    dice.forEach(({ button, label, value }, i) => {
      const roll = picking && (!value || chosen.has(i));
      button.disabled = !picking;
      button.classList.toggle('blank', !value);
      button.classList.toggle('roll', roll);
      button.setAttribute('aria-pressed', roll);
      button.setAttribute('aria-label', `주사위 ${value || '아직 안 나옴'}${picking ? (roll ? ', 굴리기' : ', 그대로 두기') : ''}`);
      label.textContent = picking ? (roll ? '굴리기' : '그대로') : '';
    });
    box.classList.toggle('picking', picking);
  }
  // 값을 보여 준다. rolled에 든 주사위는 굴러서 멈춘다.
  function show(values, rolled = []) {
    box.hidden = false;
    box.classList.remove('won');
    values.forEach((value, i) => {
      const die = dice[i];
      die.value = value;
      if (!value) return;
      if (rolled.includes(i)) die.spins += 2;
      const [x, y] = TURN[value], turn = die.spins * 360;
      die.cube.style.transitionDuration = rolled.includes(i) ? `${800 + i * 130}ms` : '0s';
      die.cube.style.transform = `rotateX(${x + turn}deg) rotateY(${y + turn}deg)`;
      if (rolled.includes(i)) die.hop.animate([{ translate: '0 0' }, { translate: '0 -45%', offset: 0.35 }, { translate: '0 0', offset: 0.72 }, { translate: '0 -9%', offset: 0.85 }, { translate: '0 0' }], { duration: 800 + i * 130 });
    });
    draw();
  }
  return {
    ROLL_MS: 1100,
    show,
    // 던지기: 위에서 떨어지며 나타난다
    drop(values) {
      show(values.map(() => 0));
      box.getBoundingClientRect(); // 빈 모습을 먼저 그려야 굴러가는 것이 보인다
      show(values, values.flatMap((value, i) => (value ? [i] : [])));
    },
    // 굴릴 주사위를 고르게 한다. start: 처음에 골라 둘 주사위들
    pick(start) {
      chosen.clear();
      start.forEach((i) => chosen.add(i));
      picking = true;
      draw();
    },
    // 고르기를 끝내고 고른 번호들을 돌려준다.
    done() {
      if (!picking) return undefined;
      picking = false;
      draw();
      return [...chosen];
    },
    win() { box.classList.add('won'); },
    hide() {
      picking = false;
      box.hidden = true;
      draw();
    },
  };
}
