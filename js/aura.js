'use strict';
// 잭팟 동안 몸에서 피어오르는 초록 아우라. 몸 뒤의 불꽃, 몸 앞에 옅게 스치는 결, 떠오르는 빛 조각으로 만든다.
function buildAura(THREE, scene, order, height) {
  const WIDE = 2.7, TALL = 3.7, LOW = 0.18; // 불꽃 판의 크기와, 바닥 아래로 내려간 만큼
  const root = new THREE.Group(), clock = { value: 0 }, power = { value: 0 };
  root.visible = false;
  root.scale.setScalar(height);
  scene.add(root);

  const flame = (veil) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL).translate(0, TALL / 2 - LOW, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { clock, power, veil: { value: veil } },
      vertexShader: `varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec2 at; uniform float clock, power, veil;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          float t = clock, x = at.x + (noise(vec2(at.y * 1.6 - t * 2.2, 3.0)) - 0.5) * 0.2 * smoothstep(0.3, 2.4, at.y);
          float lick = noise(vec2(x * 3.4, at.y * 1.25 - t * 3.0)) * 0.65 + noise(vec2(x * 7.5 + 9.0, at.y * 2.6 - t * 4.6)) * 0.35;
          // 몸의 굵기: 다리 → 몸통. 위쪽은 불꽃 혀가 저마다 다른 높이로 솟는다
          float body = mix(0.34, 0.5, smoothstep(0.4, 1.3, at.y));
          float reach = mix(0.06, 0.66, lick * lick * 1.3) * mix(0.7, 1.0, smoothstep(0.0, 1.0, at.y));
          float tongue = noise(vec2(x * 5.2 + 20.0, t * 2.1)) * 0.75 + noise(vec2(x * 11.0, t * 3.7)) * 0.25;
          float top = 2.15 - 0.75 * x * x + 1.5 * tongue * tongue;
          float f = min(1.0 - (abs(x) - body) / reach, (top - at.y) / 0.6);
          f *= smoothstep(-0.16, 0.22, at.y);
          float edge = smoothstep(0.0, 0.16, f), hot = smoothstep(0.25, 1.0, f);
          vec3 color = mix(vec3(0.02, 0.62, 0.2), vec3(0.16, 0.96, 0.36), smoothstep(0.05, 0.45, f));
          color = mix(color, vec3(0.8, 1.0, 0.76), hot * smoothstep(0.35, 0.7, lick) * 0.85);
          float alpha = edge * mix(0.62, 0.8, hot);
          if (veil > 0.5) alpha = edge * smoothstep(0.6, 0.8, lick) * 0.3; // 몸 앞에는 가는 결만
          gl_FragColor = vec4(color, alpha * power);
        }`,
    }));
    m.renderOrder = order;
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const back = flame(0), front = flame(1);

  const COUNT = 16, spot = new THREE.Object3D();
  const motes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.035), new THREE.MeshBasicMaterial({ color: 0x5dff8c, toneMapped: false, transparent: true, depthWrite: false }), COUNT);
  motes.renderOrder = order;
  motes.frustumCulled = false;
  root.add(motes);

  let on = false, last = 0;
  const side = new THREE.Vector3();
  return {
    root,
    set(value) { on = value; },
    clear() { on = root.visible = false; power.value = 0; }, // 바로 끈다
    // at: 발이 있어야 할 자리, calm: 움직임 줄이기
    update(time, at, camera, calm) {
      const gap = Math.min(0.1, Math.max(0, time - last));
      last = time;
      power.value = Math.max(0, Math.min(1, power.value + (on ? gap / 0.45 : -gap / 0.6)));
      root.visible = power.value > 0;
      if (!root.visible) return;
      clock.value = calm ? 1 : time % 1000;
      root.position.copy(at);
      side.set(camera.position.x - at.x, 0, camera.position.z - at.z).normalize();
      const angle = Math.atan2(side.x, side.z);
      back.rotation.y = front.rotation.y = angle; // 늘 화면을 바라본다
      back.position.copy(side).multiplyScalar(-0.45);
      front.position.copy(side).multiplyScalar(0.5);
      motes.visible = !calm;
      for (let i = 0; i < COUNT; i++) {
        const k = (time * (0.42 + (i % 5) * 0.06) + i * 0.37) % 1, a = i * 2.4 + time * 0.5, r = 0.5 + (i % 4) * 0.11;
        spot.position.set(Math.cos(a) * r, 0.1 + k * 2.7, Math.sin(a) * r);
        spot.scale.setScalar(Math.sin(k * Math.PI) * power.value * (0.7 + (i % 3) * 0.35));
        spot.rotation.y = time * 3 + i;
        spot.updateMatrix();
        motes.setMatrixAt(i, spot.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    },
  };
}
