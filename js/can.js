'use strict';
// 천재영의 좆채: 캔에 브라우니, 파채, 프로틴파우더, 육포, 사이다를 넣고 섞어서 던진다. 맞으면 내용물이 터져 나온다.
function buildCan(THREE, scene, order) {
  const root = new THREE.Group();
  scene.add(root);
  const add = (geometry, material, parent = root) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };
  const solid = (color, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
  const picture = (w, h, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  };
  const write = (c, text, x, y, size, fill, stroke, line) => {
    c.font = `900 ${size}px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = line;
    c.strokeStyle = stroke;
    c.strokeText(text, x, y);
    c.fillStyle = fill;
    c.fillText(text, x, y);
  };

  // ── 캔 ── 가운데가 원점이고 위가 열려 있다. 같은 그림을 두 번 둘러서 어느 쪽에서든 보인다
  const R = 0.15, H = 0.36;
  const can = new THREE.Group();
  root.add(can);
  const label = picture(1024, 384, (c) => {
    for (const x of [0, 512]) {
      const green = c.createLinearGradient(0, 0, 0, 384);
      green.addColorStop(0, '#1f9a50');
      green.addColorStop(0.55, '#0f6b38');
      green.addColorStop(1, '#0a3f2a');
      c.fillStyle = green;
      c.fillRect(x, 0, 512, 384);
      // 분홍 접시에 담긴 음식
      c.fillStyle = '#ffd9d6';
      c.beginPath(); c.ellipse(x + 220, 128, 176, 98, 0, 0, 7); c.fill();
      c.fillStyle = '#e2676f';
      c.beginPath(); c.ellipse(x + 220, 128, 154, 80, 0, 0, 7); c.fill();
      for (let i = 0; i < 16; i++) {
        c.fillStyle = ['#8c3b2c', '#f2a08e', '#5b2a1c', '#c9564e'][i % 4];
        c.beginPath(); c.ellipse(x + 220 + Math.cos(i * 2.4) * (26 + i * 6), 128 + Math.sin(i * 2.4) * (12 + i * 3), 26, 15, i, 0, 7); c.fill();
      }
      c.strokeStyle = '#7ddf6a';
      c.lineWidth = 6;
      for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(x + 130 + i * 20, 96 + (i * 37) % 40); c.quadraticCurveTo(x + 150 + i * 20, 80 + (i * 23) % 60, x + 172 + i * 18, 120 + (i * 29) % 40); c.stroke(); }
      write(c, '좆채', x + 220, 292, 132, '#ffffff', '#c2185b', 22);
      // 영양 성분과 바코드
      c.fillStyle = '#c9b6e4';
      c.fillRect(x + 424, 26, 72, 210);
      c.fillStyle = '#4a3470';
      for (let i = 0; i < 11; i++) c.fillRect(x + 432, 40 + i * 17, 34 + (i * 13) % 22, 6);
      c.fillStyle = '#ffffff';
      c.fillRect(x + 424, 252, 72, 84);
      c.fillStyle = '#141414';
      for (let i = 0; i < 13; i++) c.fillRect(x + 430 + i * 4.8, 260, 1 + (i * 7) % 4, 66);
    }
  });
  add(new THREE.CylinderGeometry(R, R, H, 40, 1, true).rotateY(1.04), new THREE.MeshStandardMaterial({ map: label, roughness: 0.38, metalness: 0.25, side: THREE.DoubleSide }), can);
  const gold = solid(0xd9b45a, 0.3, 0.7), steel = solid(0xb9bec6, 0.32, 0.8);
  const top = add(new THREE.TorusGeometry(R, 0.012, 10, 40).rotateX(Math.PI / 2), gold, can);
  top.position.y = H / 2;
  const low = add(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.03, 40), steel, can);
  low.position.y = -H / 2;
  const mix = add(new THREE.CircleGeometry(R - 0.008, 30).rotateX(-Math.PI / 2), solid(0x4b3320, 0.35), can); // 안에 차오르는 내용물

  // ── 재료 ──
  const goods = [];
  const good = () => { const g = new THREE.Group(); g.visible = false; root.add(g); goods.push(g); return g; };
  { // 브라우니
    const g = good();
    add(new THREE.BoxGeometry(0.19, 0.1, 0.17), solid(0x3b1c10, 0.85), g);
    add(new THREE.BoxGeometry(0.195, 0.022, 0.175), solid(0x6a3820, 0.45), g).position.y = 0.055;
    for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.014, 8, 6), solid(0xd9a066), g).position.set(((i * 0.37) % 1 - 0.5) * 0.15, 0.07, ((i * 0.61) % 1 - 0.5) * 0.13);
  }
  { // 파채
    const g = good();
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.02 + (i % 5) * 0.014;
      const path = new THREE.CatmullRomCurve3([[-0.13, 0, 0], [-0.05, 0.05, 0.03], [0.04, -0.02, -0.03], [0.13, 0.03, 0.01]].map(([x, y, z]) => new THREE.Vector3(x, y + ((i * 0.37) % 1 - 0.5) * 0.08, z)));
      const strand = add(new THREE.TubeGeometry(path, 14, 0.0075, 6), solid([0x4fae3c, 0x86d05c, 0xe8f7d2][i % 3], 0.5), g);
      strand.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      strand.rotation.set((i * 0.7) % 1 - 0.5, a, (i * 0.43) % 1 - 0.5);
    }
  }
  { // 프로틴파우더 한 숟갈
    const g = good();
    add(new THREE.CylinderGeometry(0.075, 0.06, 0.1, 24, 1, true), solid(0x23262e, 0.4), g);
    add(new THREE.CircleGeometry(0.06, 24).rotateX(Math.PI / 2), solid(0x23262e, 0.4), g).position.y = -0.05;
    add(new THREE.SphereGeometry(0.073, 20, 10, 0, 7, 0, Math.PI / 2), solid(0xf0dfbd, 1), g).position.y = 0.045;
    add(new THREE.BoxGeometry(0.17, 0.018, 0.03), solid(0x23262e, 0.4), g).position.set(0.15, 0.035, 0);
  }
  { // 육포
    const g = good();
    for (let k = 0; k < 3; k++) {
      const slab = new THREE.PlaneGeometry(0.23, 0.085, 14, 4), p = slab.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 34 + k) * 0.014 + Math.sin(p.getY(i) * 50) * 0.008);
      slab.computeVertexNormals();
      const piece = add(slab, solid([0x6d1f14, 0x84291a, 0x571710][k], 0.45), g);
      piece.position.set(0, (k - 1) * 0.035, (k - 1) * 0.045);
      piece.rotation.z = (k - 1) * 0.4;
    }
  }
  const stream = add(new THREE.CylinderGeometry(0.013, 0.018, 1, 10), new THREE.MeshBasicMaterial({ color: 0xe9fbff, transparent: true, opacity: 0.8 }));
  { // 사이다
    const g = good();
    add(new THREE.LatheGeometry([[0, -0.17], [0.066, -0.17], [0.07, -0.15], [0.07, 0.04], [0.06, 0.09], [0.026, 0.15], [0.024, 0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 28),
      new THREE.MeshStandardMaterial({ color: 0x1fa35c, roughness: 0.12, transparent: true, opacity: 0.88 }), g);
    add(new THREE.CylinderGeometry(0.0715, 0.0715, 0.1, 28, 1, true), new THREE.MeshStandardMaterial({ roughness: 0.5, map: picture(512, 128, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, 512, 128);
      for (const x of [128, 384]) write(c, '사이다', x, 66, 76, '#0f8a4a', '#d8f5e4', 8);
    }) }), g).position.y = -0.05;
  }

  // ── 거품과 터져 나오는 내용물 ──
  const bits = Array.from({ length: 34 }, (_, i) => {
    const kind = i % 5;
    const shape = [new THREE.SphereGeometry(1, 12, 9), new THREE.CylinderGeometry(0.22, 0.22, 4, 6), new THREE.BoxGeometry(1.7, 1.4, 1.5), new THREE.BoxGeometry(2.6, 0.35, 1.2), new THREE.SphereGeometry(1, 12, 9)][kind];
    const bit = add(shape, solid([0x5a3d24, 0x6cc24a, 0x3b1c10, 0x7a2417, 0xf3ead2][kind], 0.45));
    bit.visible = false;
    return { bit, turn: i * 2.4, fast: 0.5 + (i * 0.37 % 1) * 0.8, size: 0.034 + (i * 0.61 % 1) * 0.034 };
  });
  const foam = Array.from({ length: 14 }, (_, i) => {
    const bubble = add(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: i % 3 ? 0xfff8e6 : 0xd9c39a, transparent: true, opacity: 0.9 }));
    bubble.visible = false;
    return { bubble, turn: i * 2.4, size: 0.02 + (i * 0.37 % 1) * 0.026 };
  });

  const from = new THREE.Vector3(), burst = new THREE.Vector3();
  const mouth = (out) => out.set(0, H / 2, 0).applyQuaternion(can.quaternion).add(can.position);
  const at = new THREE.Vector3();
  let away = 1;
  root.visible = false;
  return {
    BURST: 820,
    start() { root.visible = true; can.visible = true; can.scale.setScalar(0.001); stream.visible = false; this.fill(0); },
    // spot: 캔의 가운데, tilt: 앞뒤로 기운 정도, size: 크기
    hold(spot, tilt, size) {
      can.position.copy(spot);
      can.rotation.set(0, 0.5, tilt);
      can.scale.setScalar(Math.max(0.001, size));
    },
    fill(k) { mix.position.y = -H * 0.42 + H * 0.8 * k; },
    // i번째 재료가 떨어져 들어간다. t: 0이면 위에 나타나고 1이면 캔 속이다
    drop(i, t) {
      const g = goods[i], pour = i === goods.length - 1;
      g.visible = t > 0 && t < 1;
      if (pour) stream.visible = t > 0.25 && t < 0.88;
      if (!g.visible) return;
      mouth(at);
      const show = Math.min(1, t / 0.18);
      if (pour) { // 사이다는 병을 기울여서 붓는다
        const lean = Math.min(1, t / 0.25) * Math.min(1, (1 - t) / 0.12), high = 0.34;
        g.position.set(at.x + 0.17 * lean, at.y + high + 0.13, at.z);
        g.rotation.z = 2.05 * lean;
        stream.position.set(at.x, at.y + high / 2 - 0.03, at.z);
        stream.scale.set(1, high, 1);
      } else {
        const fall = Math.max(0, (t - 0.3) / 0.7);
        g.position.set(at.x, at.y + 0.44 + 0.05 * Math.sin(show * Math.PI) - 0.5 * fall * fall, at.z);
        g.rotation.set(0.3 + t * 1.2, i + t * 2.2, 0.25 - t * 0.8);
      }
      g.scale.setScalar(show * (t > 0.85 && !pour ? Math.max(0.2, (1 - t) / 0.15) : 1));
    },
    // 흔들 때 입구로 넘치는 거품. power: 0~1, time: 초
    fizz(power, time) {
      mouth(at);
      foam.forEach(({ bubble, turn, size }, i) => {
        bubble.visible = power > 0;
        const up = (time * 1.6 + i * 0.17) % 1, r = 0.05 + 0.11 * up;
        bubble.position.set(at.x + Math.cos(turn) * r, at.y + 0.02 + 0.2 * up * power - 0.12 * up * up, at.z + Math.sin(turn) * r);
        bubble.scale.setScalar(size * power * (1 - up * 0.6));
      });
    },
    leave(spot) { from.copy(spot); },
    fly(to, t, side) {
      can.position.lerpVectors(from, to, t);
      can.position.y += Math.sin(t * Math.PI) * 0.28;
      can.rotation.set(0, 0.5, -side * t * Math.PI * 4);
      can.scale.setScalar(1);
    },
    // 맞은 자리에서 터진다
    crash(spot, side) { burst.copy(spot); away = side; },
    splash(ms) {
      const t = ms / 1000, left = Math.min(1, (this.BURST - ms) / 200);
      can.position.set(burst.x + away * 1.0 * t, Math.max(0.12, burst.y + 1.3 * t - 4.4 * t * t), burst.z + 0.5 * t);
      can.rotation.z = away * t * 9;
      can.scale.setScalar(Math.max(0.001, left));
      bits.forEach(({ bit, turn, fast, size }) => {
        bit.visible = left > 0;
        bit.position.set(burst.x + (away * 0.8 + Math.cos(turn) * 1.7) * fast * t, Math.max(0.03, burst.y + (1.5 + Math.sin(turn) * 1.3) * fast * t - 4.2 * t * t), burst.z + Math.sin(turn * 1.7) * 1.7 * fast * t);
        bit.rotation.set(turn + t * 7, turn * 2 + t * 5, turn);
        bit.scale.setScalar(Math.max(0.001, size * left));
      });
    },
    stop() {
      root.visible = false;
      stream.visible = false;
      for (const g of goods) g.visible = false;
      for (const { bit } of bits) bit.visible = false;
      for (const { bubble } of foam) bubble.visible = false;
    },
  };
}
