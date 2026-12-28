// 연습 더미: 나무색 블록으로 만든 허수아비. 맞으면 뒤로 기울었다가 흔들리며 돌아온다.
(function () {
  'use strict';
  window.buildDummy = function (THREE) {
    // 블록 표면의 작은 돌기 무늬
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    c.fillStyle = '#e9e9e9';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#bdbdbd';
    c.beginPath(); c.arc(34, 35, 19, 0, 7); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(31, 31, 18, 0, 7); c.fill();
    const studs = new THREE.CanvasTexture(canvas);
    studs.wrapS = studs.wrapT = THREE.RepeatWrapping;
    studs.colorSpace = THREE.SRGBColorSpace;
    studs.anisotropy = 4;

    const paint = (color) => new THREE.MeshLambertMaterial({ color, map: studs });
    const tan = paint(0xf0d49c), pale = paint(0xfbeac0), brown = paint(0x8a4f2a), blue = paint(0x9fd0f5);
    const black = new THREE.MeshLambertMaterial({ color: 0x15151a });

    const root = new THREE.Group(), body = new THREE.Group();
    body.position.y = 0.24;
    root.add(body);
    root.visible = false;

    function block(parent, material, w, h, d, x, y, z, turn = 0) {
      const geometry = new THREE.BoxGeometry(w, h, d);
      // 어느 블록이든 돌기 크기가 같도록 무늬를 면 크기에 맞춘다.
      const uv = geometry.attributes.uv, size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let i = 0; i < uv.count; i++) {
        const [u, v] = size[Math.floor(i / 4)];
        uv.setXY(i, uv.getX(i) * u * 14, uv.getY(i) * v * 14);
      }
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.rotation.z = turn;
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    // 받침대
    block(root, tan, 1.3, 0.14, 1.3, 0, 0.07, 0);
    for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) block(root, blue, 0.16, 0.17, 0.16, x, 0.085, z);
    block(root, brown, 0.86, 0.1, 0.86, 0, 0.19, 0);

    // 아래로 갈수록 좁아지는 몸통
    block(body, brown, 0.34, 0.1, 0.32, 0, 0.05, 0);
    block(body, tan, 0.46, 0.2, 0.4, 0, 0.2, 0);
    block(body, tan, 0.62, 0.22, 0.48, 0, 0.41, 0);
    block(body, tan, 0.78, 0.5, 0.54, 0, 0.77, 0);
    block(body, brown, 0.8, 0.07, 0.56, 0, 0.55, 0);
    // 어깨와 짧은 팔
    for (const side of [-1, 1]) {
      block(body, tan, 0.24, 0.46, 0.42, side * 0.5, 0.76, 0);
      block(body, brown, 0.27, 0.08, 0.45, side * 0.5, 0.99, 0);
      block(body, blue, 0.1, 0.1, 0.03, side * 0.3, 0.62, 0.28);
    }
    // 가슴의 V자 끈
    block(body, brown, 0.09, 0.5, 0.05, -0.17, 0.82, 0.28, 0.72);
    block(body, brown, 0.09, 0.5, 0.05, 0.17, 0.82, 0.28, -0.72);
    block(body, blue, 0.13, 0.13, 0.06, 0, 0.67, 0.29);
    // 머리와 X자 눈
    block(body, tan, 0.94, 0.66, 0.74, 0, 1.4, 0);
    block(body, pale, 0.86, 0.06, 0.66, 0, 1.76, 0);
    block(body, blue, 0.03, 0.14, 0.14, -0.475, 1.42, 0.05);
    for (const x of [-0.2, 0.2]) for (const turn of [-0.8, 0.8]) block(body, black, 0.07, 0.3, 0.03, x, 1.42, 0.38, turn);

    let tilt = 0, speed = 0, roll = 0, rollSpeed = 0;
    return {
      root,
      height: 2.15,
      reset() { tilt = speed = roll = rollSpeed = 0; },
      // push: 맞아서 밀린 정도(0이면 가만히 있는다), sway: 옆으로 맞은 쪽과 세기
      update(push, seconds, sway = 0) {
        for (let left = Math.min(seconds, 0.1); left > 0; left -= 0.01) {
          const dt = Math.min(left, 0.01);
          speed += ((push * 1.3 - tilt) * 130 - speed * 5) * dt;
          tilt += speed * dt;
          rollSpeed += ((push * sway * 3.4 - roll) * 170 - rollSpeed * 7) * dt;
          roll += rollSpeed * dt;
        }
        body.rotation.x = -Math.min(0.75, Math.max(-0.75, tilt));
        body.rotation.z = Math.min(0.5, Math.max(-0.5, roll));
      },
    };
  };
})();
