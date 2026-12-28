'use strict';
// 앞머리 가닥: [방향, 내려오는 깊이, 폭, 옆으로 휘는 정도]
const DEFAULT_FRINGE = [[-0.72, 1.5, 0.036, 0.1], [-0.46, 1.42, 0.034, 0.14], [-0.2, 1.36, 0.03, -0.1],
  [0.05, 1.45, 0.028, 0.16], [0.3, 1.32, 0.033, -0.12], [0.52, 1.46, 0.034, 0.1], [0.78, 1.52, 0.037, -0.08]];
// 머리카락: 정수리에서 흘러내리는 머리 가닥을 하나의 모양으로 합쳐서 만든다. 앞은 +z 방향이다.
// style: seed 가닥의 배치, color 색, length 내려오는 길이, lift 부푼 정도, flick 끝이 뻗친 정도, fringe 앞머리
function buildHair(THREE, headRadius, style) {
  const { seed: start = 11, color = [0.030, 0.026, 0.030], length = 1, lift: puff = 1, flick: wild = 1, fringe = DEFAULT_FRINGE, rise = 0.085, wave = 0 } = style;
  const positions = [], colors = [], index = [];
  let seed = start;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => a + (b - a) * random();
  const at = (theta, phi, r) => new THREE.Vector3(
    Math.sin(theta) * Math.sin(phi) * r, Math.cos(theta) * r, Math.sin(theta) * Math.cos(phi) * r);
  // 방향(0 앞, π 뒤)마다 머리카락이 내려오는 깊이
  const hairline = (phi) => {
    const back = (1 - Math.cos(phi)) / 2;
    return (1.1 + 1.05 * Math.pow(back, 0.55)) * length;
  };
  const push = (v, shade) => {
    positions.push(v.x, v.y, v.z);
    colors.push(...color.map((c) => c * shade));
    return positions.length / 3 - 1;
  };

  // 가닥 사이로 살이 보이지 않게 받쳐 주는 속머리
  const AROUND = 40, DOWN = 10;
  for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= AROUND; i++) {
    const phi = (i / AROUND) * Math.PI * 2;
    push(at(hairline(phi) * 0.93 * (j / DOWN), phi, headRadius * (1.05 - 0.035 * Math.pow(j / DOWN, 3))), 0.7);
    if (i < AROUND && j < DOWN) {
      const a = j * (AROUND + 1) + i, b = a + AROUND + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  // 끝으로 갈수록 가늘어지는 납작한 가닥
  const STEPS = 9, SIDES = 6;
  function lock(phi, from, to, width, lift, swirl, flick) {
    const shade = between(0.75, 1.5);
    const path = (t) => at(from + (to - from) * t, phi + swirl * t * t + wave * Math.sin(t * Math.PI * 1.7),
      headRadius * (1.03 + lift * Math.sin(Math.min(1, t * 1.15) * Math.PI) + flick * t * t * t));
    const first = positions.length / 3;
    for (let s = 0; s <= STEPS; s++) {
      const t = s / STEPS, p = path(t);
      const along = path(Math.min(1, t + 0.02)).sub(path(Math.max(0, t - 0.02))).normalize();
      const out = p.clone().normalize();
      const side = new THREE.Vector3().crossVectors(along, out).normalize();
      out.crossVectors(side, along);
      const w = width * (0.45 + 0.55 * Math.sin(Math.min(1, t * 1.8) * Math.PI / 2)) * (1 - Math.pow(t, 3)) + 0.0015;
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2;
        push(p.clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(out, Math.sin(a) * w * 0.42), shade * (0.8 + 0.4 * t));
        if (s < STEPS) {
          const n = first + s * SIDES, m = (k + 1) % SIDES;
          index.push(n + k, n + m, n + SIDES + k, n + m, n + SIDES + m, n + SIDES + k);
        }
      }
    }
  }
  const ring = (count, from, reach, width, lift, flick) => {
    for (let i = 0; i < count; i++) {
      const phi = ((i + between(-0.35, 0.35)) / count) * Math.PI * 2;
      lock(phi, from + between(-0.05, 0.05), hairline(phi) * reach * between(0.9, 1.08), width * between(0.8, 1.2),
        lift * puff * between(0.6, 1.3), between(-0.22, 0.3), flick * wild * between(0.2, 1.4));
    }
  };
  ring(30, 0.45, 1.06, 0.043, 0.05, 0.03);
  ring(24, 0.2, 0.92, 0.046, 0.09, 0.08);
  ring(15, 0.03, 0.66, 0.045, 0.13, 0.13);
  // 이마로 내려온 앞머리
  for (const [phi, to, width, swirl] of fringe) {
    lock(phi, 0.3, to + 0.14, width, rise * between(0.9, 1.1), swirl, 0.035);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const hair = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }));
  hair.castShadow = true;
  return hair;
}
