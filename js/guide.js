'use strict';
// 캐릭터 설명 화면에 나오는 글과 스킬 그림. 숫자는 rules.js에서 가져오므로 밸런스를 바꾸면 설명도 저절로 바뀐다.
const Guide = (() => {
  const { CONFIG, FIGHTERS } = Rules;
  const percent = (x) => `*${Math.round(x * 100)}%*`; // *별표* 사이는 화면에서 밝게 보인다
  const hurt = (n) => `피해 *${n}*${[2, 4, 5, 9].includes(n % 10) ? '를' : '을'}`;

  // 이름 아래에 금색으로 나오는 별명
  const TITLES = { 양형우: '위고비를 이긴 자', 청뢰: '푸른 번개', 유경빈: '혼돈을 부르는 자', 유현민: '멈추지 않는 복서', 임용현: '야추를 노리는 자' };

  const TEXTS = {
    양형우: {
      punch: (a) => `단숨에 파고들어 스트레이트를 꽂아서 ${hurt(a.power)} 줘요.`,
      devour: (a) => `커다란 이빨로 물어뜯어서 ${hurt(a.power)} 줘요. 그리고 내가 잃은 체력의 ${percent(a.absorb)}만큼 회복해요. 많이 다쳤을수록 많이 회복해요.`,
      cancel: (a) => `헤드셋을 쓰고 동그란 배리어를 둘러요. 상대의 다음 공격 *${a.blocks}번*의 피해를 ${percent(CONFIG.guardBlock)} 줄여요. 연타는 한 대를 한 번으로 세고, 턴이 지나도 공격을 막기 전에는 사라지지 않아요.`,
      blast: (a) => `머리 위에 주력을 커다랗게 뭉쳐서 던져요. ${hurt(a.power)} 줘요.`,
      domain: (a) => `교실을 우주로 바꾸면서 ${hurt(a.power)} 줘요. *${a.turns}턴* 동안 내 공격이 *${CONFIG.domainPower}배*로 세지고, 매콤 펀치에서는 흑섬이 꼭 터져요.`,
    },
    청뢰: {
      punch: (a) => `번개를 두른 주먹으로 때려서 ${hurt(a.power)} 줘요.`,
      spear: (a) => `번개를 창처럼 던져서 ${hurt(a.power)} 줘요.`,
      shock: (a) => `전기를 쏘아서 ${hurt(a.power)} 주고, 상대의 주력을 *${a.drain}* 줄여요.`,
      thunder: (a) => `하늘에서 커다란 번개를 떨어뜨려서 ${hurt(a.power)} 줘요.`,
    },
    유경빈: {
      punch: (a) => `손가락 하나를 곧게 세우고 파고들어 찔러서 ${hurt(a.power)} 줘요.`,
      frenzy: (a) => `날뛰면서 달려들어 마구 두드려요. ${hurt(a.power)} 주고 상대를 *${a.confuse}턴* 동안 혼돈에 빠뜨려요. `
        + `혼돈에 걸리면 공격할 때 ${percent(CONFIG.confuseChance)} 확률로 자기를 때려서, 체력이 *${CONFIG.confuseDamage}* 줄고 차례가 넘어가요.`,
    },
    유현민: {
      onetwo: () => '왼손을 가볍게 뻗고 곧바로 오른손을 꽂아요.',
      dempsey: () => '∞ 모양으로 몸을 흔들며 파고들어서 좌우 훅을 번갈아 꽂아요.',
      tackle: (a) => `걸어가서 가까이 붙은 다음 어깨를 틀어 들이받아요. ${hurt(a.power)} 줘요.`,
    },
  };
  TEXTS.임용현 = {
    pingpong: () => `탁구공을 힘껏 던져요. 피해는 공 색깔에 따라 ${Rules.BALLS.map((b) => `${b.name} 공 *${b.power}*`).join(', ')}이에요. 영역 안에서 쓰면 주사위도 굴려요.`,
    axel: (a) => `빙판처럼 미끄러져 가서 뛰어올라요. 공중에서 *세 바퀴 반*을 돌고 그대로 발로 차요. ${hurt(a.power)} 주고 행운이 *${a.luck}%* 차요. 영역 안에서 쓰면 주사위도 굴려요.`,
    domain: (a) => `행운이 *${a.needLuck}%* 이상일 때 *${a.turns}턴* 동안 주사위 영역을 펼쳐요. 1번이나 2번 스킬을 쓸 때마다 내가 고른 주사위를 굴려요. 3개가 모두 같은 숫자면 영역이 깨지고 *잭팟*! `
      + `*${CONFIG.feverTurns}턴* 동안 행운이 *${CONFIG.maxLuck}%*가 되고, 주력이 늘 가득 차고, 공격이 *${CONFIG.feverPower}배*가 되고, 탁구공의 흑섬 확률이 ${percent(CONFIG.feverCrit)}가 되고, 내 차례마다 체력을 *${CONFIG.feverHeal}* 회복해요. 잭팟 없이 끝나면 행운이 *절반*만 남아요.`,
  };
  const COMMON = {
    charge: (a, { regen = CONFIG.energyPerTurn }) => `공격하지 않고 주력을 *${a.gain}* 모아요. 이것과 따로, 내 차례가 올 때마다 주력이 *${regen}*씩 저절로 차요.`,
    heal: (a, { name }) => `${{ 양형우: '쫀드기를 먹고', 임용현: '황치즈 감자칩을 먹고' }[name] ?? '한쪽 무릎을 꿇고 숨을 골라서'} 체력을 *${a.heal}* 회복해요. 한 판에 *${CONFIG.healUses}번*까지 쓸 수 있어요.`,
  };
  const PASSIVES = {
    skin: ({ maxHp }) => `두꺼운 피부 덕분에 최대 체력이 *${maxHp}*이에요.`,
    focus: ({ focus, skills }) => `흑섬을 터뜨릴 때마다 주력을 *${focus}* 얻어요. 여러 번 때리는 기술은 한 대마다 따로 얻어서, 뎀프시롤 한 번으로 *${focus * skills.dempsey.blows}*까지 얻을 수 있어요.`,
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
    <linearGradient id="bolt" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#7cc8ff"/></linearGradient>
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
  const zigzag = (points, width = 3) => `<polyline points="${points}" fill="none" stroke="#38a8ff" stroke-width="${width + 3}" stroke-linejoin="round" ${GLOW}/>`
    + `<polyline points="${points}" fill="none" stroke="#e8f6ff" stroke-width="${width}" stroke-linejoin="miter"/>`;
  const sparkle = (x, y, r, color) => `<polygon points="${star(x, y, 5, r, r * 0.45)}" fill="${color}"/>`;

  const ART = {
    양형우: {
      punch: draw('#2a0705', '#a8260f', `<polygon points="${star(32, 32, 11, 33, 19)}" fill="#ff7a1f" ${GLOW}/><polygon points="${star(32, 32, 11, 30, 18)}" fill="url(#fire)"/>${fist('url(#skin)', '#4a1206')}`),
      devour: draw('#120204', '#6d0d17', '<path d="M4 20Q32 2 60 20v24Q32 62 4 44z" fill="#1a0206"/>'
        + '<g fill="#fff" stroke="#3a0a10" stroke-width="1.200" stroke-linejoin="round"><path d="M5 17l5 17 6-20zM16 13l6 20 7-22zM28 10.500l4 24 4-24zM35 11l7 22 6-20zM48 14l6 20 5-17z"/><path d="M8 48l6-13 6 16zM20 51l6-15 5.500 17zM32.500 53l5.500-17 6 15zM44 51l6-16 6 13z"/></g>'
        + '<path d="M2 14Q32 0 62 14v6Q32 4 2 20z" fill="#c22e3c"/><path d="M4 45Q32 60 60 45v8Q32 68 4 53z" fill="#c22e3c"/>'),
      cancel: draw('#050a1c', '#1d3a86', `<circle cx="32" cy="33" r="26" fill="#58b6ff" fill-opacity=".14" stroke="#8fd4ff" stroke-width="2"/><circle cx="32" cy="33" r="26" fill="none" stroke="#58b6ff" stroke-width="4" ${GLOW}/>`
        + '<path d="M17 37v-5a15 15 0 0 1 30 0v5" fill="none" stroke="#0a1230" stroke-width="8"/><path d="M17 37v-5a15 15 0 0 1 30 0v5" fill="none" stroke="#5f7fd6" stroke-width="4.500"/>'
        + '<g stroke="#0a1230" stroke-width="2"><rect x="11" y="32" width="12" height="18" rx="5" fill="#3b57ad"/><rect x="41" y="32" width="12" height="18" rx="5" fill="#3b57ad"/></g><path d="M14.500 36v10M49.500 36v10" stroke="#a9bff5" stroke-width="2" stroke-linecap="round"/>'),
      blast: draw('#03102b', '#124a94', `<polygon points="${star(32, 32, 9, 34, 13, 0.2)}" fill="#38a8ff" ${GLOW}/><polygon points="${star(32, 32, 9, 31, 13, 0.2)}" fill="#7cc8ff"/><polygon points="${star(32, 32, 9, 22, 11, 0.55)}" fill="#d8f0ff"/><circle cx="32" cy="32" r="9" fill="#fff"/>`),
      domain: draw('#02030a', '#131b3d', `<g fill="#fff"><circle cx="9" cy="12" r="1.200"/><circle cx="53" cy="9" r="1.500"/><circle cx="57" cy="47" r="1.200"/><circle cx="12" cy="53" r="1.500"/><circle cx="30" cy="5" r=".9"/><circle cx="37" cy="59" r=".9"/></g>`
        + `<circle cx="32" cy="32" r="19" fill="none" stroke="#f6c80a" stroke-width="8" ${GLOW}/><circle cx="32" cy="32" r="19" fill="#000" stroke="#ffe94d" stroke-width="4.500"/><circle cx="32" cy="32" r="19" fill="none" stroke="#fffbd0" stroke-width="1.500"/>`
        + '<path d="M21 34a11 11 0 0 1 17-10M43 30a11 11 0 0 1-17 10" fill="none" stroke="#9fb0c4" stroke-width="2" stroke-linecap="round" opacity=".8"/>'),
    },
    청뢰: {
      punch: draw('#04102a', '#15519f', `<polygon points="${star(32, 32, 11, 33, 19)}" fill="#38a8ff" ${GLOW}/>${zigzag('3,14 14,19 9,27 19,31', 2.5)}${zigzag('61,12 50,18 56,26 46,30', 2.5)}${fist('#cfe9ff', '#0b2a55')}`),
      spear: draw('#030d24', '#0f3f85', `<path d="M7 57L36 28" stroke="#38a8ff" stroke-width="10" stroke-linecap="round" ${GLOW}/><path d="M58 6L46 34 41 29 7 57 34 22 29 17z" fill="#38a8ff" ${GLOW}/>`
        + '<path d="M59 5L46.500 34.500 40.500 28.500 6 58 33.500 22 28 16.500z" fill="url(#bolt)"/><path d="M12 22l8 3-3 5 8 3M42 58l-3-8 6-2-3-8" fill="none" stroke="#9fd8ff" stroke-width="2"/>'),
      shock: draw('#030d24', '#0f3f85', `<circle cx="32" cy="32" r="13" fill="#38a8ff" ${GLOW}/>${zigzag('32,32 22,23 25,17 10,8', 2.5)}${zigzag('32,32 43,25 40,18 55,9', 2.5)}${zigzag('32,32 23,42 27,47 11,57', 2.5)}${zigzag('32,32 42,41 39,47 54,56', 2.5)}<circle cx="32" cy="32" r="9" fill="#fff"/>`),
      thunder: draw('#030a1c', '#163a78', `<path d="M39 8L17 36h12l-7 20 26-29H35l9-19z" fill="#38a8ff" ${GLOW}/><ellipse cx="24" cy="57" rx="21" ry="5" fill="#38a8ff" ${GLOW}/><ellipse cx="24" cy="57.500" rx="15" ry="2.500" fill="#d8f0ff"/>`
        + '<path d="M40 6L17 36h12l-7 21 27-30H35l10-21z" fill="url(#bolt)"/><g fill="#5d6f92"><circle cx="10" cy="8" r="10"/><circle cx="25" cy="4" r="11"/><circle cx="42" cy="4" r="11"/><circle cx="56" cy="8" r="10"/></g><g fill="#7f92b8"><circle cx="17" cy="1" r="9"/><circle cx="34" cy="-2" r="10"/><circle cx="50" cy="0" r="9"/></g>'),
    },
    유경빈: {
      punch: draw('#150d06', '#6b4a1c', `<polygon points="${star(57, 29, 8, 15, 5)}" fill="#ffd34d" ${GLOW}/>`
        + '<g fill="url(#skin)" stroke="#3b1f0c" stroke-width="2" stroke-linejoin="round"><path d="M2 25h15v26H2z"/><path d="M14 27c0-4 4-5 7-5h30c6.500 0 6.500 9.500 0 9.500H34v18c0 4-2 5.500-6 5.500h-8c-4 0-6-2-6-6z"/><rect x="21" y="31" width="19" height="8.500" rx="4.200"/><rect x="21" y="39" width="17.500" height="8.300" rx="4.100"/><rect x="21" y="46.800" width="15" height="7.700" rx="3.800"/><path d="M14 30c3-9 9-14 13-15 5-.500 6.500 5 3 8l-6 8z"/></g>'
        + `<polygon points="${star(57, 27, 4, 8, 2)}" fill="#fff"/>`),
      frenzy: draw('#12041f', '#5a1c8f', `<path d="M33 33c2-3 7 0 5 5-3 7-15 6-17-4-2-12 12-20 22-13 13 9 9 28-7 32-19 4-32-14-25-30" fill="none" stroke="#c77dff" stroke-width="7" stroke-linecap="round" ${GLOW}/>`
        + '<path d="M33 33c2-3 7 0 5 5-3 7-15 6-17-4-2-12 12-20 22-13 13 9 9 28-7 32-19 4-32-14-25-30" fill="none" stroke="#f0dcff" stroke-width="4" stroke-linecap="round"/>'
        + sparkle(51, 12, 9, '#ffd83d') + sparkle(12, 50, 7, '#ffd83d') + sparkle(55, 53, 6, '#c77dff')),
    },
    유현민: {
      focus: draw('#0d0206', '#6a0f22', `<polygon points="${star(32, 32, 9, 31, 11, 0.35)}" fill="#ff2a45" ${GLOW}/><polygon points="${star(32, 32, 9, 30, 11, 0.35)}" fill="#08040a" stroke="#ff3b55" stroke-width="1.6" stroke-linejoin="round"/>`
        + '<path d="M36 15L21 35h9l-4 15 17-21h-10l6-14z" fill="#7cc8ff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>'),
      onetwo: draw('#0a1420', '#37607f', `<path d="M0 14h15M0 22h10M0 46h13M0 54h20" stroke="#d6f1ff" stroke-width="2.500" stroke-linecap="round" opacity=".7"/><g transform="translate(-6 -9) scale(.8)">${fist('#d9a57c', '#22120a')}</g><g transform="translate(15 11) scale(.9)">${fist('url(#skin)', '#3b1f0c')}</g>`),
      dempsey: draw('#041a2b', '#12648f', `<path d="M32 32C24 18 7 18 7 32s17 14 25 0 25-14 25 0-17 14-25 0z" fill="none" stroke="#49bdf5" stroke-width="10" ${GLOW}/><path d="M32 32C24 18 7 18 7 32s17 14 25 0 25-14 25 0-17 14-25 0z" fill="none" stroke="#9adfff" stroke-width="6.500"/><path d="M32 32C24 18 7 18 7 32s17 14 25 0 25-14 25 0-17 14-25 0z" fill="none" stroke="#fff" stroke-width="2.200"/>`
        + '<path d="M36 21l10-7v14zM11 43l10-7v14z" fill="#fff"/>'),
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
    axel: draw('#04182a', '#2a86b8', `<g fill="none" stroke-linecap="round"><path d="M8 47c3 9 45 10 49-1M7 33c8 9 42 9 50-3M12 20c8 6 33 6 40-2" stroke="#7fdcff" stroke-width="7" ${GLOW}/></g>`
      + '<path d="M52 18c-5-5-30-6-40 2M57 30c-7-7-44-8-50 3M57 46c-6-6-45-7-49 1" fill="none" stroke="#5cc6f2" stroke-width="3" stroke-linecap="round" opacity=".75"/>'
      + '<g fill="none" stroke="#062033" stroke-linecap="round" stroke-linejoin="round"><path d="M33 23l-1 14" stroke-width="15"/><path d="M34 38l-1 20M30 38l5 19" stroke-width="8"/><circle cx="34" cy="11" r="7.500" fill="#062033" stroke-width="3"/></g>'
      + '<g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"><path d="M33 23l-1 14" stroke-width="11"/><path d="M34 38l-1 20M30 38l5 19" stroke-width="4.500"/><path d="M27 24l9 5M39 23l-9 7" stroke="#e0a67c" stroke-width="4"/><circle cx="34" cy="11" r="7" fill="#e0a67c" stroke="none"/></g>'
      + '<path d="M8 47c3 9 45 10 49-1M7 33c8 9 42 9 50-3M12 20c8 6 33 6 40-2" fill="none" stroke="#eafaff" stroke-width="3" stroke-linecap="round"/>'
      + sparkle(10, 11, 6, '#fff') + sparkle(56, 57, 5, '#dff6ff')),
    domain: draw('#7d8796', '#f4f6fa', `<circle cx="32" cy="34" r="22" fill="#ffd34d" ${GLOW} opacity=".8"/>${die(18, 24, 24, -14, 6)}${die(46, 23, 24, 12, 6)}${die(32, 45, 25, -4, 6)}`),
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
