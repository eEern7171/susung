'use strict';
// 양형우가 회복할 때 먹는 쫀드기: 왼손에 봉지, 오른손에 한 줄.
function buildSnack(THREE, spine, handL, handR) {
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
  // 세로로 결이 있는 주황색 과자
  const stripes = (c, x0, y0, w, h) => {
    c.fillStyle = '#f79a1c';
    c.fillRect(x0, y0, w, h);
    for (let x = 0; x < w; x += 4) {
      c.fillStyle = x % 8 ? '#ffb13d' : '#e58410';
      c.fillRect(x0 + x, y0, 2, h);
    }
  };
  const strip = new THREE.MeshStandardMaterial({ map: paint(64, 64, (c) => stripes(c, 0, 0, 64, 64)), roughness: 0.75 });
  const front = new THREE.MeshStandardMaterial({
    roughness: 0.35,
    map: paint(256, 580, (c) => {
      c.fillStyle = '#f26a21';
      c.fillRect(0, 0, 256, 580);
      stripes(c, 10, 170, 236, 320);
      c.fillStyle = '#c9660c';
      for (const x of [52, 98, 150, 200]) c.fillRect(x, 170, 4, 320);
      c.fillStyle = '#fff6e6';
      c.fillRect(0, 92, 256, 78);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      const word = (text, x, y, size) => {
        c.font = `900 ${size}px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
        c.lineWidth = size / 5;
        c.strokeStyle = '#24140c';
        c.strokeText(text, x, y);
        c.fillStyle = '#ff7a22';
        c.fillText(text, x, y);
      };
      word('추억의 간식', 128, 133, 38);
      [...'쫀드기'].forEach((letter, i) => word(letter, 128, 226 + i * 104, 100));
      c.fillStyle = '#ffffff55'; // 비닐 봉지의 접힌 자국
      for (let y = 6; y < 40; y += 9) { c.fillRect(0, y, 256, 3); c.fillRect(0, 580 - y, 256, 3); }
    }),
  });
  const orange = new THREE.MeshStandardMaterial({ color: 0xe85f1a, roughness: 0.35 });
  const add = (geometry, material, parent) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // 봉지: 가운데가 볼록하고, 뜯은 위쪽으로 과자가 나와 있다.
  const bag = new THREE.Group();
  const pillow = new THREE.BoxGeometry(0.25, 0.54, 0.07, 8, 12, 1), p = pillow.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (0.15 + 0.85 * Math.max(0, Math.cos(p.getY(i) / 0.54 * Math.PI)) ** 0.6 * Math.cos(p.getX(i) / 0.25 * 2.4)));
  pillow.computeVertexNormals();
  add(pillow, [orange, orange, orange, orange, front, front], bag);
  [[-0.06, 0.29, 0.1], [0.01, 0.32, -0.04], [0.07, 0.28, -0.14]].forEach(([x, y, tilt]) => {
    const stick = add(new THREE.BoxGeometry(0.055, 0.16, 0.012), strip, bag);
    stick.position.set(x, y, 0);
    stick.rotation.z = tilt;
  });
  spine.add(bag);

  // 손에 든 한 줄. 길이가 1이고 먹을수록 줄어든다.
  const piece = add(new THREE.BoxGeometry(0.075, 1, 0.018), strip, spine);
  const MOUTH = new THREE.Vector3(0, 0.89, 0.29), UP = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3(), way = new THREE.Vector3(), turn = new THREE.Quaternion();
  const snack = {
    above: 0.2, below: 0.22, // 손 위와 아래로 나온 길이
    show(on) { bag.visible = piece.visible = on; },
    // 손을 따라다닌다. 한 줄은 늘 입 쪽을 향한다.
    update() {
      if (!piece.visible) return;
      handR.updateWorldMatrix(true, false);
      spine.worldToLocal(handR.getWorldPosition(at));
      way.copy(MOUTH).sub(at).normalize();
      piece.quaternion.copy(turn.setFromUnitVectors(UP, way));
      piece.scale.y = snack.above + snack.below;
      piece.position.copy(at).addScaledVector(way, (snack.above - snack.below) / 2);
      handL.updateWorldMatrix(true, false);
      spine.worldToLocal(handL.getWorldPosition(at));
      bag.position.copy(at).add(way.set(0, 0.12, 0.1));
      bag.rotation.set(-0.15, 0, 0);
    },
  };
  snack.show(false);
  return snack;
}
