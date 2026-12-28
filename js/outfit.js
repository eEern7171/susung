// 캐릭터 옷: 교복 상의 두 종류, 검은 바지, 양말, 슬리퍼.
// 상의와 바지는 관절에 나눠 붙인 한 장의 천(SkinnedMesh)이라 어깨와 무릎이 이어진 채로 접힌다.
(function () {
  'use strict';
  const { sin, cos, exp, abs, min, max, PI } = Math;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const bump = (x, center, width) => exp(-(((x - center) / width) ** 2));

  // 잔주름 무늬. 이어 붙여도 티가 안 나는 높이 그림을 만들어 빛의 방향만 바꾼다.
  let wrinkles;
  function wrinkleMap(THREE) {
    if (wrinkles) return wrinkles;
    const N = 256;
    const noise = (cells, seed) => {
      const value = (x, y) => {
        const n = sin(((x + cells) % cells) * 127.1 + ((y + cells) % cells) * 311.7 + seed) * 43758.5453;
        return n - Math.floor(n);
      };
      return (u, v) => {
        const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y);
        const a = smooth(0, 1, x - i), b = smooth(0, 1, y - j);
        return lerp(lerp(value(i, j), value(i + 1, j), a), lerp(value(i, j + 1), value(i + 1, j + 1), a), b);
      };
    };
    const n1 = noise(3, 1), n2 = noise(6, 2), n3 = noise(12, 3), warp = noise(4, 4);
    const crease = (n) => (1 - abs(2 * n - 1)) ** 2; // 접힌 자국처럼 가늘고 긴 능선
    const height = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = x / N, v = y / N, w = warp(u, v) * 0.25;
        const p = (u + w) % 1, q = (v + u + w) % 1;
        height[y * N + x] = crease(n1(p, q)) * 6 + n2(q, p) * 5 + n3(u, v) * 0.8;
      }
    }
    const data = new Uint8Array(N * N * 4);
    const at = (x, y) => height[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = at(x - 1, y) - at(x + 1, y), dy = at(x, y - 1) - at(x, y + 1);
        const l = Math.hypot(dx, dy, 1);
        data.set([(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * N + x) * 4);
      }
    }
    wrinkles = new THREE.DataTexture(data, N, N);
    wrinkles.wrapS = wrinkles.wrapT = THREE.RepeatWrapping;
    wrinkles.magFilter = THREE.LinearFilter;
    wrinkles.minFilter = THREE.LinearMipmapLinearFilter;
    wrinkles.generateMipmaps = true;
    wrinkles.anisotropy = 4;
    wrinkles.needsUpdate = true;
    return wrinkles;
  }

  // body: { spine, arms, legs, shins, feet, torso(몸통 길이 비율), leg(다리 마디 길이), footShape(발 모양), skin(살색) }
  // 돌려주는 update(time)를 매 프레임 불러야 소매가 이어지고 옷자락이 흔들린다.
  window.wearUniform = function (THREE, style, body) {
    const { spine, arms, legs, shins, torso, leg: L } = body;
    const polo = style === 'polo';
    const fabric = (color, wrinkle = 0.55, extra) => new THREE.MeshStandardMaterial({
      color, roughness: 0.92, side: THREE.DoubleSide,
      normalMap: wrinkleMap(THREE), normalScale: new THREE.Vector2(wrinkle, wrinkle), ...extra,
    });
    const plain = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide, ...extra });
    const white = fabric(polo ? 0xf3f2ec : 0xeef1fa, polo ? 0.2 : 0.28);
    const seam = plain(polo ? 0xcfcdc4 : 0xc6cad6);
    const black = plain(0x17181d);
    let trim = fabric(0x1a1b20, 0.4);
    if (polo) {
      // 검은 바탕에 가는 체크무늬
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const c = canvas.getContext('2d');
      c.fillStyle = '#17181d';
      c.fillRect(0, 0, 64, 64);
      c.strokeStyle = '#5d6270';
      c.lineWidth = 2.5;
      c.beginPath();
      for (const d of [-64, 0, 64]) {
        c.moveTo(d, 0); c.lineTo(d + 64, 64);
        c.moveTo(d + 64, 0); c.lineTo(d, 64);
      }
      c.stroke();
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(10, 10);
      trim = fabric(0xffffff, 0.3, { map: texture });
    }

    // ── 천이 따라 움직일 뼈대 ─────────────────────────────────
    // 어깨는 1/3, 2/3만 돌아가는 중간 관절을 두어 팔을 들어도 소매가 꼬이지 않는다.
    const helper = (x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); spine.add(g); return g; };
    const SWAY_Y = 0.5;
    const sway = helper(0, SWAY_Y);
    const partial = arms.map((arm) => [2 / 3, 1 / 3].map((f) => ({ f, g: helper(arm.position.x, arm.position.y) })));
    const bones = [spine, sway, ...legs, ...shins];
    const rest = [[0, 0], [0, SWAY_Y], ...legs.map((j) => [j.position.x, 0]), ...legs.map((j) => [j.position.x, -L])];
    const armBones = arms.map((arm, i) => {
      const first = bones.length;
      bones.push(arm, partial[i][0].g, partial[i][1].g);
      for (let k = 0; k < 3; k++) rest.push([arm.position.x, arm.position.y]);
      return first;
    });
    const skeleton = new THREE.Skeleton(bones, rest.map(([x, y]) => new THREE.Matrix4().makeTranslation(-x, -y, 0)));

    function wear(geometry, material, weigh) {
      const p = geometry.attributes.position;
      const index = new Uint16Array(p.count * 4), weight = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        weigh(p.getX(i), p.getY(i), i).forEach(([bone, w], k) => { index[i * 4 + k] = bone; weight[i * 4 + k] = w; });
      }
      geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
      geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
      const m = new THREE.SkinnedMesh(geometry, material);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      spine.add(m);
      m.bind(skeleton, new THREE.Matrix4());
      return m;
    }
    // 격자 모양의 천. at(u, v)는 [x, y, z, 무늬u, 무늬v]
    function grid(at, nu, nv, closed) {
      const position = [], uv = [], index = [];
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const q = at(i / nu, j / nv);
          position.push(q[0], q[1], q[2]);
          uv.push(q[3], q[4]);
          if (i < nu && j < nv) {
            const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
            index.push(a, b, c, b, d, c);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      g.computeVertexNormals();
      if (closed) {
        // 이어지는 양 끝의 빛 방향을 맞춰 이음선이 보이지 않게 한다.
        const n = g.attributes.normal, s = new THREE.Vector3(), e = new THREE.Vector3();
        for (let j = 0; j <= nv; j++) {
          const a = j * (nu + 1), b = a + nu;
          s.fromBufferAttribute(n, a).add(e.fromBufferAttribute(n, b)).normalize();
          n.setXYZ(a, s.x, s.y, s.z);
          n.setXYZ(b, s.x, s.y, s.z);
        }
      }
      return g;
    }
    const UV = 1.5; // 1m에 무늬가 몇 번 반복되는지

    // ── 상의 몸판 ──────────────────────────────────────────
    const PROFILE = [[-0.2, 0.268], [0.3, 0.26], [0.6, 0.26], [0.67, 0.25], [0.72, 0.218], [0.775, 0.142], [0.83, 0.098]];
    const DEPTH = 0.8;
    function radius(y) {
      for (let i = 1; i < PROFILE.length; i++) {
        const [y0, r0] = PROFILE[i - 1], [y1, r1] = PROFILE[i];
        if (y <= y1) return lerp(r0, r1, (y - y0) / (y1 - y0));
      }
      return PROFILE[PROFILE.length - 1][1];
    }
    // 앞뒤가 평평하도록 단면을 둥근 네모로 만든다. 목으로 갈수록 다시 둥글어진다.
    function section(phi, y) {
      const n = lerp(3.6, 2, smooth(0.6, 0.77, y));
      return (abs(sin(phi)) ** n + abs(cos(phi)) ** n) ** (-1 / n);
    }
    // 큰 주름: 밑단으로 갈수록 깊어지는 세로 주름, 허리에 뭉친 가로 주름, 겨드랑이에서 당기는 사선 주름
    const seed = polo ? 2.1 : 0;
    function folds(phi, y) {
      const low = smooth(0.5, -0.2, y);
      const drape = low * (0.011 * sin(phi * 5 + 1.3 + seed + y * 3) + 0.007 * sin(phi * 8 - y * 5 + seed * 2));
      const waist = 0.008 * bump(y, 0.08, 0.16) * sin(y * 34 + 2.2 * sin(phi * 2 + seed) + phi * 2);
      const pull = 0.009 * bump(y, 0.44, 0.13) * bump(abs(sin(phi)), 0.85, 0.4) * sin(y * 36 + abs(sin(phi)) * 9 + seed);
      return drape + waist + pull;
    }
    // 곡면 위의 한 점. phi 0이 가슴 앞, 양수가 입은 사람의 왼쪽
    function point(phi, y, lift) {
      const r = radius(y) * section(phi, y) + folds(phi, y) + lift;
      const dip = 0.014 * smooth(0.1, -0.2, y) * sin(phi * 3 + 0.8 + seed); // 고르지 않은 밑단
      return [sin(phi) * r, (y + dip) * torso, cos(phi) * r * DEPTH, phi * max(0.13, radius(y)) * UV, y * torso * UV];
    }
    const patch = (shape, lift, nu, nv, closed) => grid((u, v) => {
      const [phi, y] = shape(u, v);
      return point(phi, y, typeof lift === 'function' ? lift(v, u) : lift);
    }, nu, nv, closed);
    // 밑단은 흔들리고, 앞으로 나온 다리에 조금 밀린다.
    function shirtWeight(x, y) {
      const push = 0.45 * smooth(0.05, -0.17, y), swing = 0.55 * smooth(0.4, -0.15, y) * (1 - push);
      const left = smooth(-0.13, 0.13, x * Math.sign(legs[0].position.x));
      return [[0, 1 - push - swing], [1, swing], [2, push * left], [3, push * (1 - left)]];
    }
    const top = (geometry, material) => wear(geometry, material, shirtWeight);
    const rect = (phi0, phi1, y0, y1) => (u, v) => [lerp(phi0, phi1, u), lerp(y0, y1, v)];

    const HEM = -0.2, NECK = 0.79;
    // 앞이 열린 정도 (단추 셔츠만). 아래로 갈수록 천이 자연스럽게 벌어진다.
    const gap = (y) => (polo ? 0 : 0.15 + 0.15 * smooth(0.3, 0.8, y) + 0.09 * smooth(0.25, -0.2, y));
    const around = (y, u) => (polo ? PI + u * PI * 2 : gap(y) + u * (PI * 2 - gap(y) * 2));
    top(patch((u, v) => { const y = lerp(HEM, NECK, v); return [around(y, u), y]; }, 0, 100, 60, polo), white);
    top(patch((u, v) => { const y = lerp(HEM + 0.032, HEM + 0.037, v); return [around(y, u), y]; }, 0.002, 100, 1, polo), seam);

    // 깃: 목에서 섰다가 바깥으로 접혀 내려온다.
    const open = polo ? 0.2 : 0.34;
    for (const side of [1, -1]) {
      top(patch((u, v) => {
        const tip = max(0, 1 - u * 3.2);
        return [side * (lerp(open, PI + 0.02, u) + v * tip * 0.16), lerp(0.835, 0.722 - tip * 0.12, v)];
      }, (v, u) => 0.012 + 0.02 * sin(v * PI) ** 0.8 + 0.004 * v * sin(u * 11 + side), 36, 10), trim);
    }

    if (polo) {
      // 목 앞트임: 검은 단추 부분과 그 안쪽
      top(patch((u, v) => { const w = lerp(0.1, 0.24, v); return [lerp(-w, w, u), lerp(0.5, 0.79, v)]; }, 0.006, 8, 14), trim);
      top(patch((u, v) => { const w = lerp(0.005, 0.17, v); return [lerp(-w, w, u), lerp(0.6, 0.79, v)]; }, 0.011, 8, 10), plain(body.skin, { roughness: 0.55 }));
    } else {
      // 안에 받쳐 입은 티셔츠, 앞단, 단추
      top(patch((u, v) => [PI + u * PI * 2, lerp(-0.17, 0.755, v)], -0.022, 60, 30, true), fabric(0xc9ccd4, 0.2));
      for (const side of [1, -1]) {
        const strip = (a, b, lift, material) => top(patch((u, v) => {
          const y = lerp(HEM, 0.72, v), g = gap(y);
          return [side * lerp(g + a, g + b, u), y];
        }, lift, 3, 50), material);
        strip(-0.012, 0.13, 0.006, white);
        strip(0.122, 0.13, 0.0075, seam);
      }
      for (const y of [-0.06, 0.12, 0.3, 0.48]) {
        const phi = -(gap(y) + 0.06), [x, py, z] = point(phi, y, 0.011);
        const button = new THREE.CylinderGeometry(0.013, 0.013, 0.008, 12).rotateX(PI / 2).rotateY(phi).translate(x, py, z);
        wear(button, plain(0xd8d3c2), () => shirtWeight(x, py));
      }
    }

    // 왼쪽 가슴 주머니, 검은 줄, 남색 표시
    top(patch(rect(0.5, 0.98, 0.42, 0.6), 0.007, 12, 12), white);
    for (const [a, b, y0, y1] of [[0.5, 0.505, 0.42, 0.6], [0.975, 0.98, 0.42, 0.6], [0.5, 0.98, 0.42, 0.426]]) {
      top(patch(rect(a - 0.003, b + 0.003, y0, y1), 0.009, 12, 12), seam);
    }
    top(patch(rect(0.49, 0.99, 0.572, 0.587), 0.011, 12, 2), black);
    top(patch(rect(0.5, 0.6, 0.592, 0.628), 0.012, 4, 3), plain(0x22306b));

    // ── 소매와 바지: 길을 따라가는 통 모양의 천 ────────────────────
    // path(t)는 [x, y, 방향x, 방향y], size(t, phi)는 [옆 반지름, 앞뒤 반지름]
    const tube = (path, size, t0, t1, nu, nv) => grid((u, v) => {
      const t = lerp(t0, t1, v), phi = PI + u * PI * 2;
      const [x, y, tx, ty] = path(t), [a, b] = size(t, phi);
      return [x + ty * sin(phi) * a, y - tx * sin(phi) * a, cos(phi) * b, phi * 0.11 * UV, t * 0.5 * UV];
    }, nu, nv, true);

    arms.forEach((arm, i) => {
      const side = Math.sign(arm.position.x), S = abs(arm.position.x), Y = arm.position.y;
      const curve = new THREE.CatmullRomCurve3([[S + 0.006, Y - 0.325], [S + 0.004, Y - 0.2], [S - 0.002, Y - 0.1], [S - 0.032, Y - 0.042], [S - 0.095, Y - 0.014], [S - 0.18, Y - 0.026]]
        .map(([x, y]) => new THREE.Vector3(x * side, y, 0)));
      const path = (t) => { const p = curve.getPointAt(t), d = curve.getTangentAt(t); return [p.x, p.y, d.x, d.y]; };
      const size = (lift) => (t, phi) => {
        const inner = smooth(0.2, -1, sin(phi) * side); // 겨드랑이 쪽
        const fold = 0.006 * sin(phi * 3 + t * 8 + i * 2 + seed) * smooth(0.7, 0.05, t)
          + 0.007 * sin(t * 42 + phi * 2 + i) * bump(t, 0.42, 0.2) * (0.35 + inner);
        const r = lerp(0.116, 0.1, smooth(0, 0.5, t)) + fold + lift;
        return [lerp(r, 0.084, smooth(0.5, 1, t)), lerp(r, 0.13, smooth(0.45, 0.95, t))];
      };
      const first = armBones[i], chain = [first, first + 1, first + 2, 0];
      const sleeve = (t0, t1, lift, nv, material) => {
        const row = 37;
        wear(tube(path, size(lift), t0, t1, row - 1, nv), material, (x, y, n) => {
          const t = lerp(t0, t1, Math.floor(n / row) / nv);
          const s = min(2.999, max(0, (t - 0.45) / 0.5) * 3), k = Math.floor(s);
          return [[chain[k], 1 - (s - k)], [chain[k + 1], s - k]];
        });
      };
      sleeve(0, 1, 0, 40, white);
      if (polo) sleeve(-0, 0.15, 0.004, 6, trim);
      else {
        sleeve(0.1, 0.122, 0.003, 2, black);
        sleeve(0.095, 0.1, 0.002, 1, seam);
      }
    });

    const pants = fabric(0x262832, 0.45);
    legs.forEach((joint, i) => {
      const X = joint.position.x, bottom = -2 * L + 0.075, height = 0.1 - bottom;
      const path = (t) => { const y = bottom + t * height; return [lerp(X, X * 0.85, smooth(-0.1, 0.1, y)), y, 0, 1]; };
      const size = (t, phi) => {
        const y = bottom + t * height, up = y - bottom;
        let r = lerp(lerp(0.113, 0.106, smooth(0, 0.45, up)), 0.104, smooth(-L, 0, y));
        r += 0.008 * exp(-up / 0.13) * sin(up * 58 + 1.6 * sin(phi + i * 2)) * smooth(0, 0.03, up); // 발목에 쌓인 주름
        r += 0.008 * bump(y, -L, 0.12) * sin((y + L) * 44 + 1.8 * cos(phi) + i) * (0.6 - 0.4 * cos(phi)); // 무릎 주름
        r += 0.005 * smooth(0, -0.15, y) * sin(phi * 3 + y * 7 + i * 2 + seed); // 길게 늘어진 주름
        r += 0.007 * (bump(sin(phi), 0, 0.16)) * smooth(-0.05, -0.2, y); // 다림질한 바지 선
        r -= 0.012 * smooth(-0.15, 0.05, y);
        return [r, r];
      };
      const cloth = (t0, t1, nv, material) => wear(tube(path, size, t0, t1, 40, nv), material, (x, y) => {
        const hip = smooth(-0.12, 0.05, y), knee = smooth(-L + 0.1, -L - 0.1, y);
        return [[0, hip], [2 + i, (1 - hip) * (1 - knee)], [4 + i, (1 - hip) * knee]];
      });
      cloth(0, 1, 84, pants);
    });

    // ── 양말: 단추 셔츠는 하양, 폴로 셔츠는 검정 ─────────────────────────
    const add = (geometry, material, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const sock = plain(polo ? 0x141519 : 0xf6f6f3);
    const ankle = new THREE.LatheGeometry([[0.066, -L - 0.03], [0.072, -L], [0.071, -L + 0.17]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
    for (const s of shins) add(ankle, sock, s);
    const toes = body.footShape.clone().scale(1.03, 1.02, 1.015);

    // ── 슬리퍼: 밑창과 발등 덮개 ───────────────────────────────
    const rubber = plain(polo ? 0x23345f : 0x2a2b31, { roughness: 0.6 });
    const half = (r, depth, x, y) => new THREE.CylinderGeometry(1, 1, depth, 22, 1, true, -PI / 2, PI).rotateX(-PI / 2).scale(x, y, 1);
    const sole = new THREE.CylinderGeometry(1, 1, 0.04, 30).scale(0.112, 1, 0.19);
    const strap = half(1, 0.135, 0.107, 0.15), line = half(1, 0.012, 0.11, 0.154);
    for (const foot of body.feet) {
      add(toes, sock, foot, 0, 0, 0.06);
      add(sole, rubber, foot, 0, -0.068, 0.062);
      add(strap, rubber, foot, 0, -0.05, 0.105);
      add(line, plain(0xe9eaee), foot, 0, -0.05, 0.105);
    }

    // ── 매 프레임: 중간 관절을 맞추고, 움직인 반대쪽으로 옷자락을 늦게 따라오게 한다 ──
    const now = new THREE.Vector3(), before = new THREE.Vector3(), turn = new THREE.Quaternion();
    let last = 0, vx = 0, vz = 0;
    return {
      update(time) {
        partial.forEach((list, i) => list.forEach(({ f, g }) => {
          if (arms[i].userData.loose) return g.quaternion.identity().slerp(arms[i].quaternion, f); // 팔이 제 축으로도 도는 동작(뎀프시롤)
          g.rotation.set(arms[i].rotation.x * f, 0, arms[i].rotation.z * f);
        }));
        const dt = min(0.05, max(0.001, time - last));
        spine.localToWorld(now.set(0, 0.25, 0));
        const move = before.sub(now).divideScalar(dt).clampLength(0, 6);
        if (time - last > 0.3) move.set(0, 0, 0); // 화면이 멈췄다가 다시 켜진 경우
        last = time;
        move.applyQuaternion(spine.getWorldQuaternion(turn).invert());
        before.copy(now);
        // 용수철처럼 되돌아온다. 가만히 있을 때도 조금씩 움직인다.
        const goalX = -move.z * 0.09 - spine.rotation.x * 0.35 + sin(time * 1.7 + seed) * 0.012, goalZ = move.x * 0.09 + sin(time * 1.3 + seed) * 0.008;
        vx += ((goalX - sway.rotation.x) * 130 - vx * 13) * dt;
        vz += ((goalZ - sway.rotation.z) * 130 - vz * 13) * dt;
        sway.rotation.x = min(0.35, max(-0.35, sway.rotation.x + vx * dt));
        sway.rotation.z = min(0.25, max(-0.25, sway.rotation.z + vz * dt));
      },
    };
  };
})();
