'use strict';
// 임용현의 트리플악셀에 쓰는 얼음 이펙트: 몸을 감싸고 도는 띠, 바닥에 남는 스케이트 자국, 튀는 얼음 조각.
function buildAxel(THREE, scene, order) {
  const root = new THREE.Group(), ribbons = new THREE.Group();
  root.visible = false;
  root.add(ribbons);
  scene.add(root);
  const add = (geometry, material, parent = root) => {
    const m = new THREE.Mesh(geometry, material);
    m.renderOrder = order;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  };
  const glass = (options) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...options });

  // ── 띠: 앞은 하얗고 넓고, 뒤로 갈수록 푸르고 가늘어지며 사라진다 ──
  const band = (radius, y, rise, reach, width) => {
    const N = 40, position = [], color = [], index = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N, a = -k * reach, half = width / 2 * Math.pow(1 - k, 0.6) * Math.min(1, k * 12 + 0.15);
      const r = radius * (1 + 0.12 * k), glow = Math.pow(1 - k, 1.3);
      for (const s of [-1, 1]) {
        position.push(Math.sin(a) * r, y - rise * k + s * half, Math.cos(a) * r);
        color.push(0.2 + 0.68 * glow * glow, 0.62 + 0.32 * glow, 1, Math.pow(1 - k, 0.8));
      }
      if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    g.setIndex(index);
    return g;
  };
  const silk = glass({ vertexColors: true });
  [[0.5, 0.38, 0.22, 4.2, 0.16, 0.4], [0.64, 0.84, 0.3, 4.8, 0.25, 2.6], [0.58, 1.32, 0.26, 4.2, 0.17, 4.6], [0.44, 1.76, 0.18, 3.6, 0.11, 1.5]].forEach(([r, y, rise, reach, width, from]) => {
    add(band(r, y, rise, reach, width), silk, ribbons).rotation.y = from;
  });

  // ── 바닥에 남는 자국 ──
  const cuts = [0, 1].map(() => add(new THREE.PlaneGeometry(1, 0.05).rotateX(-Math.PI / 2).translate(0.5, 0, 0), glass({ color: 0x8fdcff })));
  // ── 얼음 조각 ──
  const chips = Array.from({ length: 18 }, (_, i) => {
    const m = add(new THREE.TetrahedronGeometry(0.028 + (i % 4) * 0.012), glass({ color: i % 3 ? 0xd9f5ff : 0x7fd2ff }));
    m.visible = false;
    return m;
  });
  const sprays = []; // { x, start, way, chips, throws }

  return {
    start() {
      root.visible = true;
      sprays.length = 0;
      for (const m of [...cuts, ...chips]) m.visible = false;
      silk.opacity = 0;
    },
    stop() { root.visible = false; },
    // 몸을 감싸는 띠. power: 0이면 안 보인다, turn: 몸이 돈 각도
    whirl(x, y, turn, power, facing) {
      ribbons.visible = power > 0.01;
      ribbons.position.set(x, y, 0);
      ribbons.rotation.y = facing * turn;
      ribbons.scale.set(facing * (0.8 + 0.25 * power), 1, 0.8 + 0.25 * power);
      silk.opacity = power;
    },
    // i번째 자국: from에서 to까지, opacity로 옅어진다
    cut(i, from, to, opacity) {
      const m = cuts[i];
      m.visible = opacity > 0.01 && Math.abs(to - from) > 0.01;
      m.position.set(from, 0.02 + i * 0.002, 0);
      m.scale.x = to - from;
      m.material.opacity = opacity;
    },
    // x에서 얼음 조각을 튀긴다. way: 날아가는 쪽
    spray(x, t, way, count) {
      const free = chips.filter((c) => !sprays.some((s) => s.chips.includes(c))).slice(0, count);
      sprays.push({ x, start: t, chips: free, throws: free.map(() => [way * (0.4 + Math.random() * 1.8), 1.2 + Math.random() * 2, (Math.random() - 0.5) * 2.4]) });
    },
    fly(t) {
      for (const { x, start, chips: bits, throws } of sprays) bits.forEach((bit, i) => {
        const s = (t - start) / 1000, [vx, vy, vz] = throws[i];
        bit.visible = s >= 0 && s < 0.7;
        bit.position.set(x + vx * s, Math.max(0.03, 0.06 + vy * s - 4.9 * s * s), vz * s);
        bit.rotation.set(s * 9 + i, s * 7, 0);
        bit.material.opacity = Math.min(1, (0.7 - s) * 3);
      });
    },
  };
}
