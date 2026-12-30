'use strict';
// 우지율의 초대형 거인: 살가죽 없이 붉은 근육이 드러난 몸과, 변신할 때의 번개, 증기, 천장 조각.
const Titan = (() => {
  const SIZE = 2.8, SHIFT = [-0.55, -0.72]; // SIZE: 키의 배율, SHIFT: 뒤로, 옆으로 비켜선 거리. 오른발과 오른팔이 상대와 한 줄에 놓인다
  const LOOK = { skin: 0xb3372f, height: SIZE, curry: true };
  const pictures = {}; // 한 번 그린 그림은 두 자리가 함께 쓴다
  function picture(THREE, name, w, h, draw) {
    if (pictures[name]) return pictures[name];
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    let seed = 7;
    draw(canvas.getContext('2d'), w, h, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const map = pictures[name] = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    return map;
  }
  // 위아래로 흐르는 근육의 결
  function fibres(c, w, h, random) {
    c.fillStyle = '#a5302a';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w * 1.6; i++) {
      const x = random() * w, y = random() * h, long = h * (0.2 + random() * 0.5), bend = (random() - 0.5) * 16;
      c.strokeStyle = ['#6d1613', '#8b211c', '#c74a3c', '#d9705d', '#7d1b17', '#e39a83'][Math.floor(random() * 6)];
      c.globalAlpha = 0.25 + random() * 0.45;
      c.lineWidth = 0.8 + random() * 2.2;
      for (const up of [0, -h]) {
        c.beginPath();
        c.moveTo(x, y + up);
        c.quadraticCurveTo(x + bend, y + up + long / 2, x, y + up + long);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }
  // 얼굴: 하얀 머리뼈, 움푹 들어간 눈, 입술 없이 드러난 이. 앞은 가로의 1/4 자리다
  function face(c, w, h, random) {
    fibres(c, w, h, random);
    const x = w / 4, shape = (color, points) => { c.fillStyle = color; c.beginPath(); points.forEach(([a, b], i) => (i ? c.lineTo(x + a, b) : c.moveTo(x + a, b))); c.closePath(); c.fill(); };
    const bone = c.createLinearGradient(0, 0, 0, h * 0.46);
    bone.addColorStop(0, '#d9bda6');
    bone.addColorStop(1, '#ecd8c4');
    c.fillStyle = bone;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(w, 0);
    c.lineTo(w, h * 0.4);
    c.bezierCurveTo(w * 0.7, h * 0.56, w * 0.5, h * 0.44, x + 92, h * 0.4);
    c.quadraticCurveTo(x + 40, h * 0.42, x, h * 0.455);
    c.quadraticCurveTo(x - 40, h * 0.42, x - 92, h * 0.4);
    c.lineTo(0, h * 0.44);
    c.fill();
    c.strokeStyle = '#b08a72';
    c.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const a = random() * w, b = h * (0.12 + random() * 0.26); c.globalAlpha = 0.4; c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + 14, b + 6, a + 30, b - 3); c.stroke(); }
    c.globalAlpha = 1;
    for (const s of [-1, 1]) {
      shape('#1a0504', [[s * 13, h * 0.47], [s * 62, h * 0.425], [s * 70, h * 0.5], [s * 48, h * 0.545], [s * 18, h * 0.53]]);
      c.fillStyle = '#fff3d2';
      c.beginPath(); c.ellipse(x + s * 40, h * 0.496, 10, 6.5, 0, 0, 7); c.fill();
      c.fillStyle = '#2a0a06';
      c.beginPath(); c.arc(x + s * 38, h * 0.496, 3.4, 0, 7); c.fill();
      shape('#ecd2bb', [[s * 74, h * 0.53], [s * 30, h * 0.575], [s * 36, h * 0.61], [s * 82, h * 0.575]]); // 광대뼈
    }
    shape('#2a0806', [[-7, h * 0.555], [7, h * 0.555], [11, h * 0.605], [-11, h * 0.605]]); // 코
    c.fillStyle = '#2a0806';
    c.beginPath(); c.roundRect(x - 58, h * 0.638, 116, h * 0.125, 16); c.fill();
    c.fillStyle = '#fbf0db';
    for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) { c.beginPath(); c.roundRect(x - 52 + i * 11.7, h * (0.65 + row * 0.052), 10, h * 0.047, 3); c.fill(); }
  }

  // body: { spine, head, arms, fores, legs, shins, feet, side }. side: 왼쪽 관절이 있는 쪽의 부호
  function dress(THREE, { spine, head, arms, fores, legs, shins, feet, torso, leg: L, side }) {
    const meat = (x, y) => {
      const map = picture(THREE, 'fibres', 256, 256, fibres).clone();
      map.repeat.set(x, y);
      return new THREE.MeshStandardMaterial({ map, roughness: 0.48 });
    };
    const red = meat(3, 1), wide = meat(5, 2), cream = new THREE.MeshStandardMaterial({ color: 0xe6cbb5, roughness: 0.7 });
    const add = (geometry, material, parent, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const ball = new THREE.SphereGeometry(1, 24, 18);
    const lump = (material, parent, [x, y, z], [a, b, c], turn = 0) => { const m = add(ball, material, parent, x, y, z); m.scale.set(a, b, c); m.rotation.z = turn; return m; };
    const lathe = (points) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(30).map((p) => p.setX(Math.max(0, p.x))), 32);

    // 몸통: 넓은 어깨, 잘록한 허리, 가슴과 여덟 조각의 배
    const T = torso;
    add(lathe([[0, -0.14], [0.13, -0.11], [0.19, -0.02], [0.185, 0.12 * T], [0.2, 0.28 * T], [0.275, 0.48 * T], [0.325, 0.64 * T], [0.27, 0.74 * T], [0.12, 0.8 * T], [0, 0.81 * T]]).scale(1, 1, 0.62), wide, spine);
    lump(cream, spine, [0, 0.4 * T, 0.148], [0.026, 0.29, 0.022]); // 가운데의 하얀 힘줄
    for (const s of [-1, 1]) {
      lump(red, spine, [s * 0.128, 0.575 * T, 0.14], [0.135, 0.092, 0.066], s * 0.18);
      [0.02, 0.135, 0.25, 0.365].forEach((y, i) => lump(red, spine, [s * 0.06, y * T, 0.128 + i * 0.005], [0.054, 0.044, 0.034]));
      for (let i = 0; i < 4; i++) lump(red, spine, [s * (0.175 + i * 0.016), (0.14 + i * 0.1) * T, 0.075], [0.045, 0.034, 0.075], s * 0.5); // 옆구리
      lump(red, spine, [s * 0.15, 0.76 * T, -0.02], [0.15, 0.062, 0.085], -s * 0.5); // 목덜미
      lump(red, spine, [s * 0.13, 0.52 * T, -0.12], [0.135, 0.16, 0.06]);
    }
    add(new THREE.CylinderGeometry(0.085, 0.115, 0.2, 24), red, spine, 0, 0.86 * T, 0);

    const skull = add(new THREE.SphereGeometry(1, 40, 30), new THREE.MeshStandardMaterial({ map: picture(THREE, 'face', 1024, 512, face), roughness: 0.6 }), head, 0, -0.06, 0.02);
    skull.scale.set(0.185, 0.245, 0.215);
    for (const s of [-1, 1]) lump(cream, head, [s * 0.182, -0.07, 0], [0.02, 0.045, 0.03]);

    arms.forEach((arm, i) => {
      arm.position.x *= 1.3;
      lump(red, arm, [0, -0.02, 0], [0.135, 0.15, 0.135]);
      add(lathe([[0, 0.05], [0.09, 0.03], [0.118, -0.12], [0.1, -0.26], [0.074, -0.4], [0, -0.43]]), red, arm);
      lump(red, arm, [0, -0.17, 0.05], [0.072, 0.13, 0.07]);
      const fore = fores[i];
      add(lathe([[0, 0.05], [0.07, 0.02], [0.098, -0.09], [0.075, -0.24], [0.053, -0.36], [0, -0.38]]), red, fore);
      add(new THREE.CylinderGeometry(0.063, 0.06, 0.07, 20), cream, fore, 0, -0.35, 0);
      // 말아 쥔 주먹
      lump(red, fore, [0, -0.455, 0], [0.088, 0.085, 0.07]);
      for (let k = 0; k < 4; k++) {
        lump(red, fore, [(k - 1.5) * 0.042, -0.522, 0.012], [0.024, 0.032, 0.04]);
        lump(cream, fore, [(k - 1.5) * 0.042, -0.535, 0.032], [0.014, 0.012, 0.014]);
      }
      lump(red, fore, [(i ? 1 : -1) * side * 0.088, -0.46, 0.03], [0.026, 0.055, 0.03]);
    });
    legs.forEach((leg, i) => {
      leg.position.x *= 1.35;
      add(lathe([[0, 0.09], [0.12, 0.05], [0.168, -0.1], [0.155, -0.27], [0.11, -0.47], [0.082, -L], [0, -L - 0.03]]), wide, leg);
      lump(red, leg, [0, -0.24, 0.075], [0.09, 0.2, 0.085]);
      const shin = shins[i];
      lump(cream, shin, [0, 0, 0.05], [0.07, 0.09, 0.062]);
      lump(cream, shin, [0, -0.13, 0.066], [0.03, 0.13, 0.024]);
      add(lathe([[0, 0.06], [0.08, 0.02], [0.105, -0.14], [0.085, -0.3], [0.055, -L + 0.08], [0, -L + 0.04]]), red, shin);
      add(new THREE.CylinderGeometry(0.068, 0.07, 0.1, 20), cream, shin, 0, -L + 0.12, 0);
      const foot = feet[i];
      lump(red, foot, [0, -0.012, 0.055], [0.088, 0.062, 0.155]);
      for (let k = 0; k < 5; k++) lump(red, foot, [(k - 2) * 0.036, -0.03, 0.2 - Math.abs(k - 2) * 0.008], [0.02, 0.024, 0.038]);
    });
    return { update() {} };
  }

  // 변신과 되돌아올 때의 번개, 증기, 떨어지는 천장 조각
  function effects(THREE, scene, order) {
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);
    const soft = picture(THREE, 'steam', 128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, '#ffffffee');
      g.addColorStop(0.45, '#ffffff88');
      g.addColorStop(1, '#ffffff00');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    });
    const puffs = Array.from({ length: 34 }, (_, i) => {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: i % 4 ? 0xffffff : 0xffe2c4, transparent: true, depthWrite: false }));
      puff.renderOrder = order;
      root.add(puff);
      return { puff, turn: i * 2.4, late: (i * 0.37 % 1) * 0.35, far: 0.5 + (i * 0.61 % 1) * 1.9, high: (i * 0.29 % 1) * 5, size: 1.5 + (i * 0.47 % 1) * 1.8 };
    });
    // 하늘에서 꽂히는 지그재그 번개
    const zigzag = (seed, width) => {
      const points = [], N = 9;
      for (let i = 0; i <= N; i++) points.push([i && i < N ? (((seed * (i + 3) * 0.618) % 1) - 0.5) * 1.5 : 0, 9 * (1 - i / N)]);
      return new THREE.ShapeGeometry(new THREE.Shape([...points.map(([x, y], i) => [x - width * (1 - i / N * 0.6), y]), ...[...points].reverse().map(([x, y], i) => [x + width * (0.4 + i / N * 0.6), y])].map(([x, y]) => new THREE.Vector2(x, y))));
    };
    const bolts = [1.7, 4.3, 7.9, 2.9].map((seed, i) => {
      const group = new THREE.Group();
      [[0.2, 0xffc53d, 0.75], [0.08, 0xffffff, 1]].forEach(([width, color, opacity], k) => {
        const mesh = new THREE.Mesh(zigzag(seed, width), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
        mesh.renderOrder = order + 1 + k;
        group.add(mesh);
      });
      group.position.x = [0, -1, 1.1, 0.3][i];
      root.add(group);
      return { group, from: i * 90, to: i * 90 + 190 };
    });
    const chunk = new THREE.BoxGeometry(1, 0.35, 0.8), plaster = new THREE.MeshStandardMaterial({ color: 0xe9e6dd, roughness: 0.95 });
    const chunks = Array.from({ length: 22 }, (_, i) => {
      const mesh = new THREE.Mesh(chunk, plaster);
      mesh.castShadow = true;
      root.add(mesh);
      return { mesh, turn: i * 2.4, far: 0.9 + (i * 0.61 % 1) * 2.6, size: 0.12 + (i * 0.37 % 1) * 0.3, up: 0.5 + (i * 0.23 % 1) * 2.5 };
    });
    let broken = false, few = false;
    return {
      END: 2300,
      // roof: 천장 조각이 떨어진다, calm: 번쩍이지 않는다
      start(x, roof, light, calm) { root.position.set(x, 0, 0); root.visible = true; broken = roof; few = light; bolts.forEach((bolt) => { bolt.off = calm || !roof; }); },
      draw(ms, camera) {
        const t = ms / 1000;
        puffs.forEach(({ puff, turn, late, far, high, size }, i) => {
          const k = (t - late) / 1.75, tall = broken ? 1 : 0.55;
          puff.visible = k > 0 && k < 1 && !(few && i % 2);
          if (!puff.visible) return;
          const out = far * (0.5 + 1.1 * (1 - Math.pow(1 - k, 2)));
          puff.position.set(Math.cos(turn) * out, (0.3 + high) * tall + k * 1.3, Math.sin(turn) * out);
          puff.scale.setScalar(size * (0.6 + 1.1 * k));
          puff.material.opacity = 0.85 * Math.min(1, k * 9) * Math.pow(1 - k, 1.3);
        });
        for (const { group, from, to, off } of bolts) {
          group.visible = !off && ms >= from && ms < to;
          group.rotation.y = Math.atan2(camera.position.x - root.position.x, camera.position.z);
        }
        for (const { mesh, turn, far, size, up } of chunks) {
          mesh.visible = broken && ms < 2200;
          if (!mesh.visible) continue;
          mesh.position.set(Math.cos(turn) * far * (0.5 + 0.7 * Math.min(1, t)), Math.max(size * 0.2, 4.6 + up * t - 4.9 * t * t), Math.sin(turn) * far * (0.5 + 0.7 * Math.min(1, t)));
          const spin = Math.min(t, 1.1);
          mesh.rotation.set(turn + spin * 4, turn * 2, spin * 3);
          mesh.scale.setScalar(size * Math.min(1, (2200 - ms) / 300));
        }
      },
      stop() { root.visible = false; },
    };
  }
  return { SIZE, SHIFT, LOOK, dress, effects };
})();
