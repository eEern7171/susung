'use strict';
// 영역 전개 배경: 어두운 우주, 흰 얼룩, 반짝이는 별, 노란 고리를 두른 블랙홀.
// 처음 쓸 때 한 번만 그려 두고 그림으로 재사용해서 느린 기기에서도 가볍다.
function buildDomain(THREE, scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  let hole, swirl, halo, thin, stars, sky, arrived = -99;
  const tint = { value: 1 };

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
    sky = new THREE.MeshBasicMaterial({ map: paintSky(), side: THREE.BackSide, depthWrite: false });
    // 처음에는 회색이다가 blue가 1이 되면 원래의 파란색이 된다.
    sky.onBeforeCompile = (shader) => {
      shader.uniforms.blue = tint;
      shader.fragmentShader = 'uniform float blue;\n' + shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))), diffuseColor.rgb, blue);');
    };
    root.add(new THREE.Mesh(new THREE.SphereGeometry(45, 48, 32), sky));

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
    // 처음 나타날 때 크게 벌어져 있다가 조여드는 얇은 고리
    thin = disc(canvasTexture(1024, (c, n) => {
      c.lineWidth = 11; c.strokeStyle = '#d8c648'; c.beginPath(); c.arc(n / 2, n / 2, n * 0.34, 0, 7); c.stroke();
      c.lineWidth = 3; c.strokeStyle = '#fff6a8'; c.beginPath(); c.arc(n / 2, n / 2, n * 0.34, 0, 7); c.stroke();
    }), 5);
    root.add(hole);
  }

  // ── 펼치는 연출: 흰 얼룩이 교실을 덮고, 걷히면서 우주 터널이 나온다 ──────
  // 교실보다 나중에, 캐릭터보다 먼저 그려서 캐릭터는 가려지지 않는다.
  const intro = new THREE.Group();
  intro.renderOrder = 1;
  intro.visible = false;
  scene.add(intro);
  const uniforms = {
    cover: { value: 0 }, open: { value: 0 }, time: { value: 0 }, glow: { value: 0 }, center: { value: new THREE.Vector3(0, 0, -1) },
  };
  const NOISE = `
    varying vec3 p;
    uniform vec3 center;
    uniform float cover, open, time, glow;
    float hash(vec3 q) { q = fract(q * .3183099 + .1); q *= 17.; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
    float hash2(vec2 q) { vec3 k = fract(vec3(q.xyx) * .1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
    float noise(vec3 q) {
      vec3 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float fbm(vec3 q) { return noise(q) * .53 + noise(q * 2.1 + 5.) * .27 + noise(q * 4.3 + 9.) * .13 + noise(q * 9.) * .07; }`;
  const shell = (order, blending, body) => {
    const material = new THREE.ShaderMaterial(Object.assign({
      uniforms, side: THREE.BackSide, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${NOISE}
        void main() { vec3 d = normalize(p); float far = acos(clamp(dot(d, center), -1., 1.)); ${body} }`,
    }, blending));
    const m = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), material);
    m.renderOrder = order;
    m.frustumCulled = false;
    intro.add(m);
    return m;
  };
  const warp = shell(0, {}, `
    vec3 u = normalize(cross(center, vec3(0., 1., 0.))), v = cross(u, center);
    float a = atan(dot(d, v), dot(d, u)) / 6.2831853 + .5;
    float n = fbm(d * 2.4 + 4.), m = fbm(d * 5. + 17.);
    vec3 c = mix(vec3(.075, .035, .12), vec3(.004, .002, .03), glow);
    c += smoothstep(.22, .55, n) * mix(vec3(.34, .08, .55), vec3(.05, .13, .95), smoothstep(.25, .45, m)) * (.55 + glow * .8);
    vec3 cell = floor(d * 95.);
    float star = hash(cell + 3.);
    c += step(.988, star) * smoothstep(.55, .1, length(fract(d * 95.) - .5)) * vec3(.75, .8, 1.);
    // 한 점에서 퍼져 나오는 빛줄기. 빠르게 자리를 바꿔서 날아가는 느낌을 준다.
    float clear = smoothstep(.03, .16, far);
    for (int k = 0; k < 4; k++) {
      float f = float(k), count = k == 0 ? 26. : 60. + f * 70.;
      float x = a * count, id = floor(x), beat = floor(time * (k == 0 ? 7. : 11.) + hash2(vec2(id, f)) * 5.);
      float pick = hash2(vec2(id + f * 311., mod(beat, 97.))), side = abs(fract(x) - .5);
      float wide = k == 0 ? .34 : .12 + .3 * hash2(vec2(id, f + 7.));
      float line = smoothstep(wide, wide * .55, side) * step(k == 0 ? .88 : .84, pick) * clear;
      vec3 tone = k == 0 ? vec3(1., .07, .95) : pick > .95 ? vec3(1., .85, 1.) : pick > .91 ? vec3(.95, .05, .3) : vec3(.75, .3, .8);
      c = mix(c, tone, line * (k == 0 ? .95 : .4 + .5 * glow));
    }
    gl_FragColor = vec4(c, 1.);`);
  const veil = shell(1, {
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }, `
    float n = (fbm(d * 4.2 + 2.) - .5) * 1.1;
    // 캐릭터 뒤 먼 곳부터 덮고, 바닥은 먼 쪽에서 발밑으로 다가온다.
    float when = d.y > -.12 ? .1 + far * .14 : .5 + .42 * pow(min(1., -d.y), .6);
    float white = smoothstep(0., .07, cover * 1.45 - when - n * .42 - .06);
    float hole = smoothstep(0., .07, open * 1.35 - far * .3 - .28 - n * .75);
    gl_FragColor = vec4(1., 1., 1., white * (1. - hole));`);


  const forward = new THREE.Vector3();
  return {
    get open() { return root.visible; },
    prepare() {
      if (hole) return false;
      build();
      return true;
    },
    // 연출의 한 순간을 그린다. head는 빛줄기가 모이는 곳.
    showIntro({ cover, open, tunnel, glow, time }, camera, head) {
      intro.visible = cover > 0;
      warp.visible = tunnel;
      intro.position.copy(camera.position);
      uniforms.center.value.copy(head).sub(camera.position).normalize();
      uniforms.cover.value = cover;
      uniforms.open.value = open;
      uniforms.glow.value = glow;
      uniforms.time.value = time;
    },
    hideIntro() { intro.visible = false; },
    // 블랙홀이 나타나는 순간. 고리가 조여들고, 회색이던 구름이 천천히 파래진다.
    arrive(time) { arrived = time; },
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
      const age = time - arrived, ease = (ms) => 1 - Math.pow(1 - Math.min(1, Math.max(0, age / ms)), 3);
      const shut = ease(0.55), thick = Math.min(1, Math.max(0, (age - 0.15) / 0.3));
      tint.value = Math.min(1, Math.max(0, age / 4));
      hole.scale.setScalar(24 * (1.55 - 0.55 * shut) + Math.sin(time * 1.6) * 0.3);
      halo.material.opacity = thick;
      thin.material.opacity = 1 - thick;
      swirl.rotation.z = time * 0.9;
      stars.forEach((s, k) => { s.material.opacity = 0.62 + 0.38 * Math.sin(time * (1.3 + k * 0.5) + k * 2); });
    },
  };
}
