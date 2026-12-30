'use strict';
// 유현민의 재채기: 입에서 하얀 바람이 고깔 모양으로 거세게 뿜어 나가고, 공기 고리와 뿌연 김이 함께 날아간다.
function buildSneeze(THREE, scene, order) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const clamp = (x) => Math.max(0, Math.min(1, x)), out = (x) => 1 - (1 - clamp(x)) ** 3;
  const add = (mesh, late = 0) => { mesh.renderOrder = order + late; mesh.frustumCulled = false; root.add(mesh); return mesh; };

  // 바람 고깔: 입(z = 0)에서 상대(z = 1)로 갈수록 넓어지고, 결이 앞으로 흐른다
  const wind = { head: { value: 0 }, tail: { value: 0 }, clock: { value: 0 } };
  const cone = add(new THREE.Mesh(new THREE.CylinderGeometry(1, 0.1, 1, 40, 24, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: wind,
    vertexShader: `
      varying vec2 at; uniform float clock;
      void main() {
        at = vec2(atan(position.y, position.x), position.z);
        vec3 p = position;
        p.xy *= 1.0 + 0.09 * sin(at.x * 5.0 + clock * 30.0 - at.y * 14.0) * at.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      varying vec2 at; uniform float head, tail, clock;
      void main() {
        float flow = at.y * 5.0 - clock * 26.0;
        float lines = pow(0.5 + 0.5 * sin(at.x * 9.0 + sin(flow * 0.35) * 1.5), 5.0) * (0.45 + 0.55 * sin(flow + at.x * 3.0));
        float shape = smoothstep(tail - 0.05, tail + 0.3, at.y) * (1.0 - smoothstep(head - 0.16, head, at.y));
        gl_FragColor = vec4(mix(vec3(0.78, 0.92, 1.0), vec3(1.0), max(lines, 0.0)), clamp(shape * (0.16 + 0.8 * max(lines, 0.0)), 0.0, 0.9));
      }`,
  })), 1);

  // 뿌연 김
  const mist = Array.from({ length: 26 }, (_, i) => {
    const puff = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, uniforms: { power: { value: 0 } },
      vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 at; uniform float power; void main() { gl_FragColor = vec4(0.93, 0.98, 1.0, power * pow(max(0.0, 1.0 - length(at)), 1.5)); }',
    })));
    return { puff, turn: i * 2.4, wide: 0.25 + (i * 0.37 % 1) * 0.75, late: i * 11, far: 0.45 + (i * 0.29 % 1) * 0.65 };
  });

  // 바람을 따라 퍼지며 날아가는 공기 고리
  const rings = [0, 70, 140, 210].map((late) => ({ late, ring: add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false })), 2) }));

  const from = new THREE.Vector3(), to = new THREE.Vector3(), way = new THREE.Vector3();
  let reach = 1;
  const FLY = 190; // 상대에게 닿을 때까지
  return {
    FLY, END: 900,
    // from: 입, to: 맞는 자리
    start(mouth, hit) {
      from.copy(mouth);
      to.copy(hit);
      way.subVectors(to, from);
      reach = way.length();
      way.normalize();
      cone.position.copy(from);
      cone.lookAt(to);
      cone.scale.set(0.98, 0.98, reach * 1.12);
      root.visible = true;
    },
    // ms: 재채기가 터진 뒤 지난 시간
    draw(ms, camera) {
      wind.clock.value = ms / 1000;
      wind.head.value = 1.2 * clamp(ms / FLY);
      wind.tail.value = 1.35 * clamp((ms - 230) / 330);
      cone.visible = ms < 560;
      for (const { puff, turn, wide, late, far } of mist) {
        const t = clamp((ms - late) / 620), go = out(t) * far * 1.25;
        puff.visible = t > 0 && t < 1;
        puff.position.copy(from).addScaledVector(way, reach * go);
        puff.position.y += Math.cos(turn) * wide * go * 0.5 + t * 0.12;
        puff.position.z += Math.sin(turn) * wide * go * 0.5;
        puff.scale.setScalar(0.12 + 0.75 * out(t));
        puff.quaternion.copy(camera.quaternion);
        puff.material.uniforms.power.value = 0.6 * (1 - t);
      }
      for (const { ring, late } of rings) {
        const t = clamp((ms - late) / 340);
        ring.visible = t > 0 && t < 1;
        ring.position.copy(from).addScaledVector(way, reach * 1.3 * t);
        ring.quaternion.copy(cone.quaternion);
        ring.scale.setScalar(0.12 + 1.05 * t);
        ring.material.opacity = 0.6 * (1 - t);
      }
    },
    stop() { root.visible = false; },
  };
}
