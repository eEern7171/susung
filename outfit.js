// 캐릭터 옷: 교복 상의 두 종류, 검은 바지, 슬리퍼.
(function () {
  'use strict';

  // body: { spine, arms, legs, shins, feet, torso(몸통 길이 비율), leg(다리 마디 길이), footShape(발 모양) }
  window.wearUniform = function (THREE, style, body) {
    const cloth = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide, ...extra });
    const add = (geometry, material, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const lathe = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 28);

    // ── 상의 곡면: 높이별 반지름 [높이, 반지름] ─────────────────
    const PROFILE = [[-0.2, 0.262], [0.64, 0.262], [0.72, 0.238], [0.775, 0.15], [0.83, 0.098]];
    const DEPTH = 0.82;
    const lerp = (a, b, t) => a + (b - a) * t;
    function radius(y) {
      for (let i = 1; i < PROFILE.length; i++) {
        const [y0, r0] = PROFILE[i - 1], [y1, r1] = PROFILE[i];
        if (y <= y1) return lerp(r0, r1, (y - y0) / (y1 - y0));
      }
      return PROFILE[PROFILE.length - 1][1];
    }
    // 앞뒤가 평평하도록 단면을 둥근 네모로 만든다. 목으로 갈수록 다시 둥글어진다.
    function section(phi, y) {
      const n = lerp(4, 2, Math.min(1, Math.max(0, (y - 0.62) / 0.14)));
      return (Math.abs(Math.sin(phi)) ** n + Math.abs(Math.cos(phi)) ** n) ** (-1 / n);
    }
    // 곡면 위의 한 점. phi 0이 가슴 앞, 양수가 입은 사람의 왼쪽
    const point = (phi, y, lift) => {
      const r = radius(y) * section(phi, y) + lift;
      return new THREE.Vector3(Math.sin(phi) * r, y * body.torso, Math.cos(phi) * r * DEPTH);
    };
    // 곡면에 딱 붙는 천 조각. shape(u, v)가 [phi, y]를 돌려준다.
    function patch(shape, lift, nu, nv) {
      const position = [], uv = [], index = [];
      for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
          const [phi, y] = shape(i / nu, j / nv);
          position.push(...point(phi, y, typeof lift === 'function' ? lift(j / nv) : lift).toArray());
          uv.push(phi * 1.4, y * 4);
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
      return g;
    }
    const rect = (phi0, phi1, y0, y1) => (u, v) => [lerp(phi0, phi1, u), lerp(y0, y1, v)];

    const polo = style === 'polo';
    const white = cloth(polo ? 0xf3f2ec : 0xeef1fa);
    const black = cloth(0x17181d);
    const navy = cloth(0x22306b);
    let trim = black;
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
      texture.repeat.set(3, 3);
      trim = cloth(0xffffff, { map: texture });
    }

    const { spine } = body;
    const HEM = -0.2, NECK = 0.79;
    // 앞이 열린 정도 (단추 셔츠만)
    const gap = (y) => (polo ? 0 : lerp(0.17, 0.3, Math.max(0, (y - 0.3) / 0.5)));
    add(patch((u, v) => {
      const y = lerp(HEM, NECK, v), g = gap(y);
      // 이음매가 등 뒤로 가도록 한다.
      return polo ? [Math.PI + u * Math.PI * 2, y] : [g + u * (Math.PI * 2 - g * 2), y];
    }, 0, 56, 30), white, spine);

    // 깃: 앞쪽 끝이 뾰족하게 내려온다.
    const open = polo ? 0.2 : 0.34;
    for (const side of [1, -1]) {
      add(patch((u, v) => {
        const phi = lerp(open, Math.PI + 0.02, u);
        const tip = Math.max(0, 1 - u * 3.2);
        return [side * (phi + v * tip * 0.16), lerp(0.83, 0.715 - tip * 0.12, v)];
      }, (v) => 0.012 + 0.016 * Math.sin(v * Math.PI), 30, 8), trim, spine);
    }

    if (polo) {
      // 목 앞트임: 검은 단추 부분과 그 안쪽
      add(patch((u, v) => {
        const w = lerp(0.1, 0.24, v);
        return [lerp(-w, w, u), lerp(0.5, 0.79, v)];
      }, 0.006, 8, 10), trim, spine);
      add(patch((u, v) => {
        const w = lerp(0.005, 0.17, v);
        return [lerp(-w, w, u), lerp(0.6, 0.79, v)];
      }, 0.011, 8, 8), cloth(0xe0a076, { roughness: 0.55 }), spine);
    } else {
      // 안에 받쳐 입은 티셔츠
      add(patch((u, v) => [Math.PI + u * Math.PI * 2, lerp(-0.16, 0.755, v)], -0.018, 40, 20), cloth(0xc9ccd4), spine);
      // 앞단과 단추
      for (const side of [1, -1]) {
        add(patch((u, v) => {
          const y = lerp(HEM, 0.72, v), g = gap(y);
          return [side * lerp(g - 0.01, g + 0.13, u), y];
        }, 0.006, 3, 24), white, spine);
      }
      const button = new THREE.CylinderGeometry(0.013, 0.013, 0.008, 12).rotateX(Math.PI / 2);
      for (const y of [-0.06, 0.12, 0.3, 0.48]) {
        const phi = -(gap(y) + 0.06);
        const m = add(button, cloth(0xd8d3c2), spine);
        m.position.copy(point(phi, y, 0.011));
        m.rotation.y = phi;
      }
    }

    // 왼쪽 가슴 주머니, 검은 줄, 남색 표시
    add(patch(rect(0.5, 0.98, 0.42, 0.6), 0.008, 8, 6), white, spine);
    for (const [a, b, y0, y1] of [[0.5, 0.505, 0.42, 0.6], [0.975, 0.98, 0.42, 0.6], [0.5, 0.98, 0.42, 0.426]]) {
      add(patch(rect(a - 0.004, b + 0.004, y0, y1), 0.01, 6, 4), cloth(0xb4b7c2), spine);
    }
    add(patch(rect(0.49, 0.99, 0.572, 0.587), 0.012, 8, 1), black, spine);
    add(patch(rect(0.5, 0.6, 0.592, 0.628), 0.013, 3, 2), navy, spine);

    // ── 소매 ───────────────────────────────────────────────
    const END = -0.31;
    const sleeve = lathe([[0.09, END], [0.107, END], [0.106, -0.2], [0.106, -0.06], [0.098, 0.03], [0.066, 0.08], [0, 0.096]]);
    const band = polo
      ? lathe([[0.092, END - 0.004], [0.1115, END - 0.004], [0.1115, END + 0.065], [0.105, END + 0.068]])
      : lathe([[0.105, END + 0.05], [0.1105, END + 0.052], [0.1105, END + 0.062], [0.105, END + 0.064]]);
    for (const arm of body.arms) {
      add(sleeve, white, arm);
      add(band, trim, arm);
    }

    // ── 검은 교복 바지 ───────────────────────────────────────
    const pants = cloth(0x1d1e25);
    const L = body.leg;
    const waist = lathe([[0, -0.16], [0.1, -0.145], [0.178, -0.07], [0.196, 0.03], [0.19, 0.12]]);
    waist.scale(1, 1, 0.82);
    add(waist, pants, spine);
    const thigh = lathe([[0, -L - 0.05], [0.07, -L - 0.035], [0.104, -L + 0.02], [0.106, -L * 0.6], [0.1, -0.16], [0.086, 0], [0.06, 0.05], [0, 0.07]]);
    const cuffY = -L + 0.085;
    const shin = lathe([[0.066, cuffY + 0.01], [0.103, cuffY], [0.102, -L * 0.4], [0.105, 0], [0.075, 0.06], [0, 0.08]]);
    for (const leg of body.legs) add(thigh, pants, leg);
    for (const s of body.shins) add(shin, pants, s);

    // ── 양말: 홍염은 하양, 청뢰는 검정 ─────────────────────────
    const sock = cloth(polo ? 0x141519 : 0xf6f6f3);
    const ankle = lathe([[0.066, -L - 0.03], [0.072, -L], [0.071, cuffY + 0.06]]);
    for (const s of body.shins) add(ankle, sock, s);
    const toes = body.footShape.clone().scale(1.03, 1.02, 1.015);

    // ── 슬리퍼: 밑창과 발등 덮개 ───────────────────────────────
    const rubber = cloth(polo ? 0x23345f : 0x2a2b31, { roughness: 0.6 });
    const sole = new THREE.CylinderGeometry(1, 1, 0.04, 30).scale(0.112, 1, 0.19);
    const strap = new THREE.CylinderGeometry(1, 1, 0.135, 22, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(0.107, 0.15, 1);
    const line = new THREE.CylinderGeometry(1, 1, 0.012, 22, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(0.11, 0.154, 1);
    for (const foot of body.feet) {
      add(toes, sock, foot, 0, 0, 0.06);
      add(sole, rubber, foot, 0, -0.068, 0.062);
      add(strap, rubber, foot, 0, -0.05, 0.105);
      add(line, cloth(0xe9eaee), foot, 0, -0.05, 0.105);
    }
  };
})();
