import * as THREE from 'three';
import { createGodRaysShader } from '../shaders/customShaders.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shared terrain heightfield so trees, rocks, dam, solar, windmill, and cisterns all sit firmly grounded
export function getTerrainHeight(x, z) {
  // Flat compound courtyard & front entry path
  if (x > -10.5 && x < 10.5 && z > -9 && z < 18) {
    return 0;
  }
  let h = 0;

  // Western rocky stream gorge (X around -22)
  const gorgeDist = Math.abs(x + 22);
  if (gorgeDist < 8.5) {
    const t = 1 - gorgeDist / 8.5;
    h -= t * t * 2.2;
    // Slight step-up upstream behind dam (Z < -5)
    if (z < -4.2) {
      const up = Math.min(1, (-4.2 - z) / 2.2);
      h += up * 1.9;
    }
  }

  // Northeast elevated rocky knoll for Solar Array (+17, -13) and Windmill (+23, -20)
  const dx = x - 22;
  const dz = z + 18;
  const knollDist = Math.sqrt(dx * dx + dz * dz);
  if (knollDist < 18) {
    const k = Math.cos((knollDist / 18) * Math.PI * 0.5);
    h += k * k * 4.4;
  }

  // Surrounding bowl hills keeping forest towering & impenetrable
  const r = Math.sqrt(x * x + z * z);
  if (r > 22) {
    h += Math.min(6.5, (r - 22) * 0.14);
  }
  // Gentle organic forest floor undulation
  h += Math.sin(x * 0.12) * Math.cos(z * 0.11) * 0.45 + Math.sin(x * 0.27 + z * 0.21) * 0.18;

  // Smooth blend to flat courtyard
  const cx = Math.max(0, Math.abs(x) - 10.5);
  const cz = z > 18 ? z - 18 : z < -9 ? -9 - z : 0;
  const blend = Math.min(1, Math.sqrt(cx * cx + cz * cz) / 5.5);
  return h * blend * blend;
}

