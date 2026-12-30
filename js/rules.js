// 전투 규칙. 화면(3D) 코드는 여기에 넣지 않는다.
// 온라인 멀티를 만들 때 서버가 이 파일을 그대로 실행해서 결과를 결정한다.
(function (root) {
  'use strict';

  // ── 밸런스 숫자: 여기만 바꿔도 게임이 달라진다 ──────────────
  const CONFIG = {
    maxHp: 200,         // 최대 체력 (캐릭터에 maxHp가 있으면 그 값)
    maxEnergy: 100,     // 주력 최대치
    startEnergy: 40,
    energyPerTurn: 10,  // 내 차례가 올 때마다 회복 (캐릭터에 regen이 있으면 그 값)
    secondBonus: 20,    // 나중에 시작하는 쪽이 더 받는 주력
    healUses: 3,        // 한 판에 회복할 수 있는 횟수. 회복만 하면서 버티지 못하게 한다
    critChance: 0.1,
    critMultiplier: 1.5,
    domainPower: 1.5,   // 영역 전개 중에 내 공격이 세지는 비율
    confuseChance: 0.2, // 혼돈에 걸린 채 공격하면 헷갈려서 자신을 때릴 확률
    confuseDamage: 10,  // 그때 스스로 입는 피해
    maxSight: 100,      // 시력 최대치
    sightFill: 1 / 4,   // 상대에게 준 피해 1마다 차는 시력
    maxLuck: 100,       // 행운 최대치
    luckyDice: 0.3,     // 행운이 가득할 때 영역을 펼치면, 굴린 주사위가 이 확률로 남겨 둔 주사위와 같은 숫자로 나온다
    bleedDamage: 7,     // 출혈에 걸린 사람의 차례가 올 때마다 입는 피해
    feverTurns: 4,      // 잭팟이 이어지는 내 차례의 수
    feverPower: 1.5,    // 잭팟 동안 공격이 세지는 배수
    feverBalls: 2,      // 잭팟 동안 한 번에 던지는 탁구공의 수
    feverCrit: 0.5,     // 잭팟 동안 탁구공의 흑섬 확률
    jackpotHeal: 40,    // 잭팟이 터지자마자 회복하는 체력
    feverHeal: 10,      // 잭팟 동안 내 차례가 올 때마다 회복하는 체력
  };

  const COMMON = {
    charge: { name: '주력 모으기', kind: 'charge', cost: 0, gain: 40, desc: '주력 +40' },
    heal: { name: '회복', kind: 'heal', cost: 0, heal: 25, desc: '체력 +25' },
  };

  // 행운이 있는 캐릭터가 던지는 탁구공. 색마다 나올 확률, 차는 행운, 피해. 뒤로 갈수록 드물고 세다
  const BALLS = [
    { id: 'white', name: '하얀', chance: 0.5, luck: 5, power: 6 },
    { id: 'yellow', name: '노란', chance: 0.3, luck: 10, power: 9 },
    { id: 'red', name: '빨간', chance: 0.15, luck: 20, power: 14 },
    { id: 'green', name: '초록', chance: 0.05, luck: 40, power: 22 },
  ];

  // regen: 내 차례가 올 때마다 회복하는 주력, gain: 주력 모으기로 얻는 주력 (없으면 모두와 같다)
  // passives: 늘 켜져 있는 능력. 효과는 옆의 값으로 낸다(skin은 maxHp, luck은 luck, focus는 focus, sight는 sight, body는 body). 없으면 설명 화면에 '준비 중'으로 나온다
  // shield: 영역이 이어지는 동안 받는 피해가 이만큼 줄어든다
  // accuracy: 맞을 확률(1이면 꼭 맞는다), absorb: 맞히면 내가 잃은 체력에서 회복하는 비율, noCrit: 치명타가 터지지 않는다, domainCrit: 내 영역 안에서는 꼭 터진다, blows: 때리는 횟수(한 대마다 피해와 치명타를 따로 정한다), critChance: 이 기술만의 치명타 확률, confuse: 맞은 상대가 혼돈에 걸리는 턴, bleed: 맞은 상대가 출혈에 걸리는 턴(다시 맞으면 처음부터 센다)
  // dice: 주사위 영역. 안에서 rolls 기술을 쓰면 고른 주사위도 굴린다. 3개가 같으면 영역이 깨지고 잭팟(fever)이 터진다
  // balls: 던질 때마다 BALLS에서 하나를 뽑아 행운이 찬다, luck: 쓰면 차는 행운, needLuck: 이만큼 행운이 있어야 쓸 수 있다. 영역이 잭팟 없이 사라지면 행운이 절반이 된다
  // returns: 마지막으로 쓴 뒤부터 받은 피해(stored)의 이만큼을 돌려준다, most: 돌려주는 피해의 최대, recoil: 쓴 사람도 이만큼을 입는다 (체력은 1까지만 줄고, 받은 피해로 쌓이지 않는다), selfHurt: 쓴 사람이 늘 입는 피해 (마찬가지로 체력은 1까지만 준다)
  // seals: 상대의 스킬 하나를 무작위로 골라 상대의 차례로 이만큼 잠근다(players[].sealed), rest: 쓴 다음 내 차례로 이만큼 지나야 다시 쓸 수 있다(players[].rest)
  // sight: 시력 게이지가 가득할 때 흑섬 확률에 더해지는 값. 게이지는 상대에게 준 피해만큼 차고, sightCost가 있는 기술을 쓰면 그만큼 줄어든다
  // body: 거인일 때의 최대 체력(maxHp)과 회복량(heal), 변신하는 순간 회복하는 체력(rise)
  // giant: 초대형 거인으로 변신하는 차례 수. titan: true: 거인일 때만 쓰는 기술 (거인일 때는 다른 기술을 쓸 수 없다)
  // luck: true: 행운 게이지가 있는 캐릭터, focus: 흑섬(치명타)을 터뜨릴 때마다 얻는 주력. 연타는 한 대마다 따로 얻는다
  // 여기 숫자를 바꾸면 patches.js(버프·너프 기록)에도 한 줄 적는다
  const FIGHTERS = [
    {
      name: '양형우', maxHp: 300, gain: 30, passives: { skin: { name: '두꺼운 피부' } },
      skills: {
        punch: { name: '매콤 펀치', kind: 'melee', cost: 0, power: 10, accuracy: 1, domainCrit: true, desc: '피해 10' },
        devour: { name: '포식', kind: 'bite', cost: 30, power: 20, accuracy: 1, absorb: 0.05, noCrit: true, desc: '피해 20, 잃은 체력의 5% 회복' },
        blast: { name: '대폭발', kind: 'ultimate', cost: 80, returns: 0.25, most: 50, recoil: 0.25, accuracy: 1, noCrit: true, desc: '받은 피해의 25%를 돌려주고 나도 조금 다쳐요' },
        domain: { name: '영역 전개', kind: 'domain', cost: 100, power: 10, accuracy: 1, turns: 3, shield: 0.5, desc: '피해 10, 3턴간 공격 1.5배, 받는 피해 50% 감소' },
      },
    },
    {
      name: '유경빈', gain: 30,
      skills: {
        punch: { name: '지건', kind: 'jab', cost: 0, power: 12, accuracy: 1, desc: '피해 12' },
        frenzy: { name: '지랄하기', kind: 'frenzy', cost: 30, power: 25, accuracy: 1, noCrit: true, confuse: 2, desc: '피해 25, 2턴간 혼돈' },
        gnaw: { name: '깨물기', kind: 'gnaw', cost: 40, power: 18, accuracy: 1, noCrit: true, bleed: 3, desc: '피해 18, 3턴간 출혈' },
        riposte: { name: '응수', kind: 'riposte', cost: 70, power: 65, accuracy: 1, desc: '피해 65' },
      },
    },
    {
      name: '유현민', regen: 5, gain: 20, focus: 5, sight: 0.1, passives: { focus: { name: '몰입' }, sight: { name: '시력' } },
      skills: {
        onetwo: { name: '원 투', kind: 'onetwo', cost: 0, power: 6, blows: 2, critChance: 0.15, accuracy: 1, desc: '피해 6씩 2번' },
        dempsey: { name: '뎀프시롤', kind: 'dempsey', cost: 40, power: 6, blows: 6, critChance: 0.15, accuracy: 1, desc: '피해 6씩 6번' },
        tackle: { name: '어깨빵', kind: 'tackle', cost: 20, power: 26, critChance: 0.15, accuracy: 1, desc: '피해 26' },
        sneeze: { name: '재채기', kind: 'sneeze', cost: 0, sightCost: 50, power: 70, critChance: 0.25, accuracy: 1, desc: '피해 70' },
      },
    },
    {
      name: '임용현', maxHp: 300, luck: true, passives: { luck: { name: '행운' }, skin: { name: '두꺼운 피부' } },
      skills: {
        pingpong: { name: '탁구공', kind: 'ball', cost: 0, power: 6, accuracy: 1, rolls: true, balls: true, desc: '색깔에 따라 피해 6~22, 행운이 차요' },
        axel: { name: '트리플악셀', kind: 'axel', cost: 30, power: 20, accuracy: 1, rolls: true, luck: 5, desc: '피해 20, 행운 +5%' },
        snap: { name: '도촬', kind: 'snap', cost: 10, seals: 2, rest: 3, desc: '상대 스킬 하나를 2턴간 잠금' },
        domain: { name: '영역 전개', kind: 'domain', cost: 60, dice: true, turns: 5, needLuck: 50, desc: '행운 50%부터, 5턴간 주사위 영역' },
      },
    },
    {
      name: '천재영', gain: 30,
      skills: {
        kick: { name: '옆구리 차기', kind: 'kick', cost: 0, power: 12, accuracy: 1, desc: '피해 12' },
        mix: { name: '좆채', kind: 'can', cost: 40, power: 35, accuracy: 1, desc: '피해 35' },
        roller: { name: '인간 롤러', kind: 'roller', cost: 80, power: 70, selfHurt: 15, accuracy: 1, desc: '피해 70, 나도 15 다쳐요' },
      },
    },
    {
      name: '우지율', maxHp: 175, gain: 30, body: { maxHp: 250, heal: 35, rise: 20 }, passives: { body: { name: '이형의 신체' } },
      skills: {
        flick: { name: '딱밤', kind: 'flick', cost: 0, power: 3, blows: 4, accuracy: 1, desc: '피해 3씩 4번' },
        cowbell: { name: '카우벨', kind: 'cowbell', cost: 40, power: 12, blows: 3, accuracy: 1, desc: '피해 12씩 3번' },
        titan: { name: '초대형 거인', kind: 'titan', cost: 70, giant: 3, desc: '3턴간 초대형 거인으로 변신' },
        knuckle: { name: '꿀밤', kind: 'knuckle', titan: true, cost: 10, power: 35, accuracy: 1, desc: '피해 35' },
        stomp: { name: '밟기', kind: 'stomp', titan: true, cost: 30, power: 55, accuracy: 1, desc: '피해 55' },
      },
    },
  ];

  // giant: 거인으로 남은 차례 수. 거인일 때는 최대 체력과 회복량이 달라진다
  const maxHpOf = (fighter, giant = 0) => (giant > 0 && FIGHTERS[fighter].body?.maxHp) || (FIGHTERS[fighter].maxHp ?? CONFIG.maxHp);
  const maxOf = (player) => maxHpOf(player.fighter, player.giant);
  const healOf = (player) => (player.giant > 0 && FIGHTERS[player.fighter].body?.heal) || COMMON.heal.heal;
  // 이 기술 한 대의 기본 피해. 받은 피해를 돌려주는 기술은 모은 만큼이다
  const powerOf = (action, player) => (action.returns ? Math.min(action.most, Math.round(player.stored * action.returns)) : action.power);

  // 시력이 좋아서 늘어난 흑섬 확률
  const sightOf = (player) => (FIGHTERS[player.fighter].sight ?? 0) * player.sight / CONFIG.maxSight;

  // 영역이 받는 피해를 줄여 주는 비율
  const shieldOf = (player) => (player.domain > 0 ? FIGHTERS[player.fighter].skills.domain.shield ?? 0 : 0);

  // lineup: 왼쪽과 오른쪽에 서는 캐릭터의 번호
  function createBattle(seed, lineup = [0, 1]) {
    const state = {
      turn: 1,
      current: 0,   // 지금 행동할 플레이어
      winner: null, // null: 진행 중, 0 또는 1: 승자
      rng: seed >>> 0,
      players: lineup.map((fighter) => ({ fighter, hp: maxHpOf(fighter), energy: CONFIG.startEnergy, stored: 0, domain: 0, giant: 0, dice: null, luck: 0, sight: 0, aid: 0, fever: 0, confused: 0, bleed: 0, sealed: null, rest: 0, heals: CONFIG.healUses })),
    };
    state.current = random(state) < 0.5 ? 0 : 1; // 선공은 무작위
    state.players[1 - state.current].energy += CONFIG.secondBonus;
    return state;
  }

  // fighter: 캐릭터 번호 (state.players[자리].fighter)
  function getActions(fighter) {
    const { skills, gain = COMMON.charge.gain } = FIGHTERS[fighter];
    return { ...skills, ...COMMON, charge: { ...COMMON.charge, gain, desc: `주력 +${gain}` } };
  }

  // 지금 모습에서 고를 수 있는 기술인지. 거인일 때와 아닐 때 쓰는 기술이 다르다
  const fits = (action, player) => action.kind === 'charge' || action.kind === 'heal' || !!action.titan === player.giant > 0;

  function canUse(state, player, actionId) {
    const actions = getActions(state.players[player].fighter);
    return state.winner === null
      && state.current === player
      && Object.prototype.hasOwnProperty.call(actions, actionId)
      && fits(actions[actionId], state.players[player])
      && state.players[player].energy >= actions[actionId].cost
      && state.players[player].sight >= (actions[actionId].sightCost ?? 0)
      && (!actions[actionId].needLuck || state.players[player].luck >= actions[actionId].needLuck && !state.players[player].fever && !state.players[player].dice) // 주사위 영역이 열려 있거나 잭팟 동안에는 다시 펼칠 수 없다
      && (!actions[actionId].returns || powerOf(actions[actionId], state.players[player]) > 0) // 받은 피해가 있어야 돌려준다
      && state.players[player].sealed?.id !== actionId // 도촬당한 스킬
      && (!actions[actionId].rest || !state.players[player].rest)
      && (actionId !== 'heal' || state.players[player].heals > 0);
  }

  // 영역 맞대결: 상대의 영역이 열려 있을 때 나도 영역을 펼치면, 둘이 겨뤄서 이긴 쪽의 영역만 남는다. 두 영역이 함께 열려 있는 일은 없다.
  function isClash(state, actionId) {
    const foe = state.players[1 - state.current], action = getActions(state.players[state.current].fighter)[actionId];
    return !!action && action.kind === 'domain' && foe.domain > 0;
  }

  // 시드 난수: 같은 시드와 같은 명령이면 항상 같은 결과가 나온다.
  function random(state) {
    state.rng = (state.rng + 0x6d2b79f5) >>> 0;
    let t = state.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const isAttack = (action) => !['charge', 'heal', 'snap', 'titan'].includes(action.kind);

  // 가장 많이 나온 눈. 주사위가 없으면 0
  const commonest = (dice) => dice.reduce((best, n) => (dice.filter((d) => d === n).length > dice.filter((d) => d === best).length ? n : best), dice[0] ?? 0);
  // 주사위 3개를 같게 만들기 좋은 쪽: 가장 많이 나온 눈만 남기고 나머지를 굴린다. 0은 아직 던지지 않은 주사위
  function bestRoll(dice) {
    const count = (n) => dice.filter((d) => d === n).length;
    const keep = commonest(dice.filter(Boolean));
    return dice.flatMap((n, i) => (n === keep && (count(n) > 1 || dice.indexOf(n) === i) ? [] : [i]));
  }

  // 지금 차례인 플레이어의 행동 하나를 계산하고 차례를 상대에게 넘긴다.
  // 원래 state는 바꾸지 않는다.
  // picks: 주사위 영역 안에서 굴릴 주사위의 번호들(0~2). 없으면 알아서 고른다.
  // scores: 영역 맞대결에서 [0번 자리, 1번 자리]가 얻은 점수. 없으면 운으로 정한다.
  function takeTurn(oldState, actionId, picks, scores) {
    const player = oldState.current;
    if (!canUse(oldState, player, actionId)) throw new Error('사용할 수 없는 행동: ' + actionId);
    const state = JSON.parse(JSON.stringify(oldState));
    const events = [];
    const emit = (event) => events.push(Object.assign(event, {
      players: JSON.parse(JSON.stringify(state.players)),
    }));
    const hurt = (who, damage) => { who.stored += Math.min(who.hp, damage); who.hp = Math.max(0, who.hp - damage); }; // stored: 받은 피해가 쌓인다
    const halve = (who) => { who.luck = Math.floor(who.luck / 2); }; // 잭팟 없이 주사위 영역이 사라지면 행운이 절반만 남는다
    const focusUp = () => { me.energy = Math.min(CONFIG.maxEnergy, me.energy + (FIGHTERS[me.fighter].focus ?? 0)); };
    const drawBall = () => { const pull = random(state); let sum = 0; return BALLS.find((b) => pull < (sum += b.chance)) ?? BALLS[0]; };
    const finish = () => {
      state.winner = foe.hp <= 0 ? player : target;
      emit({ type: 'end', winner: state.winner });
      return { state, events };
    };

    const target = 1 - player;
    const me = state.players[player];
    const foe = state.players[target];
    const action = getActions(me.fighter)[actionId];
    const inDomain = me.domain > 0;
    const boost = (inDomain && !me.dice ? CONFIG.domainPower : 1) * (me.fever > 0 ? CONFIG.feverPower : 1); // 우주 영역이나 잭팟에서는 공격이 더 세다
    // same: 나오면 좋은 숫자. 행운이 많을 때 펼친 영역에서는 이 숫자가 더 잘 나온다
    const throwDie = (same) => (same && random(state) < me.aid ? same : 1 + Math.floor(random(state) * 6));
    // 혼돈: 공격하려다 헷갈려서 자신을 때릴 수 있다. 그러면 기술은 나가지 않고 주력도 쓰지 않는다.
    const clash = isClash(oldState, actionId);
    const flash = (action.critChance ?? CONFIG.critChance) + sightOf(me), before = foe.hp; // flash: 이번 기술의 흑섬 확률
    const see = () => { // 준 피해만큼 시력이 좋아진다. 이번에 찬 만큼을 돌려준다
      const { sight } = me;
      if (FIGHTERS[me.fighter].sight) me.sight = Math.min(CONFIG.maxSight, sight + Math.round((before - foe.hp) * CONFIG.sightFill));
      return me.sight - sight;
    };
    const slipped = !clash && me.confused > 0 && isAttack(action) && random(state) < CONFIG.confuseChance;
    if (!slipped) {
      me.energy -= action.cost;
      me.sight -= action.sightCost ?? 0;
    }
    const weaken = (damage) => Math.max(1, Math.round(damage * (1 - shieldOf(foe)))); // 상대의 영역이 피해를 줄인다

    if (slipped) {
      const damage = CONFIG.confuseDamage;
      hurt(me, damage);
      emit({ type: 'slip', player, damage });
    } else if (action.kind === 'charge') {
      me.energy = Math.min(CONFIG.maxEnergy, me.energy + action.gain);
      emit({ type: 'charge', player });
    } else if (action.kind === 'heal') {
      const amount = Math.min(healOf(me), maxOf(me) - me.hp); // 최대 체력을 넘지 않는다
      me.hp += amount;
      me.heals -= 1;
      emit({ type: 'heal', player, amount });
    } else if (action.kind === 'snap') {
      const { skills } = FIGHTERS[foe.fighter], ids = Object.keys(skills).filter((id) => fits(skills[id], foe) && (!skills[id].rest || !foe.rest)); // 어차피 쉬고 있는 스킬은 고르지 않는다
      const id = ids[Math.floor(random(state) * ids.length)];
      foe.sealed = { id, turns: action.seals };
      emit({ type: 'snap', player, target, id });
    } else if (action.kind === 'titan') {
      me.giant = action.giant;
      const healed = Math.min(FIGHTERS[me.fighter].body.rise, maxOf(me) - me.hp);
      me.hp += healed;
      emit({ type: 'titan', player, turns: action.giant, healed });
    } else if (action.kind === 'domain') {
      let won = true;
      if (clash) { // 점수가 똑같으면 남은 체력(%)과 주력을 더한 값이 큰 쪽이 이긴다. 그것도 같으면 먼저 펼친 쪽이 버틴다
        const points = [0, 1].map((i) => (Number.isFinite(scores?.[i]) ? scores[i] : random(state)));
        const tie = points[0] === points[1] ? state.players.map((p) => Math.round(p.hp / maxOf(p) * 100) + p.energy) : null;
        won = (tie ?? points)[player] > (tie ?? points)[target];
        const loser = won ? foe : me;
        if (won ? foe.dice : action.dice) halve(loser);
        Object.assign(loser, { domain: 0, dice: null });
        emit({ type: 'clash', player, target, scores: points, tie, winner: won ? player : target });
      }
      const damage = won && action.power ? weaken(action.power * (me.fever > 0 ? CONFIG.feverPower : 1)) : 0;
      if (won) me.domain = action.turns;
      if (won && action.dice) { // 두 개가 먼저 나오고, 세 번째는 처음 굴릴 때 나온다
        me.aid = CONFIG.luckyDice * (me.luck - action.needLuck) / (CONFIG.maxLuck - action.needLuck);
        const first = throwDie();
        me.dice = [first, throwDie(first), 0];
      }
      hurt(foe, damage);
      if (won) emit({ type: 'domain', player, target, damage, clash }); // clash: 맞대결에서 이겨서 펼쳐진 영역
    } else if (action.balls && me.fever > 0) { // 잭팟: 탁구공을 여러 개 던진다. 공마다 색과 흑섬이 따로 정해진다
      const hits = [];
      for (let i = 0; i < CONFIG.feverBalls; i++) {
        const ball = drawBall(), crit = random(state) < CONFIG.feverCrit;
        const damage = weaken(powerOf(ball, me) * (crit ? CONFIG.critMultiplier : 1) * boost);
        hurt(foe, damage);
        hits.push({ damage, crit, hp: foe.hp, energy: me.energy, ball: ball.id });
      }
      const last = hits[hits.length - 1];
      emit({ type: 'attack', player, target, actionId, hit: true, crit: last.crit, damage: hits.reduce((sum, h) => sum + h.damage, 0), absorbed: 0, hits, ball: last.ball, luck: 0, energy: 0 }); // 행운은 이미 가득하다
    } else if (action.blows) {
      const hits = [], { energy } = me;
      for (let i = 0; i < action.blows; i++) {
        const crit = random(state) < flash;
        const damage = weaken(action.power * (crit ? CONFIG.critMultiplier : 1) * boost);
        hurt(foe, damage);
        if (crit) focusUp();
        hits.push({ damage, crit, hp: foe.hp, energy: me.energy }); // hp, energy: 이 한 대 뒤 상대의 체력과 내 주력
      }
      const damage = hits.reduce((sum, h) => sum + h.damage, 0);
      emit({ type: 'attack', player, target, actionId, hit: true, crit: hits[hits.length - 1].crit, damage, absorbed: 0, hits, sight: see(), energy: me.energy - energy }); // energy: 몰입으로 얻은 주력
    } else {
      const ball = action.balls && drawBall(); // 이번에 나온 공
      const hit = random(state) < action.accuracy || inDomain;
      const lucky = hit && random(state) < flash;
      const crit = lucky && !action.noCrit || inDomain && !!action.domainCrit;
      let damage = 0, absorbed = 0, recoil = 0;
      if (hit) {
        damage = powerOf(ball || action, me) * (crit ? CONFIG.critMultiplier : 1) * boost;
        if (action.recoil) recoil = Math.min(me.hp - 1, Math.round(Math.round(damage) * action.recoil)); // 상대의 영역이 피해를 줄여도 그대로다
        damage = weaken(damage);
        hurt(foe, damage);
        if (action.selfHurt) recoil = Math.min(me.hp - 1, action.selfHurt);
        me.hp -= recoil;
        if (action.returns) me.stored = 0;
        if (action.absorb) {
          absorbed = Math.round((maxOf(me) - me.hp) * action.absorb);
          me.hp += absorbed;
        }
        if (action.confuse) foe.confused = action.confuse;
        if (action.bleed) foe.bleed = action.bleed;
      }
      const { luck, energy } = me;
      if (crit) focusUp();
      me.luck = Math.min(CONFIG.maxLuck, luck + (ball ? ball.luck : action.luck ?? 0));
      emit({ type: 'attack', player, target, actionId, hit, crit, damage, absorbed, recoil, ball: ball ? ball.id : undefined, luck: me.luck - luck, sight: see(), energy: me.energy - energy }); // luck, energy: 이번에 찬 행운과 몰입으로 얻은 주력
    }
    if (foe.hp <= 0 || me.hp <= 0) return finish();
    if (me.confused > 0) me.confused -= 1;
    let won = false;
    if (me.dice && action.rolls && !slipped) {
      const chosen = (Array.isArray(picks) ? picks : bestRoll(me.dice));
      const rolled = me.dice.flatMap((n, i) => (n === 0 || chosen.includes(i) ? [i] : []));
      let same = commonest(me.dice.filter((n, i) => !rolled.includes(i)));
      for (const i of rolled) {
        me.dice[i] = throwDie(same);
        same ||= me.dice[i];
      }
      won = me.dice.every((n) => n === me.dice[0]);
      if (rolled.length) emit({ type: 'dice', player, rolled, won });
    }
    if (won) {
      const number = me.dice[0], healed = Math.min(CONFIG.jackpotHeal, maxOf(me) - me.hp);
      me.hp += healed;
      Object.assign(me, { domain: 0, dice: null, fever: CONFIG.feverTurns, energy: CONFIG.maxEnergy, luck: CONFIG.maxLuck });
      emit({ type: 'jackpot', player, number, healed });
    } else {
      if (inDomain && (slipped || action.kind !== 'domain')) {
        me.domain -= 1;
        if (me.domain === 0) {
          if (me.dice) halve(me);
          me.dice = null;
          emit({ type: 'domainEnd', player });
        }
      }
      if (me.fever > 0 && --me.fever === 0) me.luck = 0; // 잭팟이 끝나면 행운도 다 쓴 것이다
    }

    if (me.sealed && --me.sealed.turns === 0) me.sealed = null;
    if (action.rest) me.rest = action.rest;
    else if (me.rest > 0) me.rest -= 1;

    if (me.giant > 0 && action.kind !== 'titan' && --me.giant === 0) {
      me.hp = Math.min(me.hp, maxOf(me)); // 원래 몸의 최대 체력을 넘는 체력은 사라진다
      emit({ type: 'shrink', player });
    }

    if (foe.bleed > 0) { // 출혈: 차례가 올 때마다 다친다
      const damage = weaken(CONFIG.bleedDamage);
      hurt(foe, damage);
      foe.bleed -= 1;
      emit({ type: 'bleed', player: target, damage });
      if (foe.hp <= 0) return finish();
    }

    // 상대 차례 시작: 상대가 주력을 회복한다.
    state.turn += 1;
    state.current = target;
    foe.energy = Math.min(CONFIG.maxEnergy, foe.energy + (FIGHTERS[foe.fighter].regen ?? CONFIG.energyPerTurn));
    let healed = 0;
    if (foe.fever > 0) { // 잭팟: 주력이 가득 차고 체력도 회복한다
      foe.energy = CONFIG.maxEnergy;
      healed = Math.min(CONFIG.feverHeal, maxOf(foe) - foe.hp);
      foe.hp += healed;
    }
    emit({ type: 'turn', turn: state.turn, player: target, healed });
    return { state, events };
  }

  // 연습 모드: 더미는 행동하지 않고, 매번 내 주력과 더미의 체력이 가득 찬다.
  function readyPractice(state, player) {
    state.turn = 1;
    state.current = player;
    Object.assign(state.players[player], { energy: CONFIG.maxEnergy, hp: maxOf(state.players[player]), rest: 0, stored: 2 * CONFIG.maxHp }); // 더미는 때리지 않으니 받은 피해도 늘 가득 모여 있다
    if (FIGHTERS[state.players[player].fighter].sight) state.players[player].sight = Math.max(50, state.players[player].sight); // 시력을 쓰는 스킬도 늘 써 볼 수 있게
    const dummy = state.players[1 - player];
    Object.assign(dummy, { hp: maxHpOf(dummy.fighter), energy: 0 });
    return state;
  }
  function createPractice(player, seed = Math.random() * 2 ** 32, lineup) {
    const state = createBattle(seed, lineup), me = state.players[player];
    if (FIGHTERS[me.fighter].luck) me.luck = CONFIG.maxLuck / 2; // 영역 전개를 바로 써 볼 수 있게
    return readyPractice(state, player);
  }
  function practiceTurn(oldState, actionId, picks) {
    // 더미는 행동하지 않으니, 더미의 혼돈과 잠긴 스킬은 내가 행동할 때마다 하나씩 줄어든다.
    const before = JSON.parse(JSON.stringify(oldState));
    const dummy = before.players[1 - oldState.current];
    dummy.confused = Math.max(0, dummy.confused - 1);
    if (dummy.sealed && --dummy.sealed.turns === 0) dummy.sealed = null;
    const { state, events } = takeTurn(before, actionId, picks);
    readyPractice(state, oldState.current);
    events[events.length - 1].players = JSON.parse(JSON.stringify(state.players));
    return { state, events };
  }

  // 컴퓨터 상대
  function chooseAi(state, player, rand) {
    const actions = getActions(state.players[player].fighter);
    const me = state.players[player];
    const foe = state.players[1 - player];
    const options = Object.keys(actions).filter((id) => canUse(state, player, id)).map((id) => {
      const a = actions[id];
      let weight;
      if (a.kind === 'charge') weight = me.energy >= 80 ? 0 : 3;
      else if (a.kind === 'heal') weight = maxOf(me) - me.hp < healOf(me) ? 0 : 5 * (1 - me.hp / maxOf(me)); // 많이 다쳤을수록 자주
      else if (a.kind === 'domain') weight = isClash(state, id) ? 14 : me.domain > 0 ? 0 : a.needLuck && me.luck < 80 ? 2 : 8; // 행운이 많이 찰 때까지 되도록 기다린다
      else if (a.kind === 'titan') weight = 9;
      else if (a.kind === 'snap') weight = foe.energy >= 60 && !me.dice && !me.fever ? 0.4 : 0.05; // 한 차례를 쓰므로, 상대가 큰 기술을 쓸 수 있을 때만 가끔 쓴다
      else {
        const volley = a.balls && me.fever > 0, blows = volley ? CONFIG.feverBalls : a.blows || 1;
        const power = (volley ? BALLS.reduce((sum, b) => sum + b.chance * b.power, 0) : powerOf(a, me)) * blows, shield = shieldOf(foe);
        weight = 1 + (power + (a.bleed ? (a.bleed - foe.bleed) * CONFIG.bleedDamage : 0)) / 10; // 이미 출혈 중이면 덜 쓴다
        if (shield && (a.cost || a.sightCost)) weight *= 0.4; // 피해가 줄어드는 동안에는 주력을 아낀다
        if (a.returns && power < a.most * 0.6) weight *= 0.2; // 되도록 많이 모은 다음에 돌려준다
        if (power * (1 - shield) >= foe.hp) weight += 12;
      }
      if (me.confused > 0 && !isAttack(a)) weight *= 1.5; // 혼돈일 때는 공격을 조금 아낀다
      if (me.domain > 0 && (a.kind === 'charge' || a.kind === 'heal')) weight *= me.dice ? 0.1 : 0.4; // 영역이 열려 있을 때는 공격을 서두른다
      return { id, weight };
    });
    let roll = (rand || Math.random)() * options.reduce((sum, o) => sum + o.weight, 0);
    for (const o of options) if ((roll -= o.weight) < 0) return o.id;
    return options.find((o) => o.weight > 0).id;
  }

  const Rules = { CONFIG, BALLS, FIGHTERS, maxHpOf, healOf, powerOf, sightOf, shieldOf, bestRoll, createBattle, getActions, fits, canUse, isClash, takeTurn, createPractice, practiceTurn, chooseAi };
  if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
  else root.Rules = Rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
