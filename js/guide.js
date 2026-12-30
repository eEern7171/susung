'use strict';
// 캐릭터 설명 화면에 나오는 글과 스킬 그림. 숫자는 rules.js에서 가져오므로 밸런스를 바꾸면 설명도 저절로 바뀐다.
const Guide = (() => {
  const { CONFIG, FIGHTERS } = Rules;
  const percent = (x) => `*${Math.round(x * 100)}%*`; // *별표* 사이는 화면에서 밝게 보인다
  const hurt = (n) => `피해 *${n}*${[2, 4, 5, 9].includes(n % 10) ? '를' : '을'}`;

  // 이름 아래에 금색으로 나오는 별명
  const TITLES = { 양형우: '위고비를 이긴 자', 유경빈: '혼돈을 부르는 자', 유현민: '멈추지 않는 복서', 임용현: '야추를 노리는 자', 천재영: '금단의 요리사', 우지율: '작은 거인' };

  const TEXTS = {
    양형우: {
      punch: (a) => `단숨에 파고들어 스트레이트를 꽂아서 ${hurt(a.power)} 줘요.`,
      devour: (a) => `커다란 이빨로 물어뜯어서 ${hurt(a.power)} 줘요. 그리고 내가 잃은 체력의 ${percent(a.absorb)}만큼 회복해요. 많이 다쳤을수록 많이 회복해요.`,
      blast: (a) => `맞을 때마다 받은 피해를 몸에 모아 뒀다가, 커다란 구슬로 뭉쳐서 돌려줘요. 모은 피해의 ${percent(a.returns)}를 주고, 한 번에 최대 *${a.most}*까지예요. 쓰고 나면 0부터 다시 모아요. 준 피해의 ${percent(a.recoil)}만큼 *나도 다쳐요*.`,
      domain: (a) => `교실을 우주로 바꾸면서 ${hurt(a.power)} 줘요. *${a.turns}턴* 동안 내 공격이 *${CONFIG.domainPower}배*로 세지고, 매콤 펀치에서는 흑섬이 꼭 터져요. 영역이 끝날 때까지 헤드셋을 써서 받는 피해도 ${percent(a.shield)} 줄어요.`,
    },
    유경빈: {
      punch: (a) => `손가락 하나를 곧게 세우고 파고들어 찔러서 ${hurt(a.power)} 줘요.`,
      frenzy: (a) => `날뛰면서 달려들어 마구 두드려요. ${hurt(a.power)} 주고 상대를 *${a.confuse}턴* 동안 혼돈에 빠뜨려요. `
        + `혼돈에 걸리면 공격할 때 ${percent(CONFIG.confuseChance)} 확률로 자기를 때려서, 체력이 *${CONFIG.confuseDamage}* 줄고 차례가 넘어가요.`,
      gnaw: (a) => `와락 달려들어 어깨를 깨물고 고개를 마구 흔들어서 ${hurt(a.power)} 줘요. 상대는 *${a.bleed}턴* 동안 *출혈*에 걸려서, 자기 차례가 올 때마다 체력이 *${CONFIG.bleedDamage}*씩 줄어요. 출혈 중에 또 깨물면 *${a.bleed}턴*부터 다시 세요.`,
      riposte: (a) => `우산을 명치에 당겨 쥐고 뒤로 빠졌다가, 한 번에 파고들어 찔러서 ${hurt(a.power)} 줘요.`,
    },
    유현민: {
      onetwo: () => '왼손을 가볍게 뻗고 곧바로 오른손을 꽂아요.',
      dempsey: () => '∞ 모양으로 몸을 흔들며 파고들어서 좌우 훅을 번갈아 꽂아요.',
      tackle: (a) => `걸어가서 가까이 붙은 다음 어깨를 틀어 들이받아요. ${hurt(a.power)} 줘요.`,
      sneeze: (a) => `고개를 뒤로 확 꺾었다가 바로 재채기를 해요. 거센 바람으로 상대를 날려 버리고 ${hurt(a.power)} 줘요. 주력 대신 *시력 ${a.sightCost}%*를 써요.`,
    },
  };
  TEXTS.임용현 = {
    pingpong: () => `탁구공을 힘껏 던져요. 피해는 공 색깔에 따라 ${Rules.BALLS.map((b) => `${b.name} 공 *${b.power}*`).join(', ')}이에요. 영역 안에서 쓰면 주사위도 굴려요.`,
    axel: (a) => `발레하듯 사뿐히 다가가 뛰어올라요. 두 팔을 머리 위로 모아 *세 바퀴 반*을 돌고, 다리를 뒤로 길게 뻗어 차요. ${hurt(a.power)} 주고 행운이 *${a.luck}%* 차요. 영역 안에서 쓰면 주사위도 굴려요.`,
    snap: (a) => `딴청을 부리다가 큼직한 패드를 꺼내 상대를 찰칵 찍어요. 상대의 스킬 하나가 *무작위*로 사진에 갇혀서 *${a.seals}턴* 동안 쓸 수 없어요. 쓰고 나면 내 차례가 *${a.rest}번* 지나야 다시 쓸 수 있어요.`,
    domain: (a) => `행운이 *${a.needLuck}%* 이상일 때 *${a.turns}턴* 동안 주사위 영역을 펼쳐요. 1번이나 2번 스킬을 쓸 때마다 내가 고른 주사위를 굴려요. 3개가 모두 같은 숫자면 *잭팟*!\n`
      + `*잭팟 보상 (${CONFIG.feverTurns}턴)*\n· 행운 *${CONFIG.maxLuck}%*, 주력 늘 가득\n· 공격력 *${CONFIG.feverPower}배*, 탁구공을 *${CONFIG.feverBalls}개*씩 던지고 흑섬 확률 ${percent(CONFIG.feverCrit)}\n· 터지자마자 체력 *${CONFIG.jackpotHeal}*, 내 차례마다 *${CONFIG.feverHeal}* 회복\n잭팟 없이 끝나면 행운이 *절반*만 남아요.`,
  };
  TEXTS.천재영 = {
    kick: (a) => `파고들어 오른 다리를 크게 돌려서 상대의 *옆구리*를 차요. ${hurt(a.power)} 줘요.`,
    mix: (a) => `캔에 *브라우니, 파채, 프로틴파우더, 육포, 사이다*를 넣고 마구 흔들어 섞은 다음 상대에게 던져요. 맞으면 내용물이 터져 나와서 ${hurt(a.power)} 줘요.`,
    roller: (a) => `*아령*을 바닥에 대고 엎드리면 *우지율*이 달려와서 뒤에서 발목을 잡아 줘요. 그대로 상대에게 굴러가 머리로 박아서 ${hurt(a.power)} 줘요. 머리가 아파서 *나도 ${a.selfHurt} 다쳐요*.`,
  };
  TEXTS.우지율 = {
    flick: () => '한 손을 상대의 이마에 대고 *새끼손가락부터 검지까지* 차례로 튕겨요.',
    cowbell: () => '검은 *카우벨*을 자기 머리에 부딪쳐 *공명*을 일으키고, 울리는 카우벨로 상대를 때려요.',
    titan: (a, { skills }) => `자기 손을 깨물어 천장을 뚫는 *초대형 거인*으로 변신해요. *${a.giant}턴* 동안 스킬이 *꿀밤*(주력 ${skills.knuckle.cost}, 피해 ${skills.knuckle.power})과 *밟기*(주력 ${skills.stomp.cost}, 피해 ${skills.stomp.power})로 바뀌어요. 변신하는 데 한 차례를 써요.`,
    knuckle: (a) => `*거인일 때* 쓰는 스킬이에요. 커다란 주먹으로 머리를 쥐어박아서 ${hurt(a.power)} 줘요.`,
    stomp: (a) => `*거인일 때* 쓰는 스킬이에요. 커다란 발로 상대를 납작하게 밟아서 ${hurt(a.power)} 줘요.`,
  };
  const COMMON = {
    charge: (a, { regen = CONFIG.energyPerTurn }) => `공격하지 않고 주력을 *${a.gain}* 모아요. 이것과 따로, 내 차례가 올 때마다 주력이 *${regen}*씩 저절로 차요.`,
    heal: (a, { name }) => `${{ 양형우: '쫀드기를 먹고', 임용현: '황치즈 감자칩을 먹고', 우지율: '충무 커리를 먹고' }[name] ?? '한쪽 무릎을 꿇고 숨을 골라서'} 체력을 *${a.heal}* 회복해요. 한 판에 *${CONFIG.healUses}번*까지 쓸 수 있어요.`,
  };
  const PASSIVES = {
    body: ({ maxHp, body }) => `평소에는 최대 체력이 *${maxHp}*지만, *초대형 거인*으로 변신하면 *${body.maxHp}*으로 늘고 바로 체력을 *${body.rise}* 회복해요. 거인일 때 충무 커리를 먹으면 체력을 *${body.heal}* 회복해요. 거인이 끝나면 최대 체력이 원래대로 돌아와요.`,
    skin: ({ maxHp }) => `두꺼운 피부 덕분에 최대 체력이 *${maxHp}*이에요.`,
    focus: ({ focus, skills }) => `흑섬을 터뜨릴 때마다 주력을 *${focus}* 얻어요. 여러 번 때리는 기술은 한 대마다 따로 얻어서, 뎀프시롤 한 번으로 *${focus * skills.dempsey.blows}*까지 얻을 수 있어요.`,
    sight: ({ sight, skills }) => `상대에게 준 피해 *${1 / CONFIG.sightFill}*마다 하얀 시력 게이지가 *1%*씩 차요. 시력이 찰수록 앞이 잘 보여서 흑섬이 더 자주 터지고, 가득 차면 모든 스킬의 흑섬 확률이 *${percent(sight)}* 더 높아져요. *재채기*를 쓰면 시력이 *${skills.sneeze.sightCost}%* 줄어요.`,
    luck: () => `탁구공을 던지면 공 색깔이 무작위로 정해지고 행운이 차요. ${Rules.BALLS.map((b) => `${b.name} 공 *${b.luck}%*`).join(', ')} 순서로 많이 차지만 그만큼 드물게 나와요. `
      + '행운이 *50%*가 되면 영역 전개를 쓸 수 있고, *100%*에 가까울 때 펼칠수록 주사위에서 같은 숫자가 잘 나와요.',
  };
  const passive = (who, id) => PASSIVES[id]?.(FIGHTERS[who]) ?? '패시브가 생기면 여기에서 설명을 볼 수 있어요.';

  // who: 캐릭터 번호
  const canCrit = (a) => !!a.power && !a.noCrit && a.kind !== 'domain';
  function text(who, id) {
    const fighter = FIGHTERS[who], a = Rules.getActions(who)[id];
    const lines = [(TEXTS[fighter.name]?.[id] ?? COMMON[id])?.(a, fighter) ?? `${a.desc}.`];
    if (a.blows) lines.push(`한 대에 피해 *${a.power}*씩 *${a.blows}번* 때려요.`);
    if (canCrit(a)) lines.push(`${a.blows ? '한 대마다 ' : ''}${percent(a.critChance ?? CONFIG.critChance)} 확률로 흑섬이 터지면 피해가 *${CONFIG.critMultiplier}배*가 돼요.`);
    return lines.join(' ');
  }

  // ── 스킬 그림 ────────────────────────────────────────────
  // 64x64 칸에 그린다. dark, light: 배경의 가장자리와 가운데 색
  const GLOW = 'filter="url(#g)"';
  const draw = (dark, light, art) => `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64"><defs>
    <radialGradient id="b" cy=".48" r=".72"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
    <linearGradient id="skin" x2="0" y2="1"><stop stop-color="#ffe0bd"/><stop offset="1" stop-color="#d98c55"/></linearGradient>
    <linearGradient id="fire" x2="0" y2="1"><stop stop-color="#ffd34d"/><stop offset="1" stop-color="#f0401f"/></linearGradient>
    <filter id="g" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.6"/></filter>
    </defs><rect width="64" height="64" fill="url(#b)"/>${art}</svg>`;
  const star = (x, y, points, outer, inner, turn = 0) => Array.from({ length: points * 2 }, (_, i) => {
    const a = turn + i * Math.PI / points, r = i % 2 ? inner : outer;
    return `${(x + Math.sin(a) * r).toFixed(1)},${(y - Math.cos(a) * r).toFixed(1)}`;
  }).join(' ');
  // 정면에서 본 주먹
  const fist = (color, line) => `<g fill="${color}" stroke="${line}" stroke-width="2" stroke-linejoin="round"><path d="M22 44h21v14H22z"/>`
    + [14.5, 23.3, 32.1, 40.9].map((x, i) => `<rect x="${x}" y="${[21, 18.5, 18.5, 21][i]}" width="8.8" height="${[21, 24, 24, 21][i]}" rx="4.2"/>`).join('')
    + '<path d="M13 37c0-4 3-5.500 6.500-5l15 2.500c5 1 5 8.500-.500 8.500H26c-1 3-3.500 5-7 4-4-1-6-5-6-10z"/></g>';
  const sparkle = (x, y, r, color) => `<polygon points="${star(x, y, 5, r, r * 0.45)}" fill="${color}"/>`;

  const ART = {
    양형우: {
      punch: draw('#2a0705', '#a8260f', `<polygon points="${star(32, 32, 11, 33, 19)}" fill="#ff7a1f" ${GLOW}/><polygon points="${star(32, 32, 11, 30, 18)}" fill="url(#fire)"/>${fist('url(#skin)', '#4a1206')}`),
      devour: draw('#120204', '#6d0d17', '<path d="M4 20Q32 2 60 20v24Q32 62 4 44z" fill="#1a0206"/>'
        + '<g fill="#fff" stroke="#3a0a10" stroke-width="1.200" stroke-linejoin="round"><path d="M5 17l5 17 6-20zM16 13l6 20 7-22zM28 10.500l4 24 4-24zM35 11l7 22 6-20zM48 14l6 20 5-17z"/><path d="M8 48l6-13 6 16zM20 51l6-15 5.500 17zM32.500 53l5.500-17 6 15zM44 51l6-16 6 13z"/></g>'
        + '<path d="M2 14Q32 0 62 14v6Q32 4 2 20z" fill="#c22e3c"/><path d="M4 45Q32 60 60 45v8Q32 68 4 53z" fill="#c22e3c"/>'),
      blast: draw('#240208', '#8c1420', `<g fill="#ff5a3c" stroke="#ffb08a" stroke-width=".6">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M32 1l2.300 11-2.300 6-2.300-6z" transform="rotate(${i * 51.4 + 12} 32 32)"/>`).join('')}</g>`
        + `<circle cx="32" cy="32" r="17" fill="#ff2a1a" ${GLOW}/><circle cx="32" cy="32" r="15" fill="#e0231a"/><circle cx="32" cy="32" r="12" fill="#ff7a2c"/><circle cx="32" cy="32" r="8.500" fill="#ffd27a"/><circle cx="32" cy="32" r="5" fill="#fff"/>`
        + '<path d="M19 26c4-9 13-12 20-8M46 37c-3 9-12 12-19 9" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" opacity=".8"/>'),
      domain: draw('#02030a', '#131b3d', `<g fill="#fff"><circle cx="9" cy="12" r="1.200"/><circle cx="53" cy="9" r="1.500"/><circle cx="57" cy="47" r="1.200"/><circle cx="12" cy="53" r="1.500"/><circle cx="30" cy="5" r=".9"/><circle cx="37" cy="59" r=".9"/></g>`
        + `<circle cx="32" cy="32" r="19" fill="none" stroke="#f6c80a" stroke-width="8" ${GLOW}/><circle cx="32" cy="32" r="19" fill="#000" stroke="#ffe94d" stroke-width="4.500"/><circle cx="32" cy="32" r="19" fill="none" stroke="#fffbd0" stroke-width="1.500"/>`
        + '<path d="M21 34a11 11 0 0 1 17-10M43 30a11 11 0 0 1-17 10" fill="none" stroke="#9fb0c4" stroke-width="2" stroke-linecap="round" opacity=".8"/>'),
    },
    유경빈: {
      punch: draw('#150d06', '#6b4a1c', `<polygon points="${star(57, 29, 8, 15, 5)}" fill="#ffd34d" ${GLOW}/>`
        + '<g fill="url(#skin)" stroke="#3b1f0c" stroke-width="2" stroke-linejoin="round"><path d="M2 25h15v26H2z"/><path d="M14 27c0-4 4-5 7-5h30c6.500 0 6.500 9.500 0 9.500H34v18c0 4-2 5.500-6 5.500h-8c-4 0-6-2-6-6z"/><rect x="21" y="31" width="19" height="8.500" rx="4.200"/><rect x="21" y="39" width="17.500" height="8.300" rx="4.100"/><rect x="21" y="46.800" width="15" height="7.700" rx="3.800"/><path d="M14 30c3-9 9-14 13-15 5-.500 6.500 5 3 8l-6 8z"/></g>'
        + `<polygon points="${star(57, 27, 4, 8, 2)}" fill="#fff"/>`),
      frenzy: draw('#12041f', '#5a1c8f', `<path d="M33 33c2-3 7 0 5 5-3 7-15 6-17-4-2-12 12-20 22-13 13 9 9 28-7 32-19 4-32-14-25-30" fill="none" stroke="#c77dff" stroke-width="7" stroke-linecap="round" ${GLOW}/>`
        + '<path d="M33 33c2-3 7 0 5 5-3 7-15 6-17-4-2-12 12-20 22-13 13 9 9 28-7 32-19 4-32-14-25-30" fill="none" stroke="#f0dcff" stroke-width="4" stroke-linecap="round"/>'
        + sparkle(51, 12, 9, '#ffd83d') + sparkle(12, 50, 7, '#ffd83d') + sparkle(55, 53, 6, '#c77dff')),
      // 깨물기: 앙 다문 이빨과 떨어지는 방울
      gnaw: draw('#1c0308', '#8f1626', `<ellipse cx="32" cy="28" rx="25" ry="19" fill="#ff2a45" opacity=".6" ${GLOW}/>`
        + '<g fill="#fff" stroke="#2a050b" stroke-width="1.600" stroke-linejoin="round"><path d="M7 27C9 9 55 9 57 27L52 24 48 33 43 23 38 34 32 22 26 34 21 23 16 33 12 24z"/><path d="M9 32C12 50 52 50 55 32L49 37 45 30 40 40 35 31 29 31 24 40 19 30 15 37z"/></g>'
        + '<g fill="#ff3048" stroke="#2a050b" stroke-width="1.200"><path d="M20 47c4 6 5 8 5 10a5 5 0 0 1-10 0c0-2 1-4 5-10z"/><path d="M43 49c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z"/></g>'),
      // 응수: 비스듬히 내지르는 접은 우산
      riposte: draw('#050b1c', '#2c4c94', `<path d="M6 46L62 4 14 56z" fill="#a9ccff" opacity=".5" ${GLOW}/><g transform="rotate(-38 32 32)">`
        + '<path d="M9 32H2.500c-6 0-6 9 0 9" fill="none" stroke="#3b1f0c" stroke-width="7" stroke-linecap="round"/><path d="M12 32H2.500c-6 0-6 9 0 9" fill="none" stroke="#c98445" stroke-width="4" stroke-linecap="round"/>'
        + '<path d="M12 32l5-7.500q20-1 36 7.500-16 8.500-36 7.500z" fill="#3f66c8" stroke="#0a1230" stroke-width="2" stroke-linejoin="round"/><path d="M15 29q18-3 37 3M14 32h38M15 35.500q18 3 37-3.500" fill="none" stroke="#a9c4ff" stroke-width="1.300"/>'
        + '<path d="M24 24.500q3 7.500 0 15" fill="none" stroke="#0a1230" stroke-width="3"/><path d="M53 30.300L65 32l-12 1.700z" fill="#fff" stroke="#0a1230" stroke-width="1"/></g>'
        + sparkle(55, 11, 8, '#fff')),
    },
    유현민: {
      focus: draw('#0d0206', '#6a0f22', `<polygon points="${star(32, 32, 9, 31, 11, 0.35)}" fill="#ff2a45" ${GLOW}/><polygon points="${star(32, 32, 9, 30, 11, 0.35)}" fill="#08040a" stroke="#ff3b55" stroke-width="1.6" stroke-linejoin="round"/>`
        + '<path d="M36 15L21 35h9l-4 15 17-21h-10l6-14z" fill="#7cc8ff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>'),
      // 안경: 렌즈 속에 흑섬이 또렷하게 비친다
      sight: draw('#0b0f16', '#5b6675', `<g fill="#fff" fill-opacity=".25" ${GLOW}><circle cx="17.500" cy="34" r="13"/><circle cx="46.500" cy="34" r="13"/></g>`
        + '<g fill="#dff1ff" fill-opacity=".3"><circle cx="17.500" cy="34" r="12"/><circle cx="46.500" cy="34" r="12"/></g>'
        + `<polygon points="${star(46.5, 34, 7, 10.5, 3.5, 0.35)}" fill="#0a0306" stroke="#ff2a45" stroke-width="1.6" stroke-linejoin="round"/>`
        + '<path d="M9.500 35l9-9M14 40l12-12" stroke="#fff" stroke-width="2.600" stroke-linecap="round" opacity=".9"/>'
        + '<g fill="none" stroke-linecap="round"><g stroke="#05070b" stroke-width="7"><circle cx="17.500" cy="34" r="12"/><circle cx="46.500" cy="34" r="12"/><path d="M29 31.500q3-3.500 6 0M6 30L3 22M58 30l3-8"/></g>'
        + '<g stroke="#fff" stroke-width="3.600"><circle cx="17.500" cy="34" r="12"/><circle cx="46.500" cy="34" r="12"/><path d="M29 31.500q3-3.500 6 0M6 30L3 22M58 30l3-8"/></g></g>'),
      onetwo: draw('#0a1420', '#37607f', `<path d="M0 14h15M0 22h10M0 46h13M0 54h20" stroke="#d6f1ff" stroke-width="2.500" stroke-linecap="round" opacity=".7"/><g transform="translate(-6 -9) scale(.8)">${fist('#d9a57c', '#22120a')}</g><g transform="translate(15 11) scale(.9)">${fist('url(#skin)', '#3b1f0c')}</g>`),
      dempsey: draw('#041a2b', '#12648f', `<path d="M32 32C24 18 7 18 7 32s17 14 25 0 25-14 25 0-17 14-25 0z" fill="none" stroke="#49bdf5" stroke-width="10" ${GLOW}/><path d="M32 32C24 18 7 18 7 32s17 14 25 0 25-14 25 0-17 14-25 0z" fill="none" stroke="#9adfff" stroke-width="6.500"/><path d="M32 32C24 18 7 18 7 32s17 14 25 0 25-14 25 0-17 14-25 0z" fill="none" stroke="#fff" stroke-width="2.200"/>`
        + '<path d="M36 21l10-7v14zM11 43l10-7v14z" fill="#fff"/>'),
      // 재채기: 거세게 휘몰아치는 공기
      sneeze: draw('#06141f', '#2f7f9c', `<path d="M2 33L64 8v50z" fill="#dff6ff" opacity=".4" ${GLOW}/>`
        + ['#07344a" stroke-width="7.500', '#fff" stroke-width="4'].map((line) => `<g fill="none" stroke="${line}" stroke-linecap="round"><path d="M5 25h34c9 0 11-13 2-14-5-.500-7 4-4 7M3 34h50c10 0 10-14 1-13-4 .500-5 4-3 6M8 43h30c10 0 11 14 2 14-5 0-6-5-3-7"/></g>`).join('')
        + '<path d="M10 17h12M48 43h11M14 51h9" stroke="#bfeaff" stroke-width="2.600" stroke-linecap="round"/>'),
      tackle: draw('#1a0f06', '#7a4a1b', `<polygon points="${star(51, 29, 9, 17, 6)}" fill="#ffb63d" ${GLOW}/><polygon points="${star(51, 29, 9, 14, 6)}" fill="#fff0c2"/><path d="M1 20h12M0 29h9M2 38h9" stroke="#ffe0a8" stroke-width="2.500" stroke-linecap="round" opacity=".7"/>`
        + '<g fill="none" stroke="#2a1507" stroke-linecap="round" stroke-linejoin="round"><path d="M36 28L24 44" stroke-width="18"/><path d="M24 45l9 7-3 9M22 45L10 52l-3 9" stroke-width="10"/><circle cx="36" cy="13" r="8" fill="#2a1507" stroke-width="3"/></g>'
        + '<g fill="none" stroke="#fff4e0" stroke-linecap="round" stroke-linejoin="round"><path d="M36 28L24 44" stroke-width="14"/><path d="M24 45l9 7-3 9M22 45L10 52l-3 9" stroke-width="6"/><circle cx="36" cy="13" r="7.500" fill="#ffd9b0" stroke="none"/></g>'),
    },
  };
  // 주사위 한 면. n: 눈의 수
  const die = (x, y, size, turn, n) => {
    const spots = { 1: [4], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n];
    return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size / 20})"><rect x="-10" y="-10" width="20" height="20" rx="4" fill="#fff" stroke="#2a2e3a" stroke-width="1.6"/>`
      + spots.map((k) => `<circle cx="${(k % 3 - 1) * 5.4}" cy="${(Math.floor(k / 3) - 1) * 5.4}" r="${n === 1 ? 3 : 2}" fill="${n === 1 ? '#e0303c' : '#1c2030'}"/>`).join('') + '</g>';
  };
  const leaf = (turn) => `<path transform="rotate(${turn} 32 30)" d="M32 29C21 27 15 19 19 12c3-5 10-5 13 1 3-6 10-6 13-1 4 7-2 15-13 17z"/>`;
  const clover = [45, 135, 225, 315].map(leaf).join('');
  ART.임용현 = {
    luck: draw('#04180a', '#1c6a34', `<g fill="#5dff86" ${GLOW}>${clover}</g><path d="M32 31c1 11 4 20 11 27" fill="none" stroke="#0a3a1a" stroke-width="7" stroke-linecap="round"/><path d="M32 31c1 11 4 20 11 27" fill="none" stroke="#58d873" stroke-width="3.500" stroke-linecap="round"/><g fill="#4fdc72" stroke="#0a3a1a" stroke-width="2" stroke-linejoin="round">${clover}</g>`),
    pingpong: draw('#1f0d02', '#9a4a0c', `<path d="M4 58L38 26M2 44l24-20M18 62l24-22" stroke="#ffd9a8" stroke-width="3" stroke-linecap="round" opacity=".6"/><circle cx="43" cy="22" r="15" fill="#ff8a1c" ${GLOW}/><circle cx="43" cy="22" r="13.500" fill="#ff8a1c" stroke="#5a2600" stroke-width="2"/><path d="M34 17c2-4 6-6 10-6" fill="none" stroke="#ffe3c2" stroke-width="3.500" stroke-linecap="round"/>`),
    axel: draw('#2a1030', '#a8557f', '<path d="M24 0h16l14 64H10z" fill="#ffe9d8" opacity=".22"/><ellipse cx="32" cy="58" rx="19" ry="4" fill="#ffe9d8" opacity=".45"/>'
      + `<path d="M13 40c6 9 33 8 38-1M15 26c5 7 30 7 34-1" fill="none" stroke="#ff9cc4" stroke-width="6" stroke-linecap="round" ${GLOW}/>`
      + '<path d="M50 24c-6-5-30-5-36 1" fill="none" stroke="#ffb3d1" stroke-width="3" stroke-linecap="round"/>'
      + '<g fill="none" stroke="#2c1024" stroke-linecap="round" stroke-linejoin="round"><path d="M32 23v12" stroke-width="13"/><path d="M32 36v20M32 36l12 5-11 6" stroke-width="7.500"/><path d="M27 22c-9-6-7-16 3-18M37 22c9-6 7-16-3-18" stroke-width="6.500"/><circle cx="32" cy="13" r="6.500" fill="#2c1024" stroke-width="3"/></g>'
      + '<g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"><path d="M32 23v12" stroke-width="9"/><path d="M32 36v20M32 36l12 5-11 6" stroke-width="4.200"/><path d="M27 22c-9-6-7-16 3-18M37 22c9-6 7-16-3-18" stroke="#e8b48c" stroke-width="3.600"/><circle cx="32" cy="13" r="6" fill="#e8b48c" stroke="none"/><path d="M32 56v3" stroke="#ff9cc4" stroke-width="4"/></g>'
      + '<path d="M13 42c7 10 32 9 38-1" fill="none" stroke="#ffc4dc" stroke-width="3" stroke-linecap="round"/><g fill="#ffd3e4"><path d="M10 14c4 0 6 3 5 6-3 0-6-2-5-6zM54 50c-4 0-6 3-5 6 3 0 6-2 5-6zM52 10c0 3-2 5-5 5 0-3 2-6 5-5z"/></g>'),
    snap: draw('#120a26', '#5b3aa0', `<path d="M39 21L64 2v42z" fill="#fff6c9" opacity=".35" ${GLOW}/><rect x="4" y="10" width="45" height="36" rx="4" fill="#d5dae6" stroke="#20232d" stroke-width="2"/><rect x="8" y="14" width="37" height="28" rx="1.500" fill="#1d4f86"/><g fill="#f2f6ff"><circle cx="22" cy="23.500" r="4.500"/><path d="M13 40c0-7 4-10 9-10s9 3 9 10z"/></g><path d="M11 21v-4h4M11 35v4h4" fill="none" stroke="#ffd34d" stroke-width="1.800"/><polygon points="${star(39, 21, 8, 13, 4)}" fill="#fff" ${GLOW}/><polygon points="${star(39, 21, 8, 12, 3.500)}" fill="#fffbe0"/>`
      + '<path d="M41 47v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#140a26" stroke-width="7"/><path d="M41 47v-4a6 6 0 0 1 12 0v4" fill="none" stroke="#fff" stroke-width="3"/><rect x="36.500" y="46" width="21" height="14" rx="2.500" fill="#ffd34d" stroke="#140a26" stroke-width="2"/><path d="M47 51v4" stroke="#140a26" stroke-width="3" stroke-linecap="round"/>'),
    domain: draw('#7d8796', '#f4f6fa', `<circle cx="32" cy="34" r="22" fill="#ffd34d" ${GLOW} opacity=".8"/>${die(18, 24, 24, -14, 6)}${die(46, 23, 24, 12, 6)}${die(32, 45, 25, -4, 6)}`),
  };
  ART.천재영 = {
    // 인간 롤러: 아령을 쥐고 엎드려서 굴러가는 사람과 뒤에서 잡은 손
    roller: draw('#2a0d0a', '#c4552a', `<path d="M3 18h13M2 27h9M4 36h8" stroke="#ffd9a0" stroke-width="3" stroke-linecap="round" opacity=".75"/><path d="M2 56h60" stroke="#1a0806" stroke-width="3"/>`
      + '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 31l18-3M30 28l14-3M43 26l2 20" stroke="#1a0a08" stroke-width="12"/><path d="M12 31l18-3" stroke="#3b4152" stroke-width="8"/><path d="M30 28l13-3" stroke="#f7f4ec" stroke-width="9"/><path d="M43 27l2 18" stroke="#e8b48e" stroke-width="6"/></g>'
      + '<circle cx="54" cy="20" r="8.500" fill="#e8b48e" stroke="#1a0a08" stroke-width="2"/><path d="M45 21c-1-9 5-13 11-12 5 1 8 5 7 9-6-3-10-2-13 0z" fill="#5a3320" stroke="#1a0a08" stroke-width="1.500"/><circle cx="10" cy="31" r="5" fill="#e4b08c" stroke="#1a0a08" stroke-width="2"/>'
      + '<g stroke="#12100f" stroke-width="2"><circle cx="45" cy="47" r="10" fill="#1d1e22"/><circle cx="45" cy="47" r="6.500" fill="#d8321f"/><circle cx="45" cy="47" r="2.500" fill="#c9ccd4"/></g>'),
    // 옆구리 차기: 옆으로 휘둘러 옆구리에 꽂히는 다리
    kick: draw('#0a1626', '#3f6f9c', `<path d="M4 50c8-26 24-36 42-34" fill="none" stroke="#a9d8ff" stroke-width="7" stroke-linecap="round" opacity=".7" ${GLOW}/><polygon points="${star(47, 27, 6, 16, 9)}" fill="#fff" ${GLOW}/>`
      + '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 24l4 16M24 40l22-12M24 40l-3 18M20 26l-9 9M21 27l9 4" stroke="#0a1626" stroke-width="10"/><path d="M20 24l4 16" stroke="#f4f6fa" stroke-width="7"/><path d="M24 40l20-11M24 40l-3 16" stroke="#3b4a66" stroke-width="6"/><path d="M45 29l2-5M20 57h5" stroke="#fff" stroke-width="5"/><path d="M20 26l-9 9M21 27l9 4" stroke="#e8b48e" stroke-width="4.500"/></g><circle cx="18" cy="15" r="7.500" fill="#e8b48e" stroke="#0a1626" stroke-width="2"/><path d="M10.500 15a7.500 7.500 0 0 1 15 0q-4-4-7.500-4t-7.500 4z" fill="#6b4024"/>'),
    // 좆채: 거품이 넘치는 초록 캔
    mix: draw('#0b2412', '#4d9a3a', `<ellipse cx="32" cy="34" rx="22" ry="25" fill="#e9ffb0" opacity=".6" ${GLOW}/><g transform="rotate(12 32 34)" stroke="#0c1f12" stroke-width="1.800" stroke-linejoin="round">`
      + '<path d="M17 20h30v33q-15 7-30 0z" fill="#12803f"/><path d="M17 47q15 7 30 0v6q-15 7-30 0z" fill="#c4c9d0"/><ellipse cx="32" cy="20" rx="15" ry="4.500" fill="#4b3320"/><ellipse cx="32" cy="34" rx="10.500" ry="7" fill="#ffd0cd"/><ellipse cx="32" cy="34" rx="7" ry="4.200" fill="#b8443f"/>'
      + '<g fill="#fff7de" stroke-width="1.400"><circle cx="21" cy="17" r="5"/><circle cx="30" cy="13" r="6.500"/><circle cx="40" cy="16" r="5.500"/><circle cx="18" cy="24" r="3"/></g><path d="M36 9l5-7M41 12l9-6" fill="none" stroke="#8fe06a" stroke-width="3" stroke-linecap="round"/></g>'),
  };
  const RED = '#b3372f', CREAM = '#ead2bd', DEEP = '#4a0f0d';
  ART.우지율 = {
    // 이형의 신체: 왼쪽 반은 우지율, 오른쪽 반은 거인의 얼굴
    body: draw('#1a0a14', '#a8542e', `<clipPath id="l"><path d="M0 0h32v64H0z"/></clipPath><clipPath id="r"><path d="M32 0h32v64H32z"/></clipPath><circle cx="32" cy="32" r="25" fill="#ffd9a0" opacity=".6" ${GLOW}/>`
      + '<g clip-path="url(#l)" stroke="#2a1206" stroke-width="2" stroke-linejoin="round"><path d="M8 64c0-9 8-12 24-12v12z" fill="#fbf7ee"/><path d="M25 44h14v12H25z" fill="#d98c55"/><path d="M25 50l7 9-10 4-6-8z" fill="#17181d"/><circle cx="32" cy="30" r="20" fill="url(#skin)"/>'
      + '<path d="M12 38C6 18 16 3 32 3v11l-3 9-4-6-3 11-4-7-2 12-3-5z" fill="#1b1a20"/><path d="M29 7c-6 2-10 7-11 13M24 7c-5 3-8 8-8 14" fill="none" stroke="#6a6878" stroke-width="1.500" stroke-linecap="round"/></g>'
      + `<g clip-path="url(#r)"><g transform="translate(-4.800 -3.500) scale(1.150)"><g stroke="${DEEP}" stroke-width="2" stroke-linejoin="round"><path d="M22 44h20l8 20H14z" fill="${RED}"/><path d="M15 27C15 13 22 6 32 6s17 7 17 21c0 14-6 25-17 25S15 41 15 27z" fill="${RED}"/><path d="M15 25C15 12 22 6 32 6s17 6 17 19l-7-3H22z" fill="${CREAM}"/><path d="M21 38h22l-3 9H24z" fill="#fff6e4"/></g>`
      + `<path d="M21 42.500h22M34.500 38v9M39 38v9" stroke="${DEEP}" stroke-width="1.300"/><path d="M45 25l-11 3 2 5 8-1z" fill="#1a0504"/><circle cx="38.500" cy="29.500" r="1.900" fill="#ffe08a"/></g></g><path d="M32 2v60" stroke="#fff" stroke-width="2" opacity=".9"/>`),
    // 딱밤: 네 손가락이 차례로 튕겨 나간다
    flick: draw('#1a1030', '#6a54b8', `<polygon points="${star(47, 17, 8, 17, 8)}" fill="#ffe27a" ${GLOW}/><polygon points="${star(47, 17, 7, 11, 5)}" fill="#fff"/><g stroke="#2a1538" stroke-width="2" stroke-linejoin="round" fill="url(#skin)">`
      + '<rect x="24" y="10" width="8.500" height="28" rx="4.200" transform="rotate(28 28 38)"/><rect x="19" y="13" width="8.500" height="26" rx="4.200" transform="rotate(8 23 39)"/><rect x="13" y="18" width="8" height="22" rx="4" transform="rotate(-10 17 40)"/><rect x="8" y="25" width="7.500" height="18" rx="3.700" transform="rotate(-28 12 42)"/>'
      + '<path d="M13 38c6-5 18-6 25 0l-2 17c-6 5-15 5-20 0z"/><path d="M36 41c5-4 11-5 13-2s-4 9-13 11z"/></g>'),
    // 카우벨: 울리는 검은 종
    cowbell: draw('#1d1504', '#a8842a', `<path d="M32 12l15 38H17z" fill="#fff0b0" opacity=".8" ${GLOW}/><g fill="none" stroke="#ffe9a3" stroke-width="3" stroke-linecap="round"><path d="M12 22q-5 10 0 21M5 17q-6 15 0 31M52 22q5 10 0 21M59 17q6 15 0 31"/></g>`
      + '<path d="M26 14q0-7 6-7t6 7" fill="none" stroke="#15161b" stroke-width="4"/><path d="M24 14h16l9 36H15z" fill="#23252d" stroke="#0b0c10" stroke-width="2" stroke-linejoin="round"/><path d="M27 18h4l-4 28h-7z" fill="#6d7282" opacity=".7"/><ellipse cx="32" cy="50" rx="17" ry="4.500" fill="#0b0c10"/><circle cx="32" cy="52" r="3.500" fill="#c9a23c"/>'),
    // 초대형 거인: 살가죽 없는 얼굴
    titan: draw('#240604', '#c25a2a', `<circle cx="32" cy="32" r="24" fill="#ffd9a0" opacity=".7" ${GLOW}/><g stroke="${DEEP}" stroke-width="2" stroke-linejoin="round"><path d="M22 44h20l8 20H14z" fill="${RED}"/><path d="M15 27C15 13 22 6 32 6s17 7 17 21c0 14-6 25-17 25S15 41 15 27z" fill="${RED}"/><path d="M15 25C15 12 22 6 32 6s17 6 17 19l-7-3H22z" fill="${CREAM}"/><path d="M21 38h22l-3 9H24z" fill="#fff6e4"/></g>`
      + `<path d="M21 42.500h22M25.500 38v9M30 38v9M34.500 38v9M39 38v9" stroke="${DEEP}" stroke-width="1.300"/><path d="M19 25l11 3-2 5-8-1zM45 25l-11 3 2 5 8-1z" fill="#1a0504"/><circle cx="25.500" cy="29.500" r="1.700" fill="#ffe08a"/><circle cx="38.500" cy="29.500" r="1.700" fill="#ffe08a"/>`),
    // 꿀밤: 위에서 떨어지는 붉은 주먹
    knuckle: draw('#240604', '#a8402a', `<polygon points="${star(32, 50, 9, 19, 9)}" fill="#ffe27a" ${GLOW}/><g transform="rotate(180 32 29)">${fist(RED, DEEP)}</g><path d="M25 22v-9M33 20V10M41 22v-9" stroke="${CREAM}" stroke-width="2" stroke-linecap="round" opacity=".8"/><polygon points="${star(32, 51, 8, 11, 5)}" fill="#fff"/>`),
    // 밟기: 내리찍는 붉은 발
    stomp: draw('#240604', '#a8402a', `<ellipse cx="32" cy="54" rx="27" ry="6" fill="#ffd9a0" ${GLOW}/><g stroke="${DEEP}" stroke-width="2" stroke-linejoin="round"><path d="M17 4h19l1 27c9 3 17 7 18 16H15c-2-8 2-14 2-20z" fill="${RED}"/><path d="M16 23h21v7H16z" fill="${CREAM}"/></g>`
      + `<path d="M22 5l1 17M28 5v17M33 5l-1 17M22 32l-1 13M30 33l6 12" stroke="${CREAM}" stroke-width="1.500" opacity=".7"/><path d="M40 47v-5M46 47v-4M51 47v-3" stroke="${DEEP}" stroke-width="2"/><path d="M4 48l7 3M60 48l-7 3M8 60h48" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`),
  };
  const COMMON_ART = {
    skin: draw('#1c0a04', '#8a4a22', `<path d="M32 5l23 8v17c0 15-10 24-23 30C19 54 9 45 9 30V13z" fill="#ff9d4d" ${GLOW}/><path d="M32 5l23 8v17c0 15-10 24-23 30C19 54 9 45 9 30V13z" fill="#7a3f1c" stroke="#2a1206" stroke-width="2"/><path d="M32 11l17 6v13c0 11-7 18-17 23-10-5-17-12-17-23V17z" fill="url(#skin)"/>`
        + '<path d="M32 44C17 34 20 22 26.500 22c3 0 4.700 2 5.500 4 .8-2 2.500-4 5.500-4C44 22 47 34 32 44z" fill="#e0303c" stroke="#6d0d17" stroke-width="1.500"/>'),
    charge: draw('#031029', '#1450a8', `<path d="M32 5c3 12 17 18 17 34a17 17 0 0 1-34 0c0-9 5-13 7-20 3 3 5 6 5 9 4-5 6-13 5-23z" fill="#2f8dff" ${GLOW}/><path d="M32 5c3 12 17 18 17 34a17 17 0 0 1-34 0c0-9 5-13 7-20 3 3 5 6 5 9 4-5 6-13 5-23z" fill="#3f9bff"/>`
      + '<path d="M33 25c2 7 9 10 9 18a10 10 0 0 1-20 0c0-5 3-7 4-11 2 1 3 3 3 5 3-3 4-7 4-12z" fill="#a5dbff"/><path d="M32 39c1 4 4 5 4 8.500a4 4 0 0 1-8 0c0-3.500 3-4.500 4-8.500z" fill="#fff"/>'),
    heal: draw('#03170b', '#127038', `<path d="M25 11h14v14h14v14H39v14H25V39H11V25h14z" fill="#3dff86" ${GLOW}/><path d="M25 11h14v14h14v14H39v14H25V39H11V25h14z" fill="#3fd977" stroke="#0a3a1c" stroke-width="2" stroke-linejoin="round"/><path d="M28 14h8v14h14v8H36v14h-8V36H14v-8h14z" fill="#e4ffee"/>`),
  };
  const blank = draw('#0b0e18', '#232a3f', '<rect x="15" y="15" width="34" height="34" rx="5" fill="none" stroke="#7e88a6" stroke-width="3" stroke-dasharray="7 5"/>'); // 아직 없는 자리
  const icon = (who, id) => 'data:image/svg+xml,' + encodeURIComponent(ART[FIGHTERS[who].name]?.[id] ?? COMMON_ART[id] ?? blank);

  return { title: (name) => TITLES[name] ?? '', text, canCrit, passive, icon };
})();
