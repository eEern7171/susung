'use strict';
// 유현민의 뎀프시롤. 주먹을 턱에 붙이고 머리로 ∞ 모양을 그리며 파고들어, 몸이 되돌아오는 힘으로 좌우 훅을 번갈아 꽂는다.
// 자세는 모두 시각의 함수다. 그래서 조금 전 시각으로 다른 모형을 세우면 그대로 잔상이 된다.
// 좌표는 몸 기준: X는 왼손 쪽이 +, Y는 위, Z는 상대 쪽. 팔은 X 대신 바깥쪽이 +인 O를 쓴다.
// curve: 점들을 지나는 매끄러운 곡선(game.js)
function buildDempsey(THREE, curve) {
  const { sin, cos, PI, max, min, abs, hypot } = Math;
  const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;

  // ── 박자 ─────────────────────────────────────────────
  // 몸이 가운데를 지나 반대쪽으로 넘어가는 순간들. 앞쪽은 흔들기만 하고, 뒤쪽은 그 순간에 훅이 꽂힌다.
  const START = 330, WEAVES = [400, 390, 370, 340, 310], HOOKS = [360, 340, 310, 290, 400], FINISH = 760;
  const beats = [START];
  for (const ms of [...WEAVES, ...HOOKS]) beats.push(beats.at(-1) + ms);
  const FIRST = WEAVES.length;
  const hits = beats.slice(FIRST); // 훅이 닿는 시각 6번
  const side = (k) => (k % 2 ? 1 : -1); // 몸이 넘어가는 쪽. 오른손 훅이면 왼쪽(+)으로 넘어간다
  const last = hits.at(-1), END = last + FINISH;
  beats.push(last + 520);

  // ── 몸통 ─────────────────────────────────────────────
  // [시각, 옆으로 옮긴 정도 s, 높이 h, 비틀기, 앞으로 숙이기]
  const body = [[0, 0, 0.2, 0, 0.25]];
  beats.forEach((at, k) => {
    if (k === beats.length - 1) return;
    const d = side(k), ms = beats[k + 1] - at;
    if (k < FIRST) {
      // ∞: 낮은 곳에서 가운데를 지나며 올라가고, 위에서 바깥으로 넘어가 아래로 떨어진다.
      const size = k ? 1 : 0.8;
      for (let j = 0; j < 8; j++) {
        const u = j / 8, h = sin(2 * PI * u - 0.25);
        body.push([at + u * ms, d * size * sin(PI * u), h * size, d * 0.5 * size * sin(PI * u - 0.6), 0.5 - 0.32 * h * size]);
      }
      return;
    }
    // 훅: 맞는 순간 몸이 펴지며 넘어가고 → 반대쪽 아래로 깊이 가라앉으며 다음 주먹을 감고 → 다시 솟는다.
    const big = k === FIRST + HOOKS.length ? 1.15 : 1;
    const keys = [[0, -0.12, 0.85, -0.1, 0.26], [0.09, 0.3, 0.9, 0.6, 0.28], [0.24, 0.85, 0.2, 1.12, 0.55], [0.42, 1.08, -0.7, 1.05, 0.86], [0.58, 1, -1.05, 0.88, 0.95], [0.76, 0.62, -0.6, 0.62, 0.74], [0.9, 0.24, 0.22, 0.36, 0.46]];
    for (const [u, s, h, twist, bow] of keys) body.push([at + u * ms, d * s * big, h, d * twist * big, bow]);
  });
  body.push([END, 0, 0.2, 0, 0.25]);
  const track = (rows) => rows[0].slice(1).map((_, i) => curve(rows.map((r) => r[0]), rows.map((r) => r[i + 1])));
  const bodyAt = track(body);

  // ── 팔 ───────────────────────────────────────────────
  // 몸통에 붙은 좌표의 [손 O, Y, Z, 팔꿈치가 향하는 쪽 O, Y, Z]
  const COVER = [0.125, 0.79, 0.37, 0.45, -1, 0.05];
  // 자기 훅이 닿은 때가 0, 반대 손의 훅이 1, 다시 자기 훅이 2
  const SWING = [
    [0, 0.02, 0.62, 0.66, 1, 0.45, -0.1], [0.12, -0.26, 0.68, 0.54, 0.9, 0.6, 0.2], [0.28, -0.4, 0.62, 0.36, 0.7, 0.4, 0.6], [0.5, -0.1, 0.66, 0.38, 0.6, -0.5, 0.5], [0.74, 0.16, 0.66, 0.34, 0.6, -0.8, -0.1],
    [1, 0.46, 0.34, -0.06, 0.5, 0.1, -1], [1.18, 0.66, 0.3, -0.3, 0.4, 0.5, -1], [1.45, 0.56, 0.06, -0.06, 0.4, 0, -1], [1.7, 0.6, 0.06, 0.16, 0.6, -0.2, -1], [1.87, 0.7, 0.34, 0.4, 1, -0.1, -0.7],
  ];
  const HOOK_ARM = (i) => (side(FIRST + i) > 0 ? 1 : 0); // 0 왼손, 1 오른손
  const armAt = [0, 1].map((arm) => {
    const rows = [[0, ...COVER], [hits[0] - 330, ...COVER]];
    const time = (i, v) => { // i번째 훅에서 v박자 뒤의 시각
      const k = FIRST + i + Math.floor(v), f = v - Math.floor(v);
      return beats[k] + f * (beats[k + 1] - beats[k]);
    };
    hits.forEach((_, i) => {
      if (HOOK_ARM(i) !== arm) {
        if (i === 0) rows.push([time(-1, 0.55), ...COVER]);
        return;
      }
      if (i === 0) for (const r of SWING.slice(7)) rows.push([time(-2, r[0]), ...r.slice(1)]);
      if (i === 1) for (const r of SWING.slice(5, 7)) rows.push([time(-1, r[0]), ...r.slice(1)]);
      if (i === 1) for (const r of SWING.slice(7)) rows.push([time(-1, r[0]), ...r.slice(1)]);
      for (const r of SWING) {
        if (i + Math.floor(r[0]) >= hits.length) break; // 마지막 훅 뒤에는 휘두른 채로 물러난다
        if (i === hits.length - 1 && r[0] > 0.3) break;
        rows.push([time(i, r[0]), ...r.slice(1)]);
      }
    });
    rows.sort((a, b) => a[0] - b[0]);
    rows.push([END, ...COVER]);
    return track(rows.filter((r, i) => !i || r[0] > rows[i - 1][0]));
  });

  // ── 발 ───────────────────────────────────────────────
  // 몸이 한쪽 발에 실린 동안 반대쪽 발을 옮긴다. stance: 몸 중심에서 [X, Z]
  const STANCE = [[0.25, 0.32], [-0.27, -0.36]], ANKLE = 0.088;
  const steps = [0, 1].map((foot) => beats.slice(0, -1).map((at, k) => ({ at, ms: beats[k + 1] - at, k }))
    .filter(({ k }) => (side(k) > 0 ? 1 : 0) === foot).map(({ at, ms, k }) => ({ from: at + ms * 0.2, to: at + ms * 0.8, plant: at + ms * (k < FIRST ? 1.45 : 1.2), lift: k < FIRST ? 0.09 : 0.05 })));
  // root(t): 몸이 선 자리(상대 쪽으로 간 거리)
  function footAt(foot, t, root) {
    let z = root(START), lift = 0;
    for (const s of steps[foot]) {
      if (t < s.from) break;
      const u = smooth(s.from, s.to, t);
      z += (root(s.plant) - z) * u;
      lift = s.lift * sin(PI * u);
    }
    return [z - root(t), lift];
  }

  // ── 뼈 맞추기 ─────────────────────────────────────────
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4();
  // 두 마디(길이 a, b)의 끝을 target에 놓는다. pole은 가운데 관절이 향하는 쪽, bend는 팔 1, 다리 -1
  function reach(target, pole, a, b, bend, upper, lower) {
    const length = min((a + b) * 0.995, max(abs(a - b) + 0.06, target.length()));
    const along = A.copy(target).normalize();
    const out = B.copy(pole).addScaledVector(along, -pole.dot(along)).normalize();
    const c = (a * a + length * length - b * b) / (2 * a * length), s = Math.sqrt(max(0, 1 - c * c));
    const down = C.copy(along).multiplyScalar(c).addScaledVector(out, s); // 윗마디가 뻗는 쪽
    // 아랫마디는 윗마디의 앞(팔) 또는 뒤(다리)로 접힌다.
    const front = along.multiplyScalar(length).addScaledVector(down, -a);
    front.addScaledVector(down, -front.dot(down)).normalize().multiplyScalar(bend);
    const up = down.negate(), right = out.crossVectors(up, front);
    upper.setFromRotationMatrix(M.makeBasis(right, up, front));
    const fold = PI - Math.acos(min(1, max(-1, (a * a + b * b - length * length) / (2 * a * b))));
    lower.setFromAxisAngle(right.set(1, 0, 0), -bend * fold);
  }

  const q = () => new THREE.Quaternion();
  const spineQ = q(), headQ = q(), upper = q(), lower = q(), footQ = q(), e = new THREE.Euler(0, 0, 0, 'ZXY');
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), shoulder = new THREE.Vector3();
  const strength = curve([150, START + 60, last + 180, last + 430], [0, 1, 1, 0]); // 보통 자세와 섞는 정도
  const TORSO_ARM = [0.42, 0.44];

  // man이 보통 자세를 잡은 뒤에 부른다. spots: 훅이 닿는 곳(몸이 선 자리와 같은 축의 거리, 높이), root(t): 몸이 선 자리
  function pose(man, t, root, spots) {
    const { rig, facing: m } = man, size = rig.root.scale.x, w = strength(t);
    man.stand();
    if (w <= 0) return;
    const [s, h, twist, bow] = bodyAt.map((f) => f(t));
    const near = hits.reduce((n, at) => max(n, 1 - abs(t - at) / 110), 0);

    // 허리: 옆으로 옮기고, 낮추고, 숙인 만큼 뒤로 뺀다.
    const hip = [0.32 * s, 0.965 + (h > 0 ? 0.13 : 0.23) * h, 0.08 - 0.34 * bow + 0.12 * near];
    rig.hips.position.set(m * hip[0] * w, mix(rig.hips.position.y, hip[1], w), hip[2] * w);
    spineQ.setFromEuler(e.set(bow, m * twist, -m * 0.7 * s));
    rig.spine.quaternion.slerp(spineQ, w);
    spineQ.copy(rig.spine.quaternion);
    // 머리: 몸이 기울어도 눈은 상대를 본다.
    headQ.setFromEuler(e.set(0.1 + bow * 0.3, m * twist * 0.22, -m * 0.3 * s)).premultiply(footQ.copy(spineQ).invert());
    rig.head.quaternion.slerp(headQ, w);

    for (const i of [0, 1]) {
      const o = i ? -m : m; // 바깥쪽의 실제 x 방향
      const [O, Y, Z, po, py, pz] = armAt[i].map((f) => f(t));
      shoulder.copy(rig.arms[i].position);
      target.set(o * O, Y, Z);
      // 닿는 순간 앞뒤로는 주먹이 상대의 턱을 정확히 지나간다.
      hits.forEach((at, k) => {
        if (HOOK_ARM(k) !== i) return;
        const on = t < at ? smooth(at - 75, at - 8, t) : 1 - smooth(at + 12, at + 80, t);
        if (!on) return;
        const pass = min(1, max(-1, (t - at) / 60)); // 바깥에서 안쪽으로 훑는다
        pole.set(o * (0.27 - 0.24 * pass), spots[k].y / size, (spots[k].x - root(t)) / size - 0.1).sub(rig.hips.position).applyQuaternion(footQ.copy(spineQ).invert());
        target.lerp(pole, on);
      });
      reach(target.sub(shoulder), pole.set(o * po, py, pz), ...TORSO_ARM, 1, upper, lower);
      rig.arms[i].quaternion.slerp(upper, w);
      rig.fores[i].quaternion.slerp(lower, w);

      // 다리: 발은 바닥에 붙어 있고, 훅을 치는 쪽 발은 뒤꿈치를 들며 안으로 돈다.
      const [z, lift] = footAt(i, t, root), turn = max(0, i ? twist : -twist), heel = min(1, turn) * 0.55 + lift * 3;
      const yaw = (i ? -0.55 : -0.15) + (i ? 1 : -1) * turn * 0.75;
      target.set(m * STANCE[i][0], ANKLE + lift + 0.15 * sin(heel), STANCE[i][1] + z / size + 0.05 * heel);
      pole.set(m * (STANCE[i][0] * 1.2 + sin(yaw) * 0.7), 0.1, 1);
      reach(target.sub(rig.hips.position).sub(rig.legs[i].position), pole, 0.6, 0.6, -1, upper, lower);
      rig.legs[i].quaternion.slerp(upper, w);
      rig.shins[i].quaternion.slerp(lower, w);
      footQ.setFromEuler(e.set(heel, m * yaw, 0, 'YXZ'));
      e.order = 'ZXY';
      upper.copy(rig.legs[i].quaternion).multiply(rig.shins[i].quaternion).invert().multiply(footQ);
      rig.feet[i].quaternion.slerp(upper, w);
    }
  }
  // 상대까지 reach만큼 다가갔다가 돌아온다.
  const approach = (reach) => curve([0, START, beats[2], beats[FIRST - 1], last, last + 170, END - 90], [0, 0.3, reach * 0.42, reach * 0.94, reach, reach - 0.05, 0]);
  // 맞는 쪽의 고개가 돌아가는 쪽(맞는 사람의 왼손 쪽이 +)과 아파하는 정도. 마지막 훅은 빼고 다섯 번
  const swayRows = [[hits[0] - 6, 0, 0]];
  hits.slice(0, -1).forEach((at, i) => {
    const d = -side(FIRST + i), next = hits[i + 1];
    swayRows.push([at + 42, d, 1], [at + 130, d * 0.82, 0.85], [next - 6, d * 0.3, 0.6]);
  });
  const react = track(swayRows);
  return { START, END, FIRST, beats, hits, side, pose, approach, react, strength };
}

