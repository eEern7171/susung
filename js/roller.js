'use strict';
// 천재영의 인간 롤러에 쓰는 아령: 굴러가는 원판 두 개와 양쪽으로 튀어나온 손잡이, 바퀴에서 이는 먼지.
function buildRoller(THREE, scene, order) {
  const R = 0.19, HALF = 0.56;
  const root = new THREE.Group(), wheel = new THREE.Group();
  root.visible = false;
  root.add(wheel);
  const black = new THREE.MeshStandardMaterial({ color: 0x1d1e22, roughness: 0.6 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd8321f, roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.35, metalness: 0.5 });
  // 축이 z 방향(좌우)을 향하는 원기둥
  const drum = (r, long, z, material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, long, 28).rotateX(Math.PI / 2), material);
    mesh.position.z = z;
    mesh.castShadow = true;
    wheel.add(mesh);
  };
  drum(0.03, HALF * 2, 0, steel);
  for (const side of [-1, 1]) {
    drum(R, 0.075, side * 0.13, black);
    drum(R * 0.72, 0.085, side * 0.13, red);
    drum(R * 0.52, 0.095, side * 0.13, black);
    drum(0.065, 0.06, side * 0.215, red); // 원판을 조이는 빨간 나사
    // 도는 것이 보이게 원판 옆면에 흰 점을 찍는다
    for (const a of [0, 2.1, 4.2]) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), new THREE.MeshBasicMaterial({ color: 0xe9e9ee, side: THREE.DoubleSide }));
      dot.position.set(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, side * 0.17);
      wheel.add(dot);
    }
  }
  const dust = Array.from({ length: 12 }, () => {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xe6e2d8, transparent: true, depthWrite: false }));
    puff.renderOrder = order;
    puff.visible = false;
    puff.userData.age = 1;
    scene.add(puff);
    return puff;
  });
  let next = 0;
  root.traverse((o) => { if (o.isGroup) o.renderOrder = 2; });
  scene.add(root);
  return {
    R,
    HALF,
    show(on) { root.visible = on; },
    // x: 축의 자리, lift: 바닥에서 뜬 높이
    place(x, lift = 0) {
      root.position.set(x, R + lift, 0);
      wheel.rotation.z = -x / R;
    },
    puff(x, z, away) {
      const puff = dust[next++ % dust.length];
      Object.assign(puff.userData, { age: 0, x, z, away });
    },
    // gap: 지난 시간(초)
    draw(gap) {
      for (const puff of dust) {
        const d = puff.userData;
        d.age = Math.min(1, d.age + gap / 0.5);
        puff.visible = d.age < 1;
        puff.position.set(d.x + d.away * d.age * 0.7, 0.08 + d.age * 0.28, d.z);
        puff.scale.setScalar(0.5 + d.age * 1.6);
        puff.material.opacity = 0.5 * (1 - d.age);
      }
    },
    stop() {
      root.visible = false;
      for (const puff of dust) { puff.visible = false; puff.userData.age = 1; }
    },
  };
}
