'use strict';
// 타격 이펙트: 뾰족한 하얀 빛살이 사방으로 튀고, 얇은 고리와 동그란 빛이 퍼진다. 가운데부터 사라진다. 늘 카메라를 마주 본다.
function buildImpact(THREE, scene, order) {
  const root = new THREE.Group();
  root.visible = false;
  root.renderOrder = order;
  scene.add(root);
  const materials = [];
  // hole보다 안쪽은 그리지 않는다. 길이는 이펙트 크기를 1로 본 값이다.
  const hole = { value: -1 }, center = { value: root.position }, unit = { value: 1 };
  const hollow = (shader) => {
    Object.assign(shader.uniforms, { hole, center, unit });
    shader.vertexShader = 'uniform vec3 center; uniform float unit; varying float away;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\naway = distance((modelMatrix * vec4(position, 1.)).xyz, center) / unit;');
    shader.fragmentShader = 'uniform float hole; varying float away;\n' + shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= smoothstep(hole - .04, hole + .14, away);');
  };
  const add = (geometry) => {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    material.onBeforeCompile = hollow;
    materials.push(material);
    const m = new THREE.Mesh(geometry, material);
    m.renderOrder = order + materials.length * 0.01;
    root.add(m);
    return m;
  };
  // points: [x, y, 색(0~1 세 개), 진하기]
  const shape = (points, index) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([x, y]) => [x, y, 0]), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(points.flatMap(([, , c, a]) => [...c, a]), 4));
    g.setIndex(index);
    return g;
  };
  const WHITE = [1, 1, 1], EDGE = [0.62, 0.72, 0.9]; // 흰 옷 위에서도 보이게 가장자리는 살짝 푸른 회색
  // 길쭉한 마름모 빛살. x가 0에서 1까지 길이, y가 폭
  const spike = (() => {
    const fan = (grow, center, rim, alpha) => [[0.42, 0, center, 1], [-0.1 * grow, 0, rim, alpha], [0.42, 0.5 * (1 + 2 * grow), rim, alpha], [1 + 0.1 * grow, 0, rim, alpha], [0.42, -0.5 * (1 + 2 * grow), rim, alpha]];
    const index = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1];
    return shape([...fan(0.45, EDGE, EDGE, 0), ...fan(0, WHITE, WHITE, 1)], [...index, ...index.map((i) => i + 5)]);
  })();
  // 동그라미 여러 겹: [반지름, 진하기]
  const circle = (rings, color) => {
    const N = 48, points = [], index = [];
    rings.forEach(([r, a], k) => {
      for (let i = 0; i < N; i++) {
        points.push([Math.cos(i / N * Math.PI * 2) * r, Math.sin(i / N * Math.PI * 2) * r, color, a]);
        if (!k) continue;
        const n = k * N + i, m = k * N + (i + 1) % N;
        index.push(n - N, n, m - N, m - N, n, m);
      }
    });
    return shape(points, index);
  };
  const glow = add(circle([[0, 0.75], [0.3, 0.5], [0.34, 0.2], [1, 0]], WHITE));
  const ring = add(circle([[0.93, 0], [0.965, 0.9], [0.985, 0.9], [1.02, 0]], WHITE));
  const core = add(circle([[0.1, 0], [0.13, 0.95], [0.19, 0.95], [0.23, 0]], WHITE));
  // [각도(도), 시작, 길이, 폭, 늦게 나오는 정도]
  const spikes = [
    [146, -0.1, 1.75, 0.17, 0], [-38, -0.1, 1.55, 0.19, 0], // 대각선으로 길게 가르는 빛
    [92, 0.42, 1.0, 0.15, 0.05], [66, 0.4, 1.15, 0.17, 0.02], [44, 0.5, 0.6, 0.1, 0.1],
    [172, 0.4, 0.75, 0.12, 0.08], [192, 0.38, 1.0, 0.15, 0.03], [212, 0.42, 1.1, 0.16, 0], [233, 0.45, 0.6, 0.1, 0.1],
    [-62, 0.4, 1.0, 0.15, 0.04], [-84, 0.48, 0.6, 0.1, 0.1], [10, 0.5, 0.55, 0.09, 0.08],
  ].map(([degree, from, length, width, late]) => ({ mesh: add(spike), angle: degree * Math.PI / 180, from, length, width, late }));
  const dots = Array.from({ length: 9 }, (_, i) => ({ mesh: add(circle([[0, 1], [0.7, 1], [1, 0]], WHITE)), angle: i * 2.4 + 0.5, far: 0.75 + (i * 0.37) % 0.6, size: 0.025 + (i % 3) * 0.013 }));

  const clamp = (x) => Math.max(0, Math.min(1, x)), out = (x) => 1 - Math.pow(1 - clamp(x), 3);
  let lean = 0, side = 1, size = 1;
  return {
    root,
    // 새로 터뜨린다. facing 쪽으로 빛이 길게 뻗고, 매번 조금씩 기울기가 다르다.
    start(facing, scale) {
      side = facing;
      size = scale;
      lean = (Math.random() - 0.5) * 0.5;
      root.visible = true;
    },
    // t: 0에서 1까지
    draw(t, x, y, camera) {
      root.position.set(x, y, 0);
      root.quaternion.copy(camera.quaternion);
      root.scale.set(size * side, size, size);
      const gone = clamp((t - 0.26) / 0.74);
      unit.value = size;
      hole.value = gone > 0 ? 1.75 * gone * (1.5 - 0.5 * gone) : -1;
      const fade = 1 - clamp((t - 0.8) / 0.2);
      glow.scale.setScalar(0.35 + 0.6 * out(t * 3));
      glow.material.opacity = 0.9 * fade;
      ring.scale.setScalar(0.35 + 0.85 * out(t * 1.6));
      ring.material.opacity = 0.85 * fade;
      core.scale.setScalar(0.6 + 0.9 * out(t * 2));
      core.material.opacity = fade;
      for (const s of spikes) {
        // 확 뻗어 나온 뒤, 바깥으로 밀려나며 가늘어진다.
        const grow = out((t - s.late) * 6), leave = clamp((t - 0.3) / 0.7);
        const from = s.from * grow + leave * 0.35, angle = s.angle + lean;
        s.mesh.position.set(Math.cos(angle) * from, Math.sin(angle) * from, 0);
        s.mesh.rotation.z = angle;
        s.mesh.scale.set(Math.max(0.001, s.length * grow * (1 - leave * 0.1)), Math.max(0.001, s.width * grow * (1 - leave * 0.55)), 1);
        s.mesh.material.opacity = clamp(fade * 1.6);
      }
      for (const d of dots) {
        const r = d.far * (0.3 + 0.9 * out(t * 1.4));
        d.mesh.position.set(Math.cos(d.angle) * r, Math.sin(d.angle) * r, 0);
        d.mesh.scale.setScalar(d.size);
        d.mesh.material.opacity = 0.9 * fade;
      }
    },
    stop() { root.visible = false; },
  };
}
