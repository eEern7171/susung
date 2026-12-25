// 전투 규칙. 화면(3D) 코드는 여기에 넣지 않는다.
// 온라인 멀티를 만들 때 서버가 이 파일을 그대로 실행해서 결과를 결정한다.
(function (root) {
  'use strict';

  // ── 밸런스 숫자: 여기만 바꿔도 게임이 달라진다 ──────────────
  const CONFIG = {
    maxHp: 120,
    maxEnergy: 10,      // 주력 최대치
    startEnergy: 4,
    energyPerTurn: 1,   // 내 차례가 올 때마다 회복
    secondBonus: 2,     // 나중에 시작하는 쪽이 더 받는 주력
    guardMultiplier: 0.3,
    critChance: 0.1,
    critMultiplier: 1.5,
    burnDamage: 5,
    domainPower: 1.5,   // 영역 전개 중에 내 공격이 세지는 비율
    maxTurns: 60,       // 넘으면 체력이 많은 쪽 승리
  };

  const COMMON = {
    charge: { name: '주력 모으기', kind: 'charge', cost: 0, gain: 4, desc: '주력 +4' },
    guard: { name: '방어', kind: 'guard', cost: 0, gain: 2, desc: '다음 피해 70% 감소, 주력 +2' },
  };

  const FIGHTERS = [
    {
      name: '양형우', color: 0xff5a36,
      skills: {
        punch: { name: '주력 주먹', kind: 'melee', cost: 0, power: 12, accuracy: 1, desc: '피해 12' },
        fireball: { name: '불꽃탄', kind: 'projectile', cost: 3, power: 23, accuracy: 0.95, desc: '피해 23' },
        ember: { name: '불씨 낙인', kind: 'projectile', cost: 4, power: 14, accuracy: 0.95, burn: 3, desc: '피해 14, 3턴 화상' },
        blast: { name: '대폭발', kind: 'ultimate', cost: 8, power: 48, accuracy: 0.85, desc: '피해 48, 명중 85%' },
        domain: { name: '영역 전개', kind: 'domain', cost: 10, power: 30, accuracy: 1, turns: 3, desc: '피해 30, 3턴간 꼭 명중, 공격 1.5배' },
      },
    },
    {
      name: '청뢰', color: 0x38a8ff,
      skills: {
        punch: { name: '주력 주먹', kind: 'melee', cost: 0, power: 12, accuracy: 1, desc: '피해 12' },
        spear: { name: '번개창', kind: 'projectile', cost: 3, power: 21, accuracy: 1, pierce: true, desc: '피해 21, 방어 무시' },
        shock: { name: '감전', kind: 'projectile', cost: 4, power: 16, accuracy: 0.95, drain: 3, desc: '피해 16, 상대 주력 -3' },
        thunder: { name: '낙뢰', kind: 'ultimate', cost: 8, power: 46, accuracy: 0.9, desc: '피해 46, 명중 90%' },
      },
    },
  ];

  function createBattle(seed) {
    const state = {
      turn: 1,
      current: 0,   // 지금 행동할 플레이어
      winner: null, // null: 진행 중, 0 또는 1: 승자, 'draw': 무승부
      rng: seed >>> 0,
      players: FIGHTERS.map(() => ({ hp: CONFIG.maxHp, energy: CONFIG.startEnergy, burn: 0, guard: false, domain: 0 })),
    };
    state.current = random(state) < 0.5 ? 0 : 1; // 선공은 무작위
    state.players[1 - state.current].energy += CONFIG.secondBonus;
    return state;
  }

  function getActions(player) {
    return Object.assign({}, FIGHTERS[player].skills, COMMON);
  }

  function canUse(state, player, actionId) {
    const actions = getActions(player);
    return state.winner === null
      && state.current === player
      && Object.prototype.hasOwnProperty.call(actions, actionId)
      && state.players[player].energy >= actions[actionId].cost;
  }

  // 시드 난수: 같은 시드와 같은 명령이면 항상 같은 결과가 나온다.
  function random(state) {
    state.rng = (state.rng + 0x6d2b79f5) >>> 0;
    let t = state.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // 지금 차례인 플레이어의 행동 하나를 계산하고 차례를 상대에게 넘긴다.
  // 원래 state는 바꾸지 않는다.
  function takeTurn(oldState, actionId) {
    const player = oldState.current;
    if (!canUse(oldState, player, actionId)) throw new Error('사용할 수 없는 행동: ' + actionId);
    const state = JSON.parse(JSON.stringify(oldState));
    const events = [];
    const emit = (event) => events.push(Object.assign(event, {
      players: JSON.parse(JSON.stringify(state.players)),
    }));
    const finish = () => {
      const [a, b] = state.players;
      state.winner = a.hp === b.hp ? 'draw' : a.hp > b.hp ? 0 : 1;
      emit({ type: 'end', winner: state.winner });
      return { state, events };
    };

    const target = 1 - player;
    const me = state.players[player];
    const foe = state.players[target];
    const action = getActions(player)[actionId];
    me.energy -= action.cost;
    const inDomain = me.domain > 0; // 내 영역 안에서는 공격이 반드시 맞고 더 세다

    if (action.kind === 'guard' || action.kind === 'charge') {
      me.energy = Math.min(CONFIG.maxEnergy, me.energy + action.gain);
      if (action.kind === 'guard') me.guard = true; // 내 차례가 다시 올 때까지 유지
      emit({ type: action.kind, player });
    } else if (action.kind === 'domain') {
      me.domain = action.turns;
      const guarded = foe.guard;
      const damage = Math.round(action.power * (guarded ? CONFIG.guardMultiplier : 1));
      foe.hp = Math.max(0, foe.hp - damage);
      emit({ type: 'domain', player, target, damage, guarded });
    } else {
      const hit = random(state) < action.accuracy || inDomain;
      const crit = hit && random(state) < CONFIG.critChance;
      const guarded = foe.guard && !action.pierce;
      let damage = 0;
      if (hit) {
        damage = action.power * (crit ? CONFIG.critMultiplier : 1) * (inDomain ? CONFIG.domainPower : 1);
        if (guarded) damage *= CONFIG.guardMultiplier;
        damage = Math.max(1, Math.round(damage));
        foe.hp = Math.max(0, foe.hp - damage);
        if (action.burn) foe.burn = action.burn;
        if (action.drain) foe.energy = Math.max(0, foe.energy - action.drain);
      }
      emit({ type: 'attack', player, target, actionId, hit, crit, damage, guarded });
    }
    if (foe.hp <= 0 || state.turn >= CONFIG.maxTurns) return finish();
    if (inDomain && action.kind !== 'domain') {
      me.domain -= 1;
      if (me.domain === 0) emit({ type: 'domainEnd', player });
    }

    // 상대 차례 시작: 방어가 풀리고, 화상 피해를 입고, 주력을 회복한다.
    state.turn += 1;
    state.current = target;
    foe.guard = false;
    if (foe.burn > 0) {
      foe.burn -= 1;
      foe.hp = Math.max(0, foe.hp - CONFIG.burnDamage);
      emit({ type: 'burn', player: target, damage: CONFIG.burnDamage });
      if (foe.hp <= 0) return finish();
    }
    foe.energy = Math.min(CONFIG.maxEnergy, foe.energy + CONFIG.energyPerTurn);
    emit({ type: 'turn', turn: state.turn, player: target });
    return { state, events };
  }

  // 연습 모드: 더미는 행동하지 않고, 매번 내 주력과 더미의 체력이 가득 찬다. 화상은 남아서 이어진다.
  function readyPractice(state, player) {
    state.turn = 1;
    state.current = player;
    state.players[player].energy = CONFIG.maxEnergy;
    Object.assign(state.players[1 - player], { hp: CONFIG.maxHp, energy: 0 });
    return state;
  }
  function createPractice(player, seed = Math.random() * 2 ** 32) {
    return readyPractice(createBattle(seed), player);
  }
  function practiceTurn(oldState, actionId) {
    const { state, events } = takeTurn(oldState, actionId);
    readyPractice(state, oldState.current);
    events[events.length - 1].players = JSON.parse(JSON.stringify(state.players));
    return { state, events };
  }

  // 컴퓨터 상대
  function chooseAi(state, player, rand) {
    const actions = getActions(player);
    const me = state.players[player];
    const foe = state.players[1 - player];
    const options = Object.keys(actions).filter((id) => canUse(state, player, id)).map((id) => {
      const a = actions[id];
      let weight;
      if (a.kind === 'charge') weight = me.energy >= 8 ? 0 : 3;
      else if (a.kind === 'guard') weight = foe.energy >= 7 ? 4 : 0.7;
      else if (a.kind === 'domain') weight = me.domain > 0 ? 0 : 8;
      else {
        weight = 1 + a.power / 10;
        if (foe.guard && !a.pierce) weight *= 0.4;
        if (a.power >= foe.hp && (!foe.guard || a.pierce)) weight += 12;
        if (a.burn && foe.burn > 0) weight *= 0.3;
      }
      if (me.domain > 0 && (a.kind === 'charge' || a.kind === 'guard')) weight *= 0.4; // 영역이 열려 있을 때는 공격을 서두른다
      return { id, weight };
    });
    let roll = (rand || Math.random)() * options.reduce((sum, o) => sum + o.weight, 0);
    for (const o of options) if ((roll -= o.weight) < 0) return o.id;
    return 'punch';
  }

  const Rules = { CONFIG, FIGHTERS, createBattle, getActions, canUse, takeTurn, createPractice, practiceTurn, chooseAi };
  if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
  else root.Rules = Rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
