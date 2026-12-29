'use strict';
// 양형우의 대폭발: 받은 피해가 붉은 상처 조각이 되어 머리 위로 모이고, 커다란 구슬이 되어 날아가 터진다.
function buildPayback(THREE, scene, order) {
  const root = new THREE.Group(), clock = { value: 0 };
  root.visible = false;
  scene.add(root);
  const clamp = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };

  // 속은 하얗게 달아오르고 겉은 붉게 일렁이는 구슬
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { clock },
    vertexShader: 'varying vec3 n, v, p; void main() { p = position; vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
    fragmentShader: `
      varying vec3 n, v, p; uniform float clock;
      void main() {
        float face = clamp(dot(normalize(n), normalize(v)), 0.0, 1.0);
        vec3 q = p * 3.2 + vec3(0.0, clock * 1.6, clock);
        float swirl = sin(q.x * 1.7 + sin(q.y * 1.9 + clock * 3.0) * 1.6) * sin(q.z * 1.5 + sin(q.x * 1.3) * 1.4 - clock * 2.0);
        float heat = clamp(face * 1.15 + swirl * 0.28 - 0.1, 0.0, 1.0);
        vec3 color = mix(vec3(0.5, 0.0, 0.05), vec3(1.0, 0.16, 0.08), smoothstep(0.05, 0.4, heat));
        color = mix(color, vec3(1.0, 0.66, 0.2), smoothstep(0.45, 0.75, heat));
        color = mix(color, vec3(1.0, 0.97, 0.88), smoothstep(0.78, 1.0, heat));
        gl_FragColor = vec4(color, smoothstep(0.0, 0.32, face));
      }`,
  }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 at; void main() { float r = length(at); gl_FragColor = vec4(1.0, 0.2, 0.1, 0.75 * pow(max(0.0, 1.0 - r), 1.7)); }',
  }));

  // 상처처럼 양 끝이 뾰족한 붉은 조각
  const COUNT = 30, sliver = new THREE.OctahedronGeometry(1).scale(0.026, 0.026, 0.2);
  const shards = new THREE.InstancedMesh(sliver, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false }), COUNT);
  for (let i = 0; i < COUNT; i++) shards.setColorAt(i, new THREE.Color([0xff2b2b, 0xc4001d, 0xff7a3d][i % 3]));
  [halo, ball, shards].forEach((m, i) => { m.renderOrder = order + (i === 1 ? 1 : 0); m.frustumCulled = false; root.add(m); });

  const spot = new THREE.Object3D(), next = new THREE.Vector3();
  const put = (i, at, ahead, size) => {
    spot.position.copy(at);
    if (ahead.distanceToSquared(at) > 1e-8) spot.lookAt(ahead);
    spot.scale.setScalar(size);
    spot.updateMatrix();
    shards.setMatrixAt(i, spot.matrix);
  };
  const seat = (at, size, camera) => {
    ball.position.copy(at);
    ball.scale.setScalar(Math.max(0.001, size));
    halo.position.copy(at);
    halo.scale.setScalar(Math.max(0.001, size * 2.1));
    halo.quaternion.copy(camera.quaternion);
  };
  const at = new THREE.Vector3(), top = new THREE.Vector3(), a = new THREE.Vector3();
  // i번째 조각이 몸에서 나와 구슬로 빨려 들어가는 길
  const path = (i, k, x, out) => {
    const turn = i * 2.4 + k * 3.2, r = (0.34 + 0.75 * Math.sin(clamp(k) * Math.PI) * (0.6 + (i % 4) * 0.2)) * (1 - clamp(k) ** 3), y = 0.45 + (i * 0.37 % 1) * 1.25;
    return out.set(x + Math.cos(turn) * r, y + (top.y - y) * smooth(k), Math.sin(turn) * r);
  };
  let size = 1;
  return {
    // power: 0~1, 돌려주는 피해가 클수록 구슬이 크다
    start(x, y, power) {
      size = 0.36 + 0.28 * clamp(power);
      top.set(x, y + size, 0);
      root.visible = ball.visible = halo.visible = true;
    },
    gather(t, time, camera) {
      clock.value = time % 1000;
      let taken = 0;
      for (let i = 0; i < COUNT; i++) {
        const k = (t - i / COUNT * 0.55) / 0.4;
        if (k >= 1) taken++;
        path(i, k, top.x, a);
        path(i, k + 0.03, top.x, next);
        put(i, a, next, k <= 0 || k >= 1 ? 0 : 0.5 + 0.8 * Math.sin(k * Math.PI));
      }
      shards.instanceMatrix.needsUpdate = true;
      const grown = clamp((t - 0.3) / 0.65);
      seat(top, size * smooth(grown) * (1 + 0.05 * Math.sin(time * 26)) * (0.85 + 0.15 * taken / COUNT), camera);
    },
    fly(t, x, y, time, camera) {
      clock.value = time % 1000;
      const spotAt = (k, out) => out.set(top.x + (x - top.x) * k, top.y + (y - top.y) * k * k, 0);
      seat(spotAt(t, at), size * (1 - 0.12 * t), camera);
      for (let i = 0; i < COUNT; i++) { // 뒤로 흩날리는 꼬리
        const k = t - 0.04 - i / COUNT * 0.34, w = i * 2.4 + t * 9, r = size * (0.75 - 0.5 * i / COUNT);
        if (k <= 0) { put(i, at, at, 0); continue; }
        spotAt(k, a);
        a.y += Math.cos(w) * r;
        a.z += Math.sin(w) * r;
        put(i, a, at, 1.5 * (1 - i / COUNT));
      }
      shards.instanceMatrix.needsUpdate = true;
    },
    // 맞은 자리에서 사방으로 튄다
    burst(t, x, y) {
      ball.visible = halo.visible = false;
      const far = (1 - (1 - t) ** 3) * (1.5 + size * 1.6);
      for (let i = 0; i < COUNT; i++) {
        const up = 1 - 2 * (i + 0.5) / COUNT, turn = i * 2.4, flat = Math.sqrt(1 - up * up), r = 0.25 + far * (0.6 + (i % 5) * 0.12);
        a.set(x + Math.cos(turn) * flat * r, Math.max(0.05, y + up * r - 0.7 * t * t), Math.sin(turn) * flat * r);
        next.set(x, y, 0);
        put(i, a, next, 2.2 * (1 - t) ** 0.8);
      }
      shards.instanceMatrix.needsUpdate = true;
    },
    stop() { root.visible = false; },
  };
}
