// 3D 교실 배경. 같은 모양(책상, 의자 등)은 한꺼번에 그려서(InstancedMesh) 휴대폰에서도 가볍다.
(function () {
  'use strict';
  const HALF_X = 9.5, HALF_Z = 8.5, HEIGHT = 4.7;
  const RING_RADIUS = 4.85, RING_DESKS = 22;

  window.buildClassroom = function (THREE, scene) {
    const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
    const M = {
      wall: lambert(0xb9a8cc), ceiling: lambert(0xf1f0ec), wood: lambert(0xa8622f), door: lambert(0xb9713a),
      metal: lambert(0x9298a2), dark: lambert(0x3d424c), top: lambert(0xffffff), seat: lambert(0x7d2f22),
      board: lambert(0x1c8a46), chalk: lambert(0x24513f), frame: lambert(0xb9bcc0), paper: lambert(0xffffff),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffffff }), corridor: lambert(0x74858f),
      sky: new THREE.MeshBasicMaterial({ color: 0xdceffc }), leaf: lambert(0x3f7f3c), pot: lambert(0x8a5a3c),
    };
    const BOX = new THREE.BoxGeometry(1, 1, 1);

    // ── 같은 모양을 모아 두었다가 한 번에 그린다 ─────────────
    const batches = new Map();
    const matrix = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    function put(geometry, material, m, color) {
      const key = geometry.uuid + material.uuid;
      if (!batches.has(key)) batches.set(key, { geometry, material, items: [] });
      batches.get(key).items.push([m, color]);
    }
    const box = (material, x, y, z, sx, sy, sz, color) => put(BOX, material, matrix(x, y, z, sx, sy, sz), color);
    // 부품 목록으로 된 가구를 원하는 위치에 놓는다.
    function place(parts, at, color) {
      for (const [geometry, material, local] of parts) {
        put(geometry, material, at.clone().multiply(local), material === M.top ? color : undefined);
      }
    }
    function canvasTexture(w, h, draw) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      draw(canvas.getContext('2d'), w, h);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return texture;
    }
    function plane(material, w, h, x, y, z, rx, ry) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      scene.add(m);
      return m;
    }

    // ── 바닥, 벽, 천장 (안쪽에서만 보인다) ────────────────────
    const terrazzo = canvasTexture(512, 512, (c, w, h) => {
      c.fillStyle = '#b9b6aa';
      c.fillRect(0, 0, w, h);
      const colors = ['#8d8a80', '#d8d5ca', '#9c948a', '#77756e', '#e6e3d8'];
      for (let i = 0; i < 5200; i++) {
        c.fillStyle = colors[i % colors.length];
        c.beginPath();
        c.ellipse(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.6, 1 + Math.random() * 1.8, Math.random() * 3, 0, 7);
        c.fill();
      }
      c.strokeStyle = '#8b887e';
      c.lineWidth = 3;
      c.strokeRect(0, 0, w, h);
    });
    terrazzo.wrapS = terrazzo.wrapT = THREE.RepeatWrapping;
    terrazzo.repeat.set(HALF_X / 1.1, HALF_Z / 1.1);
    const floor = plane(new THREE.MeshStandardMaterial({ map: terrazzo, roughness: 0.55 }), HALF_X * 2, HALF_Z * 2, 0, 0, 0, -Math.PI / 2, 0);
    floor.receiveShadow = true;
    plane(M.ceiling, HALF_X * 2, HALF_Z * 2, 0, HEIGHT, 0, Math.PI / 2, 0);
    plane(M.wall, HALF_X * 2, HEIGHT, 0, HEIGHT / 2, -HALF_Z, 0, 0);
    plane(M.wall, HALF_X * 2, HEIGHT, 0, HEIGHT / 2, HALF_Z, 0, Math.PI);
    plane(M.wall, HALF_Z * 2, HEIGHT, -HALF_X, HEIGHT / 2, 0, 0, Math.PI / 2);
    plane(M.wall, HALF_Z * 2, HEIGHT, HALF_X, HEIGHT / 2, 0, 0, -Math.PI / 2);
    for (const x of [-6, -2, 2, 6]) {
      for (const z of [-5.2, 0, 5.2]) box(M.lamp, x, HEIGHT - 0.05, z, 0.32, 0.08, 2.6);
    }

    // ── 책상과 의자 ────────────────────────────────────────
    const DESK_H = 1.12;
    const topShape = (grow) => {
      const s = new THREE.Shape();
      const inner = 0.55 + grow, outer = 0.665 + grow, front = -0.42 - grow, back = 0.42 + grow;
      s.moveTo(-inner + 0.08, front);
      s.lineTo(inner - 0.08, front);
      s.quadraticCurveTo(inner, front, inner + 0.01, front + 0.08);
      s.lineTo(outer, back - 0.08);
      s.quadraticCurveTo(outer, back, outer - 0.1, back);
      s.quadraticCurveTo(0, back - 0.17, -outer + 0.1, back);
      s.quadraticCurveTo(-outer, back, -outer, back - 0.08);
      s.lineTo(-inner - 0.01, front + 0.08);
      s.quadraticCurveTo(-inner, front, -inner + 0.08, front);
      return s;
    };
    const slab = (grow, depth) => new THREE.ExtrudeGeometry(topShape(grow), { depth, bevelEnabled: false, curveSegments: 6 }).rotateX(Math.PI / 2);
    const deskTop = slab(0, 0.04), deskRim = slab(0.022, 0.055);
    const deskParts = [
      [deskTop, M.top, matrix(0, DESK_H, 0)],
      [deskRim, M.dark, matrix(0, DESK_H - 0.012, 0)],
      [BOX, M.dark, matrix(0, DESK_H + 0.004, -0.38, 0.5, 0.012, 0.05)],
      [BOX, M.metal, matrix(0, DESK_H - 0.14, 0, 0.98, 0.15, 0.56)],
      [BOX, M.metal, matrix(0, 0.3, 0, 1.04, 0.05, 0.05)],
    ];
    for (const side of [-0.53, 0.53]) {
      deskParts.push(
        [BOX, M.metal, matrix(side, 0.55, 0, 0.075, 0.95, 0.11)],
        [BOX, M.dark, matrix(side, 0.62, 0, 0.095, 0.07, 0.13)],
        [BOX, M.metal, matrix(side, 0.05, 0, 0.085, 0.075, 0.74)],
        [BOX, M.dark, matrix(side, 0.045, 0.38, 0.095, 0.085, 0.07)],
        [BOX, M.dark, matrix(side, 0.045, -0.38, 0.095, 0.085, 0.07)]);
    }
    const chairParts = [
      [BOX, M.seat, matrix(0, 0.64, 0, 0.6, 0.045, 0.56)],
      [BOX, M.seat, matrix(0, 1.12, 0.3, 0.58, 0.36, 0.045, -0.14)],
      [BOX, M.metal, matrix(-0.27, 0.68, 0.27, 0.045, 1.0, 0.045, 0.06)],
      [BOX, M.metal, matrix(0.27, 0.68, 0.27, 0.045, 1.0, 0.045, 0.06)],
      [BOX, M.metal, matrix(-0.27, 0.32, -0.2, 0.045, 0.66, 0.045, -0.1)],
      [BOX, M.metal, matrix(0.27, 0.32, -0.2, 0.045, 0.66, 0.045, -0.1)],
      [BOX, M.metal, matrix(-0.27, 0.03, 0.02, 0.045, 0.045, 0.66)],
      [BOX, M.metal, matrix(0.27, 0.03, 0.02, 0.045, 0.045, 0.66)],
    ];
    const BEIGE = new THREE.Color(0xe6c092), LIME = new THREE.Color(0xc9d264);

    // 싸움터를 둘러싼 책상
    for (let i = 0; i < RING_DESKS; i++) {
      const a = (i / RING_DESKS) * Math.PI * 2 + Math.PI / 2;
      place(deskParts, matrix(Math.cos(a) * RING_RADIUS, 0, Math.sin(a) * RING_RADIUS, 1, 1, 1, 0, Math.atan2(Math.cos(a), Math.sin(a)), 0),
        i % 5 === 1 || i % 11 === 10 ? LIME : BEIGE);
    }
    // 벽 쪽에 쌓아 둔 책상: 책상 위에 뒤집은 책상, 그리고 의자
    function stack(x, z, ry, n) {
      const base = matrix(x, 0, z, 1, 1, 1, 0, ry, 0);
      place(deskParts, base, n % 3 ? BEIGE : LIME);
      place(deskParts, base.clone().multiply(matrix(0, DESK_H * 2 + 0.01, 0, 1, 1, 1, Math.PI, 0.05 * (n % 3 - 1), 0)), BEIGE);
      if (n % 2) place(chairParts, base.clone().multiply(matrix(0, 0, 0.35, 1, 1, 1, 0, 0.12, 0)));
      else place(chairParts, base.clone().multiply(matrix(0.05, DESK_H + 0.68, -0.05, 1, 1, 1, Math.PI, 0.3, 0)));
    }
    [-5.6, -4.2, -2.8, -1.4, 0, 1.4, 2.8].forEach((z, i) => stack(-8.6, z, Math.PI / 2, i));
    [-3.6, -2.2, -0.8].forEach((x, i) => stack(x, -7.7, 0, i + 1));
    [7, 8.4].forEach((x, i) => stack(x, -7.6, 0, i + 2));
    [-5.4, -4, 3.4, 4.8].forEach((z, i) => stack(8.6, z, -Math.PI / 2, i + 1));

    // ── 뒷벽: 문, 게시판, 시계, 교탁 ──────────────────────────
    const back = -HALF_Z;
    box(M.wood, -6.6, 1.75, back + 0.04, 1.9, 3.5, 0.1);
    box(M.door, -6.6, 1.5, back + 0.1, 1.6, 3, 0.08);
    box(M.corridor, -6.6, 3.2, back + 0.1, 1.6, 0.42, 0.06);
    box(M.sky, -6.85, 1.85, back + 0.15, 0.16, 1.3, 0.02);
    box(M.metal, -6.0, 1.45, back + 0.17, 0.07, 0.24, 0.07);

    const noticeBoard = canvasTexture(1024, 420, (c, w, h) => {
      c.fillStyle = '#1b8a45';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#2a9c55';
      c.fillRect(700, 30, 260, 150);
      const sheet = (x, y, sw, sh, fill, tilt = 0) => {
        c.save();
        c.translate(x, y);
        c.rotate(tilt);
        c.fillStyle = 'rgba(0,0,0,.25)';
        c.fillRect(4, 5, sw, sh);
        c.fillStyle = fill;
        c.fillRect(0, 0, sw, sh);
        c.fillStyle = 'rgba(70,80,100,.35)';
        for (let i = 18; i < sh - 12; i += 13) c.fillRect(10, i, sw - 20 - (i % 3) * 8, 3);
        c.restore();
      };
      sheet(30, 95, 60, 220, '#f4f4f0');
      sheet(110, 165, 115, 160, '#e9dcae');
      sheet(245, 155, 165, 180, '#a9d4ee');
      c.fillStyle = '#f3c63c';
      c.beginPath();
      c.arc(325, 235, 32, 0, 7);
      c.fill();
      sheet(430, 160, 80, 175, '#f1f1ec');
      sheet(530, 160, 75, 110, '#f1f1ec');
      sheet(535, 90, 80, 48, '#d3e26a');
      sheet(640, 290, 80, 100, '#ffffff', 0.12);
      sheet(730, 170, 85, 110, '#ffffff', -0.05);
      sheet(850, 165, 90, 105, '#ffffff', 0.07);
      sheet(745, 300, 80, 95, '#ffffff', 0.04);
      sheet(860, 295, 80, 100, '#ffffff', -0.08);
      c.fillStyle = '#f0b429';
      for (const [x, y] of [[150, 45], [700, 125], [840, 125]]) c.fillRect(x, y, 95, 26);
    });
    box(M.frame, 3.6, 2.35, back + 0.04, 6.1, 2.6, 0.08);
    plane(new THREE.MeshLambertMaterial({ map: noticeBoard }), 5.9, 2.42, 3.6, 2.35, back + 0.09, 0, 0);

    const clockFace = canvasTexture(256, 256, (c) => {
      c.fillStyle = '#fbfaf4';
      c.fillRect(0, 0, 256, 256);
      c.translate(128, 128);
      c.fillStyle = '#222';
      c.font = 'bold 30px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let n = 1; n <= 12; n++) c.fillText(n, Math.sin(n * Math.PI / 6) * 92, -Math.cos(n * Math.PI / 6) * 92);
      c.lineCap = 'round';
      for (const [angle, length, width] of [[10.6 * Math.PI / 6, 52, 9], [36 * Math.PI / 30, 78, 6]]) {
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.sin(angle) * length, -Math.cos(angle) * length);
        c.stroke();
      }
    });
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 36), M.dark);
    clock.rotation.x = Math.PI / 2;
    clock.position.set(3.4, 4.15, back + 0.06);
    scene.add(clock);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.36, 36), new THREE.MeshLambertMaterial({ map: clockFace }));
    face.position.set(3.4, 4.15, back + 0.12);
    scene.add(face);

    box(M.top, 3.4, 1.62, -6.9, 2.1, 0.07, 0.8, BEIGE);
    box(M.frame, 3.4, 1.25, -6.6, 1.9, 0.6, 0.05);
    for (const x of [2.5, 4.3]) for (const z of [-7.2, -6.6]) box(M.metal, x, 0.8, z, 0.07, 1.6, 0.07);

    // ── 왼쪽 벽: 복도 쪽 나무 창문과 선풍기 ─────────────────────
    const left = -HALF_X;
    box(M.wood, left + 0.04, 2.95, -1.2, 0.1, 2.5, 11.6);
    for (let i = 0; i < 4; i++) {
      const z = -5.4 + i * 2.8;
      for (const [y, h] of [[2.45, 1.2], [3.62, 0.82]]) {
        box(M.corridor, left + 0.08, y, z, 0.06, h, 2.5);
        box(M.sky, left + 0.1, y + h * 0.14, z - 0.45 + (i % 2) * 0.7, 0.05, h * 0.42, 0.95);
        box(M.wood, left + 0.13, y, z, 0.05, h, 0.07);
      }
    }
    const fan = new THREE.Group();
    fan.position.set(left + 0.55, 3.75, -7.4);
    fan.rotation.y = Math.PI / 4;
    fan.add(new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 8, 32), M.dark));
    const blades = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(BOX, M.dark);
      blade.scale.set(0.2, 0.36, 0.02);
      blade.position.set(-Math.sin(i * Math.PI / 2) * 0.22, Math.cos(i * Math.PI / 2) * 0.22, 0);
      blade.rotation.set(0, 0.4, i * Math.PI / 2, 'ZYX');
      blades.add(blade);
    }
    fan.add(blades);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), M.dark);
    fan.add(hub);
    scene.add(fan);

    // ── 오른쪽 벽: 바깥 창문 ─────────────────────────────────
    const right = HALF_X;
    box(M.frame, right - 0.04, 2.75, 0, 0.1, 2.5, 12.6);
    for (let i = 0; i < 5; i++) {
      box(M.sky, right - 0.09, 2.75, -5 + i * 2.5, 0.06, 2.3, 2.25);
      box(M.frame, right - 0.13, 2.75, -5 + i * 2.5, 0.05, 2.3, 0.06);
    }

    // ── 앞벽: 칠판 ─────────────────────────────────────────
    const chalkboard = canvasTexture(1024, 320, (c, w, h) => {
      c.fillStyle = '#24513f';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#eef3ea';
      c.font = 'bold 120px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      c.textAlign = 'center';
      c.fillText('수성대전', w / 2, 170);
      c.font = '44px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      c.fillStyle = '#f4d774';
      c.fillText('오늘의 당번: 홍염, 청뢰', w / 2, 255);
    });
    box(M.wood, 0, 2.5, HALF_Z - 0.04, 8.3, 2.7, 0.08);
    plane(new THREE.MeshLambertMaterial({ map: chalkboard }), 8, 2.45, 0, 2.5, HALF_Z - 0.09, 0, Math.PI);

    // 화분
    const leaf = new THREE.SphereGeometry(1, 10, 8);
    put(new THREE.CylinderGeometry(0.32, 0.24, 0.55, 18), M.pot, matrix(-8.5, 0.28, 5.2));
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, r = 0.25 + (i % 3) * 0.13;
      put(leaf, M.leaf, matrix(-8.5 + Math.cos(a) * r, 0.85 + (i % 4) * 0.24, 5.2 + Math.sin(a) * r, 0.34, 0.05, 0.15, 0.3, -a, 0.6));
    }

    for (const { geometry, material, items } of batches.values()) {
      const m = new THREE.InstancedMesh(geometry, material, items.length);
      items.forEach(([local, color], i) => {
        m.setMatrixAt(i, local);
        if (color) m.setColorAt(i, color);
      });
      m.castShadow = [M.top, M.dark, M.metal, M.seat].includes(material);
      m.receiveShadow = material !== M.lamp && material !== M.sky;
      m.frustumCulled = false;
      scene.add(m);
    }
    return { update(time) { blades.rotation.z = time * 7; } };
  };
})();
