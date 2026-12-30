'use strict';
// 양형우가 영역 전개를 하는 동안 쓰고 있는 남색 헤드셋.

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