// 빠른 움직임이 남기는 하얀 궤적. 양 끝이 뾰족하고, 늘 카메라를 마주 본다.
function buildStreak(THREE, scene, order) {
  const N = 18, g = new THREE.BufferGeometry(), index = [];
  const position = new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new Float32Array(N * 8).fill(1);
  for (let i = 0; i < N; i++) {
    colors[i * 8 + 3] = colors[i * 8 + 7] = Math.pow(i / (N - 1), 0.7); // 꼬리로 갈수록 옅다
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  g.setAttribute('position', position);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = order;
  scene.add(mesh);
  const at = new THREE.Vector3(), before = new THREE.Vector3(), after = new THREE.Vector3(), look = new THREE.Vector3();
  return {
    // place(u, out): 꼬리 0에서 머리 1까지의 자리
    draw(place, width, opacity, camera) {
      mesh.visible = opacity > 0.01;
      if (!mesh.visible) return;
      mesh.material.opacity = opacity;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        place(u, at); place(Math.max(0, u - 0.04), before); place(Math.min(1, u + 0.04), after);
        look.copy(camera.position).sub(at);
        after.sub(before).cross(look).normalize().multiplyScalar(width * Math.pow(u, 0.9) * Math.pow(1 - u, 0.45) * 0.9);
        position.setXYZ(i * 2, at.x + after.x, at.y + after.y, at.z + after.z);
        position.setXYZ(i * 2 + 1, at.x - after.x, at.y - after.y, at.z - after.z);
      }
      position.needsUpdate = true;
    },
    // number번이 남겨진 곳(그 캐릭터의 몸)은 가리지 않는다.
    avoid(number) { Object.assign(mesh.material, { stencilWrite: true, stencilRef: number, stencilFunc: THREE.NotEqualStencilFunc }); },
    stop() { mesh.visible = false; },
  };
}