export function buildForestAndBoundary(scene, pbr) {
  const group = new THREE.Group();
  group.name = 'ForestAndBoundary';
  const rand = mulberry32(2026);
  const interactables = [];

  // -------------------------------------------------------------------------
  // 1. Sculpted Forest Terrain (150m x 150m)
  // -------------------------------------------------------------------------
  const terrainGeo = new THREE.PlaneGeometry(150, 150, 130, 130);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    pos.setY(i, getTerrainHeight(vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const soilTex = pbr.cloneTiled(pbr.forestSoil, 22, 22);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: soilTex.map,
    normalMap: soilTex.normalMap,
    roughnessMap: soilTex.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
    color: 0x8ea08c,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Damp cobblestone / mossy concrete path from foreground to wrought-iron gate
  const pathConc = pbr.cloneTiled(pbr.weatheredConcrete, 2, 4);
  const pathMat = new THREE.MeshStandardMaterial({
    map: pathConc.map,
    normalMap: pathConc.normalMap,
    roughness: 0.72,
    color: 0x626b67,
  });
  for (let i = 0; i < 8; i++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.6 + (rand() - 0.5) * 0.4, 0.08, 1.3), pathMat);
    slab.position.set(1.7 + (rand() - 0.5) * 0.25, 0.03, 9.4 + i * 1.38);
    slab.rotation.y = (rand() - 0.5) * 0.08;
    slab.receiveShadow = true;
    group.add(slab);
  }
  // Courtyard flagstone pad inside boundary wall
  const yardSlab = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.06, 14.4), pathMat);
  yardSlab.position.set(0, 0.02, 1.0);
  yardSlab.receiveShadow = true;
  group.add(yardSlab);

  // -------------------------------------------------------------------------
  // 2. Distant Impenetrable Dark Forest Horizon Cylinder (zero visible sky)
  // -------------------------------------------------------------------------
  const backdropMat = new THREE.MeshBasicMaterial({
    map: pbr.forestBackdrop,
    side: THREE.BackSide,
    color: 0x8fa6b5,
    fog: true,
  });
  const backdropCyl = new THREE.Mesh(new THREE.CylinderGeometry(70, 70, 42, 48, 1, true), backdropMat);
  backdropCyl.position.y = 14;
  group.add(backdropCyl);

  // Dense overhead canopy blackout dome so even at noon the forest blocks sunlight
  const canopyCapMat = new THREE.MeshStandardMaterial({
    color: 0x0b1610,
    roughness: 0.96,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const canopyDome = new THREE.Mesh(
    new THREE.SphereGeometry(68, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.43),
    canopyCapMat
  );
  canopyDome.position.y = 10;
  canopyDome.castShadow = true;
  group.add(canopyDome);

  // Thin volumetric god rays (hidden at night, subtle reveal in Noon Canopy Test)
  const godRayMat = createGodRaysShader();
  const rayPositions = [
    [-4.5, 11, 2.5, 0.14],
    [5.8, 11, 5.2, -0.18],
    [-9.2, 12, -1.5, 0.11],
    [13.5, 13, -10.5, -0.12],
    [-19.5, 11, -3.5, 0.16],
  ];
  rayPositions.forEach(([rx, ry, rz, tilt]) => {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.1, 24, 12, 1, true), godRayMat);
    cone.position.set(rx, ry, rz);
    cone.rotation.z = tilt;
    cone.rotation.x = 0.08;
    group.add(cone);
  });

  // -------------------------------------------------------------------------
  // 3. Towering Instanced Old-Growth Pines + Gnarled Ancient Trees
  // -------------------------------------------------------------------------
  const barkMat = new THREE.MeshStandardMaterial({
    map: pbr.forestBark.map,
    normalMap: pbr.forestBark.normalMap,
    roughnessMap: pbr.forestBark.roughnessMap,
    roughness: 0.94,
    color: 0x6f685c,
  });

  const pineNeedleMat = new THREE.MeshStandardMaterial({
    map: pbr.pineBough,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.88,
    color: 0x456352,
  });

  const pineSolidMat = new THREE.MeshStandardMaterial({
    color: 0x13261c,
    roughness: 0.95,
    metalness: 0,
  });

  const pineCoords = [];
  let attempts = 0;
  while (pineCoords.length < 270 && attempts < 2500) {
    attempts++;
    const x = (rand() - 0.5) * 124;
    const z = (rand() - 0.5) * 124;
    // Clear compound footprint & front hero sightline
    if (x > -10.2 && x < 10.2 && z > -8.6 && z < 9.8) continue;
    // Clear hero camera cone (camera at 0.8, 2.55, 16.5 looking at 0.2, 2.95, 0.5)
    if (x > -4.8 && x < 6.4 && z > 8.2 && z < 20.5) continue;
    // Clear dam waterfall view cone
    if (x > -27 && x < -14 && z > -9 && z < 5.5) continue;
    // Clear solar outcrop & windmill knoll immediate pad
    if (x > 13.5 && x < 21.5 && z > -16.5 && z < -9.5) continue;
    if (x > 19.5 && x < 27.5 && z > -24.5 && z < -16.5) continue;
    // Clear biogas dome & camera sightline completely
    if (x > 8.5 && x < 18.5 && z > 1.0 && z < 12.0) continue;
    // Clear rainwater tanks pad
    if (x > -15.5 && x < -9.8 && z > 0.2 && z < 6.8) continue;

    const h = 15 + rand() * 14;
    const r = 0.28 + rand() * 0.38;
    const y = getTerrainHeight(x, z);
    pineCoords.push({ x, y, z, h, r, rot: rand() * Math.PI * 2 });
  }

  // Hero flanking dark framing trees tightly behind the boundary wall + 2 screening windmill from hero view
  const heroTrees = [
    { x: -10.2, z: 7.4, h: 21, r: 0.62, rot: 0.4 },
    { x: -9.8, z: 2.2, h: 24, r: 0.68, rot: 1.1 },
    { x: -11.4, z: -3.5, h: 22, r: 0.58, rot: 2.2 },
    { x: -6.5, z: -8.8, h: 26, r: 0.72, rot: 0.9 },
    { x: 0.5, z: -9.4, h: 27, r: 0.76, rot: 1.8 },
    { x: 7.2, z: -8.2, h: 25, r: 0.65, rot: 2.7 },
    { x: 10.6, z: -1.8, h: 23, r: 0.62, rot: 0.5 },
    { x: 10.4, z: 4.5, h: 22, r: 0.55, rot: 1.9 },
    { x: 11.2, z: -6.5, h: 26, r: 0.72, rot: 0.8 },
    { x: 12.8, z: -10.5, h: 27, r: 0.74, rot: 2.1 },
    // Foreground left/right framing trunks slightly off-center
    { x: -7.6, z: 12.6, h: 20, r: 0.58, rot: 0.6 },
    { x: 8.6, z: 13.0, h: 21, r: 0.56, rot: 1.4 },
  ];
  heroTrees.forEach((ht) => {
    pineCoords.push({
      x: ht.x,
      y: getTerrainHeight(ht.x, ht.z),
      z: ht.z,
      h: ht.h,
      r: ht.r,
      rot: ht.rot,
    });
  });

  const trunkGeo = new THREE.CylinderGeometry(0.18, 1.0, 1, 8);
  trunkGeo.translate(0, 0.5, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, pineCoords.length);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  // Solid dark inner silhouette cone (12 radial segments for organic roundness)
  const coneGeo = new THREE.ConeGeometry(1, 1, 12);
  coneGeo.translate(0, 0.5, 0);
  const boughTiers = 4;
  const solidCones = new THREE.InstancedMesh(coneGeo, pineSolidMat, pineCoords.length * boughTiers);
  solidCones.castShadow = false;
  solidCones.receiveShadow = true;

  // Alpha-tested drooping evergreen bough cards around upper trunks
  const boughCardGeo = new THREE.PlaneGeometry(4.2, 3.6);
  const boughCards = new THREE.InstancedMesh(boughCardGeo, pineNeedleMat, pineCoords.length * 4);

  const dummy = new THREE.Object3D();
  let scIdx = 0;
  let bcIdx = 0;

  pineCoords.forEach((t, i) => {
    dummy.position.set(t.x, t.y - 0.3, t.z);
    dummy.rotation.set((rand() - 0.5) * 0.04, t.rot, (rand() - 0.5) * 0.04);
    dummy.scale.set(t.r, t.h, t.r);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    for (let tier = 0; tier < boughTiers; tier++) {
      const f = tier / (boughTiers - 1);
      const ty = t.y + t.h * (0.28 + f * 0.44);
      const w = (3.8 - f * 1.9) * (0.85 + t.r * 0.6);
      const ch = t.h * (0.34 - f * 0.05);
      dummy.position.set(t.x, ty, t.z);
      dummy.rotation.set(0, t.rot + tier * 0.9, 0);
      dummy.scale.set(w, ch, w);
      dummy.updateMatrix();
      solidCones.setMatrixAt(scIdx++, dummy.matrix);
    }

    // 4 criss-crossed alpha bough layers overhanging courtyard & lower crowns
    for (let c = 0; c < 4; c++) {
      const ang = (c / 4) * Math.PI * 2 + t.rot;
      const rad = 1.6 + t.r * 1.4;
      const cy = t.y + t.h * (0.34 + (c % 2) * 0.18);
      dummy.position.set(t.x + Math.cos(ang) * rad * 0.55, cy, t.z + Math.sin(ang) * rad * 0.55);
      dummy.rotation.set(0.65 + (rand() - 0.5) * 0.25, ang + Math.PI * 0.5, 0);
      const bs = 1.05 + t.r * 0.95;
      dummy.scale.set(bs, bs, bs);
      dummy.updateMatrix();
      boughCards.setMatrixAt(bcIdx++, dummy.matrix);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  solidCones.instanceMatrix.needsUpdate = true;
  boughCards.instanceMatrix.needsUpdate = true;
  group.add(trunkInst, solidCones, boughCards);

  // Dramatic leaning gnarled branch over left side of cottage (matching hero image!)
  const createGnarledBranch = (pts, rad0, rad1) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 18, (rad0 + rad1) * 0.5, 7, false);
    const posA = tubeGeo.attributes.position;
    for (let i = 0; i < posA.count; i++) {
      const t = (i % 19) / 18;
      // Subtle organic taper along curve vertices kept simple
      if (t > 0.9) posA.setY(i, posA.getY(i));
    }
    const mesh = new THREE.Mesh(tubeGeo, barkMat);
    mesh.castShadow = true;
    return mesh;
  };
  group.add(
    createGnarledBranch([
      new THREE.Vector3(-9.8, 1.5, 6.8),
      new THREE.Vector3(-8.4, 5.2, 6.1),
      new THREE.Vector3(-5.8, 7.6, 5.0),
      new THREE.Vector3(-2.6, 8.8, 4.4),
    ], 0.48, 0.14),
    createGnarledBranch([
      new THREE.Vector3(10.0, 2.0, 7.2),
      new THREE.Vector3(8.2, 5.8, 6.2),
      new THREE.Vector3(5.2, 8.4, 4.6),
    ], 0.42, 0.12),
    createGnarledBranch([
      new THREE.Vector3(-8.6, 3.8, 9.8),
      new THREE.Vector3(-5.6, 6.5, 9.2),
      new THREE.Vector3(-3.0, 7.2, 8.6),
    ], 0.34, 0.1)
  );

  // -------------------------------------------------------------------------
  // 4. Dense Understory Bushes & 1,200+ Alpha-Tested Framing Ferns
  // -------------------------------------------------------------------------
  const bushGeo = new THREE.DodecahedronGeometry(1, 1);
  const bushMat = new THREE.MeshStandardMaterial({
    color: 0x162718,
    roughness: 0.95,
    metalness: 0,
  });
  const bushPositions = [];
  for (let i = 0; i < 320; i++) {
    const x = (rand() - 0.5) * 90;
    const z = (rand() - 0.5) * 90;
    if (x > -9.6 && x < 9.6 && z > -7.5 && z < 9.5) continue;
    // Clear hero exterior camera cone & front path
    if (x > -5.6 && x < 6.8 && z > 8.0 && z < 21.0) continue;
    // Clear dam waterfall camera cone
    if (x > -28 && x < -15 && z > -8 && z < 10) continue;
    // Clear solar & windmill clearings
    if (x > 12 && x < 23 && z > -18 && z < -4) continue;
    // Clear rainwater & biogas clearings
    if (x > -19 && x < -10 && z > 0 && z < 10) continue;
    if (x > 8 && x < 19 && z > 0 && z < 13) continue;
    bushPositions.push({ x, y: getTerrainHeight(x, z), z, s: 0.55 + rand() * 1.05 });
  }
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushPositions.length);
  bushPositions.forEach((b, i) => {
    dummy.position.set(b.x, b.y + b.s * 0.34, b.z);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(b.s * 1.25, b.s * 0.62, b.s * 1.15);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
  });
  bushInst.instanceMatrix.needsUpdate = true;
  group.add(bushInst);

  // Curved alpha-tested fern frond geometry
  const fernGeo = new THREE.PlaneGeometry(0.68, 1.55, 1, 5);
  fernGeo.translate(0, 0.775, 0);
  const fPos = fernGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = fPos.getY(i);
    const t = Math.max(0, fy / 1.55);
    // Natural graceful arch bending outward
    fPos.setZ(i, Math.pow(t, 1.8) * 0.58);
    fPos.setY(i, fy - Math.pow(t, 2.3) * 0.25);
  }
  fernGeo.computeVertexNormals();

  const fernMat = new THREE.MeshStandardMaterial({
    map: pbr.fernFrond,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.78,
    color: 0x5c8056,
  });

  const fernClumps = [];
  // Heavy foreground vignette ferns framing left & right of iron gate exactly like hero image!
  for (let i = 0; i < 36; i++) {
    fernClumps.push({ x: -1.8 - rand() * 7.8, z: 9.0 + rand() * 7.2, sc: 0.95 + rand() * 0.95 });
    fernClumps.push({ x: 4.8 + rand() * 7.8, z: 9.0 + rand() * 7.2, sc: 0.95 + rand() * 0.95 });
  }
  // Base of boundary wall & cottage forest surround
  for (let i = 0; i < 160; i++) {
    const x = (rand() - 0.5) * 62;
    const z = (rand() - 0.5) * 62;
    if (x > -8.6 && x < 8.6 && z > -6.6 && z < 8.6) continue;
    if (x > -0.8 && x < 4.5 && z > 8.2 && z < 18.5) continue;
    fernClumps.push({ x, z, sc: 0.75 + rand() * 1.1 });
  }

  const frondsPerClump = 6;
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernClumps.length * frondsPerClump);
  let fi = 0;
  fernClumps.forEach((cl) => {
    const baseY = getTerrainHeight(cl.x, cl.z);
    for (let f = 0; f < frondsPerClump; f++) {
      dummy.position.set(cl.x, baseY - 0.04, cl.z);
      dummy.rotation.set(0.18 + rand() * 0.32, (f / frondsPerClump) * Math.PI * 2 + rand() * 0.4, (rand() - 0.5) * 0.16);
      const s = cl.sc * (0.85 + rand() * 0.35);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      fernInst.setMatrixAt(fi++, dummy.matrix);
    }
  });
  fernInst.instanceMatrix.needsUpdate = true;
  group.add(fernInst);

  // Subtle nocturnal forest fireflies drifting among the ferns
  const ffCount = 90;
  const ffPos = new Float32Array(ffCount * 3);
  const ffBase = new Float32Array(ffCount * 3);
  for (let i = 0; i < ffCount; i++) {
    const x = (rand() - 0.5) * 44;
    const z = (rand() - 0.5) * 44;
    const y = getTerrainHeight(x, z) + 0.8 + rand() * 4.5;
    ffPos[i * 3] = ffBase[i * 3] = x;
    ffPos[i * 3 + 1] = ffBase[i * 3 + 1] = y;
    ffPos[i * 3 + 2] = ffBase[i * 3 + 2] = z;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({
    map: pbr.softGlow,
    color: 0xd9f28a,
    size: 0.24,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  group.add(fireflies);

  // -------------------------------------------------------------------------
  // 5. Concrete Boundary Wall (0.45m thick) & Interactive Double Wrought-Iron Gate
  // -------------------------------------------------------------------------
  const wallBundle = pbr.cloneTiled(pbr.weatheredConcrete, 3.2, 1.1);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallBundle.map,
    normalMap: wallBundle.normalMap,
    roughnessMap: wallBundle.roughnessMap,
    roughness: 0.92,
    metalness: 0.04,
    color: 0x9aa09a,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    map: pbr.weatheredConcrete.map,
    normalMap: pbr.weatheredConcrete.normalMap,
    roughness: 0.88,
    color: 0x7a8078,
  });

  const addWallSegment = (x, z, w, d, h = 2.65) => {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    seg.position.set(x, h / 2, z);
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);

    // Beveled mossy coping stone cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.16, d + 0.16), copingMat);
    cap.position.set(x, h + 0.08, z);
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
  };

  // Front perimeter wall split around gate opening (X: 0.0 .. 3.4 at Z = 8.5)
  addWallSegment(-4.25, 8.5, 8.5, 0.48, 2.55);
  addWallSegment(5.95, 8.5, 5.1, 0.48, 2.55);
  // Side & rear walls
  addWallSegment(-8.5, 1.0, 0.48, 15.0, 2.65);
  addWallSegment(8.5, 1.0, 0.48, 15.0, 2.65);
  addWallSegment(0, -6.5, 17.48, 0.48, 2.65);

  // Heavy square gate piers flanking the iron gate
  const addPier = (px, pz, h = 3.05) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.76, h, 0.76), copingMat);
    p.position.set(px, h / 2, pz);
    p.castShadow = true;
    p.receiveShadow = true;
    group.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.92), copingMat);
    cap.position.set(px, h + 0.09, pz);
    group.add(cap);
  };
  addPier(-0.18, 8.5, 2.85);
  addPier(3.58, 8.5, 2.85);
  addPier(-8.5, 8.5, 2.95);
  addPier(8.5, 8.5, 2.95);
  addPier(-8.5, -6.5, 2.95);
  addPier(8.5, -6.5, 2.95);

  // Fine alpha-tested creeping moss/fern clusters draping delicately along wall coping
  const ivyCardMat = new THREE.MeshStandardMaterial({
    map: pbr.pineBough,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.94,
    color: 0x3b593c,
  });
  for (let i = 0; i < 36; i++) {
    const ix = -8.2 + rand() * 16.4;
    if (ix > -0.3 && ix < 3.7) continue;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.85 + rand() * 0.5, 0.75 + rand() * 0.45), ivyCardMat);
    card.position.set(ix, 2.48 - rand() * 0.25, 8.78);
    card.rotation.z = Math.PI + (rand() - 0.5) * 0.35;
    group.add(card);
  }

  // Interactive Double Wrought-Iron Gate (clean z-offset prevents bar flicker)
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x181c20,
    roughness: 0.46,
    metalness: 0.80,
  });

  const buildGateLeaf = (width, hingeDir) => {
    const pivot = new THREE.Group();
    const bars = 11;
    // Top, middle, and bottom horizontal rails
    [0.25, 1.35, 2.38].forEach((ry) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.06), ironMat);
      rail.position.set(hingeDir * width * 0.5, ry, 0.02);
      pivot.add(rail);
    });
    // Vertical pickets with pointed finials
    for (let i = 0; i < bars; i++) {
      const bx = hingeDir * (0.06 + (i / (bars - 1)) * (width - 0.12));
      const archLift = Math.sin((i / (bars - 1)) * Math.PI * 0.5 * (hingeDir === 1 ? 1 : -1) + (hingeDir === 1 ? 0 : Math.PI * 0.5)) * 0.22;
      const barH = 2.45 + archLift;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.036, barH, 0.036), ironMat);
      bar.position.set(bx, barH * 0.5 + 0.06, 0.025);
      bar.castShadow = true;
      pivot.add(bar);

      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 4), ironMat);
      spear.position.set(bx, barH + 0.12, 0.025);
      pivot.add(spear);
    }
    // Lower privacy steel plate set cleanly behind pickets (zero z-fighting)
    const plate = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 1.85, 0.025), ironMat);
    plate.position.set(hingeDir * width * 0.5, 1.02, -0.025);
    pivot.add(plate);
    return pivot;
  };

  const gateLeft = buildGateLeaf(1.62, 1);
  gateLeft.position.set(0.18, 0, 8.5);
  const gateRight = buildGateLeaf(1.62, -1);
  gateRight.position.set(3.22, 0, 8.5);
  group.add(gateLeft, gateRight);

  const gateState = { open: false, angle: 0 };
  const toggleGate = () => {
    gateState.open = !gateState.open;
    return gateState.open ? 'Iron Gate Opened' : 'Iron Gate Closed';
  };
  [gateLeft, gateRight].forEach((leaf) => {
    leaf.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.interact = { id: 'gate', label: 'Iron Boundary Gate', action: toggleGate };
        interactables.push(obj);
      }
    });
  });

  // Forest-floor mossy rocks strictly outside ALL hero/energy camera sightlines
  const rockMat = new THREE.MeshStandardMaterial({
    map: pbr.weatheredConcrete.map,
    normalMap: pbr.weatheredConcrete.normalMap,
    roughness: 0.9,
    color: 0x4b554e,
  });
  for (let i = 0; i < 34; i++) {
    const rx = (rand() - 0.5) * 60;
    const rz = (rand() - 0.5) * 60;
    if (rx > -9.2 && rx < 9.2 && rz > -7.2 && rz < 9.2) continue;
    if (rx > -6.5 && rx < 7.5 && rz > 8.0 && rz < 21.0) continue; // Hero sightline clear
    if (rx > -27.5 && rx < -16.5 && rz > -6.0 && rz < 9.0) continue; // Dam sightline clear
    if (rx > 12.0 && rx < 22.0 && rz > -17.0 && rz < -5.0) continue; // Solar sightline clear
    if (rx > 8.0 && rx < 19.0 && rz > 0.0 && rz < 13.0) continue; // Biogas sightline clear
    const rs = 0.4 + rand() * 0.9;
    const rMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), rockMat);
    rMesh.position.set(rx, getTerrainHeight(rx, rz) + rs * 0.25, rz);
    rMesh.scale.set(1.2, 0.6 + rand() * 0.3, 1.0);
    rMesh.rotation.set(rand(), rand(), rand());
    rMesh.receiveShadow = true;
    group.add(rMesh);
  }

  scene.add(group);

  const update = (dt, elapsed, weather) => {
    // Animate gate swing
    const target = gateState.open ? 1.25 : 0;
    gateState.angle += (target - gateState.angle) * Math.min(1, dt * 4.5);
    gateLeft.rotation.y = gateState.angle;
    gateRight.rotation.y = -gateState.angle;

    // Gentle firefly drift
    const arr = ffGeo.attributes.position.array;
    for (let i = 0; i < ffCount; i++) {
      arr[i * 3] = ffBase[i * 3] + Math.sin(elapsed * 0.65 + i * 1.7) * 0.85;
      arr[i * 3 + 1] = ffBase[i * 3 + 1] + Math.cos(elapsed * 0.9 + i * 2.1) * 0.42;
      arr[i * 3 + 2] = ffBase[i * 3 + 2] + Math.cos(elapsed * 0.55 + i * 1.3) * 0.85;
    }
    ffGeo.attributes.position.needsUpdate = true;
    ffMat.opacity = weather === 'noon' ? 0.0 : weather === 'rain' ? 0.25 : 0.78;

    // Canopy light shafts visible only during Noon Canopy Test
    godRayMat.uniforms.uOpacity.value = weather === 'noon' ? 0.14 : 0.0;
    // Slight subtle breeze sway on upper alpha bough cards
    boughCards.rotation.z = Math.sin(elapsed * (weather === 'rain' ? 1.8 : 0.65)) * (weather === 'rain' ? 0.012 : 0.004);
  };

  return { group, interactables, toggleGate, update, getTerrainHeight };
}
