'use strict';
// 영역 전개 배경: 어두운 우주, 흰 얼룩, 반짝이는 별, 노란 고리를 두른 블랙홀.
// 처음 쓸 때 한 번만 그려 두고 그림으로 재사용해서 느린 기기에서도 가볍다.
function buildDomain(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  let hole, swirl, halo, stars;

  const canvasTexture = (size, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    draw(canvas.getContext('2d'), size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };

  // 하늘: 구름과 얼룩은 미리 그려 둔 그림(domain-sky.js)을 쓴다.
  function paintSky() {
    const sky = new THREE.TextureLoader().load(DOMAIN_SKY);
    sky.colorSpace = THREE.SRGBColorSpace;
    sky.wrapS = THREE.RepeatWrapping;
    return sky;
  }

  function build() {
    root.add(new THREE.Mesh(new THREE.SphereGeometry(45, 48, 32),
      new THREE.MeshBasicMaterial({ map: paintSky(), side: THREE.BackSide, depthWrite: false })));

    const sparkle = canvasTexture(64, (c, n) => {
      c.translate(n / 2, n / 2);
      c.fillStyle = '#fff';
      c.beginPath();
      for (let i = 0; i < 8; i++) c.lineTo(Math.cos(i * Math.PI / 4) * (i % 2 ? 4 : 30), Math.sin(i * Math.PI / 4) * (i % 2 ? 4 : 30));
      c.fill();
    });
    stars = [0, 1, 2].map((k) => {
      const points = [];
      for (let i = 0; i < 70; i++) {
        const y = Math.random() * 1.5 - 0.6, a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
        points.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(40));
      }
      const star = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points),
        new THREE.PointsMaterial({ map: sparkle, size: 1 + k * 0.6, transparent: true, depthWrite: false }));
      root.add(star);
      return star;
    });

    // 블랙홀: 노란 고리, 도는 회색 소용돌이, 검은 원
    hole = new THREE.Group();
    const disc = (texture, order, additive) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      m.renderOrder = order;
      hole.add(m);
      return m;
    };
    const shade = canvasTexture(512, (c, n) => {
      const g = c.createRadialGradient(n / 2, n / 2, n * 0.05, n / 2, n / 2, n * 0.4);
      g.addColorStop(0, '#000'); g.addColorStop(0.8, '#000d'); g.addColorStop(1, '#0000');
      c.fillStyle = g; c.fillRect(0, 0, n, n);
    });
    disc(shade, 1);
    swirl = disc(canvasTexture(512, (c, n) => {
      c.translate(n / 2, n / 2);
      c.filter = 'blur(3px)';
      for (let i = 0; i < 260; i++) {
        const a = Math.random() * Math.PI * 2, r = n * (0.135 + Math.random() * 0.075), long = 0.25 + Math.random() * 0.5;
        c.strokeStyle = `rgba(205, 215, 215, ${0.05 + Math.random() * 0.16})`;
        c.lineWidth = 2 + Math.random() * 7;
        c.beginPath();
        for (let t = 0; t <= 1; t += 0.1) c.lineTo(Math.cos(a + t * long) * (r + t * 16), Math.sin(a + t * long) * (r + t * 16));
        c.stroke();
      }
    }), 2);
    disc(canvasTexture(512, (c, n) => {
      c.fillStyle = '#000'; c.beginPath(); c.arc(n / 2, n / 2, n * 0.145, 0, 7); c.fill();
    }), 3);
    halo = disc(canvasTexture(1024, (c, n) => {
      const ring = (r, width, color, blur) => {
        c.filter = blur ? `blur(${blur}px)` : 'none';
        c.strokeStyle = color; c.lineWidth = width;
        c.beginPath(); c.arc(n / 2, n / 2, r * n, 0, 7); c.stroke();
      };
      ring(0.34, 58, 'rgba(240, 200, 10, .75)', 26);
      ring(0.34, 40, '#f6e02a', 7);
      ring(0.345, 20, '#fffcc0', 6);
      ring(0.312, 7, 'rgba(230, 160, 60, .8)', 3);
    }), 4, true);
    root.add(hole);
  }

  const forward = new THREE.Vector3();
  return {
    get open() { return root.visible; },
    prepare() { if (!hole) build(); },
    show(on) {
      if (on && !hole) build();
      root.visible = on;
    },
    // 블랙홀은 아주 멀리 있어서 카메라가 돌아도 늘 정면에 보인다.
    update(time, camera) {
      if (!root.visible) return;
      root.position.copy(camera.position);
      camera.getWorldDirection(forward);
      hole.position.copy(forward).multiplyScalar(30);
      hole.quaternion.copy(camera.quaternion);
      hole.scale.setScalar(24 + Math.sin(time * 1.6) * 0.3);
      swirl.rotation.z = time * 0.9;
      stars.forEach((s, k) => { s.material.opacity = 0.62 + 0.38 * Math.sin(time * (1.3 + k * 0.5) + k * 2); });
    },
  };
}
