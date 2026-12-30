'use strict';
// 유경빈의 깨물기: 작은 이빨이 앙 다물렸다 벌어지고, 빨간 방울이 튄다. 방울은 출혈로 다칠 때도 쓴다.
function buildGnaw(THREE, scene, order) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const paint = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

  // 턱 하나: 얇은 잇몸에 뾰족한 이빨이 가운데를 향해 나 있다. 아래턱은 뒤집어서 쓴다.
  const WIDE = 0.36, TEETH = 5;
  const arch = (x, high) => high * Math.sqrt(Math.max(0, 1 - (x / WIDE) ** 2));
  const shapeOf = (points) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));
  const line = Array.from({ length: 25 }, (_, i) => (i / 24 * 2 - 1) * WIDE);
  const gum = shapeOf([...line.map((x) => [x, 0.05 + arch(x, 0.13)]), ...[...line].reverse().map((x) => [x, 0.05 + arch(x, 0.05)])]);
  const tooth = (i, grow) => {
    const x = ((i + 0.5) / TEETH * 2 - 1) * WIDE * 0.9, half = WIDE * 0.9 / TEETH * 0.86 + grow, long = i % 4 ? 0.13 : 0.17, top = 0.05 + arch(x, 0.08); // 양 끝은 송곳니라 길다
    return shapeOf([[x - half, top + grow], [x + half, top + grow], [x + half * 0.75, top - long * 0.45], [x, top - long - grow * 2.2], [x - half * 0.75, top - long * 0.45]]);
  };
  const jaws = [1, -1].map((side) => {
    const jaw = new THREE.Group(), add = (shape, color, late) => { const mesh = new THREE.Mesh(shape, paint(color)); mesh.renderOrder = order + late; jaw.add(mesh); };
    add(gum, 0x7d1226, 1);
    for (let i = 0; i < TEETH; i++) {
      add(tooth(i, 0.014), 0x2a0509, 2);
      add(tooth(i, 0), 0xffffff, 3);
    }
    jaw.scale.y = side;
    root.add(jaw);
    return { jaw, side };
  });

  const drops = Array.from({ length: 24 }, (_, i) => {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), paint(i % 3 ? 0xd81e34 : 0xff5264));
    drop.material.depthTest = true;
    drop.renderOrder = order;
    drop.visible = false;
    scene.add(drop);
    return { drop, turn: i * 2.4, fast: 0.5 + (i * 0.37 % 1) * 0.8, size: 0.028 + (i * 0.61 % 1) * 0.034 };
  });
  const from = new THREE.Vector3();
  let away = 1, many = 0;
  const END = 760;
  return {
    END,
    // open: 벌린 정도(0이면 다문 것), power: 진하기
    bite(x, y, open, power, camera) {
      root.visible = power > 0;
      if (!root.visible) return;
      root.position.set(x, y, 0);
      root.quaternion.copy(camera.quaternion);
      for (const { jaw, side } of jaws) {
        jaw.position.y = side * (open * 0.2 + 0.012);
        for (const mesh of jaw.children) mesh.material.opacity = power;
      }
    },
    hide() { root.visible = false; },
    // side: 방울이 튀는 쪽, count: 방울의 수
    splash(x, y, side, count) {
      from.set(x, y, 0);
      away = side;
      many = Math.min(count, drops.length);
    },
    draw(ms) {
      const t = ms / 1000;
      drops.forEach(({ drop, turn, fast, size }, i) => {
        drop.visible = i < many && ms < END;
        if (!drop.visible) return;
        drop.position.set(from.x + (away * 0.9 + Math.cos(turn) * 1.3) * fast * t, from.y + (1.5 + Math.sin(turn) * 0.9) * fast * t - 4.6 * t * t, from.z + Math.sin(turn * 1.7) * 1.2 * fast * t);
        if (drop.position.y < 0.03) drop.position.y = 0.03;
        drop.scale.set(size, size * (1 + Math.min(1, t * 2) * 0.5), size);
        drop.material.opacity = Math.min(1, (END - ms) / 200);
      });
    },
    stop() {
      root.visible = false;
      many = 0;
      for (const { drop } of drops) drop.visible = false;
    },
  };
}
