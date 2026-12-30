// 화면 담당: 3D, 애니메이션, 버튼. 승패나 피해량은 rules.js가 결정한다.
(async function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { CONFIG, FIGHTERS } = Rules;

  // 브라우저의 그래픽 가속이 꺼져 있으면 그래픽카드 대신 CPU로 그려서 아주 느리다.
  const softwareOnly = (() => {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /swiftshader|basic render|llvmpipe|software/i.test(name);
    } catch { return false; }
  })();
  const SLOW_HINT = '그래픽 가속이 꺼져 있어 느려요. 브라우저 설정 → 시스템 → 그래픽 가속을 켜 주세요.';

  let THREE, renderer, Reflector;
  try {
    // 거울은 없어도 게임이 되므로 받지 못하면 그냥 넘어간다.
    const mirrorLoading = import('three/addons/objects/Reflector.js').catch(() => ({}));
    THREE = await import('three');
    ({ Reflector } = await mirrorLoading);
    renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: !softwareOnly, stencil: true });
  } catch (error) {
    console.error(error);
    $('homeNotice').textContent = THREE
      ? '이 브라우저에서 3D(WebGL)를 켤 수 없어요. 최신 크롬이나 엣지로 열어 주세요.'
      : '3D 라이브러리를 받지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.';
    return;
  }

  // ── 무대 ───────────────────────────────────────────────
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfc6da);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
  renderer.shadowMap.enabled = true;
  // 게임 속 시각. 치명타 때 멈추거나 느려진다.
  const clock = { at: performance.now(), real: performance.now(), rate: 1 };
  const gameNow = () => clock.at + (performance.now() - clock.real) * clock.rate;
  function setPace(rate) { clock.at = gameNow(); clock.real = performance.now(); clock.rate = rate; }

  let homeOpen = true, homeSince = gameNow(), lowMode = false;
  let saver = 0; // 느린 기기에서 자동으로 낮춘 화질 단계(0~4)

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b0a8, 2));
  const sun = new THREE.DirectionalLight(0xfff6e8, 1.8);
  sun.position.set(0.5, 7, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, far: 25 });
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const FRONT = 10; // 이펙트의 그리는 순서. 영역 전개의 블랙홀(1~5)보다 나중에 그려서 가려지지 않게 한다
  // 교실은 한 묶음으로 모아서, 영역 전개 때 통째로 숨길 수 있게 한다.
  const outside = new Set(scene.children);
  const classroom = buildClassroom(THREE, scene, Reflector);
  const room = new THREE.Group();
  for (const object of scene.children.filter((o) => !outside.has(o))) room.add(object);
  scene.add(room);
  const domain = buildDomain(THREE, scene);
  const diceWorld = buildDiceDomain(THREE, scene);
  let world = null; // 지금 열려 있는 영역의 배경: 'space' 우주, 'dice' 주사위, null 교실
  function showDomain(kind) {
    kind ||= null;
    if (world === kind) return;
    world = kind;
    domain.show(kind === 'space');
    diceWorld.show(kind === 'dice');
    room.visible = !kind;
    $('hud').classList.toggle('bright', kind === 'dice');
  }
  const worldOf = (who) => (Rules.getActions(who).domain?.dice ? 'dice' : 'space');

  // ── 졸라맨: 관절마다 그룹을 두고 회전시킨다 ────────────────
  // turn은 몸을 카메라 쪽으로 살짝 트는 각도다. 공격할 때는 0이라 상대를 똑바로 본다.
  const POSES = {
    idle: { turn: 0.55, spine: 0.06, armL: -0.45, foreL: -0.75, armR: 0.15, foreR: -0.75, legL: -0.5, shinL: 0.55, legR: 0.35, shinR: 0.2 },
    punch: { turn: 0, spine: 0.35, armL: 0.5, foreL: -1.5, armR: -1.8, foreR: 0, legL: -0.8, shinL: 0.7, legR: 0.7, shinR: 0.1 },
    cast: { turn: 0, spine: 0.2, armL: -1.7, foreL: 0, armR: -1.7, foreR: 0, legL: -0.5, shinL: 0.5, legR: 0.5, shinR: 0.1 },
    raise: { turn: 0.4, spine: -0.15, armL: -2.9, foreL: -0.2, armR: -2.9, foreR: -0.2, legL: -0.2, shinL: 0.2, legR: 0.2, shinR: 0.2 },
    hit: { turn: 0.2, spine: -0.5, armL: -0.9, foreL: -0.3, armR: -1.1, foreR: -0.3, legL: -0.6, shinL: 0.3, legR: 0.1, shinR: 0.5 },
    limp: { turn: 0, spine: 0, armL: -0.3, foreL: -0.2, armR: 0.3, foreR: -0.2, legL: -0.1, shinL: 0.2, legR: 0.1, shinR: 0.1 },
    sign: { turn: 0.3, spine: 0.06, armL: 0.25, foreL: -0.5, armR: -1.35, foreR: -1.85, legL: -0.45, shinL: 0.6, legR: 0.35, shinR: 0.35 }, // 영역 전개
    // 회복: 왼 무릎을 세우고 왼손을 얹은 채 오른손으로 바닥을 짚는다.
    kneel: { turn: 0.55, spine: 0.55, armL: -0.56, foreL: -2.12, armR: -0.68, foreR: 0, legL: -1.85, shinL: 1.85, legR: 0.78, shinR: 0.94, armLz: -0.1, armRz: 0.05, toeR: 1.2 },
    // 회복(양형우): 쫀드기를 입에 대고, 뜯어서 씹는다.
    bite: { turn: 0.9, spine: 0.04, armL: -0.15, foreL: -1.8, armR: -1.01, foreR: -1.73, legL: -0.3, shinL: 0.35, legR: 0.25, shinR: 0.15, armLz: -0.35, armRz: -0.77 },
    chew: { turn: 0.9, spine: 0, armL: -0.12, foreL: -1.8, armR: -0.76, foreR: -1.76, legL: -0.3, shinL: 0.35, legR: 0.25, shinR: 0.15, armLz: -0.35, armRz: -0.65, head: -0.12 },
    // 회복(임용현): 감자칩 봉지에 손을 넣고 → 꺼내서 입에 넣고 → 씹는다.
    scoop: { turn: 0.9, spine: 0.1, armL: 0, foreL: -1.72, armR: -0.85, foreR: -1.32, legL: -0.3, shinL: 0.35, legR: 0.25, shinR: 0.15, armLz: -0.41, armRz: -0.92, head: 0.2, headY: 0.12 },
    munch: { turn: 0.9, spine: 0.02, armL: 0, foreL: -1.72, armR: -0.88, foreR: -1.76, legL: -0.3, shinL: 0.35, legR: 0.25, shinR: 0.15, armLz: -0.41, armRz: -0.95, head: 0.04 },
    win: { turn: 0.9, spine: -0.05, armL: -0.2, foreL: -0.3, armR: -3, foreR: 0, legL: -0.1, shinL: 0.1, legR: 0.15, shinR: 0 },
  };
  // 스트레이트: 걸어 들어가 뒷손을 턱 옆에서 곧게 뻗고, 한 걸음 물러난다.
  const GUARD = { turn: 0, spine: 0.16, armL: -0.95, foreL: -1.75, armR: -0.75, foreR: -2.0, armLz: 0.12, armRz: 0.12, twist: -0.15, legL: -0.6, shinL: 0.65, legR: 0.5, shinR: 0.3 };
  Object.assign(POSES, {
    guard: GUARD,
    stride: { turn: 0.15, spine: 0.24, armL: 0.1, foreL: -1.5, armR: -0.9, foreR: -1.6, legL: 0.5, shinL: 0.75, legR: -0.7, shinR: 0.6, twist: 0.2, hop: 0.03 },
    load: { ...GUARD, spine: 0.1, twist: -0.7, armL: -1.25, foreL: -1.2, armR: -0.55, foreR: -2.3, armRz: 0.2, legL: -0.5, shinL: 0.75, legR: 0.4, shinR: 0.65 },
    straight: { ...GUARD, spine: 0.28, twist: 0.75, armR: -2.3, foreR: -0.02, armRz: 0, armL: -0.7, foreL: -2.1, legL: -0.9, shinL: 0.8, legR: 0.85, shinR: 0.08, head: -0.12 },
    straightEnd: { ...GUARD, spine: 0.33, twist: 0.88, armR: -2.22, foreR: -0.02, armRz: 0, armL: -0.7, foreL: -2.1, legL: -0.9, shinL: 0.8, legR: 0.92, shinR: 0.05, head: -0.12 },
    // 지건: 스트레이트처럼 들어가서 팔을 가슴 높이로 곧게 찌른다.
    jab: { ...GUARD, spine: 0.26, twist: 0.75, armR: -1.86, foreR: -0.02, armRz: 0, armL: -0.7, foreL: -2.1, legL: -0.9, shinL: 0.8, legR: 0.85, shinR: 0.08, head: -0.12 },
    jabEnd: { ...GUARD, spine: 0.3, twist: 0.92, armR: -1.84, foreR: 0, armRz: 0, armL: -0.7, foreL: -2.1, legL: -0.95, shinL: 0.82, legR: 0.95, shinR: 0.04, head: -0.12 },
    // 원 투: 앞손(왼손)을 가볍게 뻗고, 그 손을 거두며 뒷손을 꽂는다.
    one: { ...GUARD, spine: 0.2, twist: -0.62, armL: -2.12, foreL: -0.03, armLz: 0, armR: -0.7, foreR: -2.15, legL: -0.85, shinL: 0.72, legR: 0.62, shinR: 0.3, head: -0.08 },
    // 어깨빵: 평범하게 걸어가 코앞에 서서 → 어깨를 뒤로 뺐다가 → 몸을 확 틀어 오른쪽 어깨로 친다.
    stepR: { turn: 0.12, spine: 0.05, twist: -0.12, armL: -0.42, foreL: -0.4, armR: 0.34, foreR: -0.25, legL: 0.4, shinL: 0.2, legR: -0.44, shinR: 0.1 },
    stepL: { turn: 0.12, spine: 0.05, twist: 0.12, armL: 0.34, foreL: -0.25, armR: -0.42, foreR: -0.4, legL: -0.44, shinL: 0.1, legR: 0.4, shinR: 0.2 },
    passR: { turn: 0.12, spine: 0.04, armL: -0.04, foreL: -0.32, armR: -0.04, foreR: -0.32, legL: 0, shinL: 0.05, legR: -0.28, shinR: 0.8 },
    passL: { turn: 0.12, spine: 0.04, armL: -0.04, foreL: -0.32, armR: -0.04, foreR: -0.32, legL: -0.28, shinL: 0.8, legR: 0, shinR: 0.05 },
    near: { turn: 0.05, spine: 0.03, armL: -0.12, foreL: -0.4, armR: 0.05, foreR: -0.4, legL: -0.28, shinL: 0.22, legR: 0.2, shinR: 0.14 },
    wind: { turn: 0.05, spine: 0.12, twist: -0.75, armL: -0.45, foreL: -0.9, armR: 0.3, foreR: -1.1, legL: -0.5, shinL: 0.72, legR: 0.12, shinR: 0.62, head: -0.05 },
    ram: { turn: 0, spine: 0.26, twist: 1.3, armL: 0.55, foreL: -0.8, armLz: 0.35, armR: -0.32, foreR: -1.75, armRz: 0, legL: 0.6, shinL: 0.16, legR: -0.72, shinR: 0.62, head: -0.12 },
    ramEnd: { turn: 0, spine: 0.3, twist: 1.5, armL: 0.75, foreL: -0.7, armLz: 0.45, armR: -0.28, foreR: -1.75, armRz: 0, legL: 0.72, shinL: 0.1, legR: -0.8, shinR: 0.6, head: -0.12 },
    // 어깨빵에 맞고 날아갔다가 발로 버티며 미끄러진다.
    blown: { turn: 0.1, spine: -0.42, twist: -0.15, armL: -1.55, foreL: -0.3, armR: -1.7, foreR: -0.35, armLz: 0.3, armRz: 0.3, legL: -0.95, shinL: 0.45, legR: -0.4, shinR: 0.75, head: 0.4, hop: 0.13 },
    skid: { turn: 0.15, spine: 0.42, armL: -0.9, foreL: -0.7, armR: -0.5, foreR: -0.9, armLz: 0.5, armRz: 0.5, legL: -1.0, shinL: 0.95, legR: 0.6, shinR: 0.55, head: -0.3 },
    back: { turn: 0.3, spine: 0.1, armL: -0.75, foreL: -1.3, armR: -0.35, foreR: -1.4, legL: -0.15, shinL: 0.6, legR: 0.05, shinR: 0.55, twist: -0.05, hop: 0.05 },
    // 포식: 몸을 낮춰 웅크렸다가 → 상체째 덮쳐서 물고 → 고개를 채며 뜯어낸다.
    crouch: { turn: 0.12, spine: -0.12, armL: -1.35, foreL: -1.15, armR: -1.1, foreR: -1.35, armLz: 0.55, armRz: 0.55, legL: -0.85, shinL: 1.15, legR: 0.35, shinR: 0.95, head: -0.22, twist: -0.18 },
    pounce: { turn: 0, spine: 0.7, armL: 0.2, foreL: -0.75, armR: 0.4, foreR: -0.75, armLz: 0.42, armRz: 0.42, legL: -0.85, shinL: 0.8, legR: 0.8, shinR: 0.1, head: -0.42, twist: 0.05 },
    pounceEnd: { turn: 0, spine: 0.8, armL: 0.7, foreL: -0.6, armR: 0.85, foreR: -0.6, armLz: 0.36, armRz: 0.36, legL: -0.92, shinL: 0.9, legR: 0.85, shinR: 0.08, head: -0.36, twist: 0.14 },
    tear: { turn: 0.05, spine: 0.3, armL: 0.25, foreL: -1.0, armR: 0.3, foreR: -1.1, armLz: 0.34, armRz: 0.34, legL: -0.68, shinL: 0.85, legR: 0.6, shinR: 0.35, head: -0.3, twist: -0.24 },
    // 영역 전개(양형우): 헤드셋을 가슴 앞에서 들고 → 머리 위로 올려서 → 귀까지 내려쓴다.
    hold: { turn: 0.25, spine: 0.06, armL: -0.75, foreL: -1.35, armR: -0.75, foreR: -1.35, armLz: 0.1, armRz: 0.1, legL: -0.15, shinL: 0.15, legR: 0.12, shinR: 0.1, head: 0.28 },
    lift: { turn: 0.25, spine: -0.06, armL: -2.6, foreL: -0.95, armR: -2.6, foreR: -0.95, armLz: 0.1, armRz: 0.1, legL: -0.15, shinL: 0.12, legR: 0.12, shinR: 0.08, head: 0.05 },
    wear: { turn: 0.25, spine: 0.05, armL: -2.1, foreL: -2.0, armR: -2.1, foreR: -2.0, armLz: 0.28, armRz: 0.28, legL: -0.25, shinL: 0.35, legR: 0.18, shinR: 0.3, head: 0.16 },
    // 탁구공 던지기: 몸을 틀어 손을 머리 뒤로 넘겼다가 → 앞으로 뿌린다.
    pitch: { ...GUARD, spine: -0.16, twist: -0.85, armR: -2.75, foreR: -1.55, armRz: 0.3, armL: -1.55, foreL: -0.25, legL: -1.0, shinL: 0.75, legR: 0.35, shinR: 0.3, head: -0.05 },
    pitchOut: { ...GUARD, spine: 0.2, twist: 0.45, armR: -2.15, foreR: -0.2, armRz: 0.05, armL: -0.3, foreL: -1.2, legL: -0.75, shinL: 0.65, legR: 0.6, shinR: 0.2, head: -0.12 },
    pitchEnd: { ...GUARD, spine: 0.42, twist: 0.9, armR: -0.85, foreR: -0.35, armRz: -0.1, armL: 0.35, foreL: -1.1, legL: -0.85, shinL: 0.8, legR: 0.8, shinR: 0.25, head: -0.25 },
    // 트리플악셀: 두 걸음 미끄러져 가서 → 왼발로 깊이 앉았다가 → 앞으로 뛰어오르며 → 팔다리를 모으고 세 바퀴 반 → 등을 돌린 채 오른발로 차고 → 한 발로 내려선다.
    // 재채기: 고개를 뒤로 확 꺾었다가 → 온몸으로 내뿜고 → 코를 훔친다.
    inhaleBig: { turn: 0.15, spine: -0.42, armL: -0.7, foreL: -1.7, armR: -0.75, foreR: -1.75, armLz: 0.75, armRz: 0.75, legL: -0.55, shinL: 0.35, legR: 0.1, shinR: 0.6, head: -0.85, hop: 0.02 },
    achoo: { turn: 0, spine: 0.95, armL: 0.95, foreL: -0.35, armR: 1.05, foreR: -0.35, armLz: 0.55, armRz: 0.55, legL: -0.95, shinL: 0.95, legR: 0.75, shinR: 0.2, head: -0.62 },
    achooEnd: { turn: 0, spine: 1.12, armL: 1.2, foreL: -0.25, armR: 1.3, foreR: -0.25, armLz: 0.6, armRz: 0.6, legL: -1.0, shinL: 1.05, legR: 0.8, shinR: 0.22, head: -0.5 },
    sniff: { turn: 0.45, spine: 0.16, armL: -0.25, foreL: -0.6, armR: -1.05, foreR: -2.1, armRz: -0.42, legL: -0.4, shinL: 0.5, legR: 0.3, shinR: 0.25, head: 0.12, headY: 0.15 },
    // 도촬: 딴청을 부리며 슬쩍 꺼내고 → 두 손으로 들어 겨눈다. startle: 찍힌 사람이 깜짝 놀란다.
    sly: { turn: 0.75, spine: 0.2, armL: -0.6, foreL: -1.5, armR: -0.6, foreR: -1.5, armLz: 0.02, armRz: 0.02, bendL: 0.35, bendR: 0.35, legL: -0.25, shinL: 0.4, legR: 0.15, shinR: 0.35, head: 0.1, headY: 0.7 },
    aim: { turn: 0.1, spine: 0.14, armL: -1.45, foreL: -1.0, armR: -1.45, foreR: -1.0, armLz: 0.2, armRz: 0.2, bendL: 0.1, bendR: 0.1, legL: -0.45, shinL: 0.6, legR: 0.3, shinR: 0.45, head: 0.08, tip: 0.1 },
    startle: { turn: 0.2, spine: -0.18, armL: -1.5, foreL: -1.7, armR: -1.3, foreR: -1.8, armLz: 0.3, armRz: 0.3, legL: -0.4, shinL: 0.5, legR: 0.1, shinR: 0.45, head: -0.1, headY: 0.35 },
    // 응수: 바로 다리를 넓게 벌리고 몸을 뒤로 빼면서 우산 쥔 손을 명치에 붙였다가 → 깊이 내디디며 한 팔로 찌른다.
    enGarde: { ...GUARD, turn: 0.05, spine: 0.08, twist: 0.35, armR: -1.2, foreR: -0.75, armRz: 0.1, armL: 0.25, foreL: -1.5, armLz: 0.45, legL: -0.5, shinL: 0.5, legR: 0.45, shinR: 0.3, head: -0.02 },
    drawBack: { ...GUARD, turn: 0, spine: -0.18, twist: -0.4, armR: -0.2, foreR: -2.4, armRz: 0, bendR: 0.8, armL: -1.35, foreL: -0.95, armLz: -0.05, legL: -0.85, shinL: 0.12, legR: 0.35, shinR: 0.95, head: 0.12 },
    drawBackEnd: { ...GUARD, turn: 0, spine: -0.26, twist: -0.52, armR: -0.2, foreR: -2.45, armRz: 0, bendR: 0.8, armL: -1.4, foreL: -0.85, armLz: -0.05, legL: -0.98, shinL: 0.08, legR: 0.32, shinR: 1.12, head: 0.16 },
    thrust: { ...GUARD, spine: 0.36, twist: 0.95, armR: -1.98, foreR: 0, armRz: 0, armL: 0.95, foreL: -0.25, armLz: 0.35, legL: -1.3, shinL: 1.2, legR: 0.98, shinR: 0.02, head: -0.2 },
    thrustEnd: { ...GUARD, spine: 0.42, twist: 1.08, armR: -2.02, foreR: 0, armRz: 0, armL: 1.15, foreL: -0.2, armLz: 0.4, legL: -1.38, shinL: 1.28, legR: 1.04, shinR: 0, head: -0.24 },
    // 깨물기: 두 팔을 벌리고 뛰어들어 → 어깨를 붙잡고 물어서 → 고개를 좌우로 흔들고 → 확 뜯으며 떨어진다. grabbed: 물려서 버둥거린다.
    hug: { turn: 0, spine: 0.3, armL: -1.75, foreL: -0.45, armR: -1.75, foreR: -0.45, armLz: 0.75, armRz: 0.75, legL: -0.95, shinL: 1.0, legR: 0.55, shinR: 0.9, head: -0.4, hop: 0.16 },
    cling: { turn: 0, spine: 0.5, twist: 0.22, armL: -1.75, foreL: -0.85, armR: -1.75, foreR: -0.85, armLz: 0.12, armRz: 0.12, legL: -0.75, shinL: 0.8, legR: 0.65, shinR: 0.3, head: 0.12, headY: 0.4 },
    clingTo: { turn: 0, spine: 0.56, twist: -0.24, armL: -1.7, foreL: -0.95, armR: -1.8, foreR: -0.8, armLz: 0.12, armRz: 0.12, legL: -0.78, shinL: 0.85, legR: 0.68, shinR: 0.3, head: 0.2, headY: -0.45 },
    rip: { turn: 0.05, spine: -0.1, twist: -0.3, armL: -1.1, foreL: -0.8, armR: -1.0, foreR: -0.9, armLz: 0.5, armRz: 0.5, legL: -0.7, shinL: 0.6, legR: 0.35, shinR: 0.6, head: -0.45, headY: -0.3 },
    grabbed: { turn: 0.15, spine: -0.16, twist: 0.2, armL: -1.5, foreL: -1.1, armR: -0.9, foreR: -1.5, armLz: 0.5, armRz: 0.6, legL: -0.5, shinL: 0.55, legR: 0.25, shinR: 0.6, head: -0.25, headY: 0.3 },
    grabbedTo: { turn: 0.15, spine: -0.24, twist: -0.22, armL: -1.0, foreL: -1.5, armR: -1.5, foreR: -1.1, armLz: 0.65, armRz: 0.5, legL: -0.35, shinL: 0.6, legR: 0.35, shinR: 0.45, head: -0.35, headY: -0.25 },
    // 옆구리 차기: 왼발을 딛고 오른 무릎을 옆으로 접어 든다 → 다리를 펴며 옆에서 감아 찬다 → 발을 거둔다
    kickLoad: { turn: 0.5, spine: 0.02, twist: -0.4, lean: 0.12, legL: -0.12, shinL: 0.3, legR: -0.65, shinR: 1.85, sideR: 0.75, openR: -1, armL: -1.1, foreL: -1.6, armR: -0.5, foreR: -1.7, armRz: 0.4, toeR: 1.9 },
    kickHit: { turn: -0.05, spine: -0.2, twist: 0.4, lean: 0.42, legL: 0.12, shinL: 0.12, legR: -1.62, shinR: 0.08, sideR: 0.08, openR: -1.1, armL: -0.95, foreL: -1.9, armR: 0.55, foreR: -0.35, armLz: 0.15, armRz: 0.6, head: 0.1, tip: -0.2, toeR: -0.7 },
    kickEnd: { turn: -0.2, spine: -0.18, twist: 0.5, lean: 0.45, legL: 0.12, shinL: 0.14, legR: -1.6, shinR: 0.16, sideR: -0.12, openR: -1.1, armL: -0.95, foreL: -1.9, armR: 0.7, foreR: -0.3, armLz: 0.15, armRz: 0.65, head: 0.1, tip: -0.2, toeR: -0.6 },
    kickBack: { turn: 0.2, spine: 0, twist: 0.1, lean: 0.2, legL: -0.1, shinL: 0.3, legR: -1, shinR: 1.7, sideR: 0.3, openR: -0.6, armL: -0.95, foreL: -1.8, armR: -0.3, foreR: -1.2, armRz: 0.35, toeR: 1.4 },
    hurtSide: { turn: 0.12, spine: 0.1, lean: 0.5, armL: -0.2, foreL: -1.7, armR: -0.8, foreR: -0.7, armLz: 0.1, armRz: 0.7, legL: -0.35, shinL: 0.5, legR: 0.2, shinR: 0.35, sideR: 0.15, head: 0.2, tip: 0.2 }, // 차인 옆구리 쪽으로 꺾인다
    // 좆채: 왼손에 캔을 들고 오른손으로 재료를 넣고 → 두 손으로 잡아 흔든다. 던질 때는 탁구공 던지기 자세를 쓴다.
    pick: { turn: 0.35, spine: 0.04, armL: -0.75, foreL: -1.3, armR: -1.75, foreR: -1.25, armLz: -0.05, armRz: 0.1, legL: -0.3, shinL: 0.35, legR: 0.25, shinR: 0.2, head: 0.05 },
    putIn: { turn: 0.35, spine: 0.12, armL: -0.75, foreL: -1.3, armR: -1.35, foreR: -1.25, armLz: -0.05, armRz: -0.05, legL: -0.32, shinL: 0.42, legR: 0.25, shinR: 0.28, head: 0.22 },
    shakeUp: { turn: 0.25, spine: -0.08, armL: -1.55, foreL: -1.5, armR: -1.55, foreR: -1.5, armLz: -0.12, armRz: -0.12, legL: -0.3, shinL: 0.3, legR: 0.25, shinR: 0.15, head: -0.05, hop: 0.03 },
    shakeDown: { turn: 0.25, spine: 0.2, armL: -0.8, foreL: -1.35, armR: -0.8, foreR: -1.35, armLz: -0.12, armRz: -0.12, legL: -0.4, shinL: 0.6, legR: 0.28, shinR: 0.5, head: 0.15 },
    // 딱밤: 오른손을 상대의 이마 앞에 대고 손가락을 튕긴다
    flickAim: { turn: 0.02, spine: 0.06, twist: 0.12, armL: -0.35, foreL: -1.2, armR: -1.98, foreR: -0.06, armRz: -0.24, legL: -0.55, shinL: 0.5, legR: 0.42, shinR: 0.25, head: 0.05 },
    flickOut: { turn: 0.02, spine: 0.1, twist: 0.18, armL: -0.3, foreL: -1.2, armR: -2.05, foreR: -0.02, armRz: -0.24, legL: -0.6, shinL: 0.52, legR: 0.46, shinR: 0.25, head: 0.02 },
    // 카우벨: 들어 올려서 자기 머리에 부딪치고 → 위에서 내려친다
    bellUp: { turn: 0.5, spine: 0, armL: 0.1, foreL: -0.5, armR: -1.75, foreR: -0.6, armRz: -0.1, legL: -0.35, shinL: 0.4, legR: 0.3, shinR: 0.25, head: -0.05 },
    bellBonk: { turn: 0.5, spine: 0.05, armL: 0.25, foreL: -0.5, armR: -2.12, foreR: -0.72, armRz: -0.3, legL: -0.4, shinL: 0.5, legR: 0.3, shinR: 0.35, head: 0.16 },
    bellDizzy: { turn: 0.5, spine: 0.02, armL: 0.35, foreL: -0.35, armR: -1.7, foreR: -1.2, armLz: 0.5, armRz: 0.3, legL: -0.4, shinL: 0.5, legR: 0.3, shinR: 0.35, head: -0.12, tip: 0.2 },
    bellHigh: { turn: 0.05, spine: -0.1, twist: -0.25, armL: -0.8, foreL: -1.4, armR: -2.75, foreR: -0.8, armRz: 0.05, legL: -0.5, shinL: 0.45, legR: 0.45, shinR: 0.3 },
    bellHit: { turn: 0, spine: 0.2, twist: 0.25, armL: -0.4, foreL: -1.3, armR: -2.02, foreR: -0.1, armRz: -0.2, legL: -0.7, shinL: 0.62, legR: 0.55, shinR: 0.3, head: 0.05 },
    // 변신: 오른손을 입으로 가져가 깨문다
    handToMouth: { turn: 0.55, spine: 0.02, armL: 0.1, foreL: -0.35, armR: -1.05, foreR: -2.2, armRz: -0.32, legL: -0.4, shinL: 0.4, legR: 0.35, shinR: 0.2, head: 0.18 },
    biteHand: { turn: 0.55, spine: 0.1, armL: 0.25, foreL: -0.5, armR: -1.12, foreR: -2.25, armRz: -0.34, legL: -0.5, shinL: 0.6, legR: 0.35, shinR: 0.4, head: 0.3 },
    // 거인: 웅크렸다 일어서며 포효한다, 꿀밤, 밟기
    titanCrouch: { turn: 0.3, spine: 0.7, armL: -0.7, foreL: -0.8, armR: -0.7, foreR: -0.8, armLz: 0.35, armRz: 0.35, legL: -1.1, shinL: 1.6, legR: -0.5, shinR: 1.5, head: 0.4 },
    titanRoar: { turn: 0.25, spine: -0.2, armL: 0.35, foreL: -0.6, armR: 0.35, foreR: -0.6, armLz: 0.75, armRz: 0.75, legL: -0.4, shinL: 0.35, legR: 0.3, shinR: 0.2, head: -0.35 },
    knuckleUp: { turn: 0.1, spine: -0.12, twist: -0.3, armL: -0.5, foreL: -0.8, armR: -2.75, foreR: -1.0, armRz: 0.1, legL: -0.4, shinL: 0.35, legR: 0.35, shinR: 0.25, head: 0.2 },
    knuckleHit: { turn: 0, spine: 0.62, twist: 0.3, armL: 0.4, foreL: -0.6, armR: -0.95, foreR: -0.12, armRz: -0.05, legL: -0.75, shinL: 0.75, legR: 0.4, shinR: 0.4, head: 0.1 },
    knuckleTwist: { turn: 0, spine: 0.66, twist: 0.36, armL: 0.45, foreL: -0.6, armR: -0.95, foreR: -0.05, armRz: -0.05, legL: -0.78, shinL: 0.8, legR: 0.4, shinR: 0.42, head: 0.14 },
    stompUp: { turn: 0.05, spine: -0.12, armL: -0.4, foreL: -0.7, armR: 0.35, foreR: -0.7, armLz: 0.5, armRz: 0.55, legL: 0.02, shinL: 0.08, legR: -1.55, shinR: 1.35, head: 0.35, toeR: 0.1 },
    stompDown: { turn: 0.05, spine: 0.24, armL: 0.3, foreL: -0.6, armR: -0.4, foreR: -0.8, armLz: 0.4, armRz: 0.45, legL: 0.32, shinL: 0.22, legR: -0.52, shinR: 0.3, head: 0.35 },
    // 헤드셋을 쓰고 버티는 자세
    brace: { turn: 0.15, spine: 0.12, armL: -1.0, foreL: -1.7, armR: -0.8, foreR: -1.8, armLz: 0.3, armRz: 0.3, legL: -0.45, shinL: 0.6, legR: 0.35, shinR: 0.45, head: 0.1 },
    // 혼돈: 좌우로 비틀거리다가 → 주먹을 들고 → 자기 얼굴을 때린다.
    dazeL: { turn: 0.5, spine: 0.16, lean: 0.24, tip: 0.35, head: 0.25, armL: -0.15, foreL: -0.3, armR: 0.1, foreR: -0.25, armLz: 0.5, armRz: 0.3, legL: -0.3, shinL: 0.4, legR: 0.25, shinR: 0.35 },
    dazeR: { turn: 0.5, spine: 0.1, lean: -0.24, tip: -0.35, head: 0.2, armL: 0.1, foreL: -0.25, armR: -0.15, foreR: -0.3, armLz: 0.3, armRz: 0.5, legL: -0.35, shinL: 0.5, legR: 0.2, shinR: 0.25 },
    cock: { turn: 0.6, spine: 0, head: 0.05, armL: -0.1, foreL: -0.5, armR: -1.0, foreR: -0.9, armRz: 0.75, legL: -0.4, shinL: 0.45, legR: 0.3, shinR: 0.25 },
    bonk: { turn: 0.6, spine: -0.1, head: -0.1, tip: 0.1, armL: 0.1, foreL: -0.5, armR: -1.75, foreR: -2.3, armRz: 0.15, legL: -0.4, shinL: 0.45, legR: 0.3, shinR: 0.25 },
    bonked: { turn: 0.55, spine: -0.32, head: -0.45, tip: 0.35, lean: 0.12, armL: -0.5, foreL: -0.4, armR: -1.2, foreR: -1.9, armLz: 0.5, armRz: 0.35, legL: -0.6, shinL: 0.4, legR: 0.2, shinR: 0.45 },
    hurtBody: { turn: 0.12, spine: -0.3, armL: -1.0, foreL: -0.45, armR: -1.1, foreR: -0.45, armLz: 0.34, armRz: 0.34, legL: -0.6, shinL: 0.4, legR: 0.25, shinR: 0.5, head: 0.12, twist: 0.12 },
    hurtHead: { turn: 0.1, spine: -0.24, twist: -0.3, armL: -0.7, foreL: -0.9, armR: -0.5, foreR: -0.9, legL: -0.5, shinL: 0.4, legR: 0.3, shinR: 0.4, head: -0.3 },
  });
  // 따로 적지 않은 자세의 값: 팔을 옆으로 벌린 정도, 고개, 발끝을 세운 정도 toeL과 toeR, 허리를 돌린 정도, 뛴 높이.
  // 왼손 쪽이 +: 고개를 돌린 정도 headY, 고개를 기울인 정도 tip, 몸을 옆으로 기울인 정도 lean
  // 트리플악셀(발레): 까치발로 두 걸음 → 무릎을 굽혔다가 → 두 팔을 머리 위로 모으고 한 발을 무릎에 붙인 채 돈다 → 다리를 뒤로 길게 뻗어 찬다 → 한 발로 서서 버틴다 → 종종걸음으로 돌아와 인사한다.
  Object.assign(POSES, {
    balletOpen: { turn: 0.25, spine: -0.03, legL: -0.5, shinL: 0.06, legR: 0.3, shinR: 0.08, armL: -0.75, foreL: -0.4, armR: -0.75, foreR: -0.4, armLz: 0.3, armRz: 0.3, bendL: 0.6, bendR: 0.6, openL: 0.4, openR: 0.4, head: -0.1, toeL: 0.7, toeR: 1.25, hop: 0.07 },
    balletStep: { turn: 0.15, spine: -0.05, legL: 0.42, shinL: 0.08, legR: -0.55, shinR: 0.04, armL: -0.45, foreL: -0.3, armR: -0.45, foreR: -0.3, armLz: 1.2, armRz: 1.2, openL: 0.4, openR: 0.4, head: -0.14, tip: 0.12, toeL: 1.3, toeR: 0.7, hop: 0.1 },
    balletPlie: { turn: 0.1, spine: 0.06, legL: -0.72, shinL: 1.3, legR: -0.5, shinR: 1.28, armL: -0.42, foreL: -0.6, armR: -0.42, foreR: -0.6, armLz: 0.28, armRz: 0.28, bendL: 0.55, bendR: 0.55, openL: 0.75, openR: 0.75, sideL: 0.2, sideR: 0.2, head: 0.12, tip: -0.1 },
    balletLeap: { turn: 0, spine: -0.08, legL: 0.12, shinL: 0.02, legR: -0.95, shinR: 0.5, armL: -1.9, foreL: -0.3, armR: -1.9, foreR: -0.3, armLz: 0.55, armRz: 0.55, bendL: 0.5, bendR: 0.5, openR: 0.6, sideR: 0.3, head: -0.2, toeL: 1.3, toeR: 1.2 },
    balletSpin: { turn: 0, spine: -0.03, legL: 0, shinL: 0.02, legR: -0.6, shinR: 1.95, armL: -2.95, foreL: -0.2, armR: -2.95, foreR: -0.2, armLz: 0.5, armRz: 0.5, bendL: 1, bendR: 1, openR: 1.25, sideR: 0.62, head: -0.12, toeL: 1.25, toeR: 2.5 },
    balletKick: { turn: 0, spine: 0.5, legL: 0.05, shinL: 0.06, legR: 1.5, shinR: 0, armL: -1.95, foreL: -0.05, armR: -0.35, foreR: -0.08, armLz: 0.2, armRz: 1.35, head: -0.55, toeL: 1.2, toeR: 2.6 },
    balletReach: { turn: 0, spine: 0.62, legL: 0.02, shinL: 0.05, legR: 1.68, shinR: 0, armL: -2.15, foreL: 0, armR: -0.3, foreR: 0, armLz: 0.2, armRz: 1.45, head: -0.66, toeL: 1.2, toeR: 2.8 },
    balletLand: { turn: 0, spine: 0.42, legL: -0.5, shinL: 0.82, legR: 1.35, shinR: 0, armL: -1.75, foreL: -0.1, armR: -0.3, foreR: -0.1, armLz: 0.25, armRz: 1.3, openL: 0.3, head: -0.45, toeR: 2.45 },
    balletHold: { turn: 0, spine: 0.3, legL: 0.03, shinL: 0.02, legR: 1.42, shinR: 0, armL: -1.95, foreL: -0.05, armR: -0.3, foreR: -0.05, armLz: 0.22, armRz: 1.4, head: -0.42, tip: 0.1, toeL: 1.15, toeR: 2.5, hop: 0.13 },
    balletRunL: { turn: 0, spine: -0.03, legL: -0.4, shinL: 0.2, legR: 0.3, shinR: 0.1, armL: -0.5, foreL: -0.3, armR: -0.5, foreR: -0.3, armLz: 1.15, armRz: 1.15, head: -0.14, toeL: 1.05, toeR: 1.25, hop: 0.11 },
    balletRunR: { turn: 0, spine: -0.03, legL: 0.3, shinL: 0.1, legR: -0.4, shinR: 0.2, armL: -0.5, foreL: -0.3, armR: -0.5, foreR: -0.3, armLz: 1.2, armRz: 1.2, head: -0.14, toeL: 1.25, toeR: 1.05, hop: 0.11 },
    balletBow: { turn: 0.45, spine: 0.42, legL: -0.5, shinL: 0.62, legR: 0.55, shinR: 0.55, armL: -0.55, foreL: -0.2, armR: -0.75, foreR: -1.5, armLz: 1.15, armRz: 0.1, bendR: 0.5, openL: 0.3, head: 0.3, toeR: 1.2 },
  });

  // bend: 팔꿈치를 안쪽으로 굽히기, open: 다리를 바깥으로 돌리기, side: 다리를 옆으로 들기
  const REST = { bendL: 0, bendR: 0, openL: 0, openR: 0, sideL: 0, sideR: 0, armLz: 0.2, armRz: 0.2, head: 0, headY: 0, tip: 0, toeL: 0, toeR: 0, twist: 0, lean: 0, hop: 0 };
  const TORSO = 0.8;  // 몸통 길이 비율 (1이 원래 길이)
  const LEG = 0.6;    // 허벅지와 종아리 각각의 길이
  const SHOULDER = 0.305; // 몸 중심에서 어깨까지의 거리
  const SPREAD = 0.13, FOOT = 0.05;
  const SOLE = FOOT + 0.038; // 발바닥 + 슬리퍼 밑창

  const smooth = (points, detail) => new THREE.LatheGeometry(
    new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(detail)
      .map((p) => p.setX(Math.max(0, p.x))), 36);
  // 위쪽 관절(0)에서 아래로 뻗는, 끝이 둥근 마디
  const segment = (length, top, bottom) => {
    const points = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI / 2;
      points.push(new THREE.Vector2(Math.sin(a) * bottom, -length + bottom * 0.45 * (1 - Math.cos(a))));
    }
    for (let i = 8; i >= 0; i--) {
      const a = (i / 8) * Math.PI / 2;
      points.push(new THREE.Vector2(Math.sin(a) * top, top * 0.6 * Math.cos(a)));
    }
    return new THREE.LatheGeometry(points, 24);
  };
  const SHAPES = {
    torso: smooth([[0, -0.13], [0.08, -0.115], [0.145, -0.04], [0.165, 0.06], [0.155, 0.2], [0.172, 0.36],
      [0.232, 0.53], [0.258, 0.64], [0.225, 0.72], [0.12, 0.765], [0, 0.775]], 48).scale(1, TORSO, 0.64),
    neck: new THREE.CylinderGeometry(0.062, 0.066, 0.14, 24),
    head: new THREE.SphereGeometry(0.3, 40, 28),
    upperArm: segment(0.41, 0.085, 0.066),
    foreArm: segment(0.37, 0.066, 0.056),
    hand: new THREE.SphereGeometry(0.1, 24, 18),
    shin: segment(LEG - 0.02, 0.08, 0.062),
    foot: new THREE.SphereGeometry(1, 28, 20),
  };
  {
    // 바닥이 평평한 발
    const p = SHAPES.foot.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i), -0.5));
    SHAPES.foot.scale(0.092, FOOT * 2, 0.165);
    SHAPES.foot.computeVertexNormals();
  }

  // 살짝 옆에서 갈라져 양쪽으로 크게 흘러내리는 풍성한 검은 머리
  const sweptHair = (seed, size) => ({ seed, color: [0.026, 0.025, 0.030], length: 1.14, lift: 1.45 * size, flick: 0.7, rise: 0.15 * size, wave: 0.05,
    fringe: [[-0.75, 1.78, 0.056, -0.5], [-0.55, 1.74, 0.058, -0.6], [-0.42, 1.64, 0.058, -0.6], [-0.34, 1.5, 0.058, -0.48], [-0.28, 1.3, 0.055, -0.3],
      [-0.14, 1.3, 0.058, 0.4], [-0.11, 1.48, 0.06, 0.62], [-0.06, 1.6, 0.062, 0.84], [0, 1.66, 0.062, 1.02], [0.1, 1.72, 0.058, 1.12], [0.28, 1.78, 0.056, 1.08], [0.5, 1.8, 0.055, 0.8]] });
  // 기본 캐릭터를 175cm, 65kg으로 볼 때 양형우는 166cm, 80kg이다.
  // hair: 머리카락 모양(없으면 민머리), top: 교복 윗옷, own: 양형우만 쓰는 쫀드기와 헤드셋, finger: 지건을 쓸 때 펴는 손가락, face: 프로필 그림 번호
  // 순서는 rules.js의 FIGHTERS와 같다.
  const LOOKS = [
    { skin: 0xa56b45, height: 166 / 175, build: { belly: 1.36, chest: 1.22, limb: 1.22, arm: 1.6 }, hair: {}, top: 'shirt', own: true, face: 0 },
    { // 이마를 덮는 차분한 머리
      skin: 0xe2a981, height: 182 / 175, top: 'polo', finger: true, face: 4, hair: { seed: 51, color: [0.022, 0.024, 0.036], length: 1.1, lift: 1.1, flick: 0,
        fringe: [-0.96, -0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72, 0.96].map((phi, i) => [phi, 1.42 + (i % 2) * 0.06, 0.05, 0.04]) },
    },
    { face: 5, skin: 0xe6b08a, height: 169 / 175, build: { waist: 1.05, chest: 1.36, limb: 1.12, sleeve: 1.3, arm: 1.75, pecs: 0.035, neck: 1.4, head: 1, hand: 1.15 }, top: 'shirt', hair: sweptHair(64, 1) },
    // 짧고 삐죽한 머리
    { face: 2, skin: 0xd99c70, height: 1, build: { belly: 1.52, chest: 1.29, limb: 1.27, arm: 1.6, head: 1.08 }, top: 'polo', chips: true, hair: sweptHair(29, 0.95) },
    // 가운데에서 갈라진 갈색 머리
    { face: 3, skin: 0xe8b48e, height: 180 / 175, top: 'shirt', hair: { seed: 37, color: [0.075, 0.036, 0.018], length: 1.08, lift: 1.5, flick: 0.6,
        fringe: [[-0.95, 1.6, 0.05, -0.25], [-0.62, 1.52, 0.05, -0.5], [-0.32, 1.36, 0.048, -0.68], [-0.1, 1.12, 0.044, -0.72],
          [0.1, 1.12, 0.044, 0.72], [0.32, 1.36, 0.048, 0.68], [0.62, 1.52, 0.05, 0.5], [0.95, 1.6, 0.05, 0.25]] } },
    // 이마가 살짝 보이게 갈라진 검은 머리
    { face: 6, skin: 0xe4b08c, height: 173 / 175, top: 'polo', flick: true, bell: true, curry: true, hair: { seed: 73, color: [0.024, 0.023, 0.028], length: 1.12, lift: 1.25, flick: 0.35,
      fringe: [[-0.98, 1.58, 0.052, -0.12], [-0.74, 1.44, 0.05, -0.24], [-0.5, 1.3, 0.046, -0.36], [-0.28, 1.16, 0.042, -0.42], [-0.08, 1.02, 0.036, -0.4],
        [0.08, 1.05, 0.038, 0.42], [0.28, 1.2, 0.044, 0.4], [0.5, 1.34, 0.048, 0.32], [0.76, 1.48, 0.05, 0.2], [0.98, 1.58, 0.052, 0.1]] } },
  ];
  // 아직 스킬이 없는 캐릭터 { name, look }. 캐릭터 설명에만 나온다. 스킬이 생기면 rules.js의 FIGHTERS와 위의 LOOKS로 옮긴다.
  const NEWCOMERS = [];
  // 캐릭터 설명에 나오는 모두. 앞쪽은 FIGHTERS와 번호가 같다.
  const ROSTER = [...FIGHTERS.map((fighter, i) => ({ ...fighter, look: LOOKS[i] })), ...NEWCOMERS];
  // index: 서는 자리 (0 왼쪽, 1 오른쪽), who: ROSTER의 번호
  // titan: 초대형 거인으로 변신한 모습
  function createStickman(index, who, titan = false) {
    const look = titan ? Titan.LOOK : ROSTER[who].look;
    const skin = new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.55 });
    const root = new THREE.Group();
    root.scale.setScalar(look.height);
    const homeX = index === 0 ? -2.2 : 2.2;
    const facing = index === 0 ? 1 : -1;
    root.position.x = homeX;
    root.rotation.order = 'YXZ';
    const ground = new THREE.Group(); // 거인은 몸이 커서 제자리보다 조금 비켜선다
    if (titan) {
      ground.position.set(facing * Titan.SHIFT[0], 0, Titan.SHIFT[1]);
      skin.visible = false; // 근육을 따로 입힌다
    }
    ground.add(root);
    scene.add(ground);

    const joint = (parent, x, y) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      parent.add(g);
      return g;
    };
    const part = (shape, parent, x = 0, y = 0, z = 0) => {
      const m = mesh(SHAPES[shape], skin, parent, x, y, z);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    const hips = joint(root, 0, 1.02);
    const spine = joint(hips, 0, 0);
    spine.rotation.order = 'ZXY';
    part('torso', spine);
    part('neck', spine, 0, 0.775 * TORSO + 0.035);
    const head = part('head', spine, 0, 0.775 * TORSO + 0.365);
    if (look.hair) head.add(buildHair(THREE, 0.3, look.hair));

    const joints = { spine };
    const feet = {};
    for (const [side, sign] of [['L', facing], ['R', -facing]]) {
      const arm = joints['arm' + side] = joint(spine, SHOULDER * sign, 0.65 * TORSO);
      arm.rotation.z = 0.2 * sign;
      part('upperArm', arm);
      const fore = joints['fore' + side] = joint(arm, 0, -0.42);
      part('foreArm', fore);
      part('hand', fore, 0, -0.44);
      const leg = joints['leg' + side] = joint(hips, 0.1 * sign, 0);
      leg.rotation.z = SPREAD * sign;
      const shin = joints['shin' + side] = joint(leg, 0, -LEG);
      part('shin', shin).visible = false; // 바지와 양말에 가려서 안 보인다
      feet[side] = joint(shin, 0, -LEG);
      feet[side].rotation.z = -SPREAD * sign;
      part('foot', feet[side], 0, 0, 0.06);
    }

    const pick = (name) => ['L', 'R'].map((side) => joints[name + side]);
    // 옷 밖으로 튀어나오지 않게 옷 속의 몸을 조금 줄인다.
    if (!titan) spine.children[0].scale.set(0.9, 0.98, 0.95);
    if (!titan) for (const arm of pick('arm')) {
      arm.children[0].scale.set(0.82, 0.5, 0.82); // 팔을 들어도 소매 밖으로 살이 나오지 않게 팔꿈치 쪽만 남긴다
      arm.children[0].position.y = -0.21;
    }
    const outfit = titan ? Titan.dress(THREE, { spine, head, arms: pick('arm'), fores: pick('fore'), legs: pick('leg'), shins: pick('shin'), feet: [feet.L, feet.R], torso: TORSO, leg: LEG, side: facing }) : wearUniform(THREE, look.top, {
      spine, arms: pick('arm'), legs: pick('leg'), shins: pick('shin'), feet: [feet.L, feet.R], torso: TORSO, leg: LEG, footShape: SHAPES.foot, skin: look.skin,
    });

    if (look.build) makeHeavier(joints, { torso: TORSO, ...look.build });

    // 내 캐릭터의 발밑에만 보이는 흰 원
    const mark = mesh(new THREE.RingGeometry(0.62, 0.7, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }), scene, homeX, 0.015, 0);
    mark.rotation.x = -Math.PI / 2;
    mark.renderOrder = FRONT;

    joints.legL.rotation.order = joints.legR.rotation.order = 'XZY'; // 다리를 제 축으로 돌린 다음 든다
    const man = { who, titan, root, hips, isDummy: false, joints, mark, homeX, facing, breathing: true, turn: 0, spin: 0, air: 0, resets: 0 }; // spin: 제자리에서 돈 각도, air: 뛰어오른 높이
    const now = {}; // 지금 자세의 값
    const apply = (values) => {
      Object.assign(now, values);
      man.turn = now.turn;
      for (const k in joints) joints[k].rotation.x = now[k];
      joints.armL.rotation.z = facing * now.armLz;
      joints.armR.rotation.z = -facing * now.armRz;
      if (!man.free) ['L', 'R'].forEach((side, i) => {
        const out = i ? -facing : facing; // 몸 바깥쪽
        joints['fore' + side].rotation.z = -out * now['bend' + side];
        joints['leg' + side].rotation.y = out * now['open' + side];
        joints['leg' + side].rotation.z = out * (SPREAD + now['side' + side]);
      });
      spine.rotation.y = facing * now.twist;
      spine.rotation.z = -facing * now.lean;
      head.rotation.set(now.head, facing * (now.headY - now.twist * 0.75), -facing * now.tip); // 허리를 돌려도 눈은 상대를 본다
    };
    man.setPose = (pose) => apply({ ...REST, ...pose });
    man.pose = async (name, ms = 160, change) => {
      const from = { ...now }, to = { ...REST, ...POSES[name], ...change }, mix = {};
      await tween(ms, (t) => {
        for (const k in to) mix[k] = from[k] + (to[k] - from[k]) * t;
        apply(mix);
      });
    };
    // 다리를 굽힌 만큼 골반을 내려서 발이 항상 바닥에 닿게 한다.
    man.stand = () => {
      const heights = ['L', 'R'].map((side) => {
        const a = joints['leg' + side].rotation.x, b = joints['shin' + side].rotation.x;
        feet[side].rotation.x = -(a + b) + now['toe' + side];
        const foot = LEG * (Math.cos(SPREAD) * Math.cos(a) * (1 + Math.cos(b)) - Math.sin(a) * Math.sin(b));
        const knee = LEG * Math.cos(SPREAD) * Math.cos(a) + 0.11 - SOLE; // 꿇었을 때는 무릎이 바닥에 닿는다
        return Math.max(foot, knee);
      });
      hips.position.y = Math.max(...heights) + SOLE + now.hop + man.air;
    };
    // 뎀프시롤처럼 뼈를 하나하나 놓는 동작. free인 동안에는 그 동작이 자세를 모두 정한다.
    man.rig = { root, hips, spine, head, arms: pick('arm'), fores: pick('fore'), legs: pick('leg'), shins: pick('shin'), feet: [feet.L, feet.R] };
    man.setFree = (on) => {
      man.free = on;
      spine.children[0].visible = !on; // 깊이 숙이면 옷 속의 몸통이 옷 밖으로 비집고 나온다
      hips.position.x = hips.position.z = 0;
      ['L', 'R'].forEach((side, i) => {
        const spread = SPREAD * (i ? -facing : facing);
        joints['arm' + side].userData.loose = on;
        joints['arm' + side].rotation.y = 0;
        joints['fore' + side].rotation.set(0, 0, 0);
        joints['leg' + side].rotation.set(0, 0, spread);
        joints['shin' + side].rotation.set(0, 0, 0);
        feet[side].rotation.set(0, 0, -spread);
      });
    };
    const footing = new THREE.Vector3();
    man.update = (time) => {
      root.rotation.y = facing * (Math.PI / 2 - man.turn * front + man.spin); // 카메라가 있는 쪽으로 몸을 튼다
      if (!man.free) man.stand();
      spine.scale.setScalar(1 + (man.breathing ? Math.sin(time * 2.6 + index) * 0.008 : 0));
      outfit.update(time);
      if (man.snack) man.snack.update();
      man.chips?.update();
      man.curry?.update();
      if (man.headset) {
        man.headset.update();
      }
      man.halo.update(time);
      if (man.aura) { // 뛰거나 앉아도 몸을 따라간다
        hips.getWorldPosition(footing).y -= 1.02 * look.height;
        man.aura.update(time, footing, camera, reducedMotion);
      }
    };
    if (look.own) {
      const hands = [joints.foreL.children[1], joints.foreR.children[1]];
      man.snack = buildSnack(THREE, spine, ...hands);
      man.headset = buildHeadset(THREE, head, ...hands);
    }
    if (look.finger) {
      man.finger = mesh(new THREE.CapsuleGeometry(0.033, 0.2, 6, 14), skin, joints.foreR, 0, -0.57, 0);
      man.finger.castShadow = true;
    }
    if (look.flick) man.flick = buildFlick(THREE, joints.foreR, skin, facing);
    if (look.bell) man.bell = buildCowbell(THREE, joints.foreR);
    if (look.chips) man.chips = buildChips(THREE, spine, joints.foreL.children[1], joints.foreR.children[1]);
    if (look.curry) man.curry = buildCurry(THREE, spine, joints.foreL.children[1], joints.foreR.children[1]);
    man.halo = buildHalo(man);
    if (ROSTER[who].luck) man.aura = buildAura(THREE, scene, FRONT, look.height);
    man.shielded = false; // 헤드셋을 쓰고 있는지
    man.reset = () => {
      man.resets++;
      man.halo.clear();
      man.aura?.clear();
      if (man.snack) man.snack.show(false);
      man.chips?.show(false);
      man.curry?.show(false);
      if (man.finger) man.finger.visible = false;
      man.flick?.show(false);
      man.bell?.show(0);
      if (man.headset) {
        man.shielded = false;
        man.headset.show(0);
      }
      root.position.set(homeX, 0, 0);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(look.height);
      man.breathing = true;
      man.spin = man.air = 0;
      man.setFree(false);
      man.setPose(POSES.idle);
    };
    man.reset();
    return man;
  }

  // ── 애니메이션 도구 ─────────────────────────────────────
  const tweens = new Set();
  // even: 처음과 끝을 느리게 하지 않고 고르게 흐른다
  function tween(ms, step, even = false) {
    return new Promise((resolve) => tweens.add({ start: gameNow(), ms, step, resolve, even }));
  }
  const wait = (ms) => tween(ms, () => {});

  // ── 부드럽게 이어지는 동작 ──────────────────────────────
  // 허리 아래가 먼저 움직이고 팔이 뒤따른다. (주먹보다 몇 ms 먼저 움직이는지)
  const LEAD = { turn: 60, legL: 60, shinL: 55, legR: 60, shinR: 55, hop: 45, twist: 42, spine: 28, head: 20, armL: 10, foreL: 0, armR: 8, foreR: 0 };
  // 점들을 지나는 매끄러운 곡선. 점보다 더 튀어나가지 않는다.
  function curve(ts, vs) {
    const n = ts.length, d = [], m = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) continue;
      const a = ts[i] - ts[i - 1], b = ts[i + 1] - ts[i];
      m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]);
    }
    return (t) => {
      if (t <= ts[0]) return vs[0];
      if (t >= ts[n - 1]) return vs[n - 1];
      let i = 0; while (t > ts[i + 1]) i++;
      const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  }
  // keys: [시각(ms), 자세(이름이나 값), x 위치], add: 첫 자세 다음부터 더하는 값
  function flow(man, keys, add = {}, lead = LEAD) {
    const ts = keys.map((k) => k[0]), poses = keys.map((k) => ({ ...REST, ...(POSES[k[1]] ?? k[1]) }));
    poses.slice(1).forEach((pose) => { for (const k in add) pose[k] += add[k]; });
    const lines = Object.keys(poses[0]).map((k) => [k, lead[k] ?? 0, curve(ts, poses.map((p) => p[k] ?? 0))]);
    const x = curve(ts, keys.map((k) => k[2]));
    const { resets } = man;
    return (t) => {
      if (man.resets !== resets) return; // 도중에 홈으로 나가면 그만둔다
      const pose = {};
      for (const [k, early, at] of lines) pose[k] = at(t + early * Math.min(1, Math.max(0, t) / 200));
      man.setPose(pose);
      man.root.position.x = x(t);
    };
  }

  // 양형우의 스트레이트와 유경빈의 지건. far: 그만큼 떨어져서 친다. onHit은 주먹이 닿는 순간 불린다. 돌아온 것이 끝나면 약속이 풀린다.
  function straightPunch(me, foe, onHit, far = 0) {
    const { resets } = me;
    const at = (d) => foe.homeX - me.facing * (d + far), hit = 670, end = 1480;
    const move = flow(me, [[0, 'idle', me.homeX], [200, 'stride', at(2.9)], [410, 'guard', at(1.75)], [570, 'load', at(1.62)], [hit, me.finger ? 'jab' : 'straight', at(1.24)],
      [750, me.finger ? 'jabEnd' : 'straightEnd', at(1.12)], [980, 'guard', at(1.4)], [1220, 'back', at(3)], [end, 'idle', me.homeX]]);
    const slack = 70, span = 170; // 맞는 순간 잠깐 느려졌다가 풀린다
    let landed = false;
    return tween(end + slack, (u) => {
      const w = u * (end + slack), s = Math.max(0, Math.min(1, (w - hit) / span));
      const t = w - slack * s * s * (3 - 2 * s);
      move(t);
      if (me.finger && me.resets === resets) { // 지건: 주먹을 당길 때 손가락을 펴고, 물러나면서 접는다
        const out = Math.min(1, Math.max(0, Math.min((t - 330) / 150, (1230 - t) / 180)));
        me.finger.visible = out > 0;
        me.finger.scale.y = Math.max(0.01, out);
        me.finger.position.y = -0.47 - 0.13 * out;
      }
      if (!landed && t >= hit) { landed = true; onHit(); }
    });
  }
  // 천재영의 옆구리 차기. 파고들어 오른 다리를 옆에서 감아 찬다. 발이 닿는 순간 onHit이 불린다.
  function sideKick(me, foe, onHit) {
    const hit = 690, end = 1560, at = (d) => foe.homeX - me.facing * d, { clock, total } = hitStop([[hit, 80, 170]]);
    const move = flow(me, [[0, 'idle', me.homeX], [200, 'stride', at(2.9)], [400, 'guard', at(1.85)], [560, 'kickLoad', at(1.6)], [hit, 'kickHit', at(1.38)],
      [790, 'kickEnd', at(1.36)], [960, 'kickBack', at(1.45)], [1130, 'guard', at(1.75)], [1330, 'back', at(3)], [end, 'idle', me.homeX]]);
    let landed = false;
    return tween(end + total, (u) => {
      const t = clock(u * (end + total));
      move(t);
      if (!landed && t >= hit) { landed = true; onHit(); }
    });
  }
  // 맞는 순간마다 잠깐 느려졌다가 풀리는 시계. stops: [시각, 늦어지는 시간, 풀리는 데 걸리는 시간]
  function hitStop(stops) {
    return {
      total: stops.reduce((sum, [, slack]) => sum + slack, 0),
      clock: (w) => {
        let t = w, sum = 0;
        for (const [at, slack, span] of stops) {
          const s = Math.max(0, Math.min(1, (w - at - sum) / span));
          t -= slack * s * s * (3 - 2 * s);
          sum += slack;
        }
        return t;
      },
    };
  }
  // 연타 가운데 마지막이 아닌 한 대: 피해를 보여 주고 체력바를 줄인다.
  function landBlow(e, i, shift) {
    const blow = e.hits?.[i];
    shake = Math.max(shake, 0.14);
    hitKick(0.55);
    impact.stop();
    if (blow) {
      showStatus(e.players.map((p, k) => (k === e.target ? { ...p, hp: blow.hp } : { ...p, energy: blow.energy, sight: p.sight - (e.sight ?? 0) })));
      popupBlow(e.target, blow, shift);
    }
    return blow;
  }
  // 때리는 높이. 거인은 너무 커서 다리를 때린다
  const faceOf = (foe) => (foe.isDummy ? 1.42 : foe.titan ? 1.5 : foe.rig.head.getWorldPosition(new THREE.Vector3()).y - 0.1);
  // 유현민의 원 투. 왼손을 뻗고 곧바로 오른손을 꽂는다. 오른손이 닿는 순간 onHit이 불린다.
  function oneTwo(me, foe, e, onHit) {
    const { resets } = me, hurtResets = foe.resets, high = faceOf(foe);
    const at = (d) => foe.homeX - me.facing * d, one = 540, two = 770, end = 1520;
    const move = flow(me, [[0, 'idle', me.homeX], [190, 'stride', at(2.8)], [370, 'guard', at(1.62)], [460, { ...POSES.guard, twist: 0.12, armL: -0.8, foreL: -1.95 }, at(1.5)],
      [one, 'one', at(1.3)], [590, { ...POSES.one, twist: -0.7 }, at(1.27)], [685, 'load', at(1.28)], [two, 'straight', at(1.26)], [850, 'straightEnd', at(1.17)],
      [1060, 'guard', at(1.42)], [1280, 'back', at(2.9)], [end, 'idle', me.homeX]]);
    const { clock, total } = hitStop([[one, 25, 70], [two, 80, 180]]);
    const pain = curve([one, one + 45, two], [0, 1, 0.55]);
    let landed = 0;
    return tween(end + total, (u) => {
      if (me.resets !== resets) return;
      const t = clock(u * (end + total));
      move(t);
      if (landed === 0 && t >= one) {
        landed = 1;
        if (landBlow(e, 0, -70)?.crit) blackFlash(me, foe, true, true);
        else impact.start(me.facing, 0.36);
      }
      if (landed === 1 && t >= two) {
        landed = 2;
        impact.stop();
        foe.root.position.x = foe.homeX;
        return onHit();
      }
      if (landed !== 1 || foe.resets !== hurtResets) return;
      const since = Math.min(1, (t - one) / 240);
      impact.draw(since, foe.homeX - me.facing * 0.24, high, camera);
      if (!foe.isDummy) foe.setPose(hurtMix(0, pain(t)));
      foe.root.position.x = foe.homeX + me.facing * 0.1 * Math.sin(since * Math.PI);
    }, true);
  }
  // 여러 번 때리는 동작. hits마다 한 대씩 들어가고, 마지막 한 대에서 onHit이 불린다.
  // keys: flow의 자세들, high: 맞는 높이, frame(t): 매 순간 할 일, struck(i): i번째가 닿는 순간 할 일, clear: 끝나거나 도중에 그만둘 때
  function barrage(me, foe, e, { keys, hits, end, high, size, spread, frame, struck, clear }, onHit) {
    const { resets } = me, hurtResets = foe.resets, last = hits.length - 1, move = flow(me, keys);
    const { clock, total } = hitStop(hits.map((at, i) => (i === last ? [at, 90, 190] : [at, 18, 45])));
    let landed = -1;
    return tween(end + total, (u) => {
      if (me.resets !== resets) return clear();
      const t = clock(u * (end + total));
      move(t);
      frame(t);
      if (landed < last && t >= hits[landed + 1]) {
        landed += 1;
        struck(landed, t);
        if (landed === last) {
          impact.stop();
          foe.root.position.x = foe.homeX;
          onHit();
        } else if (landBlow(e, landed, (landed - last / 2) * spread)?.crit) blackFlash(me, foe, true, true, high);
        else impact.start(me.facing, size);
      }
      if (u === 1) clear();
      if (landed < 0 || landed === last || foe.resets !== hurtResets) return;
      const since = Math.min(1, (t - hits[landed]) / 240), pain = 0.35 + 0.5 * Math.max(0, 1 - since * 1.6);
      impact.draw(since, foe.homeX - me.facing * 0.24, high, camera);
      if (!foe.isDummy) foe.setPose(hurtMix(landed % 2 ? 0.25 : -0.25, foe.titan ? pain * 0.3 : pain));
      foe.root.position.x = foe.homeX + me.facing * 0.07 * Math.sin(since * Math.PI);
    }, true);
  }
  // 우지율의 딱밤. 이마 앞에 손을 대고 새끼손가락부터 검지까지 차례로 튕긴다.
  const FLICKS = [700, 800, 900, 1020];
  function flickAll(me, foe, e, onHit) {
    const { homeX, facing } = me, at = (d) => foe.homeX - facing * d, high = faceOf(foe) + (foe.isDummy || foe.titan ? 0 : 0.08), last = FLICKS[3], end = last + 760, tall = (1.83 - high) * 0.75;
    const aim = { ...POSES.flickAim, armR: POSES.flickAim.armR + tall }, out = { ...POSES.flickOut, armR: POSES.flickOut.armR + tall };
    const bends = FLICKS.map((t) => curve([t - 45, t, t + 60, end - 200, end], [1, 0, 0.12, 0.2, 0.6]));
    me.flick.show(true);
    return barrage(me, foe, e, {
      hits: FLICKS, end, high, size: 0.3, spread: 48,
      keys: [[0, 'idle', homeX], [190, 'stride', at(2.8)], [390, 'guard', at(1.95)], [560, aim, at(1.62)], [FLICKS[0] - 40, aim, at(1.58)], ...FLICKS.map((t) => [t + 12, out, at(1.5)]),
        [last + 160, out, at(1.5)], [last + 330, 'guard', at(1.85)], [last + 540, 'back', at(3)], [end, 'idle', homeX]],
      frame(t) {
        const next = FLICKS.findIndex((hit) => t < hit);
        me.flick.bend(bends.map((bend) => bend(t)), next < 0 ? 3 : next);
      },
      struck() {},
      clear: () => me.flick.show(false),
    }, onHit);
  }
  // 우지율의 카우벨. 자기 머리에 부딪쳐 울린 다음 달려들어 세 번 내려친다.
  const resonance = buildResonance(THREE, scene, FRONT);
  const BELL = { bonk: 520, hits: [1560, 1830, 2130] };
  function ringBell(me, foe, e, onHit) {
    const { homeX, facing } = me, { bonk, hits } = BELL, at = (d) => foe.homeX - facing * d, high = faceOf(foe) + 0.05, last = hits[2], end = last + 800, spot = new THREE.Vector3(), { bell } = me;
    const tilt = curve([0, 300, bonk - 90, bonk, bonk + 110, bonk + 330, 1330], [0, 1, 1.05, 2.05, 2, 1.2, 0]); // 손목을 꺾어 자기 이마에 부딪친다
    let rung = false, struckAt = -9999;
    return barrage(me, foe, e, {
      hits, end, high, size: 0.42, spread: 56,
      keys: [[0, 'idle', homeX], [280, 'bellUp', homeX], [430, 'bellUp', homeX], [bonk, 'bellBonk', homeX], [bonk + 110, 'bellBonk', homeX], [bonk + 330, 'bellDizzy', homeX], [bonk + 560, 'bellDizzy', homeX], [1330, 'stride', at(2.4)],
        [hits[0] - 110, 'bellHigh', at(1.6)], ...hits.flatMap((t, i) => [[t, 'bellHit', at(1.42)], [t + 50, 'bellHit', at(1.4)], ...(i < 2 ? [[t + 165, 'bellHigh', at(1.5)]] : [])]),
        [last + 170, 'bellHit', at(1.42)], [last + 340, 'guard', at(1.8)], [last + 560, 'back', at(3)], [end, 'idle', homeX]],
      frame(t) {
        bell.show(Math.min(1, t / 180, (end - t) / 180));
        const since = t - struckAt;
        bell.turn(since < 700 ? 0.16 * Math.sin(since * 0.09) * (1 - since / 700) : 0, tilt(t));
        if (!rung && t >= bonk) { // 댕!
          rung = true;
          struckAt = t;
          me.rig.head.getWorldPosition(spot);
          resonance.ring(spot, 2.3, 5, t, 900);
          shake = Math.max(shake, 0.16);
          hitKick(0.8);
          popup(men.indexOf(me), '댕~!', '#ffe08a');
        }
        resonance.draw(t, camera);
      },
      struck(i, t) {
        struckAt = t;
        spot.set(foe.homeX - facing * 0.24, high, 0);
        resonance.ring(spot, i === 2 ? 1.9 : 1.2, i === 2 ? 4 : 2, t, 560);
      },
      clear() { bell.show(0); resonance.stop(); },
    }, onHit);
  }
  // 거인의 꿀밤과 밟기. 주먹이나 발이 상대에게 닿는 순간 onHit이 불린다.
  const GIANT = { knuckle: 820, stomp: 900 };
  function giantBlow(me, foe, kind, onHit) {
    const { resets, homeX, facing } = me, foot = kind === 'stomp', hit = GIANT[kind], end = hit + (foot ? 1150 : 1050), spot = new THREE.Vector3();
    // 닿는 자세를 미리 취해 보고, 손이나 발이 상대에게 닿으려면 얼마나 다가가야 하는지 잰다.
    me.setPose({ ...POSES[foot ? 'stompDown' : 'knuckleHit'] });
    me.update(gameNow() / 1000);
    me.root.updateWorldMatrix(true, true);
    if (foot) me.rig.feet[1].getWorldPosition(spot);
    else handOf(me, 1, spot);
    const near = homeX + foe.homeX - spot.x - facing * (foot ? 0.1 : 0.05), part = (k) => homeX + (near - homeX) * k;
    const keys = foot
      ? [[0, 'idle', homeX], [430, 'stompUp', part(0.75)], [hit - 170, 'stompUp', part(0.95)], [hit, 'stompDown', near], [hit + 130, { ...POSES.stompDown, spine: 0.32 }, near], [hit + 520, 'stompDown', near], [hit + 760, 'stompUp', part(0.7)], [end, 'idle', homeX]]
      : [[0, 'idle', homeX], [430, 'knuckleUp', part(0.6)], [hit - 160, 'knuckleUp', part(0.7)], [hit, 'knuckleHit', near], [hit + 110, 'knuckleTwist', near], [hit + 230, 'knuckleHit', near], [hit + 350, 'knuckleTwist', near], [hit + 520, 'knuckleHit', part(0.9)], [end, 'idle', homeX]];
    const move = flow(me, keys), { clock, total } = hitStop([[hit, 110, 200]]);
    move(0);
    let landed = false;
    return tween(end + total, (u) => {
      if (me.resets !== resets) return;
      const t = clock(u * (end + total));
      move(t);
      if (!landed && t >= hit) {
        landed = true;
        shake = Math.max(shake, foot ? 0.65 : 0.45);
        dust(foe.homeX, foot ? 2.6 : 1.7);
        onHit();
      }
    }, true);
  }
  // 바닥에 퍼지는 충격의 고리
  function dust(x, size) {
    const ring = effect(new THREE.RingGeometry(0.82, 1, 56).rotateX(-Math.PI / 2), 0xffffff, 0.9);
    ring.position.set(x, 0.05, 0);
    tween(520, (t) => { ring.scale.setScalar(0.3 + size * t); ring.material.opacity = 0.9 * (1 - t); }).then(() => { if (effects.has(ring)) removeEffect(ring); });
  }
  // 커다란 것에 눌려 납작해졌다가 톡 튀어 오르며 돌아온다. low: 눌린 높이의 비율
  function flatten(foe, alive, low, hold) {
    const { resets } = foe, body = foe.isDummy ? dummy.root : foe.root, full = foe.isDummy ? 1 : ROSTER[foe.who].look.height, end = hold + 520;
    const tall = curve([0, 45, hold, hold + 170, hold + 300, end], [1, low, low, 1.16, 0.93, 1]);
    if (!foe.isDummy) foe.pose('hurtBody', 60);
    return tween(end, (u) => {
      if (foe.resets !== resets) return body.scale.setScalar(full);
      const y = alive || u * end < hold ? tall(u * end) : low + (1 - low) * Math.min(1, (u * end - hold) / 300), wide = 1 + (1 - y) * 0.55;
      body.scale.set(full * wide, full * y, full * wide);
    }, true);
  }
  // 변신과 되돌아오는 모습
  const steam = Titan.effects(THREE, scene, FRONT);
  function letSteam(x, roof) {
    const from = game;
    steam.start(x, roof, lowMode || saver >= 2, reducedMotion);
    return tween(steam.END, (t) => { if (from === game) steam.draw(t * steam.END, camera); }, true).then(() => { if (from === game) steam.stop(); });
  }
  // 화면이 하얗게 번쩍인다.
  function whiteFlash(ms, strength = 1) {
    const from = game;
    $('banner').hidden = true;
    $('burstLight').style.opacity = 0;
    fx.hidden = false;
    return tween(ms, (t) => { if (from === game && !cine) $('whiteOut').style.opacity = strength * (reducedMotion ? 0.4 : 1) * (1 - t); }).then(() => { if (from === game && !cine) fx.hidden = true; });
  }
  async function playTitan(e) {
    let man = men[e.player];
    const { resets } = man, from = game, name = nameOf(e.player), spot = new THREE.Vector3();
    say(`${josa(name, '이', '가')} 자기 손을 깨문다!`);
    setShot(man.homeX, { weight: 0.8, in: 0.46, swing: 0.75, up: -0.7, tilt: 0.42 });
    await man.pose('handToMouth', 420);
    await wait(260);
    if (man.resets !== resets) return;
    man.pose('biteHand', 90);
    shake = Math.max(shake, 0.16);
    hitKick(0.9);
    handOf(man, 1, spot);
    gnaw.splash(spot.x, spot.y, man.facing, 14);
    await tween(620, (t) => { if (man.resets === resets) gnaw.draw(t * 620); }, true);
    gnaw.stop();
    if (man.resets !== resets) return;
    // 번개와 함께 천장을 뚫고 솟아오른다
    setShot(man.homeX, { weight: 0.45, in: 0.02, swing: 0.4, up: -1.3, tilt: 0.5 });
    say('초대형 거인!!');
    const flashing = whiteFlash(620);
    man = changeBody(e.player, true);
    const grown = man.resets, puffing = letSteam(man.homeX + man.facing * Titan.SHIFT[0], true);
    man.setPose(POSES.titanCrouch);
    shake = 0.9;
    man.pose('titanCrouch', 10);
    tween(700, (t) => {
      if (man.resets !== grown) return;
      man.root.scale.setScalar(Titan.SIZE * (0.35 + 0.65 * t));
      shake = Math.max(shake, 0.3 * (1 - t));
    });
    showStatus(e.players);
    if (e.healed) wait(300).then(() => { if (from === game) popup(e.player, `+${e.healed}`, '#7dffa0'); });
    await wait(560);
    if (from !== game || man.resets !== grown) return;
    await man.pose('titanRoar', 520);
    shake = Math.max(shake, 0.4);
    await Promise.all([flashing, wait(750)]);
    if (man.resets !== grown) return;
    say(`${josa(name, '이', '가')} 초대형 거인으로 변신했다! ${e.turns}턴 동안 꿀밤과 밟기를 쓸 수 있다!`);
    setShot();
    await Promise.all([puffing, wait(500).then(() => man.resets === grown && man.pose('idle', 420))]);
  }
  // 증기를 뿜으며 원래 모습으로 돌아온다.
  async function shrinkBack(player) {
    if (!men[player].titan) return;
    const from = game, { homeX, facing } = men[player];
    whiteFlash(420, 0.85);
    letSteam(homeX + facing * Titan.SHIFT[0], false);
    changeBody(player, false);
    shake = Math.max(shake, 0.25);
    await wait(700);
    return from === game;
  }
  // 유현민의 어깨빵. 걸어가서 가까이 붙은 다음 어깨를 틀어 친다. 닿는 순간 onHit이 불린다.
  const RAM_NEAR = 760; // 코앞에 다 걸어온 시각
  function shoulderRam(me, foe, onHit) {
    const { resets } = me, far = foe.isDummy ? 0.12 : 0;
    const at = (d) => foe.homeX - me.facing * (d + far), hit = RAM_NEAR + 330, end = hit + 890;
    const walk = ['passR', 'stepR', 'passL', 'stepL', 'passR', 'stepR', 'passL', 'near'];
    const steps = walk.map((name, i) => { const u = (i + 1) / walk.length; return [RAM_NEAR * u, name, me.homeX + (at(1.14) - me.homeX) * u]; });
    const move = flow(me, [[0, 'idle', me.homeX], ...steps, [hit - 160, 'wind', at(1.18)], [hit - 100, 'wind', at(1.18)], [hit, 'ram', at(0.94)], [hit + 70, 'ramEnd', at(0.78)],
      [hit + 210, 'ramEnd', at(0.76)], [hit + 400, 'guard', at(1.1)], [hit + 630, 'back', at(2.9)], [end, 'idle', me.homeX]]);
    const { clock, total } = hitStop([[hit, 110, 200]]);
    let landed = false;
    return tween(end + total, (u) => {
      if (me.resets !== resets) return;
      const t = clock(u * (end + total));
      move(t);
      if (!landed && t >= hit) { landed = true; onHit(); }
    }, true);
  }
  // 유경빈의 응수. 제자리에서 바로 뒤로 빠졌다가, 한 번에 파고들어 내지르며 찌른다. 우산 끝이 닿는 순간 onHit이 불린다.
  const umbrella = buildUmbrella(THREE, scene, FRONT);
  const RIPOSTE = { back: 300, hit: 860 };
  function riposte(me, foe, onHit) {
    const { resets, homeX, facing } = me, { back, hit } = RIPOSTE, end = hit + 1250, far = foe.isDummy ? 0.12 : 0;
    const at = (d) => foe.homeX - facing * (d + far);
    const move = flow(me, [[0, 'idle', homeX], [back, 'drawBack', homeX - facing * 0.42], [hit - 230, 'drawBackEnd', homeX - facing * 0.6], [hit - 170, 'drawBackEnd', homeX - facing * 0.58],
      [hit - 80, { ...POSES.drawBack, spine: 0.22, twist: 0, legL: -1.05, shinL: 0.9, legR: 0.7, shinR: 0.35, hop: 0.04 }, at(3.1)],
      [hit, 'thrust', at(1.98)], [hit + 90, 'thrustEnd', at(1.84)], [hit + 330, 'thrustEnd', at(1.86)], [hit + 620, 'enGarde', at(2.5)], [hit + 860, 'back', at(3.1)], [end, 'idle', homeX]]);
    const pitch = curve([0, back, hit - 90, hit, hit + 330, hit + 620, end], [1.1, 0.04, 0, 0, 0, 0.5, 1.2]);
    const { clock, total } = hitStop([[hit, 110, 200]]), hand = new THREE.Vector3();
    let landed = false;
    return tween(end + total, (u) => {
      if (me.resets !== resets) return umbrella.stop();
      const t = clock(u * (end + total));
      move(t);
      me.root.updateWorldMatrix(true, true);
      handOf(me, 1, hand);
      const size = Math.min(1, t / 160, (end - 60 - t) / 200);
      umbrella.hold(hand, facing, pitch(t), Math.max(0, size), Math.max(0, t - hit - 330) * 0.012);
      umbrella.trail(hand, facing, t < hit - 60 ? 0 : t < hit ? (t - hit + 60) / 60 : 1 - (t - hit) / 260, 2.3);
      if (!landed && t >= hit) { landed = true; onHit(); }
      if (u === 1) umbrella.stop();
    }, true);
  }
  // 유경빈의 깨물기. 뛰어들어 어깨를 물고 고개를 흔들다가, 확 뜯으며 떨어진다. 뜯는 순간 onHit이 불린다.
  const gnaw = buildGnaw(THREE, scene, FRONT);
  const GNAW = { bite: 560, rip: 1150 };
  function gnawAt(me, foe, onHit) {
    const { resets, homeX, facing } = me, hurtResets = foe.resets, { bite, rip } = GNAW, end = rip + 950, far = foe.isDummy ? 0.12 : 0;
    const at = (d) => foe.homeX - facing * (d + far), chews = [bite, bite + 200, bite + 400], high = foe.isDummy ? 1.42 : faceOf(foe) - 0.28;
    const move = flow(me, [[0, 'idle', homeX], [180, 'stride', at(3)], [330, 'crouch', at(2.2)], [bite - 80, 'hug', at(1.05)], [bite, 'cling', at(0.72)], [bite + 130, 'clingTo', at(0.7)], [bite + 260, 'cling', at(0.72)],
      [bite + 390, 'clingTo', at(0.7)], [rip - 80, 'cling', at(0.7)], [rip, 'rip', at(0.98)], [rip + 170, 'rip', at(1.25)], [rip + 560, 'back', at(2.9)], [end, 'idle', homeX]]);
    const struggle = foe.isDummy ? null : flow(foe, [[bite - 20, 'idle', foe.homeX], [bite + 60, 'grabbed', foe.homeX + facing * 0.08], [bite + 190, 'grabbedTo', foe.homeX + facing * 0.05], [bite + 320, 'grabbed', foe.homeX + facing * 0.08],
      [bite + 450, 'grabbedTo', foe.homeX + facing * 0.05], [rip, 'grabbed', foe.homeX]]);
    const open = curve([bite - 190, bite - 70, ...chews.flatMap((t) => [t, t + 110]), rip - 60, rip, rip + 200], [0.4, 1, 0, 0.4, 0, 0.4, 0, 0, 0, 0.15, 0.7]);
    let chewed = 0, landed = false;
    return tween(end, (u) => {
      if (me.resets !== resets) return gnaw.stop();
      const t = u * end;
      move(t);
      if (struggle && t >= bite && !landed && foe.resets === hurtResets) struggle(t);
      gnaw.bite(foe.homeX - facing * 0.22, high + 0.08, open(t), Math.max(0, Math.min(1, (t - bite + 190) / 90, (rip + 200 - t) / 160)), camera);
      if (chewed < chews.length && t >= chews[chewed]) { // 앙, 앙, 앙
        chewed += 1;
        shake = Math.max(shake, 0.16);
        hitKick(0.4);
        gnaw.splash(foe.homeX - facing * 0.2, high, -facing, 7);
      }
      if (!landed && t >= rip) {
        landed = true;
        gnaw.splash(foe.homeX - facing * 0.2, high, -facing, 16);
        onHit();
      }
      if (landed) gnaw.draw(t - rip);
      else if (chewed) gnaw.draw(t - chews[chewed - 1]);
      if (u === 1) gnaw.stop();
    }, true);
  }
  // 천재영의 인간 롤러. 아령을 바닥에 대고 엎드리면 우지율이 달려와 두 발목을 잡고, 외바퀴 수레처럼 밀고 가서 머리로 박는다. 박는 순간 onHit이 불린다.
  const roller = buildRoller(THREE, scene, FRONT);
  const ROLLER = { down: 520, grab: 860, go: 1230, hit: 1760 };
  const HELPER = FIGHTERS.findIndex(({ name }) => name === '우지율');
  const helpers = [];
  // slot 자리의 천재영을 도와주는 우지율. 싸우는 사람과는 다른 모형이라 상대가 우지율이어도 나온다.
  function helperOf(slot) {
    if (!helpers[slot]) {
      const man = helpers[slot] = createStickman(slot, HELPER);
      scene.remove(man.mark);
      man.root.visible = false;
      drawLate(man.root);
    }
    return helpers[slot];
  }
  const stopRoller = () => {
    roller.stop();
    for (const man of helpers) if (man) { man.reset(); man.root.visible = false; }
  };
  function rollOver(me, foe, onReady, onHit) {
    const { resets, homeX, facing } = me, { down, grab, go, hit } = ROLLER, pal = helperOf(facing === 1 ? 0 : 1), end = hit + 1250;
    pal.reset();
    const size = me.root.scale.x, tall = pal.root.scale.x, reach = 0.98 * size + 0.3 + (foe.isDummy ? 0.06 : 0);
    const goal = foe.homeX - facing * reach, start = homeX + facing * 0.1;
    const down1 = down - 200, up = hit + 330; // 엎드리기 시작하는 때, 다시 일어나는 때
    const stoop = { turn: 0.05, spine: 1.0, armL: -1.25, foreL: -0.35, armR: -1.25, foreR: -0.35, legL: -1.3, shinL: 1.9, legR: -0.9, shinR: 1.9, head: -0.5 };
    const before = flow(me, [[0, 'idle', homeX], [down1, stoop, start]]);
    const after = flow(me, [[up, stoop, goal - facing * 0.25], [up + 260, 'back', homeX + (goal - homeX) * 0.55], [end - 200, 'idle', homeX], [end, 'idle', homeX]]);
    // 엎드린 몸의 골반 자리. 뒤로 살짝 당겼다가 힘껏 밀고 나간다
    const x = curve([down1, down, grab, go - 60, hit - 250, hit, hit + 150, up], [start, start, start, start - facing * 0.32, start + (goal - start) * 0.42, goal, goal - facing * 0.2, goal - facing * 0.25]);
    const lift = curve([down1, down, down + 60, grab - 60, grab + 120, hit, hit + 140, up], [0, 0, 0, 0, 1, 1, 0.55, 0]); // 발이 들린 정도
    const flat = curve([down1, down, hit, hit + 160, up], [0, 1, 1, 0.9, 0]);
    // 우지율: 책상을 뛰어넘어 와서 발목을 잡고 밀다가, 박고 나면 만세를 하고 돌아간다
    const hold = 1.02 * size + 0.55 * tall; // 천재영의 골반에서 우지율까지의 거리
    const away = homeX - facing * 4.3, spot = start - facing * hold, stopped = goal - facing * (0.25 + hold);
    const grip = { turn: 0, spine: 0.32, armL: -0.75, foreL: -0.5, armR: -0.75, foreR: -0.5, armLz: 0, armRz: 0, head: -0.15 };
    const come = flow(pal, [[0, 'stride', away], [170, { ...POSES.back, hop: 0.75 }, away + (spot - away) * 0.3], [370, { ...POSES.back, hop: 0.7 }, away + (spot - away) * 0.62], [540, 'stride', away + (spot - away) * 0.88], [grab - 90, { ...grip, spine: 0.85, legL: -0.7, shinL: 0.8, legR: 0.2, shinR: 0.5 }, spot], [grab, { ...grip, spine: 0.85, legL: -0.7, shinL: 0.8, legR: 0.2, shinR: 0.5 }, spot]]);
    const cheer = { turn: 0.5, spine: -0.1, armL: -2.7, foreL: -0.4, armR: -2.7, foreR: -0.4, legL: -0.3, shinL: 0.3, legR: 0.25, shinR: 0.2 };
    const leave = flow(pal, [[hit + 120, { ...grip, legL: -0.7, shinL: 0.6, legR: 0.4, shinR: 0.3 }, stopped], [hit + 330, cheer, stopped], [hit + 560, { ...cheer, hop: 0.16 }, stopped - facing * 0.2], [hit + 760, 'stride', stopped - facing * 0.8], [hit + 960, { ...POSES.back, hop: 0.75 }, away + (stopped - away) * 0.4], [end, { ...POSES.back, hop: 0.5 }, away]]);
    const palm = new THREE.Vector3(), ankle = new THREE.Vector3(), at = new THREE.Vector3();
    let last = 0, dusty = 0, landed = false, told = false, free = false;
    pal.root.visible = true;
    roller.show(true);
    // 두 팔을 아래로 뻗어 아령을 쥐고 엎드린 자세. k: 0이면 웅크린 자세, 1이면 완전히 엎드린 자세
    const lie = (t) => {
      const k = flat(t), high = lift(t), push = t > go - 60 && t < hit ? Math.sin(t / 26) * 0.012 : 0;
      const spine = stoop.spine + (1.5 - stoop.spine) * k + (t > hit ? 0.12 * Math.max(0, 1 - (t - hit) / 160) : 0);
      const shoulder = roller.R / size + 0.83, hipY = shoulder - 0.52 * Math.cos(spine) + push;
      const foot = high * 0.92 + (1 - high) * 0.12; // 발목의 높이
      const leg = Math.PI / 2 - Math.asin(Math.max(-0.95, Math.min(0.95, (hipY - foot) / 1.19)));
      me.setPose({ turn: 0, spine, armL: -spine - 0.05, foreL: 0, armR: -spine - 0.05, foreR: 0, armLz: 0.03, armRz: 0.03, legL: leg * k - 0.9 * (1 - k), shinL: 1.6 * (1 - k), legR: leg * k - 0.9 * (1 - k), shinR: 1.6 * (1 - k), head: -0.75 * k - 0.3 * (1 - k) + (t > hit - 200 && t < hit + 100 ? 0.65 : 0) });
      me.rig.hips.position.y = hipY;
      me.rig.feet.forEach((f) => { f.rotation.x = 0.35 * high - 0.5 * (1 - high); });
      me.root.position.x = x(t);
    };
    const legs = (t) => { // 밀면서 달리는 다리
      const run = t > go - 60 ? Math.min(1, (t - go + 60) / 120) : 0, w = Math.sin((t - go) / 62) * run;
      return { legL: -0.35 - 0.75 * w, shinL: 0.55 + 0.5 * Math.max(0, w), legR: 0.35 + 0.75 * w, shinR: 0.45 + 0.5 * Math.max(0, -w) };
    };
    return tween(end, (u) => {
      if (me.resets !== resets) return stopRoller();
      const t = u * end, gap = Math.max(0, t - last) / 1000;
      last = t;
      if (t < down1) before(t);
      else if (t < up) {
        if (!free) { free = true; me.setFree(true); }
        lie(t);
      } else {
        if (free) { free = false; me.setFree(false); }
        after(t);
      }
      me.update(gameNow() / 1000);
      me.root.updateWorldMatrix(true, true);
      // 아령은 두 손을 따라간다. 처음에는 손에 들고 있다가 바닥에 내려놓는다
      handOf(me, 0, palm);
      handOf(me, 1, at);
      if (t < up) roller.place((palm.x + at.x) / 2, Math.max(0, (palm.y + at.y) / 2 - roller.R));
      else roller.place(goal + facing * (0.3 - 0.0011 * Math.min(700, t - up)));
      if (t > up + 420) roller.show(false);
      if (t < grab) come(t);
      else if (t < hit + 120) {
        const b = Math.min(1, (t - grab) / 120);
        pal.setPose({ ...grip, ...legs(t), spine: 0.85 + (0.38 - 0.85) * b });
        // 발목에 손이 닿게 따라붙는다
        pal.update(gameNow() / 1000);
        pal.root.updateWorldMatrix(true, true);
        me.rig.feet[0].getWorldPosition(ankle);
        handOf(pal, 0, palm);
        pal.root.position.x += ankle.x - palm.x;
      } else {
        leave(t);
        pal.root.position.z = -0.8 * front * Math.max(0, Math.min(1, (t - hit - 520) / 240)); // 일어선 천재영을 비켜서 돌아간다
      }
      pal.update(gameNow() / 1000);
      if (!told && t >= grab) { told = true; onReady(); }
      if (t > go && t < hit && t > dusty) {
        dusty = t + 55;
        roller.puff(me.root.position.x + facing * 0.4, (Math.random() - 0.5) * 0.5, -facing);
        shake = Math.max(shake, 0.06);
      }
      roller.draw(gap);
      if (!landed && t >= hit) { landed = true; onHit(); }
      if (u === 1) stopRoller();
    }, true);
  }
  // 임용현의 도촬. 딴청을 부리다가 패드를 들어 찰칵 찍는다. 찍는 순간 onSnap이 불린다.
  const camcorder = buildSnapshot(THREE, scene);
  function takePhoto(me, onSnap) {
    const { resets, homeX, facing } = me, snap = 1020, end = 1900;
    const move = flow(me, [[0, 'idle', homeX], [260, 'sly', homeX], [620, 'sly', homeX], [830, 'aim', homeX], [snap, 'aim', homeX], [snap + 70, { ...POSES.aim, spine: 0.06 }, homeX], [snap + 220, 'aim', homeX], [snap + 520, 'aim', homeX], [end, 'idle', homeX]]);
    const left = new THREE.Vector3(), right = new THREE.Vector3();
    let done = false;
    return tween(end, (u) => {
      if (me.resets !== resets) return camcorder.stop();
      const t = u * end;
      move(t);
      me.root.updateWorldMatrix(true, true);
      handOf(me, 0, left);
      handOf(me, 1, right);
      camcorder.hold(left, right, facing, Math.max(0, Math.min(1, (t - 140) / 180, (end - 80 - t) / 180)));
      camcorder.shine(t < snap ? 0 : 1 - (t - snap) / 260);
      if (!done && t >= snap) { done = true; onSnap(); }
      if (u === 1) camcorder.stop();
    }, true);
  }
  // 유현민의 재채기. 제자리에서 고개를 뒤로 꺾었다가 바로 뿜는다. 바람이 상대에게 닿는 순간 onHit이 불린다.
  const sneeze = buildSneeze(THREE, scene, FRONT);
  const ACHOO = 600;
  function bigSneeze(me, foe, onSneeze, onHit) {
    const { resets, homeX } = me, at = (d) => homeX + me.facing * d, end = ACHOO + 1500;
    const move = flow(me, [[0, 'idle', homeX], [330, 'inhaleBig', at(-0.16)], [ACHOO - 100, 'inhaleBig', at(-0.18)], [ACHOO, 'achoo', at(0.32)], [ACHOO + 110, 'achooEnd', at(0.4)], [ACHOO + 420, 'achooEnd', at(0.36)],
      [ACHOO + 760, 'sniff', at(0.15)], [ACHOO + 1100, 'sniff', at(0.1)], [end, 'idle', homeX]]);
    const mouth = new THREE.Vector3(), hit = new THREE.Vector3();
    let blown = false, landed = false;
    return tween(end, (u) => {
      if (me.resets !== resets) return sneeze.stop();
      const t = u * end, since = t - ACHOO;
      move(t);
      if (since < 0) {
        shake = Math.max(shake, 0.05 * Math.max(0, t - 250) / (ACHOO - 250)); // 참을수록 떨린다
        return;
      }
      if (!blown) {
        blown = true;
        me.rig.head.getWorldPosition(mouth);
        mouth.x += me.facing * 0.3;
        mouth.y -= 0.04;
        sneeze.start(mouth, hit.set(foe.homeX - me.facing * 0.2, foe.isDummy ? 1.3 : faceOf(foe) - 0.15, 0));
        shake = Math.max(shake, 0.35);
        onSneeze();
      }
      if (since < sneeze.END) sneeze.draw(since, camera); else sneeze.stop();
      if (!landed && since >= sneeze.FLY) { landed = true; onHit(); }
    }, true);
  }
  // 어깨빵에 맞고 뒤로 날아가 미끄러졌다가 돌아온다.
  function flyBack(foe, away, alive) {
    const at = (d) => foe.homeX + away * d * 0.8, end = 1180;
    const move = flow(foe, [[0, 'idle', at(0)], [60, 'blown', at(0.32)], [200, 'blown', at(0.92)], [340, 'skid', at(1.24)], [540, 'skid', at(1.36)], [820, alive ? 'stride' : 'hurtBody', at(0.75)], [end, alive ? 'idle' : 'hurtBody', at(0)]]);
    return tween(end, (u) => move(u * end), true);
  }
  // 유경빈의 지랄하기. 제자리에서 발광하다가 달려들어 팔다리를 마구 휘두르고, 마지막 한 방에 onHit이 불린다.
  // 손에서 떠난 공이 상대에게 맞을 때까지. from: 공이 떠나는 자리
  const pongs = Array.from({ length: CONFIG.feverBalls }, () => buildBall(THREE, scene, FRONT));
  const handOf = (man, i, out) => man.rig.fores[i].children[1].getWorldPosition(out);
  function flyBall(pong, me, foe, from, ms, arc) {
    const to = new THREE.Vector3(foe.homeX - me.facing * (foe.isDummy ? 0.3 : 0.24), faceOf(foe), 0), { resets } = me;
    return tween(ms, (t) => { if (me.resets === resets) pong.fly(from, to, t, arc); }, true);
  }
  // 맞고 튕겨 나온 공이 바닥에 두 번 튀고 사라진다.
  function bounceBall(pong, me, side = 1) {
    const from = pong.position.clone(), { resets } = me;
    tween(950, (t) => {
      if (me.resets !== resets) return;
      const s = t * 0.95, hop = s < 0.5 ? from.y + 2.2 * s - (from.y - 0.1 + 1.1) * 4 * s * s : 0.1 + Math.abs(Math.sin((s - 0.5) / 0.45 * Math.PI)) * 0.4;
      pong.position.set(from.x - me.facing * 2.6 * t, Math.max(0.1, hop), from.z + 0.9 * t * front * side);
      pong.show(t < 0.75 ? 1 : (1 - t) / 0.25);
    }, true).then(() => { if (me.resets === resets) pong.stop(); });
  }
  // 임용현의 탁구공. 공이 맞는 순간 onHit이 불린다. 잭팟 동안(e.hits)에는 두 개를 함께 던지고, 높이 뜬 공이 조금 늦게 맞는다.
  function throwBall(me, foe, e, onHit) {
    const balls = e.hits?.map((h) => h.ball) ?? [e.ball], stop = () => pongs.forEach((pong) => pong.stop());
    balls.forEach((ball, i) => pongs[i].paint(ball));
    const { resets, homeX } = me, out = 470, end = 1180, at = (d) => homeX + me.facing * d, hand = new THREE.Vector3();
    const move = flow(me, [[0, 'idle', homeX], [250, 'pitch', at(-0.1)], [370, 'pitch', at(-0.05)], [out, 'pitchOut', at(0.45)], [600, 'pitchEnd', at(0.6)], [850, 'guard', at(0.35)], [end, 'idle', homeX]]);
    let thrown = false;
    return tween(end, (u) => {
      if (me.resets !== resets) return stop();
      const t = u * end;
      move(t);
      if (thrown) return;
      handOf(me, 1, hand);
      hand.y += 0.1;
      balls.forEach((_, i) => {
        pongs[i].position.copy(hand);
        pongs[i].position.y += i * 0.17;
        pongs[i].show(Math.min(1, Math.max(0, (t - 60) / 120)));
      });
      if (t < out) return;
      thrown = true;
      balls.forEach((_, i) => {
        flyBall(pongs[i], me, foe, pongs[i].position.clone(), 230 + i * 230, 0.12 + i * 0.75).then(() => {
          if (me.resets !== resets) return;
          bounceBall(pongs[i], me, i ? -1 : 1);
          if (i === balls.length - 1) return onHit();
          if (landBlow(e, i, -70)?.crit) blackFlash(me, foe, !e.crit, true, undefined, e.crit ? 1 : 0);
          else whiteHit(me, foe, 0.4, foe.isDummy ? 1.4 : 1.75, 200); // 다음 공이 닿기 전에 끝난다
        });
      });
    }, true);
  }
  // 천재영의 좆채. 캔에 재료를 하나씩 넣고 흔들어 섞은 다음 힘껏 던진다. 캔이 맞는 순간 onHit이 불린다.
  const jar = buildCan(THREE, scene, FRONT);
  const GOODS = ['브라우니', '파채', '프로틴파우더', '육포', '사이다'];
  const MIX = { first: 330, each: 270, pour: 430, shake: 1900, out: 2700, fly: 290 };
  function throwMix(me, foe, onHit) {
    const { resets, homeX, facing } = me, { first, each, pour, shake: mixing, out, fly } = MIX, hit = out + fly, end = hit + jar.BURST, at = (d) => homeX + facing * d;
    const times = GOODS.map((_, i) => first + i * each), shakes = [0, 1, 2, 3, 4, 5].map((i) => [mixing + 60 + i * 80, i % 2 ? 'shakeDown' : 'shakeUp', at(0.05)]);
    const move = flow(me, [[0, 'idle', homeX], [first - 60, 'pick', homeX], ...times.slice(0, 4).flatMap((t) => [[t + 150, 'putIn', at(0.03)], [t + each - 50, 'pick', homeX]]), [times[4] + 120, 'putIn', at(0.03)], [times[4] + pour, 'putIn', at(0.03)],
      ...shakes, [out - 240, 'pitch', at(-0.1)], [out - 110, 'pitch', at(-0.05)], [out, 'pitchOut', at(0.45)], [out + 130, 'pitchEnd', at(0.6)], [out + 420, 'guard', at(0.35)], [end, 'idle', homeX]]);
    const left = new THREE.Vector3(), right = new THREE.Vector3(), spot = new THREE.Vector3(), goal = new THREE.Vector3(foe.homeX - facing * 0.26, foe.isDummy ? 1.4 : faceOf(foe), 0);
    let put = -1, thrown = false, landed = false;
    jar.start();
    return tween(end, (u) => {
      if (me.resets !== resets) return jar.stop();
      const t = u * end;
      move(t);
      if (t < out) {
        me.root.updateWorldMatrix(true, true);
        handOf(me, 0, left);
        handOf(me, 1, right);
        const both = Math.max(0, Math.min(1, (t - mixing + 60) / 120)), swap = Math.max(0, Math.min(1, (t - out + 330) / 110)); // 왼손 → 두 손 → 오른손
        spot.copy(left).lerp(right, both * 0.5 + swap * 0.5);
        spot.y += 0.14 * (1 - swap) + 0.08 * swap;
        spot.x += facing * 0.05;
        jar.hold(spot, -facing * (0.12 * both + 0.5 * swap), Math.min(1, t / 200));
        jar.fill(Math.min(1, (t - first) / (times[4] + pour - first)));
        times.forEach((from, i) => jar.drop(i, (t - from) / (i === 4 ? pour : each)));
        const now = times.findLastIndex((from) => t >= from);
        if (now > put) { put = now; say(`${GOODS.slice(0, now + 1).join(', ')}${now === 4 ? '!' : '…'}`); }
        const mixed = Math.max(0, Math.min(1, (t - times[4] - 200) / 250));
        jar.fizz(mixed, t / 1000);
        if (t > mixing && t < out - 260) shake = Math.max(shake, 0.05);
        return;
      }
      if (!thrown) {
        thrown = true;
        jar.fizz(0, 0);
        jar.leave(spot);
        say('좆채 완성! 받아라!');
      }
      if (t < hit) return jar.fly(goal, (t - out) / fly, facing);
      if (!landed) { landed = true; jar.crash(goal, -facing); onHit(); }
      jar.splash(t - hit);
      if (u === 1) jar.stop();
    }, true);
  }
  // 임용현의 트리플악셀. 발레하듯 다가가 뛰어올라 세 바퀴 반을 돌고, 등을 돌린 채 뒤로 길게 뻗은 다리로 찬다. 닿는 순간 onHit이 불린다.
  const ballet = buildAxel(THREE, scene, FRONT);
  const AXEL = { up: 860, hit: 1560, land: 1810, end: 3180 };
  function tripleAxel(me, foe, onHit) {
    const { resets, homeX, facing } = me, { up, hit, land, end } = AXEL;
    const near = foe.homeX - facing * (1.28 + (foe.isDummy ? 0.12 : 0)), at = (k) => homeX + (near - homeX) * k; // k: 0이면 내 자리, 1이면 차는 자리
    const move = flow(me, [[0, 'idle', homeX], [230, 'balletOpen', at(0.08)], [470, 'balletStep', at(0.26)], [up - 130, 'balletPlie', at(0.42)], [up, 'balletLeap', at(0.49)], [up + 150, 'balletSpin', at(0.62)],
      [hit - 150, 'balletSpin', at(0.9)], [hit, 'balletKick', near], [hit + 100, 'balletReach', at(1.01)], [land, 'balletLand', at(0.95)], [land + 230, 'balletHold', at(0.86)], [land + 440, 'balletHold', at(0.82)],
      [land + 560, 'balletRunL', at(0.6)], [land + 660, 'balletRunR', at(0.4)], [land + 760, 'balletRunL', at(0.2)], [land + 870, 'balletRunR', at(0.05)], [land + 1080, 'balletBow', homeX], [land + 1190, 'balletBow', homeX], [end, 'idle', homeX]]);
    const turns = curve([up - 70, up + 90, hit - 110, hit, land + 700, land + 990], [0, 0.35, 3.3, 3.5, 3.5, 4]); // 몇 바퀴 돌았는지
    const { clock, total } = hitStop([[hit, 95, 170]]);
    const middle = (up + land) / 2, half = (land - up) / 2;
    let step = 0;
    ballet.start();
    return tween(end + total, (u) => {
      if (me.resets !== resets) return ballet.stop();
      const t = clock(u * (end + total));
      move(t);
      me.spin = t >= land + 990 ? 0 : turns(t) * Math.PI * 2;
      me.air = Math.max(0, 0.98 * (1 - Math.abs((t - middle) / half) ** 2.3)); // 꼭대기에서 잠시 떠 있는 것처럼
      const x = me.root.position.x;
      ballet.whirl(x, me.air, me.spin, clamp01((t - up) / 160) * clamp01((land + 120 - t) / 260), facing);
      ballet.shine(x, clamp01((t - 150) / 400) * clamp01((end - 200 - t) / 400));
      ballet.fly(t, (end - 60 - t) / 350);
      if (step === 0 && t >= up) { step = 1; ballet.shed(x, 0.7, t, lowMode || saver >= 2 ? 8 : 18); }
      if (step === 1 && t >= hit) { step = 2; ballet.shed(near + facing * 1, 1.6, t, lowMode || saver >= 2 ? 6 : 16); onHit(); }
      if (step === 2 && t >= land) { step = 3; ballet.shed(x, 0.5, t, lowMode || saver >= 2 ? 3 : 10); }
      if (u === 1) ballet.stop();
    }, true);
  }
  function goWild(me, foe, onHit) {
    const near = foe.homeX - me.facing * 1.12, rush = 520, reach = 860, hit = 1700, end = 2350;
    const x = curve([0, rush, reach, hit, end - 120], [me.homeX, me.homeX, near, near + me.facing * 0.08, me.homeX]);
    const rage = curve([0, 200, hit + 60, end - 60], [0, 1, 1, 0]);
    const idle = { ...REST, ...POSES.idle }, { resets } = me;
    let landed = false, blows = 0;
    return tween(end, (u) => {
      if (me.resets !== resets) return;
      const t = u * end, k = rage(t), s = t / 1000 * Math.PI * 2 * 4.2, a = Math.sin(s), b = Math.cos(s);
      const wild = {
        turn: 0.12, spine: 0.12 + 0.2 * Math.sin(s * 0.5), twist: 0.6 * a, head: 0.38 * Math.sin(s * 1.5), hop: 0.09 * Math.abs(b),
        armL: -1.75 - 1.15 * a, foreL: -0.75 - 0.6 * b, armLz: 0.4 + 0.35 * b, armR: -1.75 + 1.15 * a, foreR: -0.75 + 0.6 * b, armRz: 0.4 - 0.35 * b,
        legL: -0.35 + 0.75 * a, shinL: 0.75 + 0.5 * b, legR: -0.05 - 0.75 * a, shinR: 0.75 - 0.5 * b,
      };
      for (const j in idle) wild[j] = idle[j] + ((wild[j] ?? 0) - idle[j]) * k;
      me.setPose(wild);
      me.root.position.x = x(t);
      // 닿아 있는 동안 상대를 연달아 두드린다.
      const beat = (t - reach) / 210;
      if (!landed && beat >= 0) {
        if (beat >= blows) {
          blows++;
          shake = Math.max(shake, 0.12);
          impact.start(me.facing, 0.34);
        }
        impact.draw(beat % 1, foe.homeX, 1.25 + 0.3 * (blows % 3), camera);
        foe.root.position.x = foe.homeX + me.facing * 0.1 * Math.sin((beat % 1) * Math.PI);
      }
      if (!landed && t >= hit) {
        landed = true;
        foe.root.position.x = foe.homeX;
        impact.stop();
        onHit();
      }
    }, true);
  }
  // 양형우의 포식. 달려들고, 이빨이 벌어졌다 닫히고, 물러나는 것이 한 흐름이다. 시각은 모두 BITE_PACE배로 짧아진다.
  const BITE_PACE = 0.68;
  function lunge(me, foe, onHit) {
    const at = (d) => foe.homeX - me.facing * d, hit = 620, end = 1450;
    const move = flow(me, [[0, 'idle', me.homeX], [190, 'stride', at(3)], [400, 'crouch', at(2)], [hit, 'pounce', at(1.2)],
      [710, 'pounceEnd', at(1.1)], [900, 'tear', at(1.24)], [1190, 'back', at(2.9)], [end, 'idle', me.homeX]]);
    // 이빨: [시각, 벌린 정도, 진하기, 크기]
    const mouth = [[330, 0.55, 0, 0.72], [470, 1, 1, 0.97], [560, 1.1, 1, 1.03], [hit + 5, 0, 1, 1], [660, 0.07, 1, 1.02], [720, 0, 1, 1], [900, 0, 1, 1], [1130, 0, 0, 1.07]];
    const jaw = [1, 2, 3].map((i) => curve(mouth.map((m) => m[0]), mouth.map((m) => m[i])));
    const slack = 90, span = 220; // 무는 순간 잠깐 느려졌다가 풀린다
    const { resets } = me;
    let landed = false;
    teeth.keepClear(men.indexOf(me) + 1);
    return tween((end + slack) * BITE_PACE, (u) => {
      const w = u * (end + slack), s = Math.max(0, Math.min(1, (w - hit) / span));
      const t = w - slack * s * s * (3 - 2 * s);
      move(t);
      teeth.root.visible = t > mouth[0][0] && t < mouth.at(-1)[0] && me.resets === resets;
      teeth.root.position.set(foe.isDummy ? foe.homeX : foe.root.position.x, 1.6, 0); // 밀려나는 상대를 따라간다
      if (teeth.root.visible) teeth.set(...jaw.map((value) => value(t)));
      if (!landed && t >= hit) { landed = true; onHit(); }
    }, true);
  }
  // 맞고 밀려났다가 돌아온다. 쓰러질 때는 맞은 자세로 남는다.
  function reel(foe, away, alive, hurt, pace, far = 1, from = 'idle') {
    const at = (d) => foe.homeX + away * d * far, end = 800;
    const move = flow(foe, [[0, from, at(0)], [85, hurt, at(0.22)], [260, hurt, at(0.45)], [430, hurt, at(0.47)], [end, alive ? 'idle' : hurt, at(0)]]);
    return tween(end * pace, (u) => move(u * end));
  }

  // 혼돈에 걸린 동안 머리 위에서 별이 돈다.
  function buildHalo(man) {
    const group = new THREE.Group(), shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) shape.lineTo(Math.sin(i * Math.PI / 5) * (i % 2 ? 0.058 : 0.13), Math.cos(i * Math.PI / 5) * (i % 2 ? 0.058 : 0.13));
    const paint = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide });
    const star = new THREE.ShapeGeometry(shape), gold = paint(0xffd83d, 1), violet = paint(0xb65cff, 1);
    const stars = Array.from({ length: 4 }, (_, i) => new THREE.Mesh(star, i % 2 ? violet : gold));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 6, 48), paint(0xb65cff, 0.6));
    ring.rotation.x = Math.PI / 2;
    group.add(ring, ...stars);
    for (const o of group.children) o.renderOrder = FRONT;
    group.visible = false;
    scene.add(group);
    const spot = new THREE.Vector3();
    return {
      on: false,
      clear() { this.on = group.visible = false; }, // 자리에서 물러난 캐릭터는 update가 불리지 않으므로 바로 숨긴다
      update(time) {
        group.visible = this.on && man.root.visible;
        if (!group.visible) return;
        if (man.isDummy) spot.set(man.root.position.x, dummy.height + 0.12, 0);
        else man.rig.head.getWorldPosition(spot).y += 0.46;
        group.position.copy(spot);
        group.rotation.set(Math.sin(time * 2.2) * 0.14, 0, Math.cos(time * 2.2) * 0.14);
        stars.forEach((s, i) => {
          const a = time * 3.6 + i * Math.PI / 2;
          s.position.set(Math.cos(a) * 0.36, Math.sin(time * 5 + i * 2) * 0.03, Math.sin(a) * 0.36);
          s.quaternion.copy(group.quaternion).invert().multiply(camera.quaternion); // 별은 늘 화면을 바라본다
        });
      },
    };
  }
  // 혼돈에 빠져 비틀거리다가 자기를 때린다. 맞는 순간 onHit이 불린다.
  function hitSelf(man, alive, onHit) {
    const x = man.homeX, back = x - man.facing * 0.22, hit = 1130, end = alive ? 1950 : 1500, { resets } = man;
    const move = flow(man, [[0, 'idle', x], [260, 'dazeL', x], [560, 'dazeR', x], [820, 'dazeL', x], [1000, 'cock', x], [hit, 'bonk', x], [1220, 'bonked', back], [1500, 'bonked', back], ...(alive ? [[end, 'idle', x]] : [])]);
    let landed = false;
    return tween(end, (u) => {
      if (man.resets !== resets) return;
      move(u * end);
      if (!landed && u * end >= hit) { landed = true; onHit(); }
    }, true);
  }

  // 헤드셋을 꺼내 쓴다. 쓰는 동작의 시각은 모두 WEAR_PACE배로 짧아진다.
  const WEAR_PACE = 0.6;
  async function putOnHeadset(man) {
    const { headset, resets, homeX } = man, end = 1050;
    const seen = men[viewer] === man ? 1.5 : 0; // 화면을 보는 쪽으로 몸을 돌려 헤드셋이 보이게 한다
    const move = flow(man, [[0, 'idle', homeX], [260, 'hold', homeX], [400, 'hold', homeX], [690, 'lift', homeX], [930, 'wear', homeX], [end, 'wear', homeX]], { turn: seen });
    const size = curve([120, 300], [0, 1]);
    if (man.shielded) await man.pose('wear', 180, { turn: seen + 0.25 }); // 이미 끼고 있으면 손만 댄다
    else {
      headset.held = true;
      await tween(end * WEAR_PACE, (u) => {
        if (man.resets !== resets) return;
        move(u * end);
        headset.show(size(u * end));
      }, true);
    }
    if (man.resets !== resets) return;
    headset.wear();
    man.shielded = true;
    await man.pose('brace', 260);
  }
  // 영역이 끝나면 헤드셋이 사라진다.
  function dropHeadset(man) {
    if (!man.shielded) return;
    man.shielded = false;
    const { resets } = man;
    tween(380, (t) => {
      if (man.resets !== resets || man.shielded) return;
      man.headset.show(1 - t);
    });
  }

  let shake = 0;
  let front = 1; // 전투 카메라가 교실의 어느 쪽에 있는지. 사물함을 보는 쪽 1 ~ 반대쪽 -1
  // 영역 전개의 흰 얼룩보다 나중에 그린다.
  const drawLate = (object) => object.traverse((o) => { if (o.isGroup) o.renderOrder = 2; });
  // 뎀프시롤의 하늘색 잔상으로 쓸 똑같은 모형
  function buildEcho(slot, who) {
    const echo = createStickman(slot, who);
    // 불투명한 것처럼 가까운 것부터 그리되 뒤가 비치게 한다. 몸 안쪽이 겹쳐 보이지 않는다.
    echo.ink = new THREE.MeshBasicMaterial({
      color: 0x9adfff, toneMapped: false, blending: THREE.CustomBlending,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // 화면 자체가 비쳐서 어두워지지 않게 한다
      stencilWrite: true, stencilRef: slot + 1, stencilFunc: THREE.NotEqualStencilFunc, // 본래 몸은 가리지 않는다
    });
    echo.root.traverse((o) => {
      if (o.isGroup) o.renderOrder = 3;
      if (o.isMesh) { o.material = echo.ink; o.castShadow = o.receiveShadow = false; }
    });
    scene.remove(echo.mark);
    echo.setFree(true);
    echo.root.visible = false;
    return echo;
  }
  // who번 캐릭터를 slot 자리에 세울 모형. 처음 필요할 때 만들어 두고 다시 쓴다.
  const made = new Map();
  function actor(who, slot, titan = false) {
    const key = `${who}:${slot}:${titan}`;
    if (made.has(key)) return made.get(key);
    const man = createStickman(slot, who, titan);
    man.mark.visible = false;
    if (titan) {
      man.root.visible = false;
      man.mark.scale.setScalar(2);
      man.mark.position.z = Titan.SHIFT[1];
    }
    drawLate(man.root);
    // 캐릭터가 그려진 자리에 번호(1, 2)를 남긴다. 포식의 이빨이 쓰는 사람을 가리지 않게 할 때 쓴다.
    man.root.traverse((o) => {
      if (!o.isMesh) return;
      for (const material of [o.material].flat()) Object.assign(material, { stencilWrite: true, stencilRef: slot + 1, stencilZPass: THREE.ReplaceStencilOp });
    });
    if (ROSTER[who].skills?.dempsey && !titan) man.echoes = [0, 1].map(() => buildEcho(slot, who));
    made.set(key, man);
    return man;
  }
  // 지금 두 자리에 선 캐릭터. 0번 자리(왼쪽)가 늘 이 기기에서 하는 사람이다.
  const men = [actor(0, 0), actor(1, 1)];
  const fighterOf = (player) => ROSTER[men[player].who];
  function setLineup(lineup) {
    lineup.forEach((who, slot) => {
      const old = men[slot], man = men[slot] = actor(who, slot);
      if (old !== man) {
        old.reset();
        old.isDummy = false;
        old.hips.visible = true;
        old.root.visible = old.mark.visible = false;
      }
      man.reset();
      man.root.visible = true;
    });
    openRoof();
    dressStatus();
  }
  // 거인이 서 있는 동안에는 천장이 없고 하늘이 보인다.
  const SKY = new THREE.Color(0xa9d4f2), INDOORS = scene.background;
  function openRoof() {
    const on = men.some((man) => man.titan);
    classroom.openRoof(on);
    scene.background = on ? SKY : INDOORS;
  }
  // slot 자리의 캐릭터를 거인으로 바꾸거나 되돌린다.
  function changeBody(slot, titan) {
    const old = men[slot], man = actor(old.who, slot, titan);
    if (old === man) return man;
    const seen = old.root.visible;
    old.reset();
    old.root.visible = old.mark.visible = false;
    men[slot] = man;
    man.reset();
    man.root.visible = seen;
    openRoof();
    return man;
  }

  // 홈 화면: 고른 캐릭터가 왼쪽에 서고, 오른쪽에는 유경빈(유경빈을 골랐으면 양형우)이 선다.
  let picked = 0; // 내가 마지막으로 고른 캐릭터(FIGHTERS의 번호). 홈 화면에도 이 캐릭터가 선다
  const showWithRival = (who) => setLineup([who, who === 1 ? 0 : 1]);
  let guide = null; // 캐릭터 설명에서 보고 있는 캐릭터의 번호. 닫혀 있으면 null

  // ── 연습 더미 ──────────────────────────────────────────
  const dummy = buildDummy(THREE);
  scene.add(dummy.root);
  drawLate(dummy.root);
  let damageTotal = 0;
  // index번 캐릭터 자리에 더미를 세운다. -1이면 치운다.
  function placeDummy(index) {
    men.forEach((m, i) => {
      m.isDummy = i === index;
      m.hips.visible = !m.isDummy;
      $('status' + i).style.visibility = m.isDummy ? 'hidden' : '';
    });
    damageTotal = 0;
    $('damage').hidden = true;
    dummy.root.visible = index >= 0;
    dummy.reset();
    if (index < 0) return;
    dummy.root.position.x = men[index].homeX;
    dummy.root.rotation.y = men[index].facing * (Math.PI / 2 - 0.35);
  }
  // 더미가 받은 피해를 머리 위에 계속 보여 준다.
  function showDamage(text, amount) {
    damageTotal += amount;
    $('damageNow').textContent = text;
    $('damageTotal').textContent = `받은 피해 합계 ${damageTotal}`;
    $('damage').hidden = false;
    $('damageNow').getAnimations().forEach((a) => { a.cancel(); a.play(); });
  }
  function updateDummy(gap) {
    const man = men.find((m) => m.isDummy);
    if (!man) return;
    dummy.update(Math.abs(man.root.position.x - man.homeX), gap / 1000, man.sway);
    const v = new THREE.Vector3(man.homeX, dummy.height, 0).project(camera);
    $('damage').style.left = (v.x + 1) * 50 + '%';
    $('damage').style.top = (1 - v.y) * 50 + '%';
  }


  // 전투 카메라: 3인칭. viewer의 등 뒤 옆에서 상대를 바라본다. viewer는 늘 화면 왼쪽에 보인다.
  const VIEW = { back: 5.4, side: 2.9, height: 2.6, aimX: 0.6, aimY: 1.25, fov: 52, halfWidth: 0.42 };
  let viewer = 0, view = null; // view: 지금 카메라가 있는 쪽. 0번 자리 뒤 -1 ~ 1번 자리 뒤 1

  // 장면마다 카메라가 다가가거나 돌아간다.
  // focus(가로 위치)를 weight만큼 바라보고, in만큼 다가가고, swing만큼 옆으로 돌고, up만큼 높이, tilt만큼 위를 본다.
  const CALM = { weight: 0, in: 0, swing: 0, up: 0, tilt: 0, roll: 0 };
  const cam = { focus: 0, ...CALM };
  let shot = { focus: 0, ...CALM }, kick = 0; // kick: 맞는 순간 훅 다가가는 정도
  function setShot(focus = null, values) {
    if (reducedMotion) return;
    if (focus !== null && cam.weight < 0.05) cam.focus = focus;
    shot = { focus: focus ?? cam.focus, ...CALM, ...values };
  }
  function hitKick(power) { if (!reducedMotion) kick = Math.max(kick, power); }
  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  let loom = 0; // 초대형 거인이 있으면(1) 거인까지 담기게 물러난다
  let headroom = 0; // 주사위가 떠 있을 때(1)는 머리를 가리지 않게 조금 물러나서 아래쪽에 담는다
  function placeBattleCamera(now, gap) {
    const goal = viewer === 1 ? 1 : -1;
    if (view === null || reducedMotion) view = goal;
    view += (goal - view) * (1 - Math.exp(-gap / 260));
    const calm = shot.weight === 0;
    for (const k in shot) cam[k] += (shot[k] - cam[k]) * (1 - Math.exp(-gap / (calm ? 280 : 130)));
    kick *= Math.exp(-gap / 130);
    headroom += ((world === 'dice' ? 1 : 0) - headroom) * (1 - Math.exp(-gap / 280));
    loom += ((men.some((man) => man.titan) ? 1 : 0) - loom) * (reducedMotion ? 1 : 1 - Math.exp(-gap / 260));
    if (loom < 0.01) loom = Math.round(loom);
    const wave = (period) => (reducedMotion ? 0 : Math.sin(now / period));
    // 한 기기에서 둘이 할 때는 차례가 바뀌면 가운데를 중심으로 반 바퀴 돌아서, 차례인 쪽이 다시 화면 왼쪽에 온다.
    const half = (1 + view) * Math.PI / 2, side = Math.sin(half);
    front = Math.cos(half);
    aim.set(-front * VIEW.aimX, VIEW.aimY + cam.tilt + headroom * 0.45 + loom * 1.3, 0);
    aim.x += (cam.focus - aim.x) * cam.weight;
    eye.set(VIEW.side * side - VIEW.back * front, VIEW.height, VIEW.back * side + VIEW.side * front).sub(aim);
    const turn = (cam.swing + wave(2600) * 0.07 + (men[viewer].titan ? loom * 0.32 * (1 - cam.weight) : 0)), c = Math.cos(turn), s = Math.sin(turn);
    const near = 1 - cam.in - kick * 0.13 + wave(3700) * 0.03 + headroom * 0.12 + loom * 0.42;
    const x = (eye.x * c + eye.z * s) * near, z = (eye.z * c - eye.x * s) * near;
    const jitter = () => (reducedMotion ? 0 : (Math.random() - 0.5) * shake);
    camera.position.set(aim.x + x + jitter(), Math.max(0.7, aim.y + eye.y * near + cam.up + loom * 1.3 + wave(1900) * 0.07 + jitter()), z);
    if (loom > 0.01) camera.position.x = Math.max(-6.9, camera.position.x); // 복도 쪽 벽을 뚫고 나가지 않게
    if (!cine) zoomTo(1 - 0.22 * loom);
    camera.lookAt(aim);
    camera.rotateZ(cam.roll + kick * 0.035);
  }

  // 방을 만들고 친구를 기다리는 동안: 캐릭터 없이 칠판 쪽에서 책상들을 바라본다.
  let waiting = false, glide = null; // glide: 친구가 들어오면 기다리던 자리에서 싸움 자리로 날아간다
  function setWaiting(on) {
    if (waiting && !on && !homeOpen && !reducedMotion) glide = { from: camera.position.clone(), turn: camera.quaternion.clone(), start: gameNow() };
    if (on) glide = null;
    waiting = on;
    for (const m of men) m.root.visible = !on;
    document.body.classList.toggle('waiting', on);
  }

  const GUIDE_SHIFT = 0.17;
  function resize() {
    const { clientWidth: w, clientHeight: h } = $('stage');
    if (!w || !h) return;
    const sharpest = Math.min(lowMode ? 0.75 : 2, [2, 1, 0.75, 0.75, 0.5][saver]);
    renderer.setPixelRatio(Math.min(devicePixelRatio, sharpest));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    $('dice').style.setProperty('--size', Math.round(Math.min(68, Math.max(30, h * 0.125))) + 'px');
    camera.fov = homeOpen && guide === null ? 52 : VIEW.fov;
    if (!homeOpen || guide !== null) {
      // 세로로 긴 화면에서도 두 캐릭터가 모두 보이게 더 넓게 본다.
      const halfHeight = Math.max(Math.tan(THREE.MathUtils.degToRad(VIEW.fov / 2)), VIEW.halfWidth / (guide === null ? 1 : 1 - 2 * GUIDE_SHIFT) / camera.aspect);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight));
    }
    // 캐릭터 설명에서는 왼쪽 글에 가리지 않게 장면을 오른쪽으로 민다.
    if (guide === null) camera.clearViewOffset();
    else camera.setViewOffset(w, h, -w * GUIDE_SHIFT, 0, w, h);
    $('domainFx').style.translate = $('dice').style.translate = guide === null ? '' : GUIDE_SHIFT * 100 + '%';
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe($('stage'));
  resize();

  // 화면이 끊기면 화질을 한 단계씩 낮춘다. 끝까지 낮춰도 빨라지지 않으면 화질 탓이 아니므로 되돌린다.
  let lastFrame = 0, frames = 0, spent = 0, settle = performance.now() + 2500, firstAverage = 0, watching = true;
  function watchSpeed(now) {
    const gap = now - lastFrame;
    lastFrame = now;
    if (!watching || document.hidden) return;
    if (gap > 1500) { frames = spent = 0; settle = now + 1000; return; } // 다른 탭에 다녀온 경우
    if (now < settle) return;
    frames += 1;
    spent += gap;
    if (spent < 1500 || frames < 5) return;
    const average = spent / frames;
    frames = spent = 0;
    if (average < 30) return;
    firstAverage ||= average;
    if (saver < 4) saver += 1;
    else {
      watching = false;
      if (average < firstAverage * 0.85) return;
      saver = 0;
    }
    settle = now + 700;
    applyQuality();
  }

  // ── 매콤 펀치 치명타: 검은 번개 ─────────────────────────
  const flashCanvas = $('flash'), flashInk = flashCanvas.getContext('2d');
  let flash = null; // { start, me, foe, release }
  // 화면을 가리는 그림이 끝나면 약속이 풀린다. 그동안 게임 시간은 멈춘다.
  // quick: 연타 도중이라 짧게 멈추고 바로 이어진다
  // pair: 흑섬이 잇달아 두 번 터질 때 몇 번째인지. 첫 번째는 번개가 다 보이게 다음 공이 천천히 날아오고, 두 번째는 화면을 거의 가리지 않는다
  function blackFlash(me, foe, quick = false, brief = false, high = 2.02, pair = 0) { // high: 번개가 터지는 높이
    stopFlash();
    const { width, height } = renderer.domElement;
    const size = Math.min(1, (lowMode || saver >= 2 ? 800 : 1600) / Math.max(width, height));
    flashCanvas.width = Math.round(width * size);
    flashCanvas.height = Math.round(height * size);
    flashCanvas.hidden = false;
    return new Promise((release) => {
      const skip = reducedMotion ? BlackFlash.HOLD : pair === 2 ? 370 : brief ? 210 : 0; // brief: 화면을 가리는 장면의 앞쪽 절반을 건너뛴다
      flash = { start: performance.now() - skip / (quick ? 1.5 : 1), me, foe, release, quick, high, pair };
      setPace(BlackFlash.paceAt(reducedMotion ? BlackFlash.HOLD : 0));
    });
  }
  function stopFlash() {
    if (!flash) return;
    flash.release();
    flash = null;
    flashCanvas.hidden = true;
    setPace(1);
  }
  const flashTime = () => (performance.now() - flash.start) * (flash.quick ? 1.5 : 1);
  function updateFlash() {
    const T = flashTime();
    if (T > BlackFlash.END) return stopFlash();
    setPace(T >= BlackFlash.HOLD && flash.pair === 1 ? 0.3 : flash.quick && T >= BlackFlash.HOLD ? 1 : BlackFlash.paceAt(T));
    if (T >= BlackFlash.HOLD) flash.release();
  }
  function drawFlash() {
    const { me, foe, high } = flash, spot = (x) => { const v = new THREE.Vector3(x, high, 0).project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; };
    const at = spot(foe.homeX - me.facing * 0.2);
    BlackFlash.draw(flashInk, flashTime(), at, spot(foe.homeX)[0] > spot(me.homeX)[0], renderer.domElement, reducedMotion ? 0 : lowMode || saver >= 2 ? 4 : 9, flash.pair === 2);
  }

  let lastNow = gameNow();
  renderer.setAnimationLoop(() => {
    if (flash) updateFlash();
    if (flash || clash.active) settle = Math.max(settle, performance.now() + 500); // 치명타나 맞대결 동안은 속도를 재지 않는다
    const now = gameNow();
    const gap = Math.min(100, now - lastNow);
    lastNow = now;
    watchSpeed(performance.now());

    for (const t of [...tweens]) {
      const raw = Math.min(1, Math.max(0, (now - t.start) / t.ms));
      t.step(t.even ? raw : raw * raw * (3 - 2 * raw));
      if (raw === 1) { tweens.delete(t); t.resolve(); }
    }
    men.forEach((m, i) => {
      m.update(now / 1000);
      m.mark.visible = !homeOpen && !waiting && !clash.active && i === viewer; // 한 기기에서 둘이 할 때는 지금 차례인 쪽
      m.mark.position.x = m.root.position.x;
      m.mark.material.color.setHex(world === 'dice' ? 0x59606e : 0xffffff); // 하얀 바닥에서도 보이게
    });
    if (!lowMode && saver < 3) classroom.update(now / 1000); // 저사양에서는 선풍기를 멈춘다
    shake *= 0.88;
    const resting = homeOpen && guide === null;
    if (resting || waiting) front = 1;
    if (resting) {
      // 홈 화면: 교실 가운데의 두 캐릭터 둘레를 천천히 돈다.
      const angle = reducedMotion ? 0.3 : (now - homeSince) / 7000 - 0.3;
      camera.position.set(Math.sin(angle) * 6.3, 2.6, Math.cos(angle) * 6.3);
      camera.lookAt(0, 1.55, 0);
    } else if (waiting) {
      camera.position.set(reducedMotion ? 0 : Math.sin(now / 6000) * 0.9, 2.75, 7.1);
      camera.lookAt(0, 0.95, 0);
    } else {
      placeBattleCamera(now, gap);
      if (flash && !reducedMotion) {
        const [x, y, roll] = BlackFlash.quake(flashTime());
        camera.translateX(x);
        camera.translateY(y);
        camera.rotateZ(roll);
      }
      if (glide) {
        const t = Math.min(1, (now - glide.start) / (glide.time ?? 1100)), left = 1 - t * t * (3 - 2 * t);
        if (glide.orbit) orbitFrom(glide, left);
        else {
          camera.position.lerp(glide.from, left);
          camera.quaternion.slerp(glide.turn, left);
        }
        if (t === 1) glide = null;
      }
    }
    if (cine) updateCine(now);
    if (clash.active) clash.frame();
    if (clash.split) placeClashCamera(now);
    camera.updateMatrixWorld();
    domain.update(now / 1000, camera);
    diceWorld.update(camera);
    updateDummy(gap);
    if (clash.split) renderClash(now);
    else renderer.render(scene, camera);
    if (flash) drawFlash();
  });

  // ── 영역 맞대결 ────────────────────────────────────────
  // 옆에서 두 사람을 나란히 본다. 0번 자리가 왼쪽이다.
  const clash = buildClash($('clash'), { stage: $('stage'), calm: reducedMotion, onHit(gain) {
    if (!gain) return;
    shake = Math.max(shake, gain === 3 ? 0.2 : 0.08);
    hitKick(gain === 3 ? 0.9 : 0.4);
  } });
  function placeClashCamera(now) {
    const still = reducedMotion, near = still ? 0 : Math.min(1, clash.age / 8000) * 0.5 + kick * 0.18, jitter = () => (still ? 0 : (Math.random() - 0.5) * shake);
    front = 1;
    camera.position.set((still ? 0 : Math.sin(now / 1900) * 0.25) + jitter(), 1.75 + jitter(), 5.7 - near);
    camera.lookAt(0, 0.95, 0);
    camera.updateMatrixWorld();
  }
  const peekWorlds = (kind) => { domain.peek(kind === 'space'); diceWorld.peek(kind === 'dice'); };
  // 화면을 두 영역으로 나눠서 그린다. 느린 기기에서는 앞서는 쪽의 영역만 그린다.
  function renderClash(now) {
    const { kinds, seam } = clash, w = $('stage').clientWidth, h = $('stage').clientHeight, cut = Math.round(w * Math.max(0, Math.min(1, seam)));
    const draw = (kind) => {
      peekWorlds(kind);
      domain.update(now / 1000, camera);
      diceWorld.update(camera);
      renderer.render(scene, camera);
    };
    if (kinds[0] === kinds[1] || lowMode || saver >= 3) draw(kinds[seam >= 0.5 ? 0 : 1]);
    else {
      renderer.setScissorTest(true);
      [[0, cut], [cut, w - cut]].forEach(([x, wide], side) => {
        if (wide <= 0) return;
        renderer.setScissor(x, 0, wide, h);
        draw(kinds[side]);
        renderer.shadowMap.autoUpdate = false; // 그림자는 두 번 그릴 필요가 없다
      });
      renderer.shadowMap.autoUpdate = true;
      renderer.setScissorTest(false);
    }
    peekWorlds(world);
  }

  // 가운데를 축으로 돌아서 간다. 곧장 가면 두 사람을 뚫고 지나갈 수 있다. left: 1이면 떠나는 자리, 0이면 지금 자리
  const UP = new THREE.Vector3(0, 1, 0), spin = new THREE.Quaternion(), leaving = new THREE.Quaternion();
  function orbitFrom({ from, turn }, left) {
    const to = camera.position, a = Math.atan2(to.x, to.z), b = Math.atan2(from.x, from.z);
    const angle = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * left;
    const r = Math.hypot(to.x, to.z), far = r + (Math.hypot(from.x, from.z) - r) * left;
    camera.position.set(Math.sin(angle) * far, to.y + (from.y - to.y) * left, Math.cos(angle) * far);
    // 가운데를 보는 방향에서 얼마나 틀어져 있는지만 섞는다.
    leaving.setFromAxisAngle(UP, -b).multiply(turn);
    camera.quaternion.premultiply(spin.setFromAxisAngle(UP, -a)).slerp(leaving, left).premultiply(spin.setFromAxisAngle(UP, angle));
  }

  const effects = new Set(); // 화면에 떠 있는 이펙트
  function removeEffect(object) {
    effects.delete(object);
    scene.remove(object);
    object.geometry.dispose();
    object.material.dispose();
  }
  function effect(geometry, color, opacity = 0.85) {
    const object = mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }), scene);
    object.renderOrder = FRONT;
    effects.add(object);
    return object;
  }

  // 매콤 펀치와 대폭발이 맞는 순간 터지는 하얀 빛. 밀려나는 상대를 따라간다.
  const impact = buildImpact(THREE, scene, FRONT + 1);
  // ── 유현민의 뎀프시롤 ───────────────────────────────────
  const roll = buildDempsey(THREE, curve);
  const streaks = [0, 1, 2, 3].map(() => buildStreak(THREE, scene, FRONT));
  // 훅에 맞은 자세. d: 고개가 돌아가는 쪽(맞는 사람의 왼손 쪽이 +)
  const hooked = (d, big = 1) => ({
    turn: 0.1, spine: -0.16 * big, lean: 0.3 * d * big, twist: 0.5 * d * big, headY: 1.1 * d, tip: 0.34 * d, head: -0.2,
    armL: -0.65 - 0.25 * d, foreL: -0.8, armR: -0.5 + 0.25 * d, foreR: -0.8, armLz: 0.35, armRz: 0.35, legL: -0.5, shinL: 0.42, legR: 0.35, shinR: 0.35,
  });
  const HOOK_END = -roll.side(roll.FIRST + roll.hits.length - 1); // 마지막 훅에 고개가 돌아가는 쪽
  // 좌우로 흔들며 파고든 뒤 훅을 번갈아 여섯 번 꽂는다. 마지막 훅이 닿는 순간 onHit이 불린다. 돌아온 것이 끝나면 약속이 풀린다.
  function dempseyRoll(me, foe, e, onHit) {
    const { resets } = me, hurtResets = foe.resets, { hits, FIRST, END } = roll, last = hits.length - 1;
    const gap = Math.abs(foe.homeX - me.homeX), edge = foe.isDummy ? 0.34 : 0.24; // edge: 상대의 가운데에서 주먹이 닿는 곳까지
    const root = roll.approach(gap - edge - 1.08), x = (t) => me.homeX + me.facing * root(t);
    const high = faceOf(foe);
    const spots = hits.map((_, i) => ({ x: gap - edge, y: high + (i === last ? 0.04 : 0) }));
    const under = flow(me, [[0, 'idle', 0], [roll.START, 'guard', 0], [hits[last] + 230, 'guard', 0], [hits[last] + 440, 'back', 0], [END, 'idle', 0]]);
    const place = (man, t) => { // t때의 모습으로 세운다
      if (man === me) under(t);
      man.turn *= 1 - roll.strength(t);
      roll.pose(man, t, root, spots);
      man.root.position.x = x(t);
    };
    me.setFree(true);
    // 머리와 두 주먹이 지나가는 길을 미리 재어 둔다.
    const STEP = 12, count = Math.ceil((hits[last] + 200) / STEP) + 1, paths = [0, 1, 2].map(() => new Float32Array(count * 3)), v = new THREE.Vector3();
    const points = [me.rig.head, ...me.rig.fores.map((fore) => fore.children[1])];
    for (let i = 0; i < count; i++) {
      place(me, i * STEP);
      me.root.rotation.y = me.facing * (Math.PI / 2 - me.turn * front);
      points.forEach((point, k) => point.getWorldPosition(v).toArray(paths[k], i * 3));
    }
    const along = (path, t, out) => {
      const f = Math.min(count - 1.001, Math.max(0, t / STEP)), i = Math.floor(f) * 3, u = f % 1;
      return out.set(...[0, 1, 2].map((k) => path[i + k] + (path[i + 3 + k] - path[i + k]) * u));
    };
    const echoes = reducedMotion ? [] : me.echoes.slice(0, lowMode || saver >= 2 ? 1 : 2);
    // 훅이 닿을 때마다 잠깐 느려졌다가 풀린다.
    const { clock, total } = hitStop(hits.map((at, i) => (i === last ? [at, 120, 230] : [at, 20, 60])));
    let struck = -1;
    const clear = () => { echoes.forEach((echo) => { echo.root.visible = false; }); streaks.forEach((streak) => streak.stop()); };
    streaks.slice(0, 2).forEach((streak) => streak.avoid(men.indexOf(me) + 1));
    setShot(me.homeX + me.facing * 1.6, { weight: 0.6, in: 0.38, swing: 0.25, up: -0.6, roll: 0.02 });
    return tween(END + total, (u) => {
      if (me.resets !== resets) return clear();
      const t = clock(u * (END + total));
      place(me, t);
      // 하늘색 잔상이 조금 늦게 따라온다.
      const shown = Math.min(1, Math.max(0, (t - 420) / 200)) * Math.min(1, Math.max(0, (hits[last] + 260 - t) / 160));
      echoes.forEach((echo, i) => {
        echo.root.visible = shown > 0;
        if (!shown) return;
        place(echo, t - 65 * (i + 1));
        echo.ink.opacity = [0.36, 0.2][i] * shown;
        echo.update(t / 1000);
      });
      // 하얀 궤적: 흔들 때는 머리를, 때릴 때는 주먹을 따라간다.
      const weave = shown * Math.min(1, Math.max(0, (hits[0] - 40 - t) / 200));
      [0.3, -0.12].forEach((up, i) => streaks[i].draw((k, out) => { along(paths[0], t - 250 * (1 - k) - i * 40, out).y += up; }, i ? 0.07 : 0.13, weave * 0.9, camera));
      [1, 2].forEach((k) => {
        const near = hits.reduce((n, at, i) => ((roll.side(FIRST + i) > 0 ? 2 : 1) === k ? Math.max(n, Math.min((t - at + 90) / 60, (at + 170 - t) / 110)) : n), 0);
        streaks[k + 1].draw((s, out) => along(paths[k], t - 130 * (1 - s), out), 0.34, Math.min(1, near) * 0.95, camera);
      });
      // 훅
      if (struck < last && t >= hits[struck + 1]) {
        struck++;
        const d = roll.side(FIRST + struck);
        setShot(foe.homeX - me.facing * 0.5, { weight: 0.65, in: 0.44, swing: 0.6, up: -0.8, roll: 0.05 * d });
        if (struck === last) {
          impact.stop();
          foe.root.position.x = foe.homeX;
          foe.sway = d;
          onHit();
        } else {
          const blow = landBlow(e, struck, d * 46); // 주먹 한 대마다 피해가 들어간다
          if (blow?.crit) blackFlash(me, foe, true, true);
          else impact.start(me.facing * d, 0.4);
        }
      }
      if (struck < 0 || struck === last || foe.resets !== hurtResets) return;
      const since = (t - hits[struck]) / 240;
      impact.draw(Math.min(1, since), foe.homeX - me.facing * edge, high, camera);
      const [side, pain] = roll.react.map((at) => at(t));
      if (!foe.isDummy) foe.setPose(hurtMix(side, pain));
      foe.sway = side;
      foe.root.position.x = foe.homeX + me.facing * 0.09 * Math.sin(Math.min(1, since) * Math.PI);
    }, true).then(() => {
      clear();
      if (me.resets === resets) me.setFree(false);
      foe.sway = 0;
    });
  }
  // 보통 자세와 훅에 맞은 자세를 pain만큼 섞는다.
  function hurtMix(side, pain) {
    const idle = { ...REST, ...POSES.idle }, hurt = { ...REST, ...hooked(side) }, mix = {};
    for (const k in idle) mix[k] = idle[k] + (hurt[k] - idle[k]) * pain;
    return mix;
  }
  async function whiteHit(me, foe, size, y = 1.4, ms = 420) {
    impact.start(me.facing, size);
    await tween(ms, (t) => impact.draw(t, foe.isDummy ? foe.homeX : foe.root.position.x, y, camera), true);
    impact.stop();
  }

  // 회복: 초록 고리가 발에서 머리까지 올라가고 초록 빛이 떠오른다.
  async function healGlow(man) {
    const COLOR = 0x4dff88, big = man.titan ? 2.1 : 1, x = man.homeX + (man.titan ? man.facing * Titan.SHIFT[0] : 0), z = man.titan ? Titan.SHIFT[1] : 0;
    const rings = [0, 0.22].map((late) => ({ late, ring: effect(new THREE.TorusGeometry(0.75 * big, 0.035 * big, 8, 40), COLOR, 0) }));
    const sparks = Array.from({ length: 14 }, (_, i) => {
      const angle = i * 2.4, spark = effect(new THREE.OctahedronGeometry(0.06 * big), COLOR, 0);
      spark.position.set(x + Math.cos(angle) * 0.7 * big, 0, z + Math.sin(angle) * 0.7 * big);
      return { spark, late: (i % 7) * 0.06 };
    });
    for (const { ring } of rings) {
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0, z);
    }
    await tween(900, (t) => {
      const rise = (o, late, top) => {
        const k = Math.max(0, Math.min(1, (t - late) / (1 - late)));
        o.position.y = 0.1 + k * top;
        o.material.opacity = 0.9 * Math.sin(k * Math.PI);
      };
      rings.forEach(({ ring, late }) => rise(ring, late, 2.3 * big));
      sparks.forEach(({ spark, late }) => rise(spark, late, 2.6 * big));
    });
    for (const { ring } of rings) removeEffect(ring);
    for (const { spark } of sparks) removeEffect(spark);
  }

  // 쫀드기를 두 번 뜯어 먹는다.
  async function eatSnack(man) {
    const snack = man.snack;
    Object.assign(snack, { above: 0.2, below: 0.24 });
    snack.show(true);
    const seen = { turn: men[viewer] === man ? 2.1 : 0.7 }; // 화면을 보는 쪽으로 몸을 돌려 쫀드기가 보이게 한다
    await man.pose('bite', 320, seen);
    for (const left of [0.12, 0]) {
      await tween(130, (t) => { snack.above = 0.2 - 0.13 * t; });
      const below = snack.below;
      await man.pose('chew', 220, seen);
      await tween(160, (t) => { // 남은 쪽을 밀어 올린다
        snack.above = 0.07 + 0.13 * t;
        snack.below = below + (left - below) * t;
      });
      if (left) await man.pose('bite', 200, seen);
    }
  }

  // 감자칩을 봉지에서 두 번 꺼내 먹는다. 카레는 숟가락으로 두 번 떠먹는다.
  function eatChips(man) {
    const food = man.chips ?? man.curry, { homeX, resets } = man, end = 2120, turn = men[viewer] === man ? 2.1 : 0.7;
    const key = (t, name, change) => [t, { ...POSES[name], turn, ...change }, homeX], dip = { armR: -0.62, foreR: -1.36, armRz: -0.96, spine: 0.16, head: 0.3 }, lift = man.curry ? { foreR: -1.56 } : {}, nod = { head: 0.16, spine: 0.06, ...lift };
    const move = flow(man, [[0, 'idle', homeX], key(340, 'scoop'), key(480, 'scoop', dip), key(820, 'munch', lift), key(910, 'munch', nod), key(1010, 'munch', lift), key(1240, 'scoop', dip), key(1330, 'scoop', dip),
      key(1660, 'munch', lift), key(1750, 'munch', nod), key(1850, 'munch', nod), key(end, 'scoop', { head: 0 })]);
    // [시각, 그때부터 손에 든 조각의 크기]
    const steps = [[480, 1], [850, 0.6], [980, 0], [1330, 1], [1690, 0.6], [1820, 0]];
    let step = 0;
    food.show(true);
    return tween(end, (u) => {
      if (man.resets !== resets) return;
      const t = u * end;
      move(t);
      while (step < steps.length && t >= steps[step][0]) {
        const size = steps[step++][1];
        food.hold(size);
        if (size < 1 && man.chips) crumble(man);
      }
    }, true);
  }
  // 입에서 떨어지는 부스러기
  function crumble(man) {
    const from = man.rig.head.localToWorld(new THREE.Vector3(0, -0.14, 0.3));
    const crumbs = Array.from({ length: 5 }, (_, i) => ({ bit: effect(new THREE.TetrahedronGeometry(0.018 + Math.random() * 0.014), i % 2 ? 0xffd46b : 0xf0a030, 1), x: (Math.random() - 0.5) * 0.7, z: (Math.random() - 0.5) * 0.7, up: 0.4 + Math.random() * 0.6 }));
    tween(520, (t) => {
      const s = t * 0.52;
      for (const { bit, x, z, up } of crumbs) {
        bit.position.set(from.x + x * s, from.y + up * s - 4.9 * s * s, from.z + z * s);
        bit.material.opacity = Math.min(1, (1 - t) * 3);
      }
    }, true).then(() => crumbs.forEach(({ bit }) => { if (effects.has(bit)) removeEffect(bit); }));
  }

  const teeth = buildTeeth(THREE, scene, camera);

  // 대폭발: 받은 피해가 붉은 조각이 되어 몸에서 빠져나와 머리 위로 모이고, 상대에게 날아가 터진다.
  const payback = buildPayback(THREE, scene, FRONT);
  async function ultimate(from, x, y, damage) {
    const { resets } = from, gone = () => from.resets !== resets, now = () => gameNow() / 1000;
    from.pose('raise', 420);
    setShot(from.homeX, { weight: 0.5, in: 0.05, swing: 0.45, up: -1.1, tilt: 0.95 }); // 아래에서 올려다보면서 머리 위의 구슬까지 담는다
    payback.start(from.homeX, 2.4 * ROSTER[from.who].look.height, damage / 90);
    await tween(1080, (t) => {
      if (gone()) return;
      payback.gather(t, now(), camera);
      shake = Math.max(shake, 0.05 + 0.09 * t);
    }, true);
    if (gone()) return payback.stop();
    from.pose('cast', 170);
    setShot(x, { weight: 0.65, in: 0.24, swing: 0.25, up: 0.1 });
    await tween(300, (t) => { if (!gone()) payback.fly(t, x, y, now(), camera); });
    if (gone()) return payback.stop();
    shake = 0.5;
    tween(620, (t) => { if (!gone()) payback.burst(t, x, y); }, true).then(payback.stop);
  }

  // 둘이 같은 캐릭터면 이름 앞에 '상대'나 'P1', 'P2'를 붙여 구별한다.
  const nameOf = (player) => (men[player].isDummy ? '연습 더미'
    : (men[0].who !== men[1].who ? '' : mode === 'local' ? `P${player + 1} ` : player !== me ? '상대 ' : '') + fighterOf(player).name);

  const popupBlow = (player, { crit, damage }, shift) => popup(player, `${crit ? '흑섬! ' : ''}-${damage}`, crit ? '#ffe14d' : '#ffffff', damage, shift);
  function popup(player, text, color, damage = 0, shift = 0) {
    if (men[player].isDummy) return showDamage(text, damage);
    const v = new THREE.Vector3(men[player].homeX, men[player].titan ? 4.6 : 2.7, 0).project(camera);
    const el = document.createElement('div');
    el.className = 'popup';
    el.textContent = text;
    el.style.color = color;
    $('popups').append(el);
    // 카메라가 다가가서 캐릭터가 화면 밖에 있어도 글씨는 화면 안에 남긴다.
    const { clientWidth: w, clientHeight: h } = $('stage'), half = el.offsetWidth / 2 + 8, inside = (x, low, high) => Math.max(low, Math.min(high, x));
    el.style.left = inside((v.x + 1) / 2 * w + shift, half, w - half) + 'px';
    el.style.top = inside((1 - v.y) / 2 * h, 80, h - 30) + 'px';
    setTimeout(() => el.remove(), 1000);
  }

  // ── 상태 표시 ──────────────────────────────────────────
  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const portraits = ROSTER.map(({ look }) => `images/face-${look.face}.jpg`); // 비밀번호를 열면 사진으로 바뀐다
  const statusUi = men.map((_, i) => {
    const box = $('status' + i);
    const face = make('div', 'face'), img = make('img');
    img.alt = '';
    face.append(img);
    const name = make('div', 'name');
    const bar = make('div', 'bar'), fill = make('i');
    bar.append(fill);
    const energyBar = make('div', 'bar energy'), energy = make('i');
    energyBar.append(energy);
    // 숫자는 바 바깥쪽 끝에 붙인다.
    const hpText = make('b'), energyText = make('b');
    const hpLine = make('div', 'gauge'), energyLine = make('div', 'gauge'), luckLine = make('div', 'gauge'), effects = make('div', 'effects');
    const luckBar = make('div', 'bar luck'), luck = make('i'), luckText = make('b');
    luckBar.append(luck);
    luckLine.append(luckBar, luckText);
    hpLine.append(bar, hpText);
    energyLine.append(energyBar, energyText);
    const lines = make('div', 'lines');
    lines.append(name, hpLine, energyLine, luckLine, effects);
    box.append(face, lines);
    return { box, img, name, effects, fill, energy, hpText, energyText, luckLine, luckBar, luck, luckText };
  });
  // 화면을 보는 사람(viewer)의 상태는 늘 왼쪽에 나온다.
  const uiOf = (player) => statusUi[player === viewer ? 0 : 1];
  const BOTH = 2;
  let marked = -1; // '(나)'를 붙일 자리. BOTH면 두 자리에 '(P1)', '(P2)'를 붙인다
  // 두 자리에 선 캐릭터의 이름과 사진을 보여 준다.
  function dressStatus() {
    men.forEach(({ who }, i) => {
      const ui = uiOf(i);
      ui.img.src = portraits[who];
      ui.name.textContent = ROSTER[who].name + (marked === BOTH ? ` (P${i + 1})` : i === marked ? ' (나)' : '');
    });
  }
  dressStatus();
  // 대폭발처럼 받은 피해를 돌려주는 기술이 있으면, 지금 쓸 때의 피해
  function backOf(player) {
    const action = Object.values(FIGHTERS[player.fighter].skills).find((a) => a.returns);
    return action ? Math.round(Rules.powerOf(action, player) * (player.domain > 0 ? CONFIG.domainPower : 1)) : 0;
  }
  function showStatus(players) {
    players.forEach((p, i) => {
      const ui = uiOf(i);
      const ratio = p.hp / Rules.maxHpOf(p.fighter, p.giant);
      ui.fill.style.width = ratio * 100 + '%';
      ui.fill.classList.toggle('low', ratio <= 0.3);
      ui.energy.style.width = p.energy / CONFIG.maxEnergy * 100 + '%';
      ui.hpText.textContent = p.hp;
      ui.energyText.textContent = p.energy;
      const { luck, sight } = FIGHTERS[p.fighter]; // 둘은 같은 자리에 나온다
      ui.luckLine.hidden = !luck && !sight;
      ui.luckBar.classList.toggle('sight', !!sight);
      ui.luck.style.width = (sight ? p.sight / CONFIG.maxSight : p.luck / CONFIG.maxLuck) * 100 + '%';
      ui.luck.classList.toggle('jackpot', p.fever > 0);
      ui.luckText.textContent = sight ? `시력 ${p.sight}%` : `행운 ${p.luck}%`;
      ui.effects.textContent = [p.domain && `영역 ${p.domain}턴`, p.giant && `거인 ${p.giant}턴`, p.fever && `잭팟 ${p.fever}턴`, backOf(p) && `돌려줄 피해 ${backOf(p)}`, Rules.shieldOf(p) > 0 && `피해 ${Math.round(Rules.shieldOf(p) * 100)}% 감소`, p.confused && `혼돈 ${p.confused}턴`, p.bleed && `출혈 ${p.bleed}턴`, p.sealed && `${FIGHTERS[p.fighter].skills[p.sealed.id].name} 잠김 ${p.sealed.turns}턴`].filter(Boolean).join(' · ');
      if (!p.domain) dropHeadset(men[i]);
      men[i].halo.on = p.confused > 0 && p.hp > 0;
      men[i].aura?.set(p.fever > 0 && p.hp > 0); // 잭팟 동안
    });
    if (ownerOf(players) < 0) dice.hide();
  }
  const say = (text) => { $('message').textContent = text; };
  // 받침이 있으면 앞, 없으면 뒤 조사를 붙인다.
  const josa = (word, a, b) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? a : b);

  // ── 규칙이 돌려준 사건을 차례대로 재생 ─────────────────────
  async function playAttack(e) {
    const me = men[e.player], foe = men[e.target];
    const action = Rules.getActions(me.who)[e.actionId];
    const moveTo = (x, ms) => {
      const from = me.root.position.x;
      return tween(ms, (t) => { me.root.position.x = from + (x - from) * t; });
    };
    say(`${nameOf(e.player)}의 ${action.name}!`);
    let returning = null; // 때리고 돌아오는 것까지 한 동작인 공격
    if (action.kind === 'flick') {
      setShot(foe.homeX, { weight: 0.72, in: 0.52, swing: 0.8, up: -0.6, tilt: 0.12, roll: 0.03 });
      await new Promise((landed) => { returning = flickAll(me, foe, e, landed); });
    } else if (action.kind === 'cowbell') {
      setShot(me.homeX, { weight: 0.62, in: 0.36, swing: 0.65, up: -0.6, tilt: 0.2 });
      wait(BELL.hits[0] - 330).then(() => setShot(foe.homeX, { weight: 0.6, in: 0.36, swing: 0.7, up: -0.75, roll: 0.04 }));
      await new Promise((landed) => { returning = ringBell(me, foe, e, landed); });
    } else if (action.titan) {
      setShot(0, { weight: 0.3, in: 0.1, swing: 0.35, up: -0.9, tilt: 0.1 });
      wait(GIANT[action.kind] - 200).then(() => setShot(foe.homeX, { weight: 0.55, in: 0.42, swing: 0.45, up: -1.2, tilt: -0.35, roll: 0.04 }));
      await new Promise((landed) => { returning = giantBlow(me, foe, action.kind, landed); });
    } else if (action.kind === 'kick') {
      setShot(foe.homeX, { weight: 0.6, in: 0.3, swing: 0.7, up: -0.75, roll: 0.03 });
      await new Promise((landed) => { returning = sideKick(me, foe, landed); });
    } else if (action.kind === 'jab') {
      setShot(foe.homeX, { weight: 0.6, in: 0.36, swing: 0.85, up: -0.8, roll: 0.03 });
      await new Promise((landed) => { returning = straightPunch(me, foe, landed, 0.3); });
    } else if (action.kind === 'frenzy') {
      setShot(foe.homeX, { weight: 0.55, in: 0.28, swing: 0.8, up: -0.7, roll: 0.05 });
      await new Promise((landed) => { returning = goWild(me, foe, landed); });
    } else if (action.kind === 'dempsey') {
      await new Promise((landed) => { returning = dempseyRoll(me, foe, e, landed); });
    } else if (action.kind === 'onetwo') {
      setShot(foe.homeX, { weight: 0.58, in: 0.34, swing: 0.8, up: -0.75, roll: 0.03 });
      await new Promise((landed) => { returning = oneTwo(me, foe, e, landed); });
    } else if (action.kind === 'tackle') {
      setShot(me.homeX, { weight: 0.35, in: 0.2, swing: 0.3, up: -0.7 });
      wait(RAM_NEAR * 0.6).then(() => setShot(foe.homeX, { weight: 0.62, in: 0.36, swing: 0.7, up: -0.95, roll: 0.05 }));
      await new Promise((landed) => { returning = shoulderRam(me, foe, landed); });
    } else if (action.kind === 'riposte') {
      setShot(me.homeX, { weight: 0.5, in: 0.26, swing: 0.75, up: -0.8 });
      wait(RIPOSTE.hit - 190).then(() => setShot(foe.homeX, { weight: 0.52, in: 0.3, swing: 0.85, up: -0.85, roll: 0.04 }));
      await new Promise((landed) => { returning = riposte(me, foe, landed); });
    } else if (action.kind === 'gnaw') {
      setShot(foe.homeX, { weight: 0.55, in: 0.32, swing: 0.85, up: -0.7, roll: 0.04 });
      await new Promise((landed) => { returning = gnawAt(me, foe, landed); });
    } else if (action.kind === 'can') {
      setShot(me.homeX, { weight: 0.66, in: 0.34, swing: 0.6, up: -0.6, tilt: 0.1 });
      wait(MIX.out - 130).then(() => setShot(foe.homeX, { weight: 0.55, in: 0.26, swing: 0.3, up: -0.6, roll: 0.03 }));
      await new Promise((landed) => { returning = throwMix(me, foe, landed); });
    } else if (action.kind === 'roller') {
      setShot(me.homeX - me.facing * 0.5, { weight: 0.5, in: 0.22, swing: 0.45, up: -0.8 });
      wait(ROLLER.go - 60).then(() => setShot(0, { weight: 0.5, in: 0.12, swing: 0.12, up: -0.65 }));
      wait(ROLLER.hit - 200).then(() => setShot(foe.homeX, { weight: 0.52, in: 0.24, swing: 0.5, up: -0.85, roll: 0.05 }));
      await new Promise((landed) => { returning = rollOver(me, foe, () => say('우지율이 발목을 잡았다! 출발!'), landed); });
    } else if (action.kind === 'sneeze') {
      setShot(me.homeX, { weight: 0.6, in: 0.36, swing: 0.55, up: -0.75 });
      wait(ACHOO - 110).then(() => setShot(0, { weight: 0.5, in: 0.14, swing: 0.3, up: -0.7, roll: 0.04 }));
      await new Promise((landed) => { returning = bigSneeze(me, foe, () => { say('에취!!'); popup(e.player, '에취!', '#dff4ff'); }, landed); });
    } else if (action.kind === 'axel') {
      setShot(me.homeX, { weight: 0.42, in: 0.2, swing: 0.3, up: -0.7 });
      wait(AXEL.up - 120).then(() => setShot(0, { weight: 0.5, in: 0.24, swing: 0.32, up: -1.15, tilt: 0.6 })); // 뛰어오르는 모습을 아래에서 올려다본다
      wait(AXEL.hit - 230).then(() => setShot(foe.homeX, { weight: 0.55, in: 0.3, swing: 0.75, up: -0.75, tilt: 0.15, roll: 0.04 }));
      await new Promise((landed) => { returning = tripleAxel(me, foe, landed); });
    } else if (action.kind === 'ball') {
      setShot(me.homeX, { weight: 0.45, in: 0.28, swing: 0.4, up: -0.7 });
      wait(400).then(() => setShot(foe.homeX, { weight: 0.6, in: 0.32, swing: 0.2, up: -0.45, roll: 0.03 }));
      await new Promise((landed) => { returning = throwBall(me, foe, e, landed); });
    } else if (action.kind === 'melee') {
      setShot(foe.homeX, { weight: 0.55, in: 0.3, swing: 0.4, up: -0.75, roll: 0.03 });
      await new Promise((landed) => { returning = straightPunch(me, foe, landed); });
    } else if (action.kind === 'bite') {
      setShot(foe.homeX, { weight: 0.65, in: 0.34, swing: 0.45, up: -0.7, roll: 0.05 });
      await new Promise((landed) => { returning = lunge(me, foe, landed); });
      shake = Math.max(shake, 0.25);
    } else {
      await ultimate(me, foe.homeX, 1.5, e.damage);
    }

    // 치명타는 모두 흑섬이다. 매콤 펀치만 화면을 가리는 장면이 처음부터 다 나온다.
    if (e.crit) await blackFlash(me, foe, false, action.kind !== 'melee', ['jab', 'kick', 'tackle', 'riposte'].includes(action.kind) ? 1.5 : undefined, action.kind === 'ball' && e.hits?.[0].crit ? 2 : 0);
    showStatus(e.recoil ? e.players.map((p, k) => (k === e.player ? { ...p, hp: p.hp + e.recoil } : p)) : e.players);
    if (e.hit) {
      popupBlow(e.target, e.hits?.at(-1) ?? e, ['onetwo', 'flick', 'cowbell'].includes(action.kind) || action.kind === 'ball' && e.hits ? 60 : 0);
      if (e.luck) {
        const ball = Rules.BALLS.find((b) => b.id === e.ball), { luck } = e.players[e.player], ready = action.rolls && luck >= CONFIG.maxLuck / 2 && luck - e.luck < CONFIG.maxLuck / 2;
        popup(e.player, `행운 +${e.luck}%`, ball ? '#' + BALL_COLORS[ball.id].toString(16) : '#7df08f');
        say(`${ball ? `${ball.name} 공! ` : ''}행운이 ${e.luck}% 찼다!${ready ? ' 이제 영역 전개를 쓸 수 있다!' : ''}`);
      }
      if (e.sight) {
        popup(e.player, `시력 +${e.sight}%`, '#ffffff');
        if (e.players[e.player].sight === CONFIG.maxSight) say('시력이 가득 찼다! 흑섬이 훨씬 잘 보인다!');
      }
      const rolling = action.kind === 'dempsey', ram = ['tackle', 'sneeze', 'roller'].includes(action.kind), onetwo = action.kind === 'onetwo';
      shake = Math.max(shake, action.kind === 'ultimate' ? 0.5 : ram ? 0.42 : rolling || ['axel', 'riposte', 'gnaw'].includes(action.kind) ? 0.36 : 0.15);
      hitKick(action.kind === 'ultimate' || e.crit || rolling || ram ? 1.6 : 1);
      const big = action.kind === 'ultimate';
      const effects = action.kind === 'sneeze' ? wait(420) : ['bite', 'gnaw'].includes(action.kind) || e.crit ? null
        : whiteHit(me, foe, big || ram ? 1 : rolling ? 0.8 : action.kind === 'jab' || action.kind === 'kick' || action.kind === 'ball' ? 0.45 : action.kind === 'axel' ? 0.8 : 0.65, (rolling || onetwo || action.rolls || ['flick', 'cowbell'].includes(action.kind)) && !foe.isDummy && !foe.titan ? 1.75 : 1.4); // 포식은 이빨만, 흑섬이 터지면 검은 번개만 보인다
      if (action.titan && !foe.titan) {
        await Promise.all([flatten(foe, e.players[e.target].hp > 0, action.kind === 'stomp' ? 0.14 : 0.55, action.kind === 'stomp' ? 600 : 260), effects, wait(420).then(() => setShot())]);
      } else if (returning && !foe.isDummy) {
        const bite = action.kind === 'bite', pace = bite ? BITE_PACE : 1;
        const alive = e.players[e.target].hp > 0;
        await Promise.all([ram ? flyBack(foe, me.facing, alive) : onetwo ? reel(foe, me.facing, alive, 'hurtHead', 1, 1, hurtMix(0, 0.55)) : rolling ? reel(foe, me.facing, alive, hooked(HOOK_END, 1.3), 1.15, 1.5, hurtMix(-HOOK_END * 0.3, 0.6)) : reel(foe, me.facing, alive, action.kind === 'kick' ? 'hurtSide' : bite || ['jab', 'riposte', 'gnaw'].includes(action.kind) ? 'hurtBody' : 'hurtHead', pace, 1, action.kind === 'gnaw' ? 'grabbed' : 'idle'), effects, wait(230 * pace).then(() => setShot())]); // 물러날 때 카메라도 같이 물러난다
      } else {
        const recoil = foe.homeX + me.facing * 0.35;
        const knock = tween(300, (t) => { foe.root.position.x = foe.homeX + (recoil - foe.homeX) * Math.sin(t * Math.PI); });
        await foe.pose('hit', 100);
        await Promise.all([knock, effects]);
      }
      const shield = Rules.shieldOf(e.players[e.target]);
      if (shield) say(`헤드셋이 피해를 ${Math.round(shield * 100)}% 줄였다!`);
    } else {
      popup(e.target, '빗나감', '#c3c6d4');
      say('공격이 빗나갔다!');
      await wait(300);
    }
    setShot();
    const back = returning ? [returning] : [me.pose('idle', 260), moveTo(me.homeX, 260)];
    if (e.players[e.target].hp > 0) back.push(foe.pose('idle', 260));
    await Promise.all(back);
    if (e.recoil) { // 대폭발과 인간 롤러의 충격이 쓴 사람에게도 돌아온다
      showStatus(e.players);
      popup(e.player, `-${e.recoil}`, '#ff8a7a');
      say(`${nameOf(e.player)}도 ${action.kind === 'roller' ? '머리를 박아서' : '폭발의 충격으로'} ${e.recoil} 다쳤다!`);
      shake = Math.max(shake, 0.2);
      await me.pose('hit', 100);
      await wait(300);
      await me.pose('idle', 260);
    }
    if (e.absorbed) {
      popup(e.player, `+${e.absorbed}`, '#7dffa0');
      say(`${josa(nameOf(e.player), '이', '가')} 체력을 ${e.absorbed} 흡수했다!`);
      await wait(350);
    }
    if (e.energy) { // 몰입: 흑섬을 터뜨려서 주력을 얻었다
      popup(e.player, `주력 +${e.energy}`, '#7cc8ff');
      say(`몰입! 흑섬으로 주력을 ${e.energy} 얻었다!`);
      await wait(350);
    }
    if (e.hit && action.confuse && e.players[e.target].hp > 0) {
      if (!foe.isDummy) popup(e.target, '혼돈!', '#c77dff');
      say(`${josa(nameOf(e.target), '이', '가')} 혼돈에 빠졌다!`);
      await wait(500);
    }
    if (e.hit && action.bleed && e.players[e.target].hp > 0) {
      if (!foe.isDummy) popup(e.target, '출혈!', '#ff5264');
      say(`${josa(nameOf(e.target), '은', '는')} ${action.bleed}턴 동안 출혈에 걸렸다!`);
      await wait(500);
    }
    await wait(350);
  }

  // ── 영역 전개 ──────────────────────────────────────────
  // 배너 → 흰 얼룩이 교실을 덮음 → 번쩍 → 고리가 조여들며 블랙홀 등장
  const CINE = { coverFrom: 1.25, coverTo: 2.5, flash: 2.5, arrive: 2.95, end: 3.7 };
  const film = $('cutinFilm'), fx = $('domainFx');
  const loadFilm = () => { if (film.preload !== 'auto') { film.preload = 'auto'; film.load(); } };
  film.onplaying = () => { film.style.opacity = 1; };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  let cine = null; // 재생 중인 연출 { man, start, game, arrived, resolve }
  const head = new THREE.Vector3();

  // 띠의 크기와 시간. 비밀번호로 연 사진 배너는 원래 영상(영역전개-3초-같이)과 똑같이 맞춘다. 길이 단위는 원래 그림의 점(너비 1696).
  const WIDE = 1696;
  const CHARACTER_BANNER = { end: 1.22, half: 167, edge: 9, openFrom: 0.3, openMs: 0.4, shutMs: 0.1, whiteTo: 0, font: 98, gap: [185, 185], x: [630, 1215], fadeFrom: 0.75, fadeMs: 0.3, top: [47, 36] };
  const PHOTO_BANNER = { end: 2.3, half: 201, edge: 11, openFrom: 0.2, openMs: 0.5, shutMs: 0.18, whiteTo: 0.16, font: 112, gap: [218, 222], x: [565, 1128], fadeFrom: 1.5, fadeMs: 0.4, top: [50, 50] };
  let banner = CHARACTER_BANNER;

  // 비스듬한 띠를 그린다. 그림은 영상이고, 띠 모양과 글자는 시간에 맞춰 직접 움직인다.
  function drawBanner(t) {
    const b = banner, on = t < b.end;
    $('banner').hidden = !on;
    if (!on) return;
    const open = b.openFrom + (1 - b.openFrom) * (1 - Math.pow(1 - clamp01(t / b.openMs), 2.6));
    const shut = 1 - Math.pow(clamp01((t - b.end + b.shutMs) / b.shutMs), 1.7);
    const half = Math.max(b.edge + 3, b.half * open * shut);
    const middle = (x) => WIDE * 0.2 - 0.121 * (x - WIDE / 2);
    const strip = (h) => 'polygon(' + [[0, -h], [WIDE, -h], [WIDE, h], [0, h]]
      .map(([x, dy]) => `${x / WIDE * 100}% ${(middle(x) + dy) / WIDE * 250}%`).join(',') + ')';
    $('bannerEdge').style.clipPath = strip(half);
    $('bannerIn').style.clipPath = strip(half - b.edge);
    $('bannerIn').style.opacity = b.whiteTo ? clamp01((t - b.whiteTo) / 0.05) : 1;
    $('banner').style.top = b.top[0] + (b.top[1] - b.top[0]) * open + '%';
    const size = b.font * (0.72 + 0.28 * clamp01(t / 0.15));
    ['A', 'B'].forEach((id, i) => {
      const side = i ? 1 : -1, text = $('banner' + id), line = $('bannerLine' + id);
      text.setAttribute('x', b.x[i]);
      text.setAttribute('y', middle(b.x[i]) + side * b.gap[i] * open);
      text.style.fontSize = size + 'px';
      text.style.strokeWidth = b.font / 5.6 + 'px';
      text.style.opacity = 1 - clamp01((t - b.fadeFrom) / b.fadeMs);
      line.setAttribute('y1', middle(0) + side * (half - b.edge));
      line.setAttribute('y2', middle(WIDE) + side * (half - b.edge));
    });
  }

  // 화면을 그릴 때마다 불려서 지금 시각에 맞는 장면을 만든다.
  function updateCine(now) {
    const sinceStart = (now - cine.start) / 1000;
    drawBanner(sinceStart);
    $('burstLight').style.opacity = reducedMotion ? 0 : 1 - clamp01(sinceStart / 0.35);
    // 띠가 길게 나오면 그만큼 뒤 장면을 늦춘다.
    const t = sinceStart - (banner.end - CHARACTER_BANNER.end);
    const { end } = !cine.dice ? CINE : reducedMotion ? { end: DICE_CINE.coverTo + 0.6 } : DICE_CINE;
    if (t >= end || cine.game !== game) return endCine();
    if (cine.dice) return updateDiceCine(t);
    const rise = reducedMotion ? 0.4 : 0.07;
    $('whiteOut').style.opacity = t < CINE.arrive ? clamp01((t - CINE.flash) / rise) : 1 - clamp01((t - CINE.arrive) / 0.16);
    if (t < CINE.flash + rise) {
      showCineCamera();
      domain.showIntro(clamp01((t - CINE.coverFrom) / (CINE.coverTo - CINE.coverFrom)), camera, head);
    } else if (!cine.arrived) {
      domain.hideIntro();
      showDomain('space');
      domain.arrive(now / 1000 + CINE.arrive - t);
      cine.man.setPose(POSES.idle);
      cine.arrived = true;
    }
    if (cine.arrived) zoomTo(1.3 - 0.3 * (1 - Math.pow(1 - clamp01((t - CINE.arrive) / 0.6), 3)));
  }
  // 임용현의 영역: 쓰는 사람은 가만히 서 있고 공간만 움직인다. 하얗게 덮인 뒤 → 양옆에 기계가 늘어선 길을 달리고 → 아래로 떨어져서 → 기계들이 둘레에 떠오른다.
  const DICE_CINE = { coverFrom: 1.2, coverTo: 1.95, tilt: 2.9, dive: 3.55, land: 4, end: 5.1 };
  function updateDiceCine(t) {
    const { man } = cine, D = DICE_CINE, smooth = (a, b) => { const k = clamp01((t - a) / (b - a)); return k * k * k * (k * (k * 6 - 15) + 10); };
    if (t < D.coverFrom) showCineCamera();
    else { // 쓰는 캐릭터의 등 뒤에서 본다. 빨라질 때 조금 넓게 보고, 기계들이 떠오를 때 살짝 내려앉는다.
      const calm = reducedMotion ? 0 : 1, sink = calm * 0.1 * Math.sin(smooth(D.land, D.land + 0.95) * Math.PI);
      zoomTo(1 - calm * 0.12 * (smooth(D.coverTo, D.coverTo + 0.8) - smooth(D.land - 0.25, D.land + 0.7)));
      camera.position.set(man.homeX - man.facing * 3.1, 2.15 - sink, 1.15 * front);
      camera.lookAt(man.homeX + man.facing * 3, 1.45 - sink * 0.4, 0.1 * front);
      if (t > D.land) cine.seen = { from: camera.position.clone(), turn: camera.quaternion.clone() }; // 끝나면 여기서부터 싸우는 자리로 간다
      head.set(man.homeX, 1.75, 0);
    }
    if (t < D.coverTo) return domain.showIntro(clamp01((t - D.coverFrom) / (D.coverTo - D.coverFrom)), camera, head);
    if (!cine.arrived) {
      domain.hideIntro();
      showDomain('dice');
      cine.arrived = true;
    }
    if (reducedMotion) return;
    if (t < D.land + 0.25) for (const m of men) m.mark.visible = false; // 아직 바닥이 없다
    diceWorld.play(t, D, camera, lowMode || saver >= 2);
    if (!cine.landed && t >= D.land + 0.3) {
      cine.landed = true;
      man.pose('idle', 750); // 손을 천천히 내린다
    }
  }
  function zoomTo(zoom) {
    if (camera.zoom === zoom) return;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }
  // 쓰는 캐릭터를 앞에서 바라본다.
  function showCineCamera() {
    const { man } = cine;
    zoomTo(1);
    camera.position.set(man.homeX + man.facing * 3.5, 1.75, front < 0 ? -2.5 : 2.5);
    camera.lookAt(man.homeX, 1.5, 0);
    head.set(man.homeX, 1.75, 0);
  }
  function endCine() {
    const { arrived, resolve, game: from, dice: onDice, seen, man } = cine;
    cine = null;
    film.pause();
    domain.hideIntro();
    const kind = onDice ? 'dice' : 'space';
    if (!arrived || from !== game) showDomain(from === game && kind);
    if (world === 'dice') diceWorld.settle();
    room.visible = !world;
    zoomTo(1);
    if (seen && from === game && !reducedMotion) { // 싸우는 자리로 부드럽게 돌아간다
      glide = { ...seen, orbit: true, start: gameNow(), time: man === men[viewer] ? 1000 : 1500 };
      camera.position.copy(seen.from); // 이번 화면은 아직 떠나는 자리에서 그린다
      camera.quaternion.copy(seen.turn);
    }
    fx.hidden = true;
    resolve();
  }
  // unfold: 배너 없이, 하얗게 덮인 화면에서 바로 영역이 펼쳐진다
  function runCine(man, unfold = false) {
    const onDice = worldOf(man.who) === 'dice';
    film.hidden = onDice;
    $('cutinStill').hidden = !onDice;
    $('bannerIn').classList.toggle('dice', onDice);
    if (!onDice && !unfold) {
      loadFilm();
      film.style.opacity = 0;
      film.currentTime = 0;
      film.play().catch(() => {}); // 영상이 막혀도 띠와 글자는 나온다
    }
    $('whiteOut').style.opacity = unfold && !onDice ? 1 : 0;
    fx.hidden = false;
    if (!unfold) man.pose('sign', onDice ? 420 : 260);
    const from = unfold ? (onDice ? DICE_CINE.coverTo : CINE.arrive - (reducedMotion ? 0.04 : 0.2)) + banner.end - CHARACTER_BANNER.end : 0;
    return new Promise((resolve) => { cine = { man, start: gameNow() - from * 1000, game, arrived: false, dice: onDice, resolve }; });
  }

  // 영역이 끝나면 하얀 유리 조각처럼 깨진다.
  async function shatter() {
    const canvas = $('shards'), c = canvas.getContext('2d');
    const w = canvas.width = 960, h = canvas.height = Math.round(960 * camera.aspect ** -1);
    const nx = 11, ny = 6, points = [];
    for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) {
      const free = (i, n) => (i > 0 && i < n ? (Math.random() - 0.5) * 0.8 : 0);
      points.push([(x + free(x, nx)) * w / nx, (y + free(y, ny)) * h / ny]);
    }
    const pieces = [];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const a = y * (nx + 1) + x, b = a + 1, d = a + nx + 1, e = d + 1;
      for (const tri of [[a, b, e], [a, e, d]]) {
        const p = tri.map((i) => points[i]);
        pieces.push({ p, x: (p[0][0] + p[1][0] + p[2][0]) / 3, y: (p[0][1] + p[1][1] + p[2][1]) / 3, late: Math.random() * 0.4, spin: (Math.random() - 0.5) * 2 });
      }
    }
    canvas.hidden = false;
    await tween(1000, (t) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.shadowColor = '#fff';
      c.shadowBlur = 8;
      for (const s of pieces) {
        const k = clamp01((t - s.late) / 0.6);
        if (k >= 1) continue;
        const size = 1 - k, turn = s.spin * k, cos = Math.cos(turn) * size, sin = Math.sin(turn) * size;
        const x = s.x + (s.x - w / 2) * 0.25 * k, y = s.y + (s.y - h / 2) * 0.2 * k + 60 * k * k;
        c.beginPath();
        for (const [px, py] of s.p) c.lineTo(x + (px - s.x) * cos - (py - s.y) * sin, y + (px - s.x) * sin + (py - s.y) * cos);
        c.fill();
      }
    });
    canvas.hidden = true;
  }

  // 깨지면서 교실로 돌아온다
  function breakDomain() {
    if (reducedMotion) { showDomain(null); return wait(600); }
    const breaking = shatter();
    showDomain(null);
    return breaking;
  }

  // ── 주사위 영역 ──
  const dice = buildDice($('dice'));
  const ownerOf = (players) => players.findIndex((p) => p.dice);
  // 임용현이 영역을 펼치면 주사위 두 개가 위에서 떨어진다.
  async function openDice(e) {
    setShot(men[e.player].homeX, { weight: 0.45, in: 0.16, swing: 0.2, up: -0.4, tilt: 0.25 });
    say(`${josa(nameOf(e.player), '이', '가')} 주사위 영역을 펼쳤다!`);
    dice.drop(e.players[e.player].dice);
    await wait(dice.ROLL_MS);
    say('주사위 3개가 모두 같은 숫자가 되면 잭팟!');
    await wait(900);
  }
  async function playDice(e) {
    const values = e.players[e.player].dice, same = Math.max(...values.map((n) => values.filter((k) => k === n).length));
    showStatus(e.players);
    setShot();
    say(`${josa(nameOf(e.player), '이', '가')} 주사위를 굴린다!`);
    dice.show(values, e.rolled);
    await wait(dice.ROLL_MS);
    if (e.won) return;
    say(same === 2 ? '두 개가 같다! 하나만 더!' : '아직 다 다르다!');
    await wait(550);
  }
  async function playJackpot(e) {
    const man = men[e.player], from = game;
    say(`${e.number}이 세 개! 잭팟!`.replace(/^(\d)이/, (_, n) => josa(['', '일', '이', '삼', '사', '오', '육'][n], '이', '가').replace(/^./, n)));
    dice.win();
    setShot(man.homeX, { weight: 0.7, in: 0.3, swing: 0.3, up: -0.8, tilt: 0.45 });
    await wait(950);
    if (from !== game) return;
    dice.hide();
    shake = 0.42;
    man.pose('win', 260);
    popup(e.player, '잭팟!', '#ffd83d');
    if (e.healed) wait(450).then(() => { if (from === game) popup(e.player, `+${e.healed}`, '#7dffa0'); });
    showStatus(e.players);
    scatter(man);
    await breakDomain();
    if (from !== game) return;
    say(`${josa(nameOf(e.player), '은', '는')} ${CONFIG.feverTurns}턴 동안 주력과 행운이 가득 차고, 공격이 ${CONFIG.feverPower}배로 세진다!`);
    await wait(900);
    await man.pose('idle', 240);
  }
  // 잭팟: 탁구공이 사방으로 쏟아진다.
  function scatter(man) {
    if (reducedMotion) return;
    const balls = Array.from({ length: lowMode || saver >= 2 ? 14 : 30 }, (_, i) => {
      const ball = effect(new THREE.SphereGeometry(0.08, 10, 8), Object.values(BALL_COLORS)[i % 4], 1), a = i * 2.4, out = 0.8 + Math.random() * 2;
      return { ball, x: Math.cos(a) * out, z: Math.sin(a) * out, up: 3 + Math.random() * 3 };
    });
    tween(1500, (t) => {
      const s = t * 1.5;
      for (const { ball, x, z, up } of balls) {
        ball.position.set(man.homeX + x * s, Math.max(0.08, 1.6 + up * s - 4.9 * s * s), z * s);
        ball.material.opacity = Math.min(1, (1 - t) * 4);
      }
    }, true).then(() => balls.forEach(({ ball }) => { if (effects.has(ball)) removeEffect(ball); }));
  }

  // 맞대결의 결과: 화면이 하얘진 다음 이긴 쪽의 영역이 펼쳐진다.
  async function playClash(e) {
    const from = game;
    await clash.finish(e.winner, e.scores, e.tie);
    if (from !== game) return;
    say(`${nameOf(e.winner)}의 영역 전개!`);
    showStatus(e.players);
    setShot();
    men[1 - e.winner].pose('idle', 400);
    showDomain(null); // 같은 영역이라도 처음부터 다시 펼쳐진다
    const opening = runCine(men[e.winner], true);
    clash.stop();
    await opening;
    if (from !== game) return;
    document.body.classList.remove('clashing');
    men[e.winner].pose('idle', 300);
    if (e.winner === e.target) await wait(700); // 맞선 쪽이 이겼으면 영역 전개가 이어진다
  }
  async function playDomain(e) {
    const man = men[e.player], from = game;
    if (!e.clash) { // 맞대결에서 이겼으면 이미 펼쳐졌다
      say(`${nameOf(e.player)}의 영역 전개!`);
      await runCine(man);
    }
    if (from !== game) return;
    showStatus(e.players);
    if (!e.damage) return openDice(e);
    setShot(men[e.target].homeX, { weight: 0.55, in: 0.25, swing: 0.25, up: -0.5 });
    popup(e.target, `-${e.damage}`, '#ffffff', e.damage);
    shake = 0.5;
    hitKick(1.6);
    say(`${josa(nameOf(e.player), '이', '가')} 영역을 펼쳤다! 이제 공격이 1.5배로 세진다!`);
    await men[e.target].pose('hit', 100);
    await wait(320);
    if (e.players[e.target].hp > 0) await men[e.target].pose('idle', 260);
    const shield = Rules.shieldOf(e.players[e.player]);
    if (from !== game || !shield || e.players[e.target].hp <= 0) return wait(500);
    say(`헤드셋을 썼다! 영역이 끝날 때까지 받는 피해가 ${Math.round(shield * 100)}% 줄어든다!`);
    setShot(man.homeX, { weight: 0.65, in: 0.28, swing: 0.2, up: -0.5, tilt: 0.25 });
    await putOnHeadset(man);
    await wait(450);
  }

  async function play(e) {
    const man = men[e.player];
    const name = e.player === undefined ? '' : nameOf(e.player);
    if (e.type === 'attack') return playAttack(e);
    if (e.type === 'domain') return playDomain(e);
    if (e.type === 'clash') return playClash(e);
    if (e.type === 'dice') return playDice(e);
    if (e.type === 'jackpot') return playJackpot(e);
    if (e.type === 'titan') return playTitan(e);
    if (e.type === 'shrink') {
      say(`${name}의 거인 몸이 증기가 되어 사라졌다!`);
      showStatus(e.players);
      setShot(man.homeX, { weight: 0.4, in: 0.05, swing: 0.2, up: -0.4 });
      await shrinkBack(e.player);
      return wait(350);
    }
    if (e.type === 'slip') {
      say(`${josa(name, '은', '는')} 혼돈에 빠져 있다!`);
      setShot(man.homeX, { weight: 0.5, in: 0.1, swing: 0.3, up: -0.6, tilt: 0.3, roll: 0.05 });
      await hitSelf(man, e.players[e.player].hp > 0, () => {
        showStatus(e.players);
        popup(e.player, `-${e.damage}`, '#ffffff', e.damage);
        say(`${josa(name, '이', '가')} 헷갈려서 자기를 때렸다!`);
        shake = Math.max(shake, 0.2);
        hitKick(1);
      });
      return wait(450);
    }
    if (e.type === 'bleed') { // 차례가 올 때 출혈로 다친다
      const { resets } = man, high = man.isDummy ? 1.42 : faceOf(man) - 0.28;
      setShot(man.homeX, { weight: 0.5, in: 0.14, swing: 0.25, up: -0.55, tilt: 0.15 });
      say(`${josa(name, '은', '는')} 출혈로 체력이 ${e.damage} 줄었다!`);
      showStatus(e.players);
      popup(e.player, `-${e.damage}`, '#ff5264', e.damage);
      shake = Math.max(shake, 0.1);
      gnaw.splash(man.homeX + man.facing * 0.2, high, man.facing, 12);
      man.pose('hit', 100);
      await tween(gnaw.END, (t) => { if (man.resets === resets) gnaw.draw(t * gnaw.END); }, true);
      gnaw.stop();
      if (man.resets === resets && e.players[e.player].hp > 0) await man.pose('idle', 220);
      return;
    }
    if (e.type === 'domainEnd') {
      const lucky = FIGHTERS[e.players[e.player].fighter].luck;
      say(`${name}의 영역이 사라졌다!${lucky ? ` 행운은 절반인 ${e.players[e.player].luck}%만 남았다!` : ''}`);
      showStatus(e.players);
      await breakDomain();
      return lucky && wait(500); // 행운이 얼마나 남았는지 읽을 시간
    }
    if (e.type === 'charge') {
      setShot(man.homeX, { weight: 0.6, in: 0.3, swing: 0.45, up: -0.9, tilt: 0.3 });
      say(`${josa(name, '이', '가')} 주력을 모은다!`);
      await man.pose('raise', 300);
      showStatus(e.players);
      popup(e.player, '주력 +', '#fff');
      await wait(600);
      await man.pose('idle', 220);
    } else if (e.type === 'heal') {
      say(e.amount ? `${josa(name, '이', '가')} 체력을 회복했다!` : `${name}의 체력은 이미 가득하다!`);
      setShot(man.homeX, man.titan ? { weight: 0.4, in: -0.05, swing: 0.3, up: -0.8, tilt: 0.75 } : { weight: 0.65, in: 0.25, swing: 0.15, up: -0.5, tilt: 0.2 });
      if (man.snack) await eatSnack(man);
      else if (man.chips || man.curry) await eatChips(man);
      else await man.pose('kneel', 340);
      const glow = healGlow(man);
      showStatus(e.players);
      if (e.amount) popup(e.player, `+${e.amount}`, '#7dffa0');
      await glow;
      (man.snack ?? man.chips ?? man.curry)?.show(false);
      await man.pose('idle', 220);
    } else if (e.type === 'snap') {
      const foe = men[e.target], { resets } = man, skill = FIGHTERS[foe.who].skills[e.id], { turns } = e.players[e.target].sealed;
      say(`${name}의 도촬!`);
      setShot(man.homeX, { weight: 0.62, in: 0.3, swing: 0.3, up: -0.6, tilt: 0.2 });
      await takePhoto(man, () => {
        const box = $('popups');
        setShot(foe.homeX, { weight: 0.5, in: 0.2, swing: 0.35, up: -0.5, tilt: 0.15 });
        camcorder.blink(box);
        if (!foe.isDummy) foe.pose('startle', 130).then(() => wait(650)).then(() => foe.resets === resetsOf && foe.pose('idle', 260));
        const resetsOf = foe.resets, el = camcorder.photo(box, Guide.icon(foe.who, e.id), skill.name, turns);
        const { clientWidth: w, clientHeight: h } = $('stage'), side = Math.sign(new THREE.Vector3(foe.homeX, 1.5, 0).project(camera).x) || 1;
        el.style.left = w * (0.5 + side * 0.17) + 'px';
        const size = Math.min(1, (h - 12) / 155); // 낮은 화면에서도 사진이 다 보이게
        el.style.scale = size;
        el.style.top = Math.max(78 * size + 6, h * 0.36) + 'px';
        showStatus(e.players);
      });
      if (man.resets !== resets) return;
      say(`${nameOf(e.target)}의 ${josa(skill.name, '이', '가')} ${turns}턴 동안 잠겼다!`);
      await wait(700);
    } else if (e.type === 'turn') {
      setShot();
      showStatus(e.players);
      if (e.healed) popup(e.player, `+${e.healed}`, '#7dffa0');
      await Promise.all(men.map((m) => m.pose('idle', 150)));
    } else if (e.type === 'end') {
      for (const i of [0, 1]) if (e.players[i].hp <= 0) await shrinkBack(i); // 쓰러지는 거인은 원래 모습으로 돌아온다
      const falling = men.filter((_, i) => e.players[i].hp <= 0);
      falling.forEach(dropHeadset);
      await Promise.all(falling.map(async (m) => {
        m.breathing = false;
        m.pose('limp', 400);
        // 뒤로 넘어진다. 화면 밖으로 나가지 않게 살짝 앞으로 옮긴다.
        await tween(600, (t) => {
          m.root.rotation.x = -t * Math.PI / 2;
          m.root.position.set(m.homeX + m.facing * t * 1.6, 0.2 * t, 0);
        });
      }));
      // 영역을 펼친 쪽이 지면 영역이 깨지고 교실로 돌아온 다음에 끝난다.
      const loser = 1 - e.winner;
      if (e.players[loser].domain > 0) {
        const from = game;
        await wait(250);
        if (from !== game) return;
        say(`${nameOf(loser)}의 영역이 깨졌다!`);
        showStatus(e.players.map((p) => ({ ...p, domain: 0, dice: null })));
        shake = 0.42;
        await breakDomain();
        await wait(250);
        if (from !== game) return;
      }
      setShot(men[e.winner].homeX, men[e.winner].titan ? { weight: 0.35, in: -0.05, swing: 0.55, up: -0.7, tilt: 0.35 } : { weight: 0.75, in: 0.32, swing: 0.55, up: -0.7, tilt: 0.15 });
      await men[e.winner].pose('win', 300);
    }
  }

  // ── 진행 ───────────────────────────────────────────────
  // mode: 'ai' AI, 'practice' 연습 더미, 'local' 한 기기에서 둘이, 'online' 친구와 온라인
  // 온라인에서는 방 만든 사람의 기기가 규칙을 계산해서 결과를 보내 준다.
  let state = null, mode = 'ai';
  const me = 0; // 이 기기에서 하는 사람의 자리. 온라인 참가자는 받은 결과의 두 자리를 바꿔서 본다
  let game = 0;            // 판이 바뀌거나 연결이 끊기면 증가한다.
  let playing = false, menuText = '';
  let inbox = [];           // 애니메이션 중에 도착한 온라인 메시지
  let news = null;          // 온라인 맞대결에서 친구가 보내 온 점수 { turn, points, at, done }
  let net = null, isHost = false, ready = [false, false]; // ready: [방장, 참가자]
  let pair = [0, 1];        // 이번 대전의 [나, 상대] 캐릭터
  const others = () => FIGHTERS.map((_, i) => i).filter((i) => i !== picked);
  // 이 PC 안에서만 열리는 주소면 초대 링크를 보내도 친구가 열 수 없다.
  const canShareLink = /^https?:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function showButtons(list) {
    $('buttons').replaceChildren(...list.map(({ title, detail, disabled, className, onClick }) => {
      const button = make('button', className);
      button.type = 'button';
      button.disabled = !!disabled;
      button.append(make('b', '', title), make('span', '', detail));
      button.addEventListener('click', onClick);
      return button;
    }));
  }

  function markMe(player) {
    marked = player;
    dressStatus();
  }

  // ── 홈 화면 ────────────────────────────────────────────
  let hintClosed = false;
  function closeNotice() {
    if ($('homeNotice').textContent === SLOW_HINT) hintClosed = true;
    $('homeNotice').textContent = '';
  }

  function openHome(notice) {
    homeOpen = true;
    hideGuide();
    viewer = 0;
    stopFlash();
    setWaiting(false);
    setShot();
    homeSince = gameNow();
    document.body.classList.add('at-home');
    placeDummy(-1);
    showWithRival(picked);
    showDomain(false);
    if (!cine) fx.hidden = true;
    pongs.forEach((pong) => pong.stop());
    gnaw.stop();
    jar.stop();
    stopRoller();
    resonance.stop();
    steam.stop();
    dice.hide();
    resize();
    $('home').hidden = false;
    $('versus').hidden = $('room').hidden = true;
    $('stage').inert = $('panel').inert = true;
    $('homeNotice').textContent = notice || (softwareOnly && !hintClosed ? SLOW_HINT : '');
    showCurrent(null);
    showButtons([]);
  }
  function closeHome() {
    hideGuide();
    homeOpen = false;
    view = null;
    document.body.classList.remove('at-home');
    resize();
    $('home').hidden = true;
    $('sheet').hidden = $('modes').hidden = $('versus').hidden = true;
    $('stage').inert = $('panel').inert = false;
  }

  function showResult(text) {
    say(text);
    showButtons([
      { title: '다시 하기', detail: '같은 방식으로 한 판 더', onClick: () => startOffline(mode, seats) },
      { title: '홈으로', detail: '처음 화면으로', onClick: () => goHome() },
    ]);
  }

  // 켜면 해상도를 낮추고 그림자, 발밑의 빛, 선풍기를 끈다. 선택은 이 기기에 저장된다.
  function applyQuality() {
    const low = lowMode || saver >= 3;
    sun.castShadow = !low && saver < 2;
    classroom.setLow(low);
    classroom.setMirror(!low && saver < 1);
    resize();
  }
  function setLowMode(on) {
    lowMode = on;
    applyQuality();
    document.body.classList.toggle('low', on);
    $('lowMode').setAttribute('aria-pressed', on);
    $('lowState').textContent = on ? '켜짐' : '꺼짐';
    try { localStorage.setItem('lowMode', on ? '1' : '0'); } catch { /* 저장이 막힌 브라우저 */ }
  }

  const SHEETS = {
    help: ['게임 방법', [
      '한 턴에 한 명만 행동하고, 행동하면 상대 차례가 돼요.',
      '기술을 쓰려면 주력이 필요해요. 내 차례가 올 때마다 10씩 회복해요. 유현민은 5씩 회복해요.',
      '주력 모으기: 주력 +40. 양형우와 유경빈은 +30, 유현민은 +20이에요.',
      '회복: 체력을 25 채우고 차례를 넘겨요. 누구나 한 판에 3번 쓸 수 있어요.',
      '체력은 200이에요. 두꺼운 피부가 있는 양형우와 임용현은 300이에요.',
      '영역 전개(양형우): 주력 100으로 써요. 내 3턴 동안 공격이 1.5배로 세지고, 헤드셋을 써서 받는 피해가 50% 줄어요.',
      '대폭발(양형우): 맞을 때마다 모인 피해의 25%를 돌려줘요. 한 번에 최대 50이고, 쓰고 나면 0부터 다시 모아요. 준 피해의 25%만큼 나도 다치지만, 이것 때문에 쓰러지지는 않아요. 지금 돌려줄 피해는 체력바 아래에 나와요.',
      '행운(임용현): 탁구공을 던질 때마다 차요. 하얀 공은 피해 6에 행운 5%, 노란 공은 9에 10%, 빨간 공은 14에 20%, 초록 공은 22에 40%예요. 좋은 공일수록 드물게 나와요. 트리플악셀은 행운이 5% 차요.',
      '주사위 영역(임용현): 행운이 50%부터 쓸 수 있어요. 영역 안에서도 행운이 그대로 차고, 잭팟 없이 영역이 사라지면 행운이 절반만 남아요. 100%에 가까울 때 쓸수록 같은 숫자가 잘 나와요. 5턴 동안 1번이나 2번 스킬을 쓸 때마다 고른 주사위를 굴려요. 3개가 모두 같으면 잭팟! 잭팟 보상(4턴): 행운 100%, 주력 늘 가득, 공격력 1.5배, 탁구공을 2개씩 던지고 흑섬 확률 50%, 터지자마자 체력 40 회복, 그 뒤 내 차례마다 10 회복.',
      '영역 맞대결: 상대의 영역이 펼쳐져 있을 때 나도 영역 전개를 쓰면 시작돼요. 두 영역이 함께 펼쳐져 있을 수는 없어요. 5초 동안 표시가 파란 칸을 지나갈 때 누르세요. 가운데 하늘색에 맞으면 3점, 파란색이면 1점이에요. 칸은 쉬지 않고 왔다갔다하고, 지나갈 때마다 아무 데로나 옮겨 가요. 칸은 시간이 갈수록 작아지고, 칸마다 한 번만 누를 수 있어요. 점수가 높은 사람의 영역만 펼쳐져요. 동점이면 남은 체력(%)과 주력을 더한 값이 큰 사람이 이겨요.',
      '맞대결 누르기: 화면을 누르거나 스페이스바. 한 기기에서 둘이 할 때는 화면의 왼쪽과 오른쪽 반이나 A와 L 키를 써요.',
      '시력(유현민): 상대에게 준 피해 4마다 하얀 게이지가 1%씩 차요. 재채기를 쓰면 50%가 줄어요. 시력이 좋을수록 흑섬이 잘 터져서, 가득 차면 모든 스킬의 흑섬 확률이 10% 더 높아요.',
      '몰입(유현민): 흑섬을 터뜨릴 때마다 주력을 5 얻어요. 연타는 한 대마다 따로 얻어요.',
      '혼돈: 유경빈의 지랄하기에 맞으면 2턴 동안 걸려요. 공격할 때 20% 확률로 자기를 때려서 체력이 10 줄고 차례가 넘어가요.',
      '출혈: 유경빈의 깨물기에 맞으면 3턴 동안 걸려요. 내 차례가 올 때마다 체력이 7씩 줄어요.',
      '초대형 거인(우지율): 주력 70으로 변신해요. 내 3턴 동안 스킬이 꿀밤과 밟기로 바뀌고, 끝나면 원래 모습으로 돌아와요.',
      '도촬(임용현): 상대의 스킬 하나를 무작위로 골라 상대 차례 2번 동안 잠가요. 쓰고 나면 내 차례가 3번 지나야 다시 쓸 수 있어요.',
      '상대 체력을 0으로 만들면 이겨요.',
    ]],
    log: ['업데이트 로그', [
      '천재영의 인간 롤러에 드는 주력이 90에서 80으로 줄었어요. 대신 쓰면 나도 15 다쳐요.',
      '천재영의 궁극기 인간 롤러가 생겼어요. 우지율이 뒤에서 발목을 잡아 주면 아령으로 굴러가서 박아요. (주력 90, 피해 70)',
      '우지율의 별명이 작은 거인으로 바뀌었어요.',
      '임용현이 잭팟을 터뜨리면 바로 회복하는 체력이 30에서 40으로 늘었어요.',
      '유현민의 재채기는 이제 주력 대신 시력 50%를 써요. 상대를 때려서 시력을 모은 다음에 쓰세요.',
      '유현민의 재채기에서 흑섬이 더 자주 터져요. 확률이 15%에서 25%로 늘었어요.',
      '유경빈의 응수가 더 묵직해졌어요. 드는 주력은 50에서 70으로, 피해는 40에서 65로 늘었어요.',
      '우지율의 꿀밤에 이제 주력 10이 들고, 주력 모으기는 40에서 30으로 줄었어요.',
      '우지율의 새 패시브 이형의 신체! 평소에는 최대 체력이 175지만, 거인이 되면 250으로 늘고 바로 20을 회복해요. 거인일 때 커리를 먹으면 35를 회복해요.',
      '천재영의 주력 모으기가 40에서 30으로 줄었어요.',
      '우지율이 이제 충무 커리를 먹고 체력을 회복해요. 거인일 때는 거인만 한 그릇으로 먹어요.',
      '우지율의 프로필 사진이 생겼어요. 비밀번호를 넣고 들어오면 보여요.',
      '새 캐릭터 우지율이 생겼어요! 손가락 네 개로 딱밤을 날리고, 검은 카우벨을 울려서 때리고, 손을 깨물어 초대형 거인으로 변신해요.',
      '이제 천재영으로 대전할 수 있어요! 기본 공격 옆구리 차기와, 캔에 브라우니, 파채, 프로틴파우더, 육포, 사이다를 섞어 던지는 좆채가 생겼어요.',
      '임용현의 도촬을 쓰고 나서 내 차례가 4번이 아니라 3번만 지나면 다시 쓸 수 있어요.',
      '유경빈에게 깨물기 스킬이 생겼어요. 주력 40으로 피해 18을 주고, 상대는 3턴 동안 출혈로 차례마다 7씩 더 다쳐요.',
      '캐릭터를 고를 때 프로필 사진이 기울어지고 작아지던 문제를 고쳤어요.',
      '캐릭터 설명에 버프·너프 칸이 생겼어요. 캐릭터마다 지금까지 세지고 약해진 기록을 볼 수 있어요.',
      '유현민의 어깨빵 피해가 26으로 올랐어요.',
      '유현민의 뎀프시롤이 한 대에 피해 6, 어깨빵이 피해 23으로 줄었어요. 시력은 준 피해 4마다 1%씩 차요.',
      '양형우의 대폭발이 받은 피해의 25%를 최대 50까지 돌려주고, 영역에서 헤드셋이 줄여 주는 피해가 50%가 되었어요.',
      '양형우의 노이즈 캔슬링이 없어지고, 영역 전개를 하는 동안 헤드셋을 써서 받는 피해가 60% 줄어요. 유현민의 뎀프시롤 흑섬 확률은 15%가 되었어요.',
      '임용현에게 도촬 스킬이 생겼어요. 주력 10으로 패드를 꺼내 사진을 찍어서 상대의 스킬 하나를 2턴 동안 잠가요.',
      '유경빈의 지랄하기 피해가 25로 줄었어요.',
      '유경빈이 응수를 쓰면 바로 뒤로 빠지면서 우산을 명치에 당겨 쥐었다가 찔러요.',
      '유경빈에게 응수 스킬이 생겼어요. 주력 50으로 우산을 내질러서 피해 40을 줘요.',
      '유현민에게 재채기 스킬이 생겼어요. 주력 80으로 피해 70을 줘요. 시력은 준 피해 3마다 1%씩 차요.',
      '유현민에게 시력 패시브가 생겼어요. 피해를 줄수록 하얀 게이지가 차고, 가득 차면 흑섬 확률이 10% 더 높아져요.',
      '잭팟 탁구공에서 흑섬이 두 번 터질 때 번개가 하나씩 또렷하게 보여요.',
      '잭팟이 터지면 임용현이 탁구공을 두 개씩 던져요. 공마다 색깔과 흑섬이 따로 정해져요.',
      '임용현의 주사위 영역이 5턴으로 줄고 잭팟이 조금 덜 터져요. 잭팟이 터지면 바로 체력을 30 회복하고, 그 뒤 내 차례마다 10씩 회복해요.',
      '양형우가 대폭발을 쓰면 준 피해의 25%만큼 자신도 다쳐요. 주력 모으기는 30으로 줄었어요.',
      '상대의 영역이 펼쳐져 있을 때 영역 전개를 쓰면 언제든 영역 맞대결을 해요. 두 영역이 함께 펼쳐지는 일은 이제 없어요.',
      '영역 맞대결의 파란 칸이 5초 동안 점점 작아져요. 동점이면 남은 체력과 주력이 많은 사람이 이겨요.',
      '양형우의 대폭발이 받은 피해를 모았다가 절반을 돌려주는 기술로 바뀌었어요. 한 번에 최대 60까지 줘요.',
      '영역 맞대결의 파란 칸이 쉬지 않고 왔다갔다해요. 타이밍을 맞추기 더 어려워요.',
      '임용현의 트리플악셀이 발레처럼 바뀌었어요. 리본과 꽃잎이 흩날려요.',
      '영역 맞대결의 파란 칸이 계속 아무 데로나 옮겨 다녀요. 끝나면 화면이 하얘지고 이긴 사람의 영역이 펼쳐져요.',
      '임용현이 잭팟을 터뜨리면 몸에서 초록색 아우라가 나와요.',
      '청뢰가 사라졌어요. 60턴이 지나면 게임이 끝나던 규칙도 없앴어요.',
      '임용현의 스매시가 트리플악셀로 바뀌었어요. 뛰어올라 세 바퀴 반을 돌면서 차요. 잭팟 없이 영역이 사라지면 행운이 0이 아니라 절반 남아요.',
      '영역 맞대결이 생겼어요. 상대가 영역을 펼친 바로 다음 차례에 나도 영역 전개를 쓰면, 5초 동안 바의 가운데에 맞춰 눌러서 겨뤄요. 이긴 사람의 영역만 남아요.',
      '유현민에게 몰입 패시브가 생겼어요. 흑섬을 터뜨릴 때마다 주력을 5 얻어요. 흑섬 확률도 5%씩 올라서 원 투와 어깨빵은 15%, 뎀프시롤은 20%예요.',
      '임용현에게도 두꺼운 피부 패시브가 생겼어요. 두꺼운 피부가 있는 양형우와 임용현의 최대 체력은 300이에요.',
      '탁구공은 색깔에 따라 더 아파요. 하양 6, 노랑 9, 빨강 14, 초록 22예요. 잭팟 동안에는 행운이 100%가 되고, 탁구공의 흑섬 확률이 50%가 돼요.',
      '임용현의 영역 전개가 원래 느낌으로 돌아왔고, 기계와 속도선, 카메라가 더 부드럽고 또렷해졌어요. 임용현은 가만히 서 있어요.',
      '임용현에게 행운이 생겼어요. 탁구공 색깔에 따라 행운이 차고, 50%부터 영역 전개를 쓸 수 있어요.',
      '임용현의 체력은 300, 탁구공 피해는 6, 스매시 피해는 20이 되었어요. 회복할 때는 감자칩을 먹어요.',
      '비밀번호를 열면 임용현의 프로필과 영역 전개 배너에 사진이 나와요.',
      '임용현에게 탁구공, 스매시, 주사위 영역이 생겨서 이제 임용현으로 대전할 수 있어요.',
      '캐릭터 설명을 누르면 늘 양형우부터 나와요.',
      '노이즈 캔슬링은 연타를 한 대씩 세요. 뎀프시롤 6대 가운데 앞의 2대만 막아요.',
      '양형우의 포식은 이제 내가 잃은 체력의 5%를 회복해요.',
      '1대1 전투는 친구가 방에 들어온 다음에 같이 캐릭터를 골라요. 둘 다 준비 완료를 누르면 시작해요.',
      '노이즈 캔슬링이 턴과 상관없이 상대의 공격 2번을 막아요.',
      '양형우의 매콤 펀치와 영역 전개의 피해가 10으로 줄었어요.',
      '치명타가 모두 흑섬으로 바뀌었어요. 유경빈의 지건과 청뢰의 공격에서도 흑섬이 터져요.',
      '양형우의 포식은 피해가 20이고, 내가 잃은 체력이 많을수록 많이 회복해요.',
      '캐릭터 설명에 패시브 자리가 생겼어요. 양형우는 두꺼운 피부로 최대 체력이 250이에요.',
      '캐릭터는 이제 모드에 들어간 다음에 골라요. 1대1 전투와 연습 모드에도 선택 화면이 생겼어요.',
      '홈 화면의 캐릭터 선택이 캐릭터 설명으로 바뀌었어요. 스킬마다 설명과 영상을 볼 수 있어요.',
      '유경빈의 주력 모으기가 30으로 줄었어요.',
      '혼돈일 때 자기를 때릴 확률이 20%로 올랐어요.',
      '유경빈의 지랄하기에 맞으면 2턴 동안 혼돈에 걸려요. 혼돈일 때 공격하면 가끔 자기를 때려요.',
      '영역 전개가 남아 있을 때 그 영역을 쓴 캐릭터가 지면, 영역이 깨지고 게임이 끝나요.',
      '어깨빵을 쓸 때 걸어가는 속도가 빨라졌어요.',
      '어깨빵을 걸어가서 어깨를 틀어 치는 동작으로 바꿨어요.',
      '원 투와 어깨빵에서도 흑섬이 터져요.',
      '유현민에게 기본 공격 원 투와 세 번째 스킬 어깨빵이 생겼어요.',
      '유현민이 턴마다 회복하는 주력은 5로, 주력 모으기는 20으로 줄었어요.',
      '캐릭터 선택 화면을 새로 꾸몄어요.',
      '제목과 버튼의 글씨체가 달라지던 문제를 고쳤어요.',
      'P1, P2 캐릭터 선택 화면을 새로 꾸미고, 사진이 잘리지 않게 했어요.',
      '전투 화면의 프로필 테두리를 검은색으로 바꿨어요.',
      '뎀프시롤에서 흑섬이 터질 때 화면을 가리는 시간을 절반쯤으로 줄였어요.',
      '캐릭터마다 달랐던 색깔을 없앴어요.',
      'AI와 대전, 한 기기에서 하기를 누르면 P1과 P2(AI)의 캐릭터를 골라서 시작해요. 랜덤도 있어요.',
      '뎀프시롤을 쓰는 주력이 40으로 줄고, 흑섬이 터질 확률이 15%로 올랐어요.',
      '뎀프시롤이 갈수록 빨라지고, 주먹 한 대마다 피해가 들어가요. 한 대마다 10% 확률로 흑섬이 터져요.',
      '친구와 같은 캐릭터를 골라도 그대로 대전할 수 있어요.',
      '유현민에게 뎀프시롤 스킬이 생겨서 이제 유현민으로 대전할 수 있어요. 좌우로 흔들며 파고들어 훅을 여섯 번 꽂아요.',
      '유경빈, 천재영, 유현민, 임용현의 키와 체형, 옷이 바뀌었어요. 유현민과 임용현은 머리도 새로 했어요.',
      '어떤 캐릭터를 골라도 처음 양형우가 있던 자리에 서요. 홈 화면과 대전이 모두 같아요.',
      '유경빈에게 지건과 지랄하기 스킬이 생겨서 이제 유경빈으로 대전할 수 있어요. 친구와 할 때도 서로 고른 캐릭터로 싸워요.',
      '천재영과 유현민의 프로필 사진을 옷이 더 보이는 사진으로 바꿨어요.',
      '캐릭터 선택에서 유현민, 천재영, 유경빈의 프로필 사진이 나와요.',
      '새 캐릭터 임용현, 천재영, 유경빈, 유현민이 생겼어요. 스킬은 아직 준비 중이라 캐릭터 선택과 홈 화면에서만 볼 수 있어요.',
      '매콤 펀치에 치명타가 터지면 하얀 이펙트 없이 검은 번개만 나와요.',
      '하얀 타격 이펙트가 작아지고 안에서부터 사라져요. 이제 매콤 펀치와 대폭발에서만 나와요. 노이즈 캔슬링 동작이 더 빨라졌어요.',
      '노이즈 캔슬링이 2턴 동안 이어지고 배리어가 동그래졌어요. 양형우의 공격이 맞으면 하얀 빛이 터져요.',
      '양형우의 불씨 낙인이 노이즈 캔슬링으로 바뀌었어요. 헤드셋을 끼면 배리어가 다음 공격의 피해를 70% 막아요. 포식도 더 빨라졌어요.',
      '포식이 부드럽게 이어져요. 영역 안에서 번개창 같은 기술이 블랙홀에 가려지던 버그를 고쳤어요.',
      '영역 전개가 펼쳐진 동안에는 매콤 펀치에서 치명타가 꼭 터져요.',
      '매콤 펀치에 치명타가 터지면 검은 번개가 치고 화면이 흔들려요. 양형우의 치명타는 이제 매콤 펀치에서만 터져요.',
      '양형우의 매콤 펀치가 부드럽게 이어지는 스트레이트로 바뀌었어요.',
      '전투 카메라가 더 역동적으로 움직여요. 친구를 기다릴 때는 빈 교실이 보이고, 포식의 이빨이 하얘졌어요.',
      '양형우의 팔이 더 두꺼워졌어요.',
      '청뢰가 세졌어요. 번개창 26, 감전 18, 낙뢰 52.',
      '기술을 쓸 때 몸에서 나오던 빛과 알갱이가 없어졌어요.',
      '모든 기술이 꼭 맞아요. 포식은 피해가 25가 되고, 준 피해의 20%만큼 체력을 회복해요.',
      '포식이 더 빨라지고, 이빨이 작아져서 양형우를 가리지 않아요.',
      '양형우의 주력 주먹이 매콤 펀치로, 불꽃탄이 상대를 깨무는 포식으로 바뀌었어요.',
      '주력이 최대 100이 되고, 주력바가 파란색이 되었어요. 쓰는 주력도 10배라 세기는 그대로예요.',
      '체력과 주력 숫자가 바 끝에 붙었어요.',
      '체력바 옆에 캐릭터 프로필이 생기고, 주력은 이어진 바로 보여요.',
      '캐릭터 선택을 누르면 큰 상자에 캐릭터 프로필이 나와요.',
      '발밑의 색깔 원과 빛이 없어지고, 내 캐릭터 발밑에만 흰 원이 보여요.',
      '회복할 때 양형우는 쫀드기를 먹고, 청뢰는 한쪽 무릎을 꿇어요. 체력은 모두 200이 되었어요.',
      '방어가 없어지고 초록색 회복이 생겼어요. 한 판에 3번, 체력을 25 채워요.',
      '양형우의 키, 피부색, 몸집이 바뀌었어요. 능력은 그대로예요.',
      '새 버전이 나오면 홈 화면에서 10초 안에 저절로 바뀌어요.',
      '게임에 들어올 때 비밀번호를 입력해요. 한 번 맞히면 그 기기에서는 다시 묻지 않아요.',
      '영역 전개를 쓰면 교실이 하얗게 덮이고 바로 푸른 영역이 펼쳐져요.',
      '양형우에게 새 능력 영역 전개가 생겼어요. 쓰면 배경이 우주로 바뀌어요.',
      'PLAY를 누르면 카드가 차례대로 빠르게 나와요.',
      '홍염의 이름이 양형우로 바뀌었어요.',
      '양형우에게 검은 머리카락이 생겼어요.',
      '캐릭터 선택이나 게임 방법을 다시 누르면 창이 닫혀요.',
      '1대1 전투는 빨간색, AI와 대전은 파란색으로 바꿨어요.',
      '모드 화면에서 1대1 전투와 AI와 대전의 자리를 바꿨어요.',
      'PLAY 안에 방 만들기, 한 기기에서 하기, 연습 모드, AI와 대전을 모았어요.',
      'PLAY를 누르면 모드를 골라요. 연습 모드에서 더미에게 기술을 써볼 수 있어요.',
      '홈 화면에서 캐릭터를 고를 수 있어요.',
      '전투 화면을 왼쪽으로 돌려서 등 뒤에 더 가깝게 보여요.',
      '전투 화면이 내 캐릭터 뒤에서 보는 3인칭으로 바뀌었어요.',
      '홈 화면의 알림을 누르면 사라져요.',
      '켜둔 게임도 새로고침 없이 새 버전으로 바뀌어요.',
      '느린 컴퓨터에서는 화질을 자동으로 낮춰서 덜 끊겨요.',
      '방장이 나간 방 번호로는 들어갈 수 없어요. 없는 방은 바로 알려줘요.',
      '홈으로 나가면 방 번호가 사라져요.',
      '교실 폭을 줄이고 거울을 사물함 옆으로 옮겼어요.',
      '칠판 왼쪽에 TV와 충전함을, 뒷문 옆에 거울을 놓았어요.',
      '저사양 그래픽에서는 쌓아둔 책상과 게시물이 사라져요.',
      '교실을 앞뒤로 늘리고 뒷벽을 사물함 46칸으로 채웠어요.',
      '뒷문을 복도 쪽 맨 뒤로 옮기고, 사물함을 늘리고, 천장에 선풍기 4개를 달았어요.',
      '교실에 사물함, 앞문, 뒷문이 생기고 칠판 쪽 배치가 바뀌었어요.',
      '저사양 그래픽을 켜면 발밑의 빛과 선풍기가 멈춰요.',
    ]],
  };
  let sheetOpener = null;
  let sheetName = '';
  function openSheet(name) {
    if (!$('sheet').hidden && sheetName === name) return closeSheet(); // 같은 버튼을 다시 누르면 닫는다
    sheetName = name;
    const [title, items] = SHEETS[name];
    sheetOpener = document.activeElement;
    $('sheetTitle').textContent = title;
    $('sheetList').replaceChildren(...items.map((item) => make('li', '', item)));
    $('sheet').hidden = false;
    // 업데이트 로그가 스크롤해야 할 만큼 길면 가장 오래된 것부터 뺀다.
    const sheet = $('sheet'), list = $('sheetList');
    while (name === 'log' && sheet.scrollHeight > sheet.clientHeight && list.children.length > 1) list.lastChild.remove();
    $('closeSheet').focus();
  }
  function closeSheet() {
    $('sheet').hidden = true;
    if (sheetOpener) sheetOpener.focus();
  }

  // ── 캐릭터 설명 ────────────────────────────────────────
  // 내 캐릭터를 정하고 이 기기에 기억한다.
  function pickFighter(index) {
    picked = index;
    try { localStorage.setItem('fighter', ROSTER[index].name); } catch { /* 저장이 막힌 브라우저 */ }
  }
  // 재생하던 동작을 그 자리에서 그만두고 화면에 남은 것을 모두 치운다. 기다리던 약속은 풀리지 않으므로 이어질 동작도 함께 사라진다.
  function cutScene() {
    tweens.clear();
    if (flash) {
      flash.release = () => {};
      stopFlash();
    }
    if (cine) {
      cine.resolve = () => {};
      endCine();
    }
    showDomain(false);
    fx.hidden = true;
    [0, 1].forEach((slot) => changeBody(slot, false));
    room.visible = true;
    effects.forEach(removeEffect);
    impact.stop();
    payback.stop();
    ballet.stop();
    sneeze.stop();
    umbrella.stop();
    camcorder.stop();
    teeth.root.visible = false;
    streaks.forEach((streak) => streak.stop());
    for (const man of men) {
      man.echoes?.forEach((echo) => { echo.root.visible = false; });
      man.reset();
    }
    $('shards').hidden = true;
    pongs.forEach((pong) => pong.stop());
    gnaw.stop();
    jar.stop();
    stopRoller();
    resonance.stop();
    steam.stop();
    dice.hide();
    glide = null;
    $('popups').replaceChildren();
    shake = kick = 0;
    setShot();
    Object.assign(cam, CALM);
    view = null;
  }
  // 스킬 영상에 나올 사건들. 규칙으로 짧은 대전을 벌여서 만들므로 실제 대전과 똑같이 보인다.
  function clipOf(who, id, take) {
    const foe = men[1].who, [first, second = first] = Object.keys(FIGHTERS[foe].skills), action = Rules.getActions(who)[id] ?? {}; // 패시브면 비어 있다
    let battle = Rules.createBattle(0, [who, foe]);
    const events = [];
    // 바라는 결과(good)가 나올 때까지 운을 바꿔 가며 해 본다.
    const act = (player, name, good = (e) => !e.crit) => {
      battle.current = player;
      battle.players[player].energy = id === 'focus' ? 40 : CONFIG.maxEnergy; // 몰입은 주력이 차는 것이 보이게
      let result;
      for (let i = 0; i < 500; i++) {
        battle.rng = take * 7919 + i;
        result = Rules.takeTurn(battle, name);
        if (good(result.events[0], result.events)) break;
      }
      battle = result.state;
      events.push(...result.events);
    };
    battle.players[0].hp = Rules.maxHpOf(who) - 100; // 회복하는 것이 보이게
    if (action.returns) { // 맞고 나서 돌려주는 모습
      battle.players[0].stored = 50;
      act(1, second);
      battle.players[0].confused = 0;
    }
    if (action.titan) battle.players[0].giant = 2;
    if (action.sightCost) battle.players[0].sight = 80;
    if (action?.needLuck) battle.players[0].luck = CONFIG.maxLuck;
    if (id === 'luck') { // 네 가지 색의 공을 차례대로 던지는 모습
      for (const ball of Rules.BALLS) act(0, Object.keys(FIGHTERS[who].skills)[0], (e) => e.ball === ball.id && !e.crit);
      return events;
    }
    if (id === 'focus') { // 흑섬이 터져서 주력이 차는 모습
      const [quick, combo] = Object.keys(FIGHTERS[who].skills);
      act(0, quick, (e) => e.crit);
      act(0, combo, (e) => e.hits.filter((hit) => hit.crit).length === 3);
      return events;
    }
    if (id === 'sight') { // 시력이 차고, 가득 찬 뒤에 흑섬이 터지는 모습
      const [quick, combo] = Object.keys(FIGHTERS[who].skills);
      act(0, quick, (e) => e.hits.every((hit) => !hit.crit));
      battle.players[0].sight = CONFIG.maxSight - 20;
      act(0, combo, (e) => e.hits.every((hit) => !hit.crit));
      act(0, quick, (e) => e.hits.every((hit) => hit.crit));
      return events;
    }
    if (id === 'body') { // 변신하면서 회복하고, 거인일 때 커리를 먹고, 원래대로 돌아오는 모습
      battle.players[0].hp = 60;
      act(0, 'titan');
      act(0, 'heal');
      battle.players[0].giant = 1;
      act(0, 'knuckle');
      return events;
    }
    if (id === 'skin') { act(1, first); act(1, second); return events; } // 맞고 버티는 모습
    const flashy = take % 2 === 1 && Guide.canCrit(action); // 한 번은 보통, 한 번은 흑섬
    act(0, id, (e) => !!(e.crit || e.hits?.some((hit) => hit.crit)) === flashy && (!action.dice || e.players[0].dice[0] === e.players[0].dice[1]));
    if (id === 'titan') { // 꿀밤과 밟기를 보여 주고 원래대로 돌아온다
      act(0, 'knuckle');
      battle.players[0].giant = 1;
      act(0, 'stomp');
    }
    if (action.confuse) act(1, first, (e) => e.type === 'slip'); // 혼돈에 걸려 자기를 때리는 모습
    if (action.bleed) { act(1, first); act(0, Object.keys(FIGHTERS[who].skills)[0]); } // 다음 차례에도 피가 나는 모습
    if (action.dice) { // 주사위를 굴려서 잭팟이 터지는 모습
      act(0, Object.keys(FIGHTERS[who].skills)[0], (e, all) => !e.crit && all.some((x) => x.type === 'jackpot'));
    } else if (action.kind === 'domain') { // 헤드셋을 쓰고 맞은 다음, 영역 안에서 때리고, 영역이 깨지는 모습
      act(1, second);
      battle.players[0].confused = 0;
      battle.players[0].domain = 1;
      act(0, Object.keys(FIGHTERS[who].skills)[0], (e) => e.crit);
    }
    return events;
  }
  // cutScene을 부를 때까지 되풀이한다.
  async function playClip(who, id) {
    for (let take = 0; ; take++) {
      changeBody(0, !!FIGHTERS[who].skills[id]?.titan);
      men.forEach((man) => man.reset());
      await wait(500);
      for (const e of clipOf(who, id, take)) await play(e);
      await wait(700);
    }
  }
  // 스킬에 드는 것. 공짜면 빈 글
  const priceOf = ({ cost, sightCost }) => (cost ? `주력 ${cost}` : sightCost ? `시력 ${sightCost}%` : '');
  const NO_PASSIVE = { name: '패시브 준비 중' };
  function showSkill(id) {
    const passive = FIGHTERS[guide].passives?.[id], action = passive ?? Rules.getActions(guide)[id] ?? NO_PASSIVE;
    for (const button of $('guideSkills').querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.id === id);
    $('skillName').textContent = action.name;
    $('skillCost').textContent = priceOf(action);
    // *별표* 사이는 밝게
    $('skillText').replaceChildren(...(action.desc ? Guide.text(guide, id) : Guide.passive(guide, id)).split('*').map((part, i) => (i % 2 ? make('em', '', part) : part)));
    startClip(() => { if (action.desc || passive) playClip(guide, id); }); // 빈 패시브 자리는 서 있기만 한다
  }
  function startClip(run) {
    cutScene();
    $('guide').querySelector('.cut').getAnimations().forEach((a) => { a.cancel(); a.play(); });
    run();
  }
  // 캐릭터 설명의 두 화면: 스킬 설명과, 지금까지의 버프·너프·조정 기록
  function viewPatches(on) {
    $('guide').classList.toggle('patched', on);
    $('viewSkills').setAttribute('aria-pressed', !on);
    $('viewPatches').setAttribute('aria-pressed', on);
    $('guidePatches').scrollTop = 0;
  }
  function listPatches(who) {
    const { name, passives, skills } = ROSTER[who], days = Patches.of(name), all = days.flatMap(([, rows]) => rows);
    if (!all.length) return $('guidePatches').replaceChildren(make('p', '', '아직 바뀐 적이 없어요.'));
    const known = { ...passives, ...(skills && Rules.getActions(who)) };
    const tag = (kind, text = '') => make('b', kind, Patches.KINDS[kind] + text);
    const total = make('div', 'total');
    total.append(...Object.keys(Patches.KINDS).map((kind) => tag(kind, ` ${all.filter(([k]) => k === kind).length}`)));
    $('guidePatches').replaceChildren(total, ...days.flatMap(([day, rows]) => [make('h4', '', day), ...rows.map(([kind, id, text, label]) => {
      const row = make('div', 'patch'), img = make('img'), words = make('div');
      img.src = Guide.icon(who, id);
      img.alt = '';
      words.append(make('strong', '', label ?? known[id].name), make('span', '', text));
      row.append(tag(kind), img, words);
      return row;
    })]));
    $('guidePatches').scrollTop = 0;
  }
  function showFighter(who) {
    const { name, skills } = ROSTER[who];
    cutScene();
    guide = who;
    showWithRival(who);
    warmUp();
    [...$('guideTabs').children].forEach((tab, i) => tab.setAttribute('aria-pressed', i === who));
    $('guideFace').src = portraits[who];
    $('guideName').textContent = name;
    $('guideTitle').textContent = skills ? Guide.title(name) : '스킬 준비 중';
    $('guideSkills').hidden = !skills;
    listPatches(who);
    if (!skills) {
      $('skillName').textContent = '아직 스킬이 없어요';
      $('skillCost').textContent = '';
      $('skillText').textContent = '스킬이 생기면 여기에서 설명과 영상을 볼 수 있어요.';
      return startClip(() => {});
    }
    const passives = ROSTER[who].passives ?? { passive: NO_PASSIVE };
    const button = ([id, { name: skill, ...price }]) => {
      const label = passives[id] ? '패시브' : { charge: '모으기', heal: '회복' }[id]; // 작게 나오는 앞쪽 칸
      const el = make('button', label ? 'small' : ''), img = make('img');
      el.type = 'button';
      el.dataset.id = id;
      el.title = skill;
      el.setAttribute('aria-label', skill);
      img.src = Guide.icon(who, id);
      img.alt = '';
      el.append(img, make('span', '', label ?? (FIGHTERS[who].skills[id].titan ? '거인' : priceOf(price).replace('%', '') || '기본')));
      el.onclick = () => showSkill(id);
      return el;
    };
    const { charge, heal } = Rules.getActions(who);
    $('guideSkills').replaceChildren(...Object.entries({ ...passives, charge, heal }).map(button), make('i'), ...Object.entries(skills).map(button));
    showSkill(Object.keys(skills)[0]);
  }
  function openGuide() {
    if (guide !== null) return closeGuide(); // 다시 누르면 닫는다
    $('sheet').hidden = true;
    $('guide').hidden = false;
    document.body.classList.add('guiding');
    viewPatches(false);
    showFighter(0); // 늘 첫 캐릭터(양형우)부터 보여 준다
    resize();
    $('closeGuide').focus({ preventScroll: true });
  }
  function hideGuide() {
    if (guide === null) return;
    cutScene();
    guide = null;
    $('guide').hidden = true;
    document.body.classList.remove('guiding');
    resize();
  }
  function closeGuide() {
    hideGuide();
    showWithRival(picked);
    homeSince = gameNow();
    $('openGuide').focus();
  }
  function setUpGuide() {
    $('guideTabs').replaceChildren(...ROSTER.map(({ name }, i) => {
      const tab = make('button');
      tab.type = 'button';
      tab.append(make('span', '', name));
      tab.onclick = () => showFighter(i);
      return tab;
    }));
    let saved = null;
    try { saved = localStorage.getItem('fighter'); } catch { /* 저장이 막힌 브라우저 */ }
    saved = ['양형우', '', '임용현', '천재영', '유경빈', '유현민'][saved] ?? saved; // 예전에는 번호로 저장했다
    pickFighter(Math.max(0, FIGHTERS.findIndex((fighter) => fighter.name === saved)));
    $('openGuide').onclick = openGuide;
    $('viewSkills').onclick = () => viewPatches(false);
    $('viewPatches').onclick = () => viewPatches(true);
    $('closeGuide').onclick = closeGuide;
  }

  let modesTimer = 0;
  function openModes() {
    clearTimeout(modesTimer);
    $('modes').classList.remove('closing');
    $('modes').hidden = false;
    $('modeAi').focus({ preventScroll: true });
  }
  function closeModes() {
    clearTimeout(modesTimer);
    $('modes').classList.add('closing');
    modesTimer = setTimeout(() => { $('modes').hidden = true; }, 340); // 카드가 다 사라진 뒤에 치운다
    $('play').focus();
  }

  // ── 모드에 들어가서 캐릭터 고르기 ──────────
  const ANY = -1; // 랜덤
  const NOBODY = -2; // 고르지 않는 자리 (연습 더미)
  let versusMode = 'ai', seats = [null, null], choosing = 0; // seats: [P1, P2]가 고른 캐릭터, choosing: 지금 고르는 자리
  let done = [false, false]; // 온라인: [나, 친구]가 준비 완료를 눌렀는지
  function openVersus(newMode) {
    versusMode = newMode;
    seats = [null, newMode === 'practice' ? NOBODY : null];
    done = [false, false];
    choosing = 0;
    clearTimeout(modesTimer);
    $('modes').hidden = true;
    $('versus').hidden = false;
    $('versusTitle').textContent = { ai: 'AI와 대전', local: '한 기기에서 하기', practice: '연습 모드', online: '1대1 전투' }[newMode];
    const tile = (who, name, content) => {
      const button = make('button', 'tile');
      button.type = 'button';
      button.dataset.who = who;
      button.disabled = who !== ANY && !ROSTER[who].skills;
      button.append(...content, make('b', '', button.disabled ? `${name} (준비 중)` : name));
      button.onclick = () => {
        seats[choosing] = who;
        if (newMode === 'online') return tellChoice(false);
        if (seats[1 - choosing] === null) choosing = 1 - choosing; // 아직 안 고른 자리로 넘어간다
        drawVersus();
      };
      return button;
    };
    $('roster').replaceChildren(...ROSTER.map((fighter, i) => tile(i, fighter.name, [portrait(i, 'back'), portrait(i)])), tile(ANY, '랜덤', [make('span', 'any', '?')]));
    drawVersus();
    $('roster').firstChild.focus({ preventScroll: true });
  }
  // 사진은 자르지 않고 전부 보여 준다. 칸에 남는 옆자리는 같은 사진을 흐리게 깔아(back) 채운다.
  function portrait(who, kind = '') {
    const img = make('img', kind);
    img.src = portraits[who];
    img.alt = '';
    return img;
  }
  function closeVersus() {
    if (versusMode === 'online') return goHome(); // 방에서 나간다
    $('versus').hidden = true;
    openModes();
  }
  function drawVersus() {
    const ai = versusMode === 'ai', online = versusMode === 'online', marks = ['P1', ai ? 'AI' : 'P2'];
    const roles = versusMode === 'local' ? ['플레이어 1', '플레이어 2'] : ['나', online ? '친구' : '컴퓨터'];
    $('seat1').disabled = online || seats[1] === NOBODY;
    seats.forEach((who, i) => {
      const seat = $(`seat${i}`), photo = make('span', 'photo'), text = make('span', 'text');
      photo.append(who === null || who === NOBODY ? make('span', 'person') : who === ANY ? make('span', 'any', '?') : portrait(who));
      if (who === NOBODY) text.append(make('span', 'tag', '연습 더미'), make('span', 'role', '반격하지 않아요'));
      else text.append(make('span', 'tag', i === 1 && ai ? 'AI' : `PLAYER ${i + 1}`));
      if (who !== null && who !== NOBODY) text.append(make('span', 'who', who === ANY ? '랜덤' : ROSTER[who].name));
      const step = online ? (done[i] ? '준비 완료' : '선택 중') : who !== null ? '선택 완료' : i === choosing ? '선택 중' : '대기 중';
      if (who !== NOBODY) text.append(make('span', 'role', `${roles[i]} · ${step}`));
      seat.replaceChildren(photo, text);
      seat.setAttribute('aria-pressed', i === choosing);
    });
    for (const tile of $('roster').children) {
      tile.querySelectorAll('i').forEach((mark) => mark.remove());
      seats.forEach((who, i) => { if (who === Number(tile.dataset.who)) tile.append(make('i', `p${i + 1}`, marks[i])); });
    }
    $('fight').textContent = online ? (done[0] ? '친구를 기다리는 중… (다시 고르기)' : '준비 완료') : versusMode === 'practice' ? '연습 시작' : '대전 시작';
    $('fight').disabled = online ? seats[0] === null : seats.includes(null);
  }

  function setUpHome() {
    setUpGuide();
    $('play').onclick = openModes;
    $('closeModes').onclick = closeModes;
    $('closeVersus').onclick = closeVersus;
    $('fight').onclick = enterBattle;
    [0, 1].forEach((seat) => { $(`seat${seat}`).onclick = () => { choosing = seat; drawVersus(); }; });
    $('modeDuel').onclick = () => { clearTimeout(modesTimer); goOnline(); };
    $('modeLocal').onclick = () => openVersus('local');
    $('modeAi').onclick = () => openVersus('ai');
    $('modePractice').onclick = () => openVersus('practice');

    $('joinForm').onsubmit = async (event) => {
      event.preventDefault();
      const typed = $('joinLink').value.trim();
      const code = (typed.match(/#room=(\d{4})$/) || typed.replace(/[\s-]/g, '').match(/^(\d{4})$/) || [])[1];
      if (!code) { $('homeNotice').textContent = '방 번호 4자리를 입력해 주세요.'; return; }
      $('homeNotice').textContent = `${code}번 방을 찾는 중…`;
      // 옛 버전이 켜져 있었다면 새 버전으로 바꾼 뒤 이어서 들어간다.
      if (!(await checkUpdate(code)) && homeOpen) goOnline(code);
    };
    $('homeNotice').classList.add('closable');
    $('homeNotice').onclick = closeNotice;
    $('lowMode').onclick = () => setLowMode(!lowMode);
    $('openHelp').onclick = () => openSheet('help');
    $('openLog').onclick = () => openSheet('log');
    $('closeSheet').onclick = closeSheet;
    window.addEventListener('keydown', (event) => { 
      if (event.key !== 'Escape') return;
      if (guide !== null) closeGuide();
      else if (!$('sheet').hidden) closeSheet();
      else if (!$('versus').hidden) closeVersus();
      else if (!$('modes').hidden) closeModes();
      else if (homeOpen) closeNotice();
    });
    $('goHome').onclick = () => {
      const fighting = state && state.winner === null && mode !== 'practice';
      if (!fighting || confirm('대전을 그만두고 홈으로 갈까요?')) {
        goHome();
        updateIfIdle(); // 대전하는 동안 나온 새 버전을 바로 받는다
      }
    };
    // 켜둔 채로 둔 창도 홈에서 쉬고 있을 때 스스로 새 버전으로 바뀐다.
    const updateIfIdle = () => {
      if (homeOpen && !net && !document.hidden && !$('joinLink').value && $('sheet').hidden && guide === null && $('modes').hidden && $('versus').hidden) checkUpdate();
    };
    setInterval(updateIfIdle, 10000);
    window.addEventListener('focus', updateIfIdle);
    document.addEventListener('visibilitychange', updateIfIdle);
    let saved = null;
    try { saved = localStorage.getItem('lowMode'); } catch { /* 저장이 막힌 브라우저 */ }
    if (softwareOnly) { saver = 4; watching = false; applyQuality(); }
    if (saved === '1') setLowMode(true);
    for (const id of ['play', 'joinButton']) $(id).disabled = false;
  }

  function leaveRoom() {
    if (net) net.close();
    net = null;
  }

  const drawn = (who) => (who === ANY ? Math.floor(Math.random() * FIGHTERS.length) : who); // 랜덤이면 아무나 뽑는다
  function enterBattle() {
    if (versusMode === 'online') tellChoice(!done[0]);
    else startOffline(versusMode, seats);
  }

  // lineup: [P1, P2]가 고른 캐릭터
  function startOffline(newMode, lineup) {
    leaveRoom();
    closeHome();
    mode = newMode;
    pickFighter(drawn(lineup[0]));
    pair = [picked, mode === 'practice' ? others()[0] : drawn(lineup[1])];
    startMatch(mode === 'practice' ? Rules.createPractice(me, undefined, pair) : newBattle());
  }

  const newBattle = () => Rules.createBattle(crypto.getRandomValues(new Uint32Array(1))[0], pair);

  // 처음 쓸 때 멈칫하지 않게 미리 받고 그려 둔다.
  function warmUp() {
    loadFilm();
    men.forEach((m, slot) => { if (ROSTER[m.who].skills?.titan) actor(m.who, slot, true); }); // 거인을 미리 만들어 둔다
    const fresh = men.filter((m) => (m.echoes || ROSTER[m.who].skills?.titan || ROSTER[m.who].skills?.roller) && !m.ready);
    men.forEach((m, slot) => { if (ROSTER[m.who].skills?.roller) helperOf(slot); }); // 도와줄 우지율도 미리 만들어 둔다
    fresh.forEach((m) => { m.ready = true; });
    const kinds = men.map((m) => FIGHTERS[m.who]?.skills.domain && worldOf(m.who)); // 이번 대전에 나올 영역
    if (kinds.includes('dice')) new Image().src = 'images/cutin-bill.webp'; // 띠의 무늬를 미리 받아 둔다
    const built = [kinds.includes('space') && domain.prepare(), kinds.includes('dice') && diceWorld.prepare()].some(Boolean);
    if (built || fresh.length) renderer.compile(scene, camera);
  }

  function startMatch(battle) {
    game += 1;
    setWaiting(false);
    setShot();
    state = battle;
    inbox = [];
    news = null;
    ready = [false, false];
    setLineup(state.players.map((p) => p.fighter));
    markMe(mode === 'local' ? BOTH : me);
    showDomain(false);
    warmUp();
    placeDummy(mode === 'practice' ? 1 - me : -1);
    showStatus(state.players);
    beginTurn();
  }

  // 지금 누구 차례인지 화면에 표시한다. player가 null이면 표시를 지운다.
  function showCurrent(player) {
    const before = viewer;
    if (player !== null) viewer = mode === 'local' ? player : me;
    if (viewer !== before) { // 상태 표시도 카메라처럼 자리를 바꾼다
      dressStatus();
      showStatus(state.players);
    }
    men.forEach((m, i) => {
      uiOf(i).box.classList.toggle('active', i === player);
    });
  }

  function beginTurn() {
    const player = state.current;
    $('turn').textContent = mode === 'practice' ? '연습' : `${state.turn}턴`;
    showCurrent(player);
    if (player !== viewer) setShot(men[player].homeX, { weight: 0.3, in: 0.12, swing: 0.15, up: -0.3 }); // 상대 차례에는 상대 쪽을 본다
    if (mode === 'local' || player === me) return askPlayer(player);
    showButtons([]);
    say(mode === 'ai' ? '상대 차례…' : '친구 차례예요. 고르는 중…');
    if (mode === 'ai') playAi();
  }

  async function playAi() {
    const current = game;
    await wait(700);
    if (current === game) act(Rules.chooseAi(state, state.current));
  }

  function askPlayer(player) {
    const practice = mode === 'practice';
    const mine = state.players[player].dice;
    if (mine) dice.pick(Rules.bestRoll(mine));
    const facing = Object.keys(Rules.getActions(men[player].who)).find((id) => Rules.isClash(state, id) && Rules.canUse(state, player, id)); // 상대의 영역에 맞설 수 있다
    say(facing ? '상대의 영역 안이다! 영역 전개를 쓰면 맞대결을 할 수 있다!' : mine ? '굴릴 주사위를 고르고 1번이나 2번 스킬을 쓰세요!' : practice ? '연습 모드! 주력은 매번 가득 차요. 기술을 마음껏 써보세요.'
      : mode === 'local' ? `${nameOf(player)} 차례! 무엇을 할까?` : '내 차례! 무엇을 할까?');
    // 연습에서는 주력이 늘 가득하고 더미가 때리지 않으므로 회복과 주력 모으기를 빼고 보여 준다.
    showButtons(Object.entries(practice ? fighterOf(player).skills : Rules.getActions(men[player].who)).filter(([, a]) => Rules.fits(a, state.players[player])).map(([id, a]) => ({
      title: a.name,
      detail: state.players[player].sealed?.id === id ? `도촬 때문에 ${state.players[player].sealed.turns}턴 잠김` : id === 'heal' && state.players[player].giant ? `체력 +${Rules.healOf(state.players[player])} · ${state.players[player].heals}번 남음` : a.rest && state.players[player].rest ? `${state.players[player].rest}턴 쉬면 다시 쓸 수 있어요` : id === facing ? '상대 영역과 맞대결! 이긴 쪽의 영역만 남아요' : a.needLuck && state.players[player].fever ? '잭팟이 끝난 뒤에 쓸 수 있어요' : a.needLuck && mine ? '영역이 끝난 뒤에 쓸 수 있어요' : a.returns ? `주력 ${a.cost} · ${backOf(state.players[player]) ? `피해 ${backOf(state.players[player])}, 나도 ${Math.round(backOf(state.players[player]) * a.recoil)} 다쳐요` : '맞은 다음에 쓸 수 있어요'}` : `${priceOf(a) && priceOf(a) + ' · '}${a.desc}${id === 'heal' ? ` · ${state.players[player].heals}번 남음` : ''}${mine && a.rolls ? ' · 주사위 굴리기' : ''}`,
      className: state.players[player].sealed?.id === id ? 'sealed' : id === facing ? 'clash' : id === 'heal' ? 'heal' : mine && a.rolls ? 'rolls' : '',
      disabled: !Rules.canUse(state, player, id),
      onClick: () => {
        const picks = dice.done();
        showButtons([]);
        if (mode === 'online' && !isHost) net.send({ type: 'pick', turn: state.turn, id, picks });
        else act(id, picks);
      },
    })));
  }

  // 배너의 띠에 넣을 그림. 영역 전개 배너와 같은 그림을 쓴다.
  function bandOf(who) {
    if (worldOf(who) === 'dice') {
      const bill = make('img'), face = make('img');
      bill.src = 'images/cutin-bill.webp';
      face.src = $('cutinStill').src;
      bill.alt = face.alt = '';
      return [bill, face];
    }
    const video = make('video');
    Object.assign(video, { src: film.src, muted: true, playsInline: true });
    video.play().catch(() => {}); // 영상이 막혀도 띠와 글자는 나온다
    return [video];
  }
  // 영역 맞대결을 한다. [0번 자리, 1번 자리]의 점수를 돌려준다. 도중에 판이 끝나면 null
  // seed: 칸이 옮겨 다니는 자리를 정한다. 온라인에서는 둘이 같은 값을 쓴다
  async function duel(seed) {
    const from = game, { turn } = state, first = 1 - state.current, two = mode === 'local', online = mode === 'online';
    const kinds = men.map((man) => worldOf(man.who)), tellFriend = (points, at, over) => net?.send({ type: 'points', turn, points, at, done: over });
    playing = true;
    if (kinds.includes('space')) { domain.prepare(); domain.arrive(-99); }
    if (kinds.includes('dice')) { diceWorld.prepare(); diceWorld.settle(); }
    setShot();
    document.body.classList.add('clashing');
    men.forEach((man) => man.pose('sign', 420));
    say('영역 맞대결!');
    const scores = await clash.start({
      names: [0, 1].map(nameOf), kinds, arts: [first, 1 - first].map((i) => bandOf(men[i].who)), two, seed,
      rival: online ? () => (news?.turn === turn ? news : null) : Clash.computer(Clash.aims(seed)),
      patient: !online || isHost,
      onPress: (points, at) => { if (online) tellFriend(points, at, false); },
      onOver: (points) => { if (online) tellFriend(points, undefined, true); },
    });
    playing = false;
    if (from === game) return scores;
    openHome(menuText);
    return null;
  }

  async function act(id, picks) {
    let scores;
    if (Rules.isClash(state, id)) {
      const seed = Math.floor(Math.random() * 2 ** 32);
      if (mode === 'online') net.send({ type: 'clash', turn: state.turn, seed });
      scores = await duel(seed);
      if (!scores) return;
    }
    const result = mode === 'practice' ? Rules.practiceTurn(state, id, picks) : Rules.takeTurn(state, id, picks, scores);

    state = result.state;
    if (mode === 'online') net.send({ type: 'result', state: publicState(), events: result.events });
    playTurn(result.events);
  }

  async function playTurn(events) {
    const current = game;
    playing = true;
    for (const e of events) {
      await play(e);
      if (current !== game) { // 재생 중에 연결이 끊겼다.
        playing = false;
        return openHome(menuText);
      }
    }
    playing = false;
    if (state.winner === null) {
      beginTurn();
      if (inbox.length) onMessage(inbox.shift());
      return;
    }
    showCurrent(null);
    const text = `${nameOf(state.winner)} 승리!`;
    if (mode === 'online') askRematch(text);
    else showResult(`${text} 다시 해볼까?`);
    if (inbox.length) onMessage(inbox.shift());
  }

  // ── 온라인 ─────────────────────────────────────────────
  // 난수 상태를 보내면 참가자가 결과를 미리 알 수 있으므로 뺀다.
  function publicState() {
    const { rng, ...rest } = state;
    return rest;
  }

  // 대전이나 온라인 방을 정리하고 홈으로 간다. 애니메이션 중이면 끝난 뒤에 이동한다.
  function goHome(text = '') {
    game += 1;
    leaveRoom();
    state = null;
    clash.stop();
    document.body.classList.remove('clashing');
    history.replaceState(null, '', location.pathname + location.search);
    menuText = text;
    markMe(-1);
    if (!playing) openHome(text);
  }

  function goOnline(code, patient = false) {
    leaveRoom();
    // 참가자는 방이 정말 있는지 확인될 때까지 홈에 머문다.
    if (code) $('homeNotice').textContent = `${code}번 방을 찾는 중…`;
    else { closeHome(); setWaiting(true); }
    mode = 'online';
    $('room').hidden = true;
    $('turn').textContent = '';
    isHost = !code;
    const cancel = { title: '취소', detail: '메뉴로 돌아가기', onClick: () => goHome() };
    if (!code) {
      say('방을 만드는 중…');
      showButtons([cancel]);
    }
    net = Online.connect({
      code,
      patient,
      onRoom(room) {
        $('roomCode').textContent = room;
        $('room').hidden = false;
        say('친구에게 방 번호를 알려주고 기다려 주세요. 이 화면은 닫지 마세요!');
        const buttons = [{ title: '방 번호 복사', detail: '친구에게 붙여넣어 보내기', onClick: () => copy(room, '방 번호') }, cancel];
        if (canShareLink) {
          const link = location.href.split('#')[0] + '#room=' + room;
          buttons.unshift({ title: '초대 링크 보내기', detail: '번호 입력 없이 바로 입장', onClick: () => shareLink(link) });
        }
        showButtons(buttons);
      },
      onConnected() {
        // 둘이 모였으니 같이 캐릭터를 고른다.
        openHome();
        $('sheet').hidden = true;
        openVersus('online');
      },
      onMessage,
      onEnd: goHome,
    });
  }

  async function shareLink(link) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: '수성대전', url: link }); return; }
      catch (error) { if (error.name === 'AbortError') return; }
    }
    copy(link, '초대 링크');
  }

  async function copy(text, name) {
    try {
      await navigator.clipboard.writeText(text);
      if (net && !$('turn').textContent) say(`${josa(name, '을', '를')} 복사했어요. 친구에게 붙여넣어 보내 주세요!`);
    } catch {
      prompt(`${josa(name, '을', '를')} 복사해서 친구에게 보내 주세요.`, text);
    }
  }

  // 내가 고른 캐릭터와 준비했는지를 친구에게 알린다. 둘 다 준비하면 방장이 시작 신호를 보낸다.
  function tellChoice(isDone) {
    done[0] = isDone;
    net.send({ type: 'choose', who: seats[0], done: isDone });
    drawVersus();
    startIfDone();
  }
  function startIfDone() {
    if (!isHost || !done[0] || !done[1]) return;
    pair = seats.map(drawn);
    startOnlineMatch();
  }
  function startOnlineMatch() {
    beginOnline(newBattle());
    net.send({ type: 'start', state: publicState() });
  }
  function beginOnline(battle) {
    if (homeOpen) closeHome();
    pickFighter(battle.players[me].fighter);
    startMatch(battle);
  }

  // 방장의 0번 자리는 참가자에게는 상대다. 상태나 사건의 두 자리를 서로 바꾼다.
  function swapSides(data) {
    const swapped = { ...data, players: [...data.players].reverse() };
    for (const key of ['scores', 'tie']) if (data[key]) swapped[key] = [...data[key]].reverse();
    for (const key of ['current', 'player', 'target', 'winner']) if (typeof data[key] === 'number') swapped[key] = 1 - data[key];
    return swapped;
  }

  function onMessage(message) {
    if (message.type === 'points') { // 맞대결 점수는 애니메이션 중에도 바로 받는다
      const { turn, points, at } = message;
      if (Number.isFinite(points)) news = { turn, points: Math.max(0, Math.min(Clash.MOST, points)), at, done: message.done === true };
      return;
    }
    if (playing) { inbox.push(message); return; }
    if (message.type === 'choose') {
      const { who } = message;
      if (state || !Number.isInteger(who) || (who !== ANY && !FIGHTERS[who])) return;
      seats[1] = who;
      done[1] = message.done === true;
      drawVersus();
      startIfDone();
    } else if (isHost) {
      // 참가자가 보낸 값은 항상 규칙으로 검사한다.
      if (message.type === 'pick' && state && message.turn === state.turn
        && typeof message.id === 'string' && Rules.canUse(state, 1 - me, message.id)) {
        act(message.id, message.picks);
      } else if (message.type === 'ready' && state && state.winner !== null) {
        ready[1] = true;
        rematchIfReady();
      }
    } else if (message.type === 'start') {
      beginOnline(swapSides(message.state));
    } else if (message.type === 'clash') {
      if (state && message.turn === state.turn) duel(message.seed >>> 0).then((scores) => { if (scores && inbox.length) onMessage(inbox.shift()); });
    } else if (message.type === 'result') {
      state = swapSides(message.state);
      playTurn(message.events.map(swapSides));
    }
  }

  function askRematch(text) {
    say(`${text} 다시 대전할까?`);
    showButtons([
      {
        title: '다시 대전', detail: '둘 다 누르면 시작', onClick: () => {
          say('친구를 기다리는 중…');
          showButtons([exit]);
          if (!isHost) return net.send({ type: 'ready' });
          ready[0] = true;
          rematchIfReady();
        },
      },
      exit,
    ]);
  }
  const exit = { title: '나가기', detail: '메뉴로 돌아가기', onClick: () => goHome() };
  function rematchIfReady() {
    if (ready[0] && ready[1]) startOnlineMatch();
  }

  showStatus(Rules.createBattle(0).players);
  const roomFromLink = () => (location.hash.match(/^#room=(\d{4})$/) || [])[1];
  window.addEventListener('hashchange', () => { if (roomFromLink()) location.reload(); });
  setUpHome();
  openHome();
  // 비밀번호로 연 배너 영상이 있으면 그것을 쓴다. 초대 링크도 비밀번호를 연 다음에 들어간다.
  const unlocked = await Gate.ready;
  if (unlocked) {
    film.src = unlocked.film;
    banner = PHOTO_BANNER;
    // 양형우 사진: 캐릭터 설명과 전투 화면의 프로필
    const usePhoto = (i, url) => {
      portraits[i] = url;
      if (guide === i) $('guideFace').src = url;
      dressStatus();
    };
    unlocked.face.then((url) => { if (url) usePhoto(0, url); });
    // 친구들 사진
    unlocked.friends.then((photos) => {
      ROSTER.forEach((fighter, i) => { if (photos?.[fighter.name]) usePhoto(i, photos[fighter.name]); });
      if (photos?.['임용현 배너']) $('cutinStill').src = photos['임용현 배너'];
    });
  }
  if (roomFromLink()) goOnline(roomFromLink(), true);
})();
