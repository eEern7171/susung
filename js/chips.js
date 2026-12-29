'use strict';
// 임용현이 회복할 때 먹는 황치즈 감자칩: 왼손에 봉지, 오른손에 감자칩 한 조각.
function buildChips(THREE, spine, handL, handR) {
  const W = 0.31, H = 0.41, D = 0.15;
  const paint = (w, h, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  };
  const add = (geometry, material, parent) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const word = (c, text, x, y, size, fill, stroke, turn = 0, line = size / 5) => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.font = `900 ${size}px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
    c.lineWidth = line;
    c.strokeStyle = stroke;
    c.strokeText(text, 0, 0);
    c.fillStyle = fill;
    c.fillText(text, 0, 0);
    c.restore();
  };
  const oval = (c, x, y, a, b, turn, fill) => {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, a, b, turn, 0, Math.PI * 2);
    c.fill();
  };
  const front = new THREE.MeshStandardMaterial({
    roughness: 0.32,
    map: paint(384, 512, (c) => {
      const back = c.createLinearGradient(0, 0, 384, 512);
      back.addColorStop(0, '#2b3fc4');
      back.addColorStop(1, '#15217d');
      c.fillStyle = back;
      c.fillRect(0, 0, 384, 512);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      word(c, 'Cheese', 190, 74, 86, '#ffc72e', '#d98a06', -0.08, 10);
      // 빨간 이름표
      oval(c, 196, 182, 168, 74, -0.06, '#ffffff');
      oval(c, 196, 182, 154, 62, -0.06, '#e01f2d');
      word(c, '포카칩', 196, 184, 92, '#ffffff', '#8f0d18', -0.06, 10);
      word(c, '황치즈맛', 262, 262, 38, '#1f8a3a', '#ffffff', -0.05, 9);
      // 치즈 덩어리와 감자칩
      c.fillStyle = '#ffb31f';
      c.beginPath();
      c.moveTo(30, 470); c.lineTo(60, 392); c.lineTo(250, 420); c.lineTo(250, 490);
      c.fill();
      c.fillStyle = '#ffd35c';
      c.beginPath();
      c.moveTo(60, 392); c.lineTo(176, 360); c.lineTo(250, 420);
      c.fill();
      for (const [x, y, r] of [[92, 440, 12], [150, 462, 15], [205, 450, 10]]) oval(c, x, y, r, r * 0.8, 0, '#e8940c');
      oval(c, 150, 330, 66, 44, -0.5, '#e99a2c');
      oval(c, 146, 324, 58, 36, -0.5, '#ffcf63');
      oval(c, 262, 350, 62, 46, 0.4, '#e99a2c');
      oval(c, 258, 344, 54, 38, 0.4, '#ffd873');
      oval(c, 172, 340, 30, 15, 0.2, '#ff9f1c');
      c.fillStyle = '#ffffff33'; // 봉지가 접힌 자국
      for (let y = 4; y < 22; y += 8) { c.fillRect(0, y, 384, 3); c.fillRect(0, 512 - y, 384, 3); }
    }),
  });
  const side = new THREE.MeshStandardMaterial({ color: 0x1c2ba0, roughness: 0.35 });
  const inside = new THREE.MeshStandardMaterial({ color: 0x6d7387, roughness: 0.4 });
  const crisp = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, roughness: 0.7,
    map: paint(128, 128, (c) => {
      c.fillStyle = '#f7bd4a';
      c.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 26; i++) oval(c, (i * 47) % 128, (i * 83) % 128, 4 + i % 7, 3 + i % 5, i, i % 3 ? '#ffd46b' : '#ff9e24'); // 치즈 가루
      c.strokeStyle = '#d98a1e';
      c.lineWidth = 7;
      c.beginPath();
      c.arc(64, 64, 60, 0, Math.PI * 2);
      c.stroke();
    }),
  });
  // 안장처럼 휜 감자칩
  const chip = new THREE.RingGeometry(0.001, 0.085, 22, 5), v = chip.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i), y = v.getY(i);
    v.setXYZ(i, x * 1.12, y * 0.9, (x * x - y * y) * 5);
  }
  chip.computeVertexNormals();

  // 봉지: 아래는 납작하게 붙어 있고, 뜯은 위쪽은 벌어져 있다.
  const bag = new THREE.Group();
  const sack = new THREE.BoxGeometry(W, H, D, 10, 14, 1), p = sack.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i) / H + 0.5, across = Math.cos(p.getX(i) / W * 2.6);
    p.setZ(i, p.getZ(i) * (0.1 + 0.9 * Math.sin(Math.min(1, up * 1.5) * Math.PI / 2)) * (0.25 + 0.75 * across) * (up > 0.7 ? 1 - (up - 0.7) * 0.6 : 1));
  }
  sack.computeVertexNormals();
  add(sack, [side, side, inside, side, front, front], bag);
  [[-0.06, 0.205, 0.015, 0.5], [0.05, 0.215, -0.01, -0.4], [0, 0.2, 0.03, 0.1]].forEach(([x, y, z, tilt]) => {
    const one = add(chip, crisp, bag);
    one.position.set(x, y, z);
    one.rotation.set(0.25, tilt, tilt);
  });
  spine.add(bag);

  const piece = add(chip, crisp, spine);
  const at = new THREE.Vector3();
  let size = 0; // 손에 든 조각의 크기. 0이면 없다
  const chips = {
    show(on) { bag.visible = on; chips.hold(0); },
    hold(value) {
      size = value;
      piece.visible = size > 0;
      piece.scale.setScalar(Math.max(0.01, size * 1.15));
    },
    // 손을 따라다닌다
    update() {
      if (!bag.visible) return;
      handL.updateWorldMatrix(true, false);
      spine.worldToLocal(handL.getWorldPosition(at));
      bag.position.set(at.x * 0.62, at.y + 0.13, at.z + 0.08);
      bag.rotation.set(-0.12, at.x * 0.8, -at.x * 0.4);
      if (!size) return;
      handR.updateWorldMatrix(true, false);
      spine.worldToLocal(handR.getWorldPosition(at));
      piece.position.set(at.x * 0.6, at.y + 0.115, at.z + 0.03);
      piece.rotation.set(-0.35, at.x * 1.5, 0.2);
    },
  };
  chips.show(false);
  return chips;
}
