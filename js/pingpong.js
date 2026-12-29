'use strict';
// 임용현의 탁구채와 탁구공.
// 탁구채는 오른손에 붙어서 팔이 뻗는 쪽(아래팔의 -Y)으로 길게 나온다.
function buildRacket(THREE, fore, hand) {
  const group = new THREE.Group();
  const paint = (color, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
  const add = (geometry, material, y, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const wood = paint(0xc99758), blade = new THREE.CylinderGeometry(0.17, 0.17, 0.016, 32).rotateX(Math.PI / 2), rubber = new THREE.CylinderGeometry(0.163, 0.163, 0.012, 32).rotateX(Math.PI / 2);
  add(new THREE.BoxGeometry(0.052, 0.24, 0.036), wood, -0.05);
  add(blade, wood, -0.3);
  add(rubber, paint(0xd8262f, 0.75), -0.3, -0.014); // 치는 쪽
  add(rubber, paint(0x1a1b20, 0.75), -0.3, 0.014);
  group.position.copy(hand.position);
  group.visible = false;
  fore.add(group);
  return {
    // size: 0이면 숨긴다
    show(size) {
      group.visible = size > 0.01;
      group.scale.setScalar(Math.max(0.01, size));
    },
    center: (out) => group.localToWorld(out.set(0, -0.3, 0)),
  };
}

// 탁구공의 색. orange는 스매시에 쓰는 공
const BALL_COLORS = { orange: 0xff8a1c, white: 0xffffff, yellow: 0xffd21f, red: 0xf0303a, green: 0x2fd65a };
// 탁구공과 뒤따르는 잔상
function buildBall(THREE, scene, order) {
  const RADIUS = 0.095, geometry = new THREE.SphereGeometry(RADIUS, 20, 14);
  const ball = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.45, transparent: true }));
  ball.castShadow = true;
  const tail = [0.5, 0.38, 0.27, 0.17, 0.09].map((opacity) => {
    const ghost = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0xffa347, transparent: true, opacity, depthWrite: false }));
    ghost.scale.setScalar(0.55 + opacity * 0.8);
    return ghost;
  });
  for (const mesh of [ball, ...tail]) {
    mesh.renderOrder = order;
    mesh.visible = false;
    scene.add(mesh);
  }
  return {
    // name: BALL_COLORS의 이름
    paint(name) {
      const color = BALL_COLORS[name];
      ball.material.color.setHex(color);
      ball.material.emissive.setHex(color).multiplyScalar(0.3);
      for (const ghost of tail) ghost.material.color.setHex(color);
    },
    position: ball.position,
    // 지금 자리(ball.position)에 그린다
    show(opacity = 1) {
      ball.visible = opacity > 0;
      ball.material.opacity = opacity;
      tail.forEach((ghost) => { ghost.visible = false; });
    },
    // from에서 to로 날아가는 중. t: 0 → 1, arc: 가운데가 솟는 높이
    fly(from, to, t, arc = 0) {
      const at = (mesh, k) => {
        mesh.visible = k >= 0;
        mesh.position.lerpVectors(from, to, Math.max(0, k));
        mesh.position.y += Math.sin(Math.max(0, k) * Math.PI) * arc;
      };
      ball.material.opacity = 1;
      at(ball, t);
      tail.forEach((ghost, i) => at(ghost, t - (i + 1) * 0.075));
    },
    stop() { for (const mesh of [ball, ...tail]) mesh.visible = false; },
  };
}
