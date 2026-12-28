'use strict';
// 몸집 바꾸기: 키는 그대로 두고 몸통, 팔다리, 옷의 둘레만 키운다.
// 옷은 관절에 붙은 천이라 처음 모양(뼈대에 붙인 자세)의 점을 옮기면 움직일 때도 그대로 따라온다.
function makeHeavier(joints, { torso, belly, chest, limb, arm, waist, sleeve = limb, pecs = 0, neck: neckWidth = 1.25, head: headWidth = 1.05, hand: handSize = 1.2 }) {
  const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const bulge = (y, width) => Math.exp(-(((y / torso - 0.1) / width) ** 2));
  const spine = joints.spine;
  const arms = [joints.armL, joints.armR], legs = [joints.legL, joints.legR];
  const armX = arms.map((a) => a.position.x), legX = legs.map((l) => l.position.x), shoulder = arms[0].position.y;
  // waist가 있으면 허리에서 가슴으로 갈수록 넓어지는 역삼각형 몸이다.
  const width = (y) => waist
    ? 1 + (waist + (chest - waist) * ramp(0.05, 0.55, y / torso) - 1) * (1 - ramp(0.66, 0.84, y / torso))
    : 1 + (chest - 1) * (1 - ramp(0.62, 0.8, y / torso)) + (belly - chest) * bulge(y, 0.3);

  for (const cloth of spine.children) {
    if (!cloth.isSkinnedMesh) continue;
    const p = cloth.geometry.attributes.position, bone = cloth.geometry.attributes.skinIndex;
    let side = -1, lowest = 0, middle = 0;
    for (let i = 0; i < p.count; i++) {
      if (bone.getX(i) >= 6) side = Math.floor((bone.getX(i) - 6) / 3); // outfit.js의 뼈 순서: 6번부터 팔마다 3개
      lowest = Math.min(lowest, p.getY(i));
      middle += p.getX(i);
    }
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), z = p.getZ(i);
      const y = p.getY(i);
      if (side >= 0) { // 소매
        x = armX[side] + (x - armX[side]) * (1 + (sleeve - 1) * (1 - ramp(shoulder - 0.12, shoulder - 0.02, y)));
        z *= sleeve;
      } else if (lowest < -0.4) { // 바지
        const center = middle * legX[0] > 0 ? legX[0] : legX[1];
        x = center + (x - center) * limb;
        z *= limb;
      } else { // 셔츠. 배는 앞으로 조금 더 나온다.
        x *= width(y);
        z *= width(y) * (z > 0 && !waist ? 1 + 0.12 * bulge(y, 0.28) : 1);
        if (z > 0) z += pecs * Math.exp(-(((y / torso - 0.5) / 0.13) ** 2)) * Math.exp(-(((Math.abs(x) - 0.13) / 0.1) ** 2)); // 가슴 근육
      }
      p.setXYZ(i, x, y, z);
    }
    cloth.geometry.computeVertexNormals();
  }

  // 넓어진 몸에 맞춰 어깨(소매의 중간 관절 포함)와 다리를 바깥으로 옮긴다.
  for (const o of spine.children) {
    if (o.isGroup && Math.abs(Math.abs(o.position.x) - Math.abs(armX[0])) < 1e-6) o.position.x += Math.sign(o.position.x) * 0.195 * (chest - 1);
  }
  for (const leg of legs) leg.position.x += Math.sign(leg.position.x) * 0.028 * (limb - 1) / 0.22;
  for (const side of ['L', 'R']) {
    const upper = joints['arm' + side].children[0], [fore, hand] = joints['fore' + side].children;
    // 팔은 소매보다 더 두껍게 한다. 소매를 뚫지 않는 만큼만.
    upper.scale.x *= arm;
    upper.scale.z *= arm;
    fore.scale.set(arm, 1, arm);
    hand.scale.setScalar(handSize);
    const elbow = hand.clone(); // 굽힌 팔꿈치가 각지지 않게 둥근 공으로 채운다
    elbow.position.set(0, 0, 0);
    elbow.scale.setScalar(0.66 * arm);
    joints['fore' + side].add(elbow);
  }
  const [chestPart, neck, head] = spine.children;
  chestPart.scale.x *= chest;
  chestPart.scale.z *= chest;
  neck.scale.set(neckWidth, 1, neckWidth);
  head.scale.set(headWidth, 1, 1 + (headWidth - 1) * 0.6);
}
