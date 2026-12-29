'use strict';
// 임용현의 트리플악셀(발레)에 쓰는 이펙트: 몸을 감싸는 비단 리본, 천천히 흩날리는 꽃잎, 위에서 비추는 무대 조명.
function buildAxel(THREE, scene, order) {
  const root = new THREE.Group(), ribbons = new THREE.Group();
  root.visible = false;
  root.add(ribbons);
  scene.add(root);
  const add = (mesh, parent = root) => {
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  const clamp = (x) => Math.max(0, Math.min(1, x));

  // ── 리본: 두 가닥이 나선으로 몸을 타고 오른다. 끝으로 갈수록 가늘고 옅은 분홍빛 ──
  const satin = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexColors: true });
  const ribbon = (from, low, high, turns, width) => {
    const N = 96, position = [], color = [], index = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N, a = from - k * turns * Math.PI * 2, r = 0.44 + 0.26 * Math.sin(k * Math.PI) + 0.05 * Math.sin(k * 21), y = high + (low - high) * k + 0.04 * Math.sin(k * 17);
      const half = width / 2 * Math.sin(Math.min(1, k * 6 + 0.12) * Math.PI / 2) * (1 - k) ** 0.45, sheen = 0.5 + 0.5 * Math.sin(k * 34 + from); // sheen: 비단의 윤기
      for (const s of [-1, 1]) {
        position.push(Math.sin(a) * (r + s * half * 0.35), y + s * half, Math.cos(a) * (r + s * half * 0.35));
        color.push(1, 0.52 + 0.4 * sheen, 0.7 + 0.25 * sheen, 0.92 * (1 - k) ** 0.6);
      }
      if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    g.setIndex(index);
    add(new THREE.Mesh(g, satin), ribbons);
  };
  ribbon(0, 0.15, 1.95, 1.7, 0.13);
  ribbon(Math.PI, 0.35, 2.3, 1.5, 0.1);

  // ── 꽃잎 ──
  const COUNT = 44, LONG = 0.13, plume = new THREE.PlaneGeometry(1, 2, 2, 8), p = plume.attributes.position, tint = [];
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i), wide = 0.034 * Math.sqrt(Math.max(0, 1 - v * v)) * (1.15 - 0.35 * v), side = p.getX(i) * 2;
    p.setXYZ(i, side * wide, v * LONG, 0.03 * v * v - Math.abs(side) * 0.008); // 살짝 휘고 가운데에 골이 있다
    const shade = side ? 1 : 0.86;
    tint.push(shade, shade * (0.9 + 0.08 * v), shade * (0.94 + 0.05 * v));
  }
  plume.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const petals = add(new THREE.InstancedMesh(plume, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, vertexColors: true }), COUNT));
  for (let i = 0; i < COUNT; i++) petals.setColorAt(i, new THREE.Color([0xffffff, 0xffdbe8, 0xffb9d2][i % 3]));
  const flying = []; // { start, x, y, vx, vy, vz, seed }
  const spot = new THREE.Object3D();

  // ── 무대 조명: 위에서 내려오는 옅은 빛기둥과 바닥의 둥근 빛 ──
  const lamp = { value: 0 }, light = (geometry, shape) => add(new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { lamp },
    vertexShader: 'varying vec2 at; varying vec3 n, v; void main() { at = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec2 at; varying vec3 n, v; uniform float lamp; void main() { ${shape} gl_FragColor = vec4(1.0, 0.95, 0.9, a * lamp); }`,
  })));
  const beam = light(new THREE.CylinderGeometry(0.3, 1.15, 4.6, 48, 1, true).translate(0, 2.3, 0), 'float a = 0.2 * pow(abs(dot(normalize(n), normalize(v))), 1.5) * mix(0.35, 1.0, at.y);');
  const pool = light(new THREE.CircleGeometry(1.2, 48).rotateX(-Math.PI / 2).translate(0, 0.025, 0), 'float a = 0.5 * smoothstep(0.5, 0.36, length(at - 0.5));');

  return {
    start() {
      root.visible = true;
      flying.length = 0;
      satin.opacity = lamp.value = 0;
    },
    stop() { root.visible = false; },
    // 몸을 감싸는 리본. power: 0이면 안 보인다, turn: 몸이 돈 각도
    whirl(x, y, turn, power, facing) {
      ribbons.visible = power > 0.01;
      ribbons.position.set(x, y, 0);
      ribbons.rotation.y = facing * turn * 0.8;
      ribbons.scale.set(facing * (0.75 + 0.3 * power), 0.7 + 0.3 * power, 0.75 + 0.3 * power);
      satin.opacity = power;
    },
    // 조명이 x를 따라간다
    shine(x, power) {
      lamp.value = power;
      beam.visible = pool.visible = power > 0.01;
      beam.position.x = pool.position.x = x;
    },
    // (x, y)에서 꽃잎이 count개 피어오른다
    shed(x, y, t, count) {
      for (let i = 0; i < count && flying.length < COUNT; i++) {
        const a = flying.length * 2.4, out = 0.7 + Math.random() * 1.9;
        flying.push({ start: t + i * 7, x: x + Math.cos(a) * 0.25, y: y + (Math.random() - 0.5) * 0.9, vx: Math.cos(a) * out, vy: 0.8 + Math.random() * 1.9, vz: Math.sin(a) * out, seed: Math.random() * 9 });
      }
    },
    // left: 남은 정도. 0에 가까우면 작아져서 사라진다
    fly(t, left) {
      for (let i = 0; i < COUNT; i++) {
        const f = flying[i], s = f ? (t - f.start) / 1000 : -1;
        if (s < 0) spot.scale.setScalar(0);
        else { // 확 퍼졌다가 공기를 타고 흔들리며 내려온다
          const slow = (1 - Math.exp(-3.4 * s)) / 3.4, sway = Math.sin(s * 3.6 + f.seed);
          spot.position.set(f.x + f.vx * slow + sway * 0.12 * clamp(s * 2), Math.max(0.04, f.y + f.vy * slow - 0.62 * s), f.vz * slow + 0.25 * Math.sign(f.vz) * slow);
          const lying = spot.position.y <= 0.041 ? 0 : 1;
          spot.rotation.set(1.2 + 0.5 * sway * lying, f.seed + s * 1.4 * lying, 0.8 * sway * lying);
          spot.scale.setScalar(clamp(s * 9) * clamp(left) * (0.75 + (i % 4) * 0.16));
        }
        spot.updateMatrix();
        petals.setMatrixAt(i, spot.matrix);
      }
      petals.instanceMatrix.needsUpdate = true;
    },
  };
}
