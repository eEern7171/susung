// 3D 교실 배경. 같은 모양(책상, 의자 등)은 한꺼번에 그려서(InstancedMesh) 휴대폰에서도 가볍다.
(function () {
  'use strict';
  // 칠판을 바라볼 때 왼쪽 벽은 x = HALF_X, 오른쪽(복도 쪽) 벽은 x = CORRIDOR_X
  const HALF_X = 9.5, CORRIDOR_X = -7.5, HALF_Z = 10.5, HEIGHT = 4.7;
  const WIDTH = HALF_X - CORRIDOR_X, CENTER_X = (HALF_X + CORRIDOR_X) / 2;
  const RING_RADIUS = 4.85, RING_DESKS = 22;

  window.buildClassroom = function (THREE, scene, Reflector) {
    const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
    const M = {
      wall: lambert(0xb9a8cc), ceiling: lambert(0xf1f0ec), wood: lambert(0xa8622f), door: lambert(0xb9713a),
      metal: lambert(0x9298a2), dark: lambert(0x3d424c), top: lambert(0xffffff), seat: lambert(0x7d2f22),
      board: lambert(0x1c8a46), chalk: lambert(0x24513f), frame: lambert(0xb9bcc0), paper: lambert(0xffffff),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffffff }), corridor: lambert(0x74858f),
      sky: new THREE.MeshBasicMaterial({ color: 0xdceffc }), blade: lambert(0xa3a9b4), fan: lambert(0x3d424c),
    };
    const BOX = new THREE.BoxGeometry(1, 1, 1);

    // ── 같은 모양을 모아 두었다가 한 번에 그린다 ─────────────
    const batches = new Map();
    let extra = false; // true인 동안 놓은 물건은 저사양에서 숨긴다
    const matrix = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    function put(geometry, material, m, color) {
      const key = geometry.uuid + material.uuid + extra;
      if (!batches.has(key)) batches.set(key, { geometry, material, extra, items: [] });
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
    terrazzo.repeat.set(WIDTH / 2.2, HALF_Z / 1.1);
    const floor = plane(new THREE.MeshStandardMaterial({ map: terrazzo, roughness: 0.55 }), WIDTH, HALF_Z * 2, CENTER_X, 0, 0, -Math.PI / 2, 0);
    floor.receiveShadow = true;
    plane(M.ceiling, WIDTH, HALF_Z * 2, CENTER_X, HEIGHT, 0, Math.PI / 2, 0);
    plane(M.wall, WIDTH, HEIGHT, CENTER_X, HEIGHT / 2, -HALF_Z, 0, 0);
    plane(M.wall, WIDTH, HEIGHT, CENTER_X, HEIGHT / 2, HALF_Z, 0, Math.PI);
    plane(M.wall, HALF_Z * 2, HEIGHT, CORRIDOR_X, HEIGHT / 2, 0, 0, Math.PI / 2);
    plane(M.wall, HALF_Z * 2, HEIGHT, HALF_X, HEIGHT / 2, 0, 0, -Math.PI / 2);
    for (const x of [-5.4, -1.1, 3.1, 7.4]) {
      for (const z of [-7, 0, 7]) box(M.lamp, x, HEIGHT - 0.05, z, 3, 0.08, 0.32);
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
    extra = true;
    // 벽 쪽에 쌓아 둔 책상: 책상 위에 뒤집은 책상, 그리고 의자
    function stack(x, z, ry, n) {
      const base = matrix(x, 0, z, 1, 1, 1, 0, ry, 0);
      place(deskParts, base, n % 3 ? BEIGE : LIME);
      place(deskParts, base.clone().multiply(matrix(0, DESK_H * 2 + 0.01, 0, 1, 1, 1, Math.PI, 0.05 * (n % 3 - 1), 0)), BEIGE);
      if (n % 2) place(chairParts, base.clone().multiply(matrix(0, 0, 0.35, 1, 1, 1, 0, 0.12, 0)));
      else place(chairParts, base.clone().multiply(matrix(0.05, DESK_H + 0.68, -0.05, 1, 1, 1, Math.PI, 0.3, 0)));
    }
    [-5.6, -4.2, -2.8, -1.4, 0, 1.4, 2.8, 4.2, 5.6].forEach((z, i) => stack(CORRIDOR_X + 0.9, z, Math.PI / 2, i));
    // 사물함 옆에 남은 책상 하나
    place(deskParts, matrix(8.55, 0, -HALF_Z + 0.75), BEIGE);
    [-5.4, -4, 3.4, 4.8].forEach((z, i) => stack(8.6, z, -Math.PI / 2, i + 1));
    extra = false;

    // ── 뒷벽: 사물함. 게시판과 시계는 앞벽 칠판 옆과 위에 있다 ──────────────────────────
    const back = -HALF_Z;
    const boardTexture = (papers) => canvasTexture(1024, 420, (c, w, h) => {
      c.fillStyle = '#1b8a45';
      c.fillRect(0, 0, w, h);
      if (!papers) return;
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
    const notices = { full: boardTexture(true), empty: boardTexture(false) };
    box(M.frame, 6.1, 2.4, HALF_Z - 0.04, 3.6, 2.1, 0.08);
    const notice = plane(new THREE.MeshLambertMaterial({ map: notices.full }), 3.45, 1.95, 6.1, 2.4, HALF_Z - 0.09, 0, Math.PI);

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
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 36), M.dark);
    clock.rotation.x = Math.PI / 2;
    clock.position.set(0, 4.23, HALF_Z - 0.06);
    scene.add(clock);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.36, 36), new THREE.MeshLambertMaterial({ map: clockFace }));
    face.position.set(0, 4.23, HALF_Z - 0.12);
    face.rotation.y = Math.PI;
    scene.add(face);

    // 교탁은 칠판 앞에 둔다.
    box(M.top, 2.9, 1.42, HALF_Z - 1.15, 1.8, 0.07, 0.75, BEIGE);
    box(M.frame, 2.9, 1.08, HALF_Z - 1.42, 1.6, 0.6, 0.05);
    for (const x of [2.15, 3.65]) for (const z of [HALF_Z - 1.4, HALF_Z - 0.9]) box(M.metal, x, 0.7, z, 0.07, 1.4, 0.07);

    // ── 사물함: 뒷벽을 채우고 양옆에 거울과 책상 하나 놓을 자리만 남긴다. 하나는 오른쪽 위 문이 열려 있다 ──────
    const maple = canvasTexture(256, 512, (c, w, h) => {
      c.fillStyle = '#e3c79c';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * w, bend = (Math.random() - 0.5) * 26;
        c.strokeStyle = i % 3 ? 'rgba(178,132,82,.16)' : 'rgba(255,240,212,.25)';
        c.lineWidth = 1 + Math.random() * 3;
        c.beginPath();
        c.moveTo(x, 0);
        c.bezierCurveTo(x + bend, h * 0.33, x - bend, h * 0.66, x + bend / 2, h);
        c.stroke();
      }
    });
    M.maple = new THREE.MeshLambertMaterial({ map: maple });
    M.edge = lambert(0x9a9da1);
    M.inside = lambert(0x8a5f38);
    M.steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.35, metalness: 0.45 });
    M.recess = lambert(0x74787e);
    M.panel = lambert(0xffffff);
    const numbers = new THREE.MeshLambertMaterial({ map: canvasTexture(768, 512, (c) => {
      c.fillStyle = '#eceef0';
      c.fillRect(0, 0, 768, 512);
      c.fillStyle = '#25272b';
      c.font = 'bold 46px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let n = 0; n < 48; n++) c.fillText(String(n + 1).padStart(2, '0'), (n % 6) * 128 + 64, Math.floor(n / 6) * 64 + 34);
    }) });
    const ring = new THREE.TorusGeometry(0.082, 0.02, 8, 24), disc = new THREE.CircleGeometry(0.08, 24);
    const DOOR = [new THREE.Color(0xe8c8a0), new THREE.Color(0x9ccb57)];
    const H = 2.9, D = 0.8, KICK = 0.14, T = 0.045;
    const cellW = 0.593, cellH = (H - KICK - T * 3) / 2;
    function lockers(cx, columns, first, openCell) {
      const W = cellW * columns + T * (columns + 1);
      const front = back + 0.02 + D;
      const mid = back + 0.02 + D / 2;
      // 옆판, 윗판, 받침, 뒤판
      for (const s of [-1, 1]) box(M.maple, cx + s * (W / 2 - T / 2), H / 2, mid - 0.01, T, H, D - 0.02);
      box(M.maple, cx, H - T / 2, mid - 0.01, W, T, D - 0.02);
      box(M.maple, cx, KICK / 2, mid - 0.03, W - T * 2, KICK, D - 0.06);
      box(M.inside, cx, H / 2, back + 0.05, W - T * 2, H - 0.1, 0.03);
      // 회색 테두리
      for (let i = 0; i <= columns; i++) box(M.edge, cx - W / 2 + T / 2 + i * (cellW + T), (H + KICK) / 2, front - 0.02, T, H - KICK, 0.05);
      for (let i = 0; i < 3; i++) box(M.edge, cx, KICK + T / 2 + i * (cellH + T), front - 0.02, W, T, 0.052);
      for (let i = 0; i < columns * 2; i++) {
        const row = i < columns ? 0 : 1, column = i % columns;
        const x = cx - W / 2 + T + cellW / 2 + column * (cellW + T);
        const y = KICK + T + cellH / 2 + (row ? 0 : cellH + T);
        // 오른쪽 경첩을 중심으로 여닫힌다.
        const hinge = matrix(x + cellW / 2, y, front - 0.02, 1, 1, 1, 0, i === openCell ? 0.75 : 0, 0);
        const on = (material, geometry, px, py, pz, sx, sy, sz, color) =>
          put(geometry, material, hinge.clone().multiply(matrix(px - cellW / 2, py, pz, sx, sy, sz)), color);
        on(M.panel, BOX, 0, 0, 0, cellW - 0.012, cellH - 0.012, 0.04, DOOR[row]);
        const hx = -cellW / 2 + 0.15, hy = (row ? 1 : -1) * (cellH / 2 - 0.3);
        on(M.recess, disc, hx, hy, 0.022, 1, 1, 1);
        on(M.steel, ring, hx, hy, 0.024, 1, 1, 0.7);
        on(M.steel, BOX, hx, hy + 0.13, 0.025, 0.125, 0.09, 0.018);
        for (const s of [-1, 1]) on(M.steel, BOX, cellW / 2 - 0.005, s * cellH * 0.36, 0.022, 0.022, 0.13, 0.02);
        const n = first + i, plate = new THREE.PlaneGeometry(0.1, 0.06), uv = plate.attributes.uv;
        for (let k = 0; k < 4; k++) uv.setXY(k, (n % 6 + uv.getX(k)) / 6, 1 - (Math.floor(n / 6) + 1 - uv.getY(k)) / 8);
        const label = new THREE.Mesh(plate, numbers);
        label.applyMatrix4(hinge.clone().multiply(matrix(hx - cellW / 2, hy + 0.13, 0.036)));
        scene.add(label);
        if (i === openCell) box(M.inside, x, y + cellH * 0.22, mid, cellW, 0.03, D - 0.1);
      }
      for (let i = 1; i < columns; i++) box(M.inside, cx - W / 2 + T / 2 + i * (cellW + T), H / 2, mid - 0.03, 0.03, H - 0.1, D - 0.08);
      box(M.inside, cx, KICK + T * 1.5 + cellH, mid - 0.03, W - T * 2, 0.03, D - 0.08);
    }
    for (let i = 0; i < 7; i++) lockers(-5.16 + i * 1.98, 3, i * 6, i === 5 ? 2 : -1);

    // ── 앞문과 뒷문: 칠판을 바라볼 때 오른쪽 벽의 앞쪽이 앞문, 맨 뒤쪽이 뒷문 ─────────
    for (const z of [HALF_Z - 1.4, -HALF_Z + 1.9]) {
      const at = (material, off, y, dz, depth, h, w) => box(material, CORRIDOR_X + off, y, z + dz, depth, h, w);
      at(M.wood, 0.04, 1.75, 0, 0.1, 3.5, 1.9);
      at(M.door, 0.1, 1.5, 0, 0.08, 3, 1.6);
      at(M.corridor, 0.1, 3.2, 0, 0.06, 0.42, 1.6);
      at(M.wood, 0.13, 2.1, 0, 0.05, 1.1, 1.0);
      at(M.sky, 0.15, 2.1, 0, 0.04, 0.98, 0.88);
      at(M.wood, 0.16, 2.1, 0, 0.04, 0.98, 0.05);
      at(M.metal, 0.17, 1.35, -0.62, 0.07, 0.26, 0.07);
    }


    // ── 왼쪽 벽: 복도 쪽 나무 창문 ─────────────────────
    const left = CORRIDOR_X;
    box(M.wood, left + 0.04, 2.95, -0.15, 0.1, 2.5, 14);
    for (let i = 0; i < 5; i++) {
      const z = -5.75 + i * 2.8;
      for (const [y, h] of [[2.45, 1.2], [3.62, 0.82]]) {
        box(M.corridor, left + 0.08, y, z, 0.06, h, 2.5);
        box(M.sky, left + 0.1, y + h * 0.14, z - 0.45 + (i % 2) * 0.7, 0.05, h * 0.42, 0.95);
        box(M.wood, left + 0.13, y, z, 0.05, h, 0.07);
      }
    }

    // ── 천장 선풍기 4개 ──────────────────────────────────────
    const fans = [];
    const cage = new THREE.TorusGeometry(1, 0.022, 6, 40).rotateX(Math.PI / 2);
    const rod = new THREE.CylinderGeometry(0.035, 0.035, 1, 12), motor = new THREE.CylinderGeometry(0.13, 0.16, 0.2, 20);
    for (const x of [-3, 5]) {
      for (const z of [-3.6, 3.6]) {
        const y = HEIGHT - 0.55;
        put(rod, M.fan, matrix(x, HEIGHT - 0.25, z, 1, 0.5, 1));
        put(rod, M.fan, matrix(x, HEIGHT - 0.03, z, 4, 0.06, 4));
        put(motor, M.fan, matrix(x, y + 0.06, z));
        // 안전망: 큰 테와 작은 테, 그 사이를 잇는 살
        put(cage, M.fan, matrix(x, y - 0.04, z, 0.66, 1, 0.66));
        put(cage, M.fan, matrix(x, y - 0.1, z, 0.36, 1, 0.36));
        for (let i = 0; i < 6; i++) put(BOX, M.fan, matrix(x, y - 0.08, z, 1.3, 0.015, 0.015, 0, i * Math.PI / 6, 0));
        const blades = new THREE.InstancedMesh(BOX, M.blade, 4);
        for (let i = 0; i < 4; i++) {
          blades.setMatrixAt(i, matrix(0, 0, 0, 1, 1, 1, 0, i * Math.PI / 2, 0).multiply(matrix(0.36, 0, 0, 0.46, 0.015, 0.22, 0.35, 0, 0)));
        }
        blades.position.set(x, y, z);
        blades.rotation.y = x + z;
        scene.add(blades);
        fans.push(blades);
      }
    }

    // ── 오른쪽 벽: 바깥 창문 ─────────────────────────────────
    const right = HALF_X;
    box(M.frame, right - 0.04, 2.75, 0, 0.1, 2.5, 17.6);
    for (let i = 0; i < 7; i++) {
      box(M.sky, right - 0.09, 2.75, -7.5 + i * 2.5, 0.06, 2.3, 2.25);
      box(M.frame, right - 0.13, 2.75, -7.5 + i * 2.5, 0.05, 2.3, 0.06);
    }

    // ── 앞벽: 칠판 ─────────────────────────────────────────
    const chalkboard = canvasTexture(1024, 320, (c, w, h) => {
      c.fillStyle = '#24513f';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#eef3ea';
      c.font = 'bold 120px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      c.textAlign = 'center';
      c.fillText('수성대전', w / 2, 202);
    });
    box(M.wood, 0, 2.4, HALF_Z - 0.04, 8.3, 2.7, 0.08);
    plane(new THREE.MeshLambertMaterial({ map: chalkboard }), 8, 2.45, 0, 2.4, HALF_Z - 0.09, 0, Math.PI);

    // ── 사물함 옆의 긴 거울. 저사양에서는 비치지 않는 은색 판으로 바꾼다 ──────
    const MIRROR = { x: -6.66, y: 1.48, z: -HALF_Z + 0.85, w: 0.84, h: 2.5 };
    // 사물함과 앞면을 맞춘 나무 장에 붙인다.
    box(M.maple, MIRROR.x, 1.45, -HALF_Z + 0.41, 1, 2.9, 0.8);
    box(M.edge, MIRROR.x, MIRROR.y, -HALF_Z + 0.82, MIRROR.w + 0.08, MIRROR.h + 0.08, 0.04);
    const dullMirror = plane(new THREE.MeshLambertMaterial({ map: canvasTexture(64, 128, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#dfe8ef');
      g.addColorStop(0.45, '#aebcc8');
      g.addColorStop(0.55, '#d3dde5');
      g.addColorStop(1, '#93a3b1');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }) }), MIRROR.w, MIRROR.h, MIRROR.x, MIRROR.y, MIRROR.z, 0, 0);
    let mirror = null;
    if (Reflector) {
      mirror = new Reflector(new THREE.PlaneGeometry(MIRROR.w, MIRROR.h), { textureWidth: 384, textureHeight: 1024, clipBias: 0.003, color: 0xb9bcc0 });
      mirror.position.set(MIRROR.x, MIRROR.y, MIRROR.z);
      scene.add(mirror);
      // 거울은 교실을 한 번 더 그리므로 세 장면에 한 번만 새로 비춘다.
      const reflect = mirror.onBeforeRender;
      let turn = 0;
      mirror.onBeforeRender = (...args) => { if (turn++ % 3 === 0) reflect(...args); };
      dullMirror.visible = false;
    }

    // ── 칠판 왼쪽: 충전함, 검은 보관함, 책꽂이, TV, 블라인드 ─────────────────
    Object.assign(M, {
      white: lambert(0xf1f2f4), blue: lambert(0x1f4583), red: lambert(0xb3243a), green: lambert(0x5b9a55), ink: lambert(0x1b1d22),
      wheel: lambert(0x74787e), yellow: lambert(0xe8b93a), paperBlue: lambert(0x4a78c2), blind: lambert(0xe6e3ec, { emissive: 0x2c2a30 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.18, metalness: 0.2 }),
    });
    const wheel = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 18).rotateZ(Math.PI / 2);
    const rounded = (w, h, r) => {
      const s = new THREE.Shape(), x = w / 2, y = h / 2;
      s.moveTo(-x + r, -y);
      s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r);
      s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
      s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r);
      s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
      return s;
    };
    // 가구는 +z가 앞이다. at으로 자리와 방향을 정한다.
    const furniture = (at) => (material, x, y, z, sx, sy, sz, geometry = BOX) => put(geometry, material, at.clone().multiply(matrix(x, y, z, sx, sy, sz)));

    // 태블릿 충전함: 하얀 몸통, 파란 문, 검은 유리창, 번호 자물쇠, 바퀴
    {
      const W = 1.25, H = 1.5, D = 0.85, Y = 0.24 + H / 2;
      const at = matrix(6.75, 0, HALF_Z - 0.68, 1, 1, 1, 0, Math.PI, 0);
      const part = furniture(at);
      part(M.white, 0, Y, -D / 2, 1, 1, 1, new THREE.ExtrudeGeometry(rounded(W, H, 0.09), { depth: D, bevelEnabled: false, curveSegments: 6 }));
      part(M.blue, 0, Y, D / 2 + 0.012, W - 0.12, H - 0.16, 0.03);
      const windowMap = canvasTexture(512, 660, (c, w, h) => {
        c.fillStyle = '#1f4583';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#0d1015';
        c.beginPath();
        c.moveTo(40, 0); c.arcTo(w, 0, w, h, 40); c.arcTo(w, h, 0, h, 40); c.arcTo(0, h, 0, 0, 40); c.arcTo(0, 0, w, 0, 40);
        c.fill();
        c.fillStyle = '#1d2129';
        for (let i = 0; i < 11; i++) c.fillRect(34 + i * 41, 345, 30, 210);
        c.fillStyle = '#8f959e';
        c.fillRect(16, 268, w - 32, 34);
        c.strokeStyle = '#d9dce1';
        c.lineWidth = 6;
        for (let i = 0; i < 11; i++) {
          c.beginPath();
          c.moveTo(48 + i * 41, 285);
          c.quadraticCurveTo(70 + i * 41, 325, 46 + i * 41, 372);
          c.stroke();
        }
        c.fillStyle = '#eef1f5';
        c.font = 'bold 40px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
        c.textAlign = 'center';
        c.fillText('태블릿 충전함', w / 2, 78);
        const shine = c.createLinearGradient(0, 0, w, h);
        shine.addColorStop(0.3, 'rgba(255,255,255,0)');
        shine.addColorStop(0.42, 'rgba(255,255,255,.12)');
        shine.addColorStop(0.55, 'rgba(255,255,255,0)');
        c.fillStyle = shine;
        c.fillRect(0, 0, w, h);
      });
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.83, 1.07), new THREE.MeshLambertMaterial({ map: windowMap }));
      pane.applyMatrix4(at.clone().multiply(matrix(0.06, Y + 0.02, D / 2 + 0.03)));
      scene.add(pane);
      part(M.red, -W / 2 + 0.14, Y - 0.02, D / 2 + 0.045, 0.14, 0.25, 0.05);
      part(M.white, -W / 2 + 0.145, Y - 0.005, D / 2 + 0.065, 0.11, 0.19, 0.03);
      for (let i = 0; i < 12; i++) part(M.wheel, -W / 2 + 0.115 + (i % 3) * 0.03, Y + 0.06 - Math.floor(i / 3) * 0.04, D / 2 + 0.082, 0.016, 0.018, 0.008);
      for (const y of [-0.5, 0, 0.5]) part(M.blue, W / 2 - 0.035, Y + y, D / 2 + 0.02, 0.04, 0.13, 0.05);
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          part(M.wheel, x * (W / 2 - 0.16), 0.085, z * (D / 2 - 0.12), 1, 1, 1, wheel);
          part(M.metal, x * (W / 2 - 0.16), 0.19, z * (D / 2 - 0.12), 0.11, 0.12, 0.12);
        }
      }
    }
    // 옆의 작은 검은 보관함
    {
      const part = furniture(matrix(5.55, 0, HALF_Z - 0.5, 1, 1, 1, 0, Math.PI, 0));
      part(M.ink, 0, 0.48, 0, 0.72, 0.96, 0.64);
      part(M.white, 0, 0.97, 0, 0.74, 0.03, 0.66);
      part(M.dark, 0, 0.44, 0.325, 0.64, 0.78, 0.02);
      part(M.metal, 0.24, 0.6, 0.345, 0.03, 0.24, 0.03);
    }
    // 책꽂이와 파일
    {
      const part = furniture(matrix(8.1, 0, HALF_Z - 0.34, 1, 1, 1, 0, Math.PI, 0));
      for (const x of [-0.45, 0.45]) part(M.white, x, 0.8, 0, 0.04, 1.6, 0.46);
      for (const y of [0.12, 0.62, 1.12]) part(M.white, 0, y, 0, 0.9, 0.04, 0.46);
      const files = [M.yellow, M.white, M.paperBlue, M.yellow, M.red, M.white, M.paperBlue, M.green];
      for (const [row, y] of [0.14, 0.64, 1.14].entries()) {
        for (let i = 0; i < 8; i++) {
          if ((i + row * 3) % 7 === 5) continue;
          const h = 0.3 + ((i * 5 + row) % 4) * 0.03;
          part(files[(i + row * 3) % files.length], -0.37 + i * 0.105, y + h / 2, 0.02, 0.085, h, 0.34);
        }
      }
    }
    // 창가의 책상 하나 (저사양에서는 숨는다)
    extra = true;
    place(deskParts, matrix(8.5, 0, HALF_Z - 2.4, 1, 1, 1, 0, -Math.PI / 2, 0), BEIGE);
    extra = false;

    // 천장에 매단 TV
    {
      const X = 8, Z = HALF_Z - 1.55, Y = 3.2;
      const part = furniture(matrix(X, Y, Z, 1, 1, 1, 0, Math.atan2(-X, -Z), 0).multiply(matrix(0, 0, 0, 1, 1, 1, 0.09, 0, 0)));
      part(M.ink, 0, 0, 0, 2.4, 1.4, 0.07);
      part(M.glass, 0, 0.01, 0.037, 2.32, 1.3, 0.012);
      part(M.dark, 0, 0, -0.09, 0.6, 0.5, 0.12);
      box(M.dark, X + 0.09, (HEIGHT + Y) / 2, Z + 0.1, 0.08, HEIGHT - Y, 0.08);
      box(M.dark, X + 0.09, HEIGHT - 0.03, Z + 0.1, 0.36, 0.06, 0.36);
      // 늘어진 전선
      for (const [dx, sag] of [[0, 0.1], [0.16, 0.35], [-0.14, 0.22]]) {
        const path = new THREE.CatmullRomCurve3([[X + dx, Y - 0.5, Z + 0.14], [X - 0.2 + dx, Y - 1.05 - sag, Z + 0.6], [7.45 + dx * 0.6, 1.95 - sag, HALF_Z - 0.12], [7.35 + dx * 0.6, 0.5, HALF_Z - 0.1]]
          .map((p) => new THREE.Vector3(...p)));
        put(new THREE.TubeGeometry(path, 24, 0.014, 6), M.ink, matrix(0, 0, 0));
      }
    }
    // 창문의 하얀 블라인드 (칠판 쪽 세 칸)
    for (let i = 4; i < 7; i++) {
      const z = -7.5 + i * 2.5;
      box(M.blind, HALF_X - 0.2, 2.72, z, 0.02, 2.6, 2.42);
      for (let k = -2; k <= 2; k++) box(M.white, HALF_X - 0.212, 2.72, z + k * 0.48, 0.008, 2.6, 0.012);
      box(M.white, HALF_X - 0.2, 1.42, z, 0.05, 0.06, 2.42);
      box(M.white, HALF_X - 0.18, 4.05, z, 0.12, 0.12, 2.46);
    }

    const extras = [];
    for (const { geometry, material, extra: hideable, items } of batches.values()) {
      const m = new THREE.InstancedMesh(geometry, material, items.length);
      items.forEach(([local, color], i) => {
        m.setMatrixAt(i, local);
        if (color) m.setColorAt(i, color);
      });
      m.castShadow = [M.top, M.dark, M.metal, M.seat, M.maple, M.panel, M.white, M.ink].includes(material);
      m.receiveShadow = material !== M.lamp && material !== M.sky;
      m.frustumCulled = false;
      scene.add(m);
      if (hideable) extras.push(m);
    }
    return {
      update(time) { fans.forEach((f, i) => { f.rotation.y = i * 0.7 - time * 7; }); },
      // 저사양: 싸움터를 둘러싼 책상만 남기고 게시물을 뗀다.
      setLow(on) {
        for (const m of extras) m.visible = !on;
        notice.material.map = on ? notices.empty : notices.full;
      },
      // 초대형 거인이 뚫고 나오면 천장과 거기 달린 것들이 사라진다.
      openRoof(on) { for (const m of [M.ceiling, M.lamp, M.fan, M.blade]) m.visible = !on; },
      setMirror(on) {
        if (mirror) { mirror.visible = on; dullMirror.visible = !on; }
      },
    };
  };
})();
