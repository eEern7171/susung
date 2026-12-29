'use strict';
// 임용현의 주사위 영역: 하얀 공간에 하얀 기계들이 둥글게 서 있다.
// 펼칠 때는 사람은 가만히 있고 공간만 움직인다: 먹선이 흐르고 → 양옆에 늘어선 기계 사이를 지나 →
// 공간이 빙글 돌며 아래로 떨어지고 → 다시 하얘졌다가 → 기계들이 떠올라 둘레에 선다.
function buildDiceDomain(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  let sky, ring, floor, shades, wave, tunnel, rows, lines;
  const GAP = 2.1, SEATS = 14, SPEED = 27; // GAP: 줄지어 선 기계 사이의 간격, SPEED: 다 빨라졌을 때 1초에 지나가는 거리
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const smooth = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * k * (k * (k * 6 - 15) + 10); };

  // 기계 하나를 이루는 상자들: [가로, 높이, 깊이, x, y, z, 색]. 앞은 +Z. 뒤의 것은 가까이 볼 때만 쓰는 작은 부품
  const BODY = 0xe9e8ee, SHELL = 0xf6f5f9, DARK = 0x1d2a3a, INK = 0x07090d;
  const PARTS = [
    [1.3, 0.2, 1.25, 0, 0.1, 0, DARK], [1.12, 0.2, 1.08, 0, 0.3, 0, 0x2a3a4d],
    [0.98, 1.95, 0.8, 0, 1.36, 0, BODY], [1.16, 1.5, 0.6, 0, 1.5, -0.12, BODY], [0.66, 1.2, 0.98, 0, 1.75, 0, SHELL],
    [1.2, 0.5, 0.3, 0, 1.3, -0.1, DARK], [0.4, 0.34, 0.04, 0, 1.98, 0.49, INK],
  ];
  const DETAILS = [
    [0.5, 0.44, 0.03, 0, 1.98, 0.485, 0xb9bfcc], [0.1, 0.26, 0.01, -0.11, 1.99, 0.514, 0x2c3548],
    [0.56, 0.07, 0.2, 0, 1.2, 0.5, 0xc4c9d6], [0.46, 0.03, 0.14, 0, 1.245, 0.52, DARK],
    [0.09, 0.05, 0.05, -0.16, 1.48, 0.5, 0xaeb5c4], [0.09, 0.05, 0.05, 0, 1.48, 0.5, 0xaeb5c4], [0.09, 0.05, 0.05, 0.16, 1.48, 0.5, 0xaeb5c4],
    [0.99, 0.025, 0.81, 0, 2.2, 0, 0xaab0be], [0.99, 0.025, 0.81, 0, 0.62, 0, 0xaab0be], [0.5, 0.09, 0.5, 0, 2.38, 0, SHELL], [0.3, 0.07, 0.3, 0, 2.45, 0, 0x2a3a4d],
  ];
  // 모서리를 살짝 깎은 상자
  const bevelBox = (w, h, d, b) => {
    const x = w / 2 - b, y = h / 2 - b, shape = new THREE.Shape([[-x, -y], [x, -y], [x, y], [-x, y]].map(([a, c]) => new THREE.Vector2(a, c)));
    return new THREE.ExtrudeGeometry(shape, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, b - d / 2);
  };
  // 상자들을 색이 든 모양 하나로 합친다. 한 번에 그려서 가볍다.
  function weld(parts, fine) {
    const at = [], normal = [], paint = [], color = new THREE.Color();
    for (const [w, h, d, x, y, z, tint] of parts) {
      let g = fine && Math.min(w, h, d) > 0.06 ? bevelBox(w, h, d, Math.min(0.03, Math.min(w, h, d) * 0.3)) : new THREE.BoxGeometry(w, h, d);
      if (g.index) g = g.toNonIndexed();
      g.translate(x, y, z);
      at.push(...g.attributes.position.array);
      normal.push(...g.attributes.normal.array);
      color.setHex(tint);
      for (let i = 0; i < g.attributes.position.count; i++) paint.push(color.r, color.g, color.b);
    }
    const all = new THREE.BufferGeometry();
    all.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    all.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    all.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3));
    return all;
  }

  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  // 멀수록 하얀 공간에 녹아드는 기계. far: 이만큼 멀면 완전히 하얗다, gone: 1이면 가까워도 하얗다
  const mist = { far: { value: 4 }, gone: { value: 0 } };
  const misty = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  misty.onBeforeCompile = (shader) => {
    shader.uniforms.mistFar = mist.far;
    shader.uniforms.mistGone = mist.gone;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float mistFar;\nuniform float mistGone;\nvoid main() {')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.), max(mistGone, smoothstep(mistFar * .3, mistFar, length(vViewPosition))));');
  };

  const NOISE = `
    float hash(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
    float noise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

  const LINES = 340;
  const ink = { travel: { value: 0 }, power: { value: 0 }, heavy: { value: 0 }, reach: { value: 1 }, dive: { value: 0 }, roll: { value: 0 } };
  // 붓으로 그은 듯한 먹선. 카메라가 가운데에 있고 앞(-Z)에서 와서 뒤로 지나간다.
  function buildLines() {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    const seat = [], run = [], bunches = Array.from({ length: 13 }, () => Math.random() * Math.PI * 2);
    for (let i = 0; i < LINES; i++) {
      const bunched = i % 5 < 3, angle = bunched ? bunches[i % 13] + (Math.random() + Math.random() - 1) * 0.22 : Math.random() * Math.PI * 2;
      seat.push(angle, 2.5 + Math.random() ** 1.4 * 7, 0.03 + Math.random() ** 5 * 0.42, 9 + Math.random() * 20);
      run.push(Math.random(), 0.8 + Math.random() * 0.5, Math.random() < 0.55 ? Math.random() * 0.12 : 0.3 + Math.random() * 0.45, Math.random());
    }
    g.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(seat), 4));
    g.setAttribute('run', new THREE.InstancedBufferAttribute(new Float32Array(run), 4));
    g.instanceCount = LINES;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: ink, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 seat; attribute vec4 run;
        uniform float travel, heavy, reach, dive, roll;
        varying vec2 at; varying float fade; varying float thin; varying vec2 kind;
        void main() {
          float z = mod(run.x * 130. + travel * run.y, 130.) - 108.;
          float a = seat.x + roll;
          vec2 out2 = vec2(cos(a), sin(a)), side = vec2(-out2.y, out2.x);
          // 떨어질 때 사람의 앞을 가리지 않게, 앞쪽에 오는 선은 사람 뒤로 물린다.
          float r = seat.y + dive * smoothstep(.1, .6, out2.y) * 5.;
          float wide = seat.z * (1. + heavy * (1.6 + 2.2 * step(.8, run.w)));
          float along = z + position.y * seat.w * reach;
          // 멀어서 너무 가늘어지면 점선처럼 끊겨 보이므로, 굵기는 지키고 대신 옅게 한다.
          float least = -(modelViewMatrix * vec4(out2 * r, along, 1.)).z * .0026;
          thin = clamp(wide / max(least, .0001), 0., 1.);
          vec3 p = vec3(out2 * r + side * position.x * max(wide, least), along);
          at = uv; kind = run.zw;
          fade = smoothstep(-108., -62., z) * (1. - smoothstep(8., 22., z));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        uniform float power, heavy;
        varying vec2 at; varying float fade; varying float thin; varying vec2 kind;
        ${NOISE}
        void main() {
          float taper = smoothstep(0., .3, at.y) * smoothstep(1., .5, at.y);
          float off = abs(at.x - .5) * 2.;
          float body = 1. - smoothstep(.3, 1., off / max(.02, taper));
          // 붓의 결: 길이 쪽으로 길게 갈라진다
          float hair = noise(vec2(at.x * 11. + kind.y * 90., at.y * 2.2 + kind.y * 31.)) * .65 + noise(vec2(at.x * 27. + kind.y * 50., at.y * 5.)) * .35;
          float dry = smoothstep(.62 - .5 * taper, .95 - .45 * taper, hair + .28);
          float shade = mix(kind.x, kind.x * .35, heavy);
          gl_FragColor = vec4(vec3(shade), body * dry * fade * thin * power * (1. - shade * .45));
        }`,
    }));
    mesh.frustumCulled = false;
    return mesh;
  }

  const place = new THREE.Matrix4(), turned = new THREE.Matrix4(), seatAt = new THREE.Vector3();
  // 둥글게 선 기계들을 놓는다. lift(i): 그 기계가 떠오른 정도(1이면 제자리)
  function seatRing(lift) {
    for (let i = 0; i < SEATS; i++) {
      const a = (i + 0.5) / SEATS * Math.PI * 2, k = lift(Math.abs(Math.sin(a / 2)), i);
      turned.makeRotationY(a);
      seatAt.set(0, 0, -9.5).applyMatrix4(turned);
      ring.setMatrixAt(i, place.copy(turned).setPosition(seatAt.x, -9 * (1 - k), seatAt.z));
      const size = 3.2 * clamp(k * 4 - 3);
      shades.setMatrixAt(i, place.makeRotationX(-Math.PI / 2).premultiply(turned).scale(seatAt.clone().set(size, size, 1)).setPosition(seatAt.x, 0.012, seatAt.z));
    }
    ring.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true;
  }

  function build() {
    // 바닥과 벽이 맞닿는 곳만 아주 옅게 어둡다. blank: 1이면 온통 하얗다
    sky = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 24), new THREE.ShaderMaterial({
      uniforms: { blank: { value: 0 } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        uniform float blank; varying vec3 p;
        void main() {
          float y = normalize(p).y;
          vec3 c = mix(vec3(.918, .925, .945), vec3(.985, .985, .99), y > 0. ? smoothstep(0., .42, y) : smoothstep(0., .3, -y));
          gl_FragColor = vec4(mix(c, vec3(1.), blank), 1.);
        }`,
    }));
    sky.renderOrder = -1;

    ring = new THREE.InstancedMesh(weld([...PARTS, ...DETAILS], true), plain, SEATS);
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.width = canvas.height = 128;
    const soft = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    [[0, 0.62], [0.42, 0.4], [0.7, 0.1], [1, 0]].forEach(([at, dark]) => soft.addColorStop(at, `rgba(28,34,52,${dark})`));
    c.fillStyle = soft;
    c.fillRect(0, 0, 128, 128);
    shades = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }), SEATS);
    ring.frustumCulled = shades.frustumCulled = false;
    seatRing(() => 1);

    floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;

    // 공간이 자리 잡는 순간 발밑에서 퍼지는 먹 물결
    wave = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        uniform float k; varying vec2 q;
        ${NOISE}
        void main() {
          float r = length(q), a = atan(q.y, q.x), edge = k * 12.5, n = noise(vec2(a * 5., r * .7)) * .8 + noise(vec2(a * 17., r * 2.)) * .4;
          float line = smoothstep(edge - 2.6 * (1. - k * .5), edge - .1, r) * (1. - smoothstep(edge - .1, edge + .12, r));
          gl_FragColor = vec4(vec3(.1, .12, .17), line * smoothstep(.35, .95, n + .15) * (1. - k) * (1. - k) * .8);
        }`,
    }));
    wave.rotation.x = -Math.PI / 2;
    wave.position.y = 0.02;
    wave.visible = false;
    root.add(sky, ring, shades, floor, wave);

    // 지나가는 길. 카메라가 원점이고 앞은 -Z다.
    tunnel = new THREE.Group();
    const lane = [];
    for (const side of [-1, 1]) for (const [y, x] of [[-3.7, 7.1], [-1, 6.4], [1.7, 7.1]]) for (let i = 0; i < 46; i++) {
      lane.push(new THREE.Matrix4().makeRotationY(-side * Math.PI / 2).setPosition(side * x, y - 0.4, 6 - i * GAP));
    }
    rows = new THREE.InstancedMesh(weld(PARTS), misty, lane.length);
    lane.forEach((spot, i) => rows.setMatrixAt(i, spot));
    rows.frustumCulled = false;
    lines = buildLines();
    tunnel.add(rows, lines);
    tunnel.visible = false;
    root.add(tunnel);
  }

  const tilt = new THREE.Quaternion(), euler = new THREE.Euler();
  // 다 펼쳐진 모습
  function settle() {
    tunnel.visible = wave.visible = false;
    ring.visible = shades.visible = floor.visible = true;
    floor.material.opacity = 0.2;
    sky.material.uniforms.blank.value = 0;
    seatRing(() => 1);
  }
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
      if (on) settle();
    },
    settle,
    // 펼쳐지는 장면의 한 순간. t: 흐른 시간(초), T: 장면마다의 시각 { coverTo, dive, fall, rise }, x: 쓰는 사람의 자리, light: 느린 기기
    play(t, T, camera, x, light) {
      const s = t - T.coverTo, u = clamp(s / 0.75);
      const travel = SPEED * (u < 1 ? 0.75 * (u ** 3 - u ** 4 / 2) : 0.375 + s - 0.75); // 멈춰 있다가 매끄럽게 빨라진다
      const dive = smooth(t, T.dive, T.fall), rising = t - T.rise;
      const inkLeft = 1 - smooth(t, T.rise - 0.24, T.rise + 0.1);
      sky.material.uniforms.blank.value = 1 - smooth(t, T.rise + 0.1, T.rise + 1);

      tunnel.visible = inkLeft > 0;
      if (tunnel.visible) {
        const gone = smooth(t, T.dive + (T.fall - T.dive) * 0.55, T.fall + 0.08), roll = -1.45 * dive;
        mist.far.value = 5 + 78 * smooth(t, T.coverTo + 0.08, T.coverTo + 0.85);
        mist.gone.value = gone;
        rows.visible = gone < 1;
        rows.position.z = travel % GAP;
        rows.rotation.z = roll;
        ink.travel.value = travel * 2.7;
        ink.power.value = (0.25 + 0.75 * smooth(t, T.coverTo - 0.1, T.coverTo + 0.5)) * inkLeft;
        ink.heavy.value = smooth(t, T.dive + 0.25, T.fall + 0.05);
        ink.reach.value = 0.35 + 0.65 * u + dive * 0.5;
        ink.dive.value = dive;
        ink.roll.value = roll;
        lines.geometry.instanceCount = light ? LINES / 2 : LINES;
        tunnel.position.copy(camera.position);
        tunnel.quaternion.copy(camera.quaternion).multiply(tilt.setFromEuler(euler.set(-dive * 1.6, 0, 0)));
      }

      ring.visible = shades.visible = rising > 0;
      floor.visible = rising > 0.3;
      floor.material.opacity = 0.2 * smooth(rising, 0.3, 0.9);
      if (rising > 0) {
        seatRing((far) => { // 기계들이 조금씩 차례로 떠올라 살짝 넘쳤다가 가라앉는다
          const k = clamp((rising - far * 0.16) / 0.95) - 1;
          return 1 + 1.7 * k ** 3 + 0.7 * k ** 2;
        });
      }
      const spread = (rising - 0.5) / 0.85;
      wave.visible = spread > 0 && spread < 1;
      wave.position.x = x;
      wave.material.uniforms.k.value = 1 - (1 - clamp(spread)) ** 2;
    },
    update(camera) { if (root.visible) sky.position.copy(camera.position); },
  };
}
