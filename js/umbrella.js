'use strict';
// 유경빈의 응수: 접은 장우산과, 찌를 때 뻗어 나가는 빛줄기
function buildUmbrella(THREE, scene, order) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const add = (geometry, options, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial(options));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };
  const metal = { color: 0xd9dee6, metalness: 0.7, roughness: 0.28 }, wood = { color: 0x8a5426, roughness: 0.5 };
  // 손(z = 0)에서 끝(z = TIP)으로 뻗는다
  const TIP = 1.02, along = (g) => g.rotateX(Math.PI / 2);
  // 접힌 천: 주름이 8갈래로 잡혀 있다
  const cloth = along(new THREE.LatheGeometry([[0.018, 0.1], [0.052, 0.13], [0.066, 0.24], [0.06, 0.45], [0.044, 0.68], [0.026, 0.86], [0.012, 0.9]].map(([r, y]) => new THREE.Vector2(r, y)), 64));
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + 0.2 * Math.cos(a * 8 + p.getZ(i) * 5);
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  cloth.computeVertexNormals();
  add(cloth, { color: 0x27407f, roughness: 0.62, side: THREE.DoubleSide });
  add(new THREE.TorusGeometry(0.064, 0.011, 8, 28), { color: 0x101a38, roughness: 0.6 }, 0, 0, 0.32); // 묶는 끈
  add(along(new THREE.CylinderGeometry(0.013, 0.013, 1.02, 14)), metal, 0, 0, 0.42);
  add(along(new THREE.ConeGeometry(0.02, 0.13, 16)), metal, 0, 0, TIP - 0.065);
  add(along(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 16)), wood, 0, 0, -0.02);
  add(new THREE.TorusGeometry(0.066, 0.025, 12, 24, Math.PI).rotateY(Math.PI / 2).rotateX(-Math.PI / 2), wood, 0, -0.066, -0.14); // 갈고리 손잡이

  // 찌르는 길을 따라 뻗는 빛줄기
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { power: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 at; uniform float power;
      void main() {
        float wide = pow(at.x, 0.8) * (1.0 - smoothstep(0.9, 1.0, at.x)), d = abs(at.y - 0.5) * 2.0;
        float body = 1.0 - smoothstep(wide * 0.35, wide, d), core = 1.0 - smoothstep(wide * 0.1, wide * 0.3, d);
        gl_FragColor = vec4(mix(vec3(0.45, 0.68, 1.0), vec3(1.0), core), power * (0.75 * body + 0.25 * core) * smoothstep(0.0, 0.25, at.x));
      }`,
  }));
  streak.renderOrder = order;
  streak.visible = false;
  streak.frustumCulled = false;
  scene.add(streak);
  const way = new THREE.Vector3();
  return {
    TIP,
    // hand: 쥔 손, pitch: 위로 든 각도, spin: 손에서 돌린 각도, size: 0이면 안 보인다
    hold(hand, facing, pitch, size = 1, spin = 0) {
      root.visible = size > 0.01;
      root.position.copy(hand);
      way.set(facing * Math.cos(pitch), Math.sin(pitch), 0).add(hand);
      root.lookAt(way);
      root.rotateZ(spin);
      root.scale.setScalar(Math.max(0.01, size));
    },
    // tip: 우산 끝, power: 1에서 0으로 옅어진다
    trail(hand, facing, power, length) {
      streak.visible = power > 0.01;
      streak.position.set(hand.x + facing * (TIP + 0.22 - length / 2), hand.y, hand.z + 0.02);
      streak.rotation.set(0, facing > 0 ? 0 : Math.PI, 0);
      streak.scale.set(length, 0.3, 1);
      streak.material.uniforms.power.value = power;
    },
    stop() { root.visible = streak.visible = false; },
  };
}
