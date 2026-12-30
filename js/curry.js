'use strict';
// 우지율이 회복할 때 먹는 충무 커리: 왼손에 밥과 카레가 담긴 그릇, 오른손에 숟가락.
function buildCurry(THREE, spine, handL, handR) {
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
  const mat = (color, roughness = 0.6, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const add = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const R = 0.21, bowl = new THREE.Group(), LEVEL = 0.085;
  // 넓은 그릇. 바깥에 가게 이름이 둘러져 있다
  const outside = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, roughness: 0.3,
    map: paint(1024, 128, (c) => {
      c.fillStyle = '#fbf7ee';
      c.fillRect(0, 0, 1024, 128);
      c.fillStyle = '#d9701a';
      c.fillRect(0, 112, 1024, 16);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#7a3410';
      c.font = '900 58px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      for (let i = 0; i < 3; i++) c.fillText('충무커리', 170 + i * 341, 58);
    }),
  });
  const wall = new THREE.LatheGeometry([[0.1, 0], [0.15, 0.03], [0.19, 0.075], [R, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 40);
  add(wall, outside, bowl).rotation.y = -188 / 1024 * Math.PI * 2; // 이름 하나가 앞을 보게
  add(new THREE.CylinderGeometry(0.1, 0.085, 0.02, 32), outside, bowl, 0, -0.005, 0);
  add(new THREE.TorusGeometry(R, 0.008, 8, 48).rotateX(Math.PI / 2), mat(0xfbf7ee, 0.3), bowl, 0, 0.12, 0);
  add(new THREE.CircleGeometry(0.194, 40).rotateX(-Math.PI / 2), mat(0xb5600f, 0.18), bowl, 0, LEVEL, 0); // 묽은 카레
  // 한쪽에 소복한 밥과 그 위의 계란 프라이, 다른 쪽에는 소시지와 채소
  const ball = new THREE.SphereGeometry(1, 20, 14);
  const lump = (color, [x, y, z], [a, b, c], turn = 0, rough = 0.6) => { const m = add(ball, mat(color, rough), bowl, x, y, z); m.scale.set(a, b, c); m.rotation.y = turn; return m; };
  lump(0xfffdf6, [-0.075, LEVEL, -0.02], [0.105, 0.07, 0.125], 0, 0.85);
  for (let i = 0; i < 26; i++) { // 밥알
    const a = i * 2.4, r = Math.sqrt((i + 0.5) / 26);
    lump(0xffffff, [-0.075 + Math.cos(a) * r * 0.1, LEVEL + 0.07 * Math.sqrt(Math.max(0, 1 - r * r)), -0.02 + Math.sin(a) * r * 0.12], [0.012, 0.006, 0.006], a, 0.8);
  }
  lump(0xffffff, [-0.07, LEVEL + 0.066, -0.005], [0.075, 0.011, 0.068], 0.4, 0.4);
  lump(0xffb21c, [-0.066, LEVEL + 0.076, 0], [0.031, 0.021, 0.031], 0, 0.25);
  for (const [x, z, turn] of [[0.07, -0.07, 0.5], [0.1, -0.01, 0.3]]) {
    const sausage = add(new THREE.CapsuleGeometry(0.023, 0.09, 6, 14).rotateZ(Math.PI / 2), mat(0xa83c1c, 0.3), bowl, x, LEVEL + 0.012, z);
    sausage.rotation.y = turn;
  }
  [[0.05, 0.08, 0xf07a1c], [0.12, 0.07, 0xf3cf6b], [0.02, 0.13, 0xf3cf6b], [0.09, 0.12, 0xf07a1c]].forEach(([x, z, color], i) => {
    add(new THREE.BoxGeometry(0.034, 0.026, 0.034), mat(color), bowl, x, LEVEL + 0.006, z).rotation.set(0.2, i, 0.2);
  });
  for (let i = 0; i < 7; i++) lump(0x3f8f2f, [0.02 + (i * 0.37 % 1) * 0.12, LEVEL + 0.004, -0.12 + (i * 0.61 % 1) * 0.24], [0.008, 0.003, 0.006], i);
  // 모락모락 나는 김
  const soft = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, '#ffffffcc');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const steam = [0, 1, 2, 3].map(() => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false }));
    bowl.add(puff);
    return puff;
  });
  spine.add(bowl);

  // 숟가락: 손이 원점이고 +y 쪽 끝으로 뜬다
  const spoon = new THREE.Group(), steel = mat(0xd5d9e0, 0.22, { metalness: 0.85 }), LONG = 0.2;
  add(new THREE.CylinderGeometry(0.008, 0.011, LONG + 0.08, 10), steel, spoon, 0, LONG / 2 - 0.04, 0);
  add(ball, steel, spoon, 0, LONG + 0.035, 0).scale.set(0.034, 0.048, 0.011);
  const bite = new THREE.Group();
  add(ball, mat(0xfffdf6, 0.85), bite, 0, 0, 0.012).scale.set(0.03, 0.036, 0.018);
  add(ball, mat(0xb5600f, 0.2), bite, 0.006, 0.006, 0.024).scale.set(0.026, 0.028, 0.013);
  bite.position.y = LONG + 0.035;
  spoon.add(bite);
  spine.add(spoon);

  const MOUTH = new THREE.Vector3(0, 0.89, 0.27), at = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), basis = new THREE.Matrix4();
  const curry = {
    show(on) { bowl.visible = spoon.visible = on; curry.hold(0); },
    // 숟가락에 뜬 한 입의 크기. 0이면 비었다
    hold(size) { bite.visible = size > 0; bite.scale.setScalar(Math.max(0.01, size)); },
    // 손을 따라다닌다. 숟가락은 손이 낮으면 그릇을, 높으면 입을 향한다
    update() {
      if (!bowl.visible) return;
      handL.updateWorldMatrix(true, false);
      spine.worldToLocal(handL.getWorldPosition(at));
      bowl.position.set(at.x * 0.55, at.y + 0.07, at.z + 0.1);
      const now = performance.now() / 1400;
      steam.forEach((puff, i) => {
        const k = (now + i / 4) % 1;
        puff.position.set(Math.sin(i * 2.4 + k * 3) * 0.06, 0.12 + k * 0.3, Math.cos(i * 2.4) * 0.06);
        puff.scale.setScalar(0.08 + k * 0.12);
        puff.material.opacity = 0.55 * Math.sin(k * Math.PI);
      });
      handR.updateWorldMatrix(true, false);
      spine.worldToLocal(handR.getWorldPosition(at));
      const high = Math.min(1, Math.max(0, (at.y - bowl.position.y - 0.12) / 0.2));
      way.copy(bowl.position).setY(bowl.position.y + LEVEL + 0.02).lerp(MOUTH, high * high * (3 - 2 * high)).sub(at).normalize();
      // 숟가락의 오목한 쪽(+z)이 위를 보게 한다
      side.crossVectors(way, up.set(0, 1, 0)).normalize();
      up.crossVectors(side, way);
      spoon.quaternion.setFromRotationMatrix(basis.makeBasis(side, way, up));
      spoon.position.copy(at);
    },
  };
  curry.show(false);
  return curry;
}
