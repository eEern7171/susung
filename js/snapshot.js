'use strict';
// 도촬: 임용현이 몰래 꺼내 드는 패드와 찰칵하는 빛, 상대의 스킬이 갇힌 사진.
function buildSnapshot(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const add = (geometry, options, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial(options));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };
  // 가로로 든 패드. +z가 찍는 쪽, -z가 화면
  const W = 0.66, H = 0.48, R = 0.045, LENS = { x: 0.27, y: 0.18 }, shape = new THREE.Shape();
  shape.moveTo(-W / 2 + R, -H / 2);
  for (const [x, y, a] of [[1, -1, -Math.PI / 2], [1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI]]) shape.absarc(x * (W / 2 - R), y * (H / 2 - R), R, a, a + Math.PI / 2);
  add(new THREE.ExtrudeGeometry(shape, { depth: 0.026, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), { color: 0xb9bec8, metalness: 0.45, roughness: 0.35 }, 0, 0, -0.013);
  add(new THREE.PlaneGeometry(W - 0.02, H - 0.02).rotateY(Math.PI), { color: 0x14161c, roughness: 0.3 }, 0, 0, -0.0185);
  add(new THREE.PlaneGeometry(W - 0.07, H - 0.07).rotateY(Math.PI), { color: 0x9fd8ff, emissive: 0x4d9fd6, emissiveIntensity: 0.7 }, 0, 0, -0.0195);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 24).rotateX(Math.PI / 2), { color: 0x0b0d12, metalness: 0.6, roughness: 0.15 }, LENS.x, LENS.y, 0.024);
  add(new THREE.TorusGeometry(0.03, 0.005, 8, 24), { color: 0xe8ebf0, metalness: 0.8, roughness: 0.25 }, LENS.x, LENS.y, 0.031);

  // 렌즈 옆에서 터지는 빛
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.translate(64, 64);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 40);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.3, 'rgba(255,255,255,.75)');
  glow.addColorStop(1, 'rgba(210,235,255,0)');
  g.fillStyle = glow;
  g.fillRect(-64, -64, 128, 128);
  g.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    g.beginPath();
    g.moveTo(-3, 0);
    g.lineTo(0, i % 2 ? 38 : 62);
    g.lineTo(3, 0);
    g.fill();
  }
  const light = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  light.renderOrder = 30;
  light.visible = false;
  scene.add(light);

  const lens = new THREE.Vector3();
  return {
    // a, b: 두 손의 자리. 그 사이에 패드를 든다
    hold(a, b, facing, size) {
      root.visible = size > 0;
      root.position.copy(a).lerp(b, 0.5);
      root.position.x += facing * 0.06;
      root.position.y += 0.1;
      root.rotation.set(0, facing * Math.PI / 2, 0);
      root.scale.setScalar(Math.max(0.001, size));
    },
    // power: 1이면 가장 밝고 0이면 꺼진다
    shine(power) {
      light.visible = power > 0;
      root.updateWorldMatrix(true, false);
      light.position.copy(root.localToWorld(lens.set(LENS.x, LENS.y, 0.08)));
      light.scale.setScalar(0.4 + 2 * power);
      light.material.opacity = Math.min(1, power * 1.5);
    },
    stop() { root.visible = light.visible = false; },
    // 화면이 하얗게 번쩍인다. box: 글씨를 띄우는 칸
    blink(box) {
      const el = document.createElement('div');
      el.className = 'snapflash';
      box.append(el);
      setTimeout(() => el.remove(), 450);
    },
    // 상대의 스킬이 갇힌 사진 한 장
    photo(box, src, name, turns) {
      const el = document.createElement('div'), img = document.createElement('img'), lock = document.createElement('i'), text = document.createElement('b');
      el.className = 'snapshot';
      img.src = src;
      img.alt = '';
      text.textContent = `${name} ${turns}턴 잠김`;
      el.append(img, lock, text);
      box.append(el);
      setTimeout(() => el.remove(), 1700);
      return el;
    },
  };
}
