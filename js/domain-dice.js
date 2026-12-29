'use strict';
// 임용현의 주사위 영역: 하얀 공간에 하얀 기계들이 둥글게 서 있다.
// 펼칠 때는 양옆에 끝없이 늘어선 기계 사이를 달리다가, 검은 속도선을 타고 아래로 떨어진다.
function buildDiceDomain(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  let sky, ring, floor, tunnel, rows, lines;
  const GAP = 2.1, LINES = 70; // GAP: 줄지어 선 기계 사이의 간격, LINES: 속도선이 되풀이되는 길이

  // 기계 하나를 이루는 상자들: [가로, 높이, 깊이, x, y, z, 재질]. 앞은 +Z
  const PARTS = [
    [1.3, 0.2, 1.25, 0, 0.1, 0, 'dark'], [1.12, 0.2, 1.08, 0, 0.3, 0, 'dark'],
    [0.98, 1.95, 0.8, 0, 1.36, 0, 'body'], [1.16, 1.5, 0.6, 0, 1.5, -0.12, 'body'], [0.66, 1.2, 0.98, 0, 1.75, 0, 'body'],
    [1.2, 0.5, 0.3, 0, 1.3, -0.1, 'dark'], [0.38, 0.32, 0.02, 0, 1.98, 0.5, 'screen'],
  ];
  const materials = {
    body: new THREE.MeshStandardMaterial({ color: 0xe9e8ee, roughness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.5 }),
    screen: new THREE.MeshBasicMaterial({ color: 0x07090d }),
  };
  // spots: 기계마다 놓을 자리(Matrix4)
  function machines(spots) {
    const group = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), part = new THREE.Matrix4(), place = new THREE.Matrix4();
    for (const [w, h, d, x, y, z, paint] of PARTS) {
      const mesh = new THREE.InstancedMesh(box, materials[paint], spots.length);
      part.makeScale(w, h, d).setPosition(x, y, z);
      spots.forEach((spot, i) => mesh.setMatrixAt(i, place.multiplyMatrices(spot, part)));
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    return group;
  }

  function build() {
    sky = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf7f7f8, side: THREE.BackSide, depthWrite: false, toneMapped: false }));
    sky.renderOrder = -1;
    root.add(sky);

    const spots = [], turn = new THREE.Matrix4(), at = new THREE.Matrix4();
    for (let i = 0; i < 14; i++) {
      const a = (i + 0.5) / 14 * Math.PI * 2;
      spots.push(new THREE.Matrix4().multiplyMatrices(turn.makeRotationY(a), at.makeTranslation(0, 0, -9.5)));
    }
    ring = machines(spots);
    floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    root.add(ring, floor);

    // 달리는 길. 카메라가 원점이고 앞은 -Z다.
    tunnel = new THREE.Group();
    const lane = [];
    for (const side of [-1, 1]) for (const y of [-4.6, -1.9, 0.8, 3.5]) for (let i = 0; i < 44; i++) {
      const spot = new THREE.Matrix4().makeRotationY(-side * Math.PI / 2);
      lane.push(spot.setPosition(side * (6.2 + Math.abs(y + 0.6) * 0.25), y - 0.6, 6 - i * GAP));
    }
    rows = machines(lane);
    const count = 150, streak = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), count * 2);
    const m = new THREE.Matrix4(), color = new THREE.Color(), spin = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = 2.6 + Math.random() * 6, long = 6 + Math.random() * 16, wide = Math.random() ** 4 * 0.3 + 0.022;
      const z = -Math.random() * LINES, shade = Math.random() < 0.6 ? 0.02 : 0.45 + Math.random() * 0.4;
      for (const k of [0, 1]) {
        m.makeScale(wide, 0.012, long).setPosition(0, r, z - k * LINES + LINES * 0.5);
        streak.setMatrixAt(i * 2 + k, m.premultiply(spin.makeRotationZ(a)));
        streak.setColorAt(i * 2 + k, color.setScalar(shade));
      }
    }
    streak.frustumCulled = false;
    lines = streak;
    tunnel.add(rows, lines);
    tunnel.visible = false;
    root.add(tunnel);
  }

  const tilt = new THREE.Quaternion(), euler = new THREE.Euler();
  return {
    get open() { return root.visible; },
    prepare() {
      if (ring) return false;
      build();
      return true;
    },
    show(on) {
      if (on && !ring) build();
      root.visible = on;
      if (!on) return;
      tunnel.visible = false;
      ring.visible = floor.visible = true;
      ring.position.y = 0;
    },
    // 달리고 떨어지는 장면. time: 흐른 시간(초), dive: 앞을 보다가(0) 아래로 떨어지는(1) 정도, lane: 양옆의 기계가 보이는지
    fly(time, dive, lane, camera) {
      tunnel.visible = true;
      ring.visible = floor.visible = false;
      rows.visible = lane;
      rows.position.z = (time * 34) % GAP;
      lines.position.z = (time * 95) % LINES;
      tunnel.position.copy(camera.position);
      tunnel.quaternion.copy(camera.quaternion).multiply(tilt.setFromEuler(euler.set(-dive * 1.62, 0, -Math.sin(dive * Math.PI) * 0.5)));
    },
    // 다 떨어진 뒤 아래에서 기계들이 올라온다. k: 0 → 1
    land(k) {
      tunnel.visible = false;
      ring.visible = true;
      floor.visible = k > 0.6;
      ring.position.y = -7 * (1 - k) ** 3;
    },
    update(camera) { if (root.visible) sky.position.copy(camera.position); },
  };
}
