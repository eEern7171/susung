'use strict';
// 우지율의 소품: 딱밤을 날리는 손가락, 검은 카우벨, 카우벨이 울릴 때 퍼지는 고리.
// 손가락과 카우벨은 오른팔(fore)에 붙어 있어서 팔을 따라 움직인다.

// 딱밤 손: 손바닥을 아래로 한 손. 손가락 0 새끼 ~ 3 검지. inner: 몸 안쪽(엄지 쪽)의 부호
function buildFlick(THREE, fore, skin, inner) {
  const root = new THREE.Group(), plain = fore.children[1];
  root.position.y = -0.46;
  root.scale.setScalar(1.6);
  root.visible = false;
  fore.add(root);
  const add = (geometry, parent, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, skin);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const palm = add(new THREE.SphereGeometry(1, 22, 16), root);
  palm.scale.set(0.098, 0.105, 0.052);
  const bone = (r, long) => new THREE.CapsuleGeometry(r, long, 5, 12).translate(0, -long / 2, 0);
  const fingers = [0, 1, 2, 3].map((i) => {
    const base = new THREE.Group(), tip = new THREE.Group(), long = [0.066, 0.086, 0.094, 0.084][i], r = i ? 0.024 : 0.02;
    base.position.set(inner * (i - 1.5) * 0.047, -0.078 - (i === 0 ? 0 : 0.012), 0.004);
    add(bone(r, long), base);
    tip.position.y = -long;
    add(bone(r * 0.94, long * 0.92), tip);
    base.add(tip);
    root.add(base);
    return { base, tip };
  });
  const thumb = new THREE.Group();
  thumb.position.set(inner * 0.085, -0.02, -0.02);
  add(bone(0.028, 0.1), thumb);
  root.add(thumb);
  return {
    show(on) { root.visible = on; plain.visible = !on; },
    // bends: 손가락마다 굽힌 정도(1이면 엄지에 걸려 있고 0이면 다 펴졌다), hold: 엄지가 걸고 있는 손가락
    bend(bends, hold) {
      fingers.forEach(({ base, tip }, i) => {
        base.rotation.x = -0.18 + 1.5 * bends[i];
        tip.rotation.x = 0.05 + 1.75 * bends[i];
      });
      thumb.rotation.set(0.75, 0, -inner * (1.25 - 0.22 * hold));
    },
  };
}

// 검은 카우벨. 손에 쥔 손잡이가 원점이고 -y 쪽으로 벌어진다.
function buildCowbell(THREE, fore) {
  const root = new THREE.Group();
  root.position.y = -0.46;
  root.visible = false;
  fore.add(root);
  const black = new THREE.MeshStandardMaterial({ color: 0x17181d, roughness: 0.32, metalness: 0.65, side: THREE.DoubleSide });
  const add = (geometry, x = 0, y = 0, z = 0, material = black) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  };
  // 위가 좁고 아래가 넓은 네모난 통. 모서리는 둥글다
  const RING = 40, ROWS = 6, HIGH = 0.31, at = [], index = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= RING; i++) {
    const a = i / RING * Math.PI * 2, k = j / ROWS, round = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.5);
    at.push(round(Math.cos(a)) * (0.062 + 0.062 * k), -0.1 - HIGH * k, round(Math.sin(a)) * (0.042 + 0.044 * k));
    if (j < ROWS && i < RING) { const n = j * (RING + 1) + i, m = n + RING + 1; index.push(n, m, n + 1, m, m + 1, n + 1); }
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shell.setIndex(index);
  shell.computeVertexNormals();
  add(shell);
  add(new THREE.BoxGeometry(0.124, 0.012, 0.084), 0, -0.1);
  add(new THREE.TorusGeometry(0.062, 0.015, 10, 24), 0, -0.05); // 손잡이
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a23c, roughness: 0.3, metalness: 0.8 });
  add(new THREE.SphereGeometry(0.032, 14, 10), 0, -0.1 - HIGH - 0.005, 0, gold);
  return {
    mouth: root.children[0], // 종의 몸통
    show(size) { root.visible = size > 0; root.scale.setScalar(Math.max(0.001, size)); },
    // shiver: 부딪친 다음 부르르 떨리는 정도, tilt: 손목을 꺾어서 자기 쪽으로 기울인 각도
    turn(shiver, tilt) { root.rotation.set(-tilt, 0, shiver); },
  };
}

// 공명: 소리가 고리가 되어 퍼진다.
function buildResonance(THREE, scene, order) {
  const band = new THREE.RingGeometry(0.9, 1, 64);
  const waves = Array.from({ length: 12 }, (_, i) => {
    const mesh = new THREE.Mesh(band, new THREE.MeshBasicMaterial({ color: i % 2 ? 0x1b1c24 : 0xffe08a, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    mesh.renderOrder = order;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, born: -1, size: 1, ms: 1, spot: new THREE.Vector3() };
  });
  let next = 0;
  return {
    // spot에서 고리 count개가 잇달아 퍼진다. now: 동작의 시각(ms)
    ring(spot, size, count, now, ms = 620) {
      for (let i = 0; i < count; i++) Object.assign(waves[next = (next + 1) % waves.length], { born: now + i * 85, size: size * (1 - i * 0.1), ms }).spot.copy(spot);
    },
    draw(now, camera) {
      for (const { mesh, born, size, ms, spot } of waves) {
        const t = born < 0 ? 1 : (now - born) / ms;
        mesh.visible = t > 0 && t < 1;
        if (!mesh.visible) continue;
        mesh.position.copy(spot);
        mesh.quaternion.copy(camera.quaternion);
        mesh.scale.setScalar(0.12 + size * (1 - Math.pow(1 - t, 2.2)));
        mesh.material.opacity = 0.85 * (1 - t);
      }
    },
    stop() { for (const wave of waves) { wave.born = -1; wave.mesh.visible = false; } },
  };
}
