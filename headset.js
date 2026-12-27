'use strict';
// 노이즈 캔슬링: 양형우가 쓰는 남색 헤드셋과 몸을 감싸는 배리어.

// 헤드셋은 머리에 붙어 있고, 쓰는 동안에는 두 손을 따라온다.
function buildHeadset(THREE, head, handL, handR) {
  const navy = new THREE.MeshStandardMaterial({ color: 0x2b3566, roughness: 0.42, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d2547, roughness: 0.75 });
  const root = new THREE.Group();
  head.add(root);
  const add = (geometry, material, parent = root) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  // 머리띠: 귀 위에서 정수리를 넘어가는 납작한 띠. 정수리 쪽은 쿠션이라 더 두껍다.
  const strap = (radius, from, to, width, thick, material) => {
    const STEPS = 40, SIDES = 12, points = [], index = [];
    for (let i = 0; i <= STEPS; i++) {
      const a = from + (to - from) * (i / STEPS);
      const end = Math.min(1, Math.min(i, STEPS - i) / 3 + 0.35); // 끝은 둥글게 줄인다
      for (let k = 0; k < SIDES; k++) {
        const b = (k / SIDES) * Math.PI * 2, r = radius + Math.sin(b) * thick * end;
        points.push(Math.cos(a) * r * 0.97, Math.sin(a) * r, Math.sign(Math.cos(b)) * Math.sqrt(Math.abs(Math.cos(b))) * width * end);
        if (i < STEPS) {
          const n = i * SIDES, m = (k + 1) % SIDES;
          index.push(n + k, n + SIDES + k, n + m, n + m, n + SIDES + k, n + SIDES + m);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return add(g, material);
  };
  navy.side = dark.side = THREE.DoubleSide;
  strap(0.402, 0.1, Math.PI - 0.1, 0.052, 0.019, navy);
  strap(0.4, 0.8, Math.PI - 0.8, 0.07, 0.031, navy);
  // 귀덮개: 안쪽 쿠션, 둥근 몸통, 바깥의 둥근 판
  const round = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 36);
  for (const side of [1, -1]) {
    const cup = new THREE.Group();
    cup.position.set(side * 0.335, -0.02, 0);
    cup.rotation.z = -side * (Math.PI / 2 - 0.08); // 위쪽(+y)이 바깥을 본다
    cup.scale.set(1.18, 1, 0.98); // 위아래로 조금 길다
    root.add(cup);
    add(new THREE.TorusGeometry(0.098, 0.036, 14, 36).rotateX(Math.PI / 2), dark, cup);
    add(round([[0.12, 0.0], [0.142, 0.02], [0.14, 0.05], [0.12, 0.075], [0.1, 0.082], [0.1, 0.078]]), navy, cup);
    add(round([[0.1, 0.07], [0.098, 0.092], [0.088, 0.1], [0, 0.102]]), navy, cup);
  }

  const at = new THREE.Vector3(), mid = new THREE.Vector3();
  const headset = {
    held: false, // 두 손으로 들고 있는 중
    show(size) { // 0이면 없고 1이면 다 보인다
      root.visible = size > 0;
      root.scale.setScalar(Math.max(0.001, size));
    },
    wear() { headset.held = false; root.position.set(0, 0, 0); },
    // 손에 들고 있으면 두 손의 가운데에 있다. 머리에 닿으면 멈춘다.
    update() {
      if (!root.visible || !headset.held) return;
      mid.set(0, 0, 0);
      for (const hand of [handL, handR]) {
        hand.updateWorldMatrix(true, false);
        mid.addScaledVector(head.worldToLocal(hand.getWorldPosition(at)), 0.5);
      }
      root.position.set(0, Math.max(0, mid.y), mid.z);
    },
  };
  headset.show(0);
  return headset;
}

// 배리어: 가장자리가 밝게 빛나는 막. 소리 물결이 흐르고, 맞은 곳에서 파문이 퍼진다.
function buildBarrier(THREE, scene, order) {
  const uniforms = {
    time: { value: 0 }, grow: { value: 0 }, fade: { value: 0 },
    hit: { value: new THREE.Vector3(1, 0, 0) }, ripple: { value: 9 }, // ripple: 맞은 뒤 지난 시간(초)
  };
  const SIZE = new THREE.Vector3(1.2, 1.5, 1.2), MIDDLE = 1.2;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 p, n, v;
      void main() {
        p = position;
        vec4 at = modelViewMatrix * vec4(position, 1.);
        n = normalize(normalMatrix * normal);
        v = normalize(-at.xyz);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      varying vec3 p, n, v;
      uniform float time, grow, fade, ripple;
      uniform vec3 hit;
      void main() {
        float rim = pow(1. - abs(dot(normalize(n), normalize(v))), 2.4);
        float wave = pow(.5 + .5 * sin(p.y * 17. - time * 3.2), 10.);
        float d = acos(clamp(dot(normalize(p), hit), -1., 1.));
        float ring = exp(-pow((d - ripple * 3.4) * 7., 2.)) * exp(-ripple * 2.6);
        float spot = exp(-d * d * 9.) * exp(-ripple * 7.);
        // 발밑에서 머리 위로 올라가며 펼쳐진다.
        float top = grow * 2.3 - 1.15, open = smoothstep(top + .02, top - .02, p.y);
        float edge = exp(-pow((p.y - top) * 14., 2.)) * step(grow, .999);
        float a = open * (.07 + rim * .75 + wave * .12 + ring * .9 + spot * .8) + edge * .8;
        vec3 color = mix(vec3(.28, .5, 1.), vec3(.86, .94, 1.), clamp(rim * .55 + ring + spot + edge, 0., 1.));
        gl_FragColor = vec4(color, min(a, 1.) * fade);
        #include <colorspace_fragment>
      }`,
  }));
  shell.scale.copy(SIZE);
  shell.position.y = MIDDLE;
  shell.renderOrder = order;
  shell.visible = false;
  scene.add(shell);
  let struck = -99, now = 0;
  return {
    shell, radius: SIZE.x, top: MIDDLE + SIZE.y,
    set(grow, fade) { uniforms.grow.value = grow; uniforms.fade.value = fade; shell.visible = fade > 0; },
    // x, y: 맞은 쪽 방향
    strike(x, y) { uniforms.hit.value.set(x, y, 0).normalize(); struck = now; },
    update(time, x) {
      now = time;
      if (!shell.visible) return;
      shell.position.x = x;
      uniforms.time.value = time;
      uniforms.ripple.value = time - struck;
    },
  };
}
