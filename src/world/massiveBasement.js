import * as THREE from 'three';
import { createXRayMaterial } from '../shaders/customShaders.js';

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

export function buildMassiveBasement(scene, pbr) {
  const group = new THREE.Group();
  group.name = 'MassiveBasement';
  const xrayGroup = new THREE.Group();
  xrayGroup.name = 'EngineeringXRayNetwork';
  xrayGroup.visible = false;
  const rand = mulberry32(1984);

  // Materials for monolithic 32m x 26m bunker (Y: -6.0 .. -2.2)
  const wallConcBundle = pbr.cloneTiled(pbr.bunkerConcrete, 4, 1.2);
  const bunkerWallMat = new THREE.MeshStandardMaterial({
    map: wallConcBundle.map,
    normalMap: wallConcBundle.normalMap,
    roughnessMap: wallConcBundle.roughnessMap,
    roughness: 0.84,
    metalness: 0.05,
    color: 0xa29c94,
  });

  const ribBundle = pbr.cloneTiled(pbr.bunkerConcrete, 2, 0.5);
  const ribMat = new THREE.MeshStandardMaterial({
    map: ribBundle.map,
    normalMap: ribBundle.normalMap,
    roughness: 0.86,
    color: 0x807a72,
  });

  // Dramatic sealed satin epoxy-concrete floor reflecting warm amber pools smoothly
  const floorBundle = pbr.cloneTiled(pbr.sealedConcreteFloor, 7, 6);
  const sealedFloorMat = new THREE.MeshStandardMaterial({
    map: floorBundle.map,
    normalMap: floorBundle.normalMap,
    roughnessMap: floorBundle.roughnessMap,
    roughness: 0.54,
    metalness: 0.06,
    color: 0x9b8e7c,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.58,
    color: 0x7c5434,
  });

  const rugMat = new THREE.MeshStandardMaterial({
    map: pbr.persianRug.map,
    normalMap: pbr.persianRug.normalMap,
    roughness: 0.92,
    color: 0xb08a74,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    map: pbr.cognacLeather.map,
    normalMap: pbr.cognacLeather.normalMap,
    roughness: 0.5,
    color: 0xa06b44,
  });

  const taupeMat = new THREE.MeshStandardMaterial({
    map: pbr.linenTaupe.map,
    normalMap: pbr.linenTaupe.normalMap,
    roughness: 0.9,
    color: 0x9b8e7b,
  });

  const creamMat = new THREE.MeshStandardMaterial({
    map: pbr.linenCream.map,
    normalMap: pbr.linenCream.normalMap,
    roughness: 0.9,
    color: 0xdccbb4,
  });

  const lampEmitMat = new THREE.MeshStandardMaterial({
    color: 0xffe0b0,
    emissive: 0xffa642,
    emissiveIntensity: 2.1,
    roughness: 0.3,
  });

  const box = (w, h, d, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    m.castShadow = false;
    group.add(m);
    return m;
  };

  const addPendantLight = (x, y, z, intensity = 16, distance = 13) => {
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, -2.25 - y, 6),
      new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.7 })
    );
    rod.position.set(x, (y - 2.25) * 0.5, z);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.24, 0.14, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x262422, metalness: 0.65, side: THREE.DoubleSide })
    );
    shade.position.set(x, y + 0.05, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), lampEmitMat);
    bulb.position.set(x, y - 0.02, z);
    group.add(rod, shade, bulb);
    if (intensity > 0) {
      const pt = new THREE.PointLight(0xffa94d, intensity, distance, 1.55);
      pt.position.set(x, y - 0.22, z);
      group.add(pt);
    }
  };

  const addFramedArt = (x, y, z, w, h, rotY, col, row) => {
    const tex = pbr.getArtQuadrantTexture(pbr.framedArtMap, col, row);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    canvas.position.set(0, 0, 0.035);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.06), woodMat), canvas);
    group.add(g);
  };

  const addPottedPlant = (x, y, z, sc = 1) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    p.scale.setScalar(sc);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.44, 12), new THREE.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.9 }));
    pot.position.y = 0.22;
    p.add(pot);
    const fMat = new THREE.MeshStandardMaterial({
      map: pbr.fernFrond,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.72,
      color: 0x45703e,
    });
    for (let i = 0; i < 8; i++) {
      const g = new THREE.PlaneGeometry(0.36, 1.05, 1, 3);
      g.translate(0, 0.52, 0);
      const m = new THREE.Mesh(g, fMat);
      m.position.y = 0.38;
      m.rotation.set(0.45 + rand() * 0.4, (i / 8) * Math.PI * 2, 0);
      p.add(m);
    }
    group.add(p);
  };

  // -------------------------------------------------------------------------
  // 1. Monolithic Reinforced Concrete Envelope (X: -16..16, Y: -6.0..-2.2, Z: -8.5..12.5)
  // -------------------------------------------------------------------------
  const floorY = -6.0;
  const ceilY = -2.2;
  const midY = (floorY + ceilY) * 0.5;
  const roomH = ceilY - floorY;

  const ceilBundle = pbr.cloneTiled(pbr.bunkerConcrete, 6, 4);
  const ceilConcMat = new THREE.MeshStandardMaterial({
    map: ceilBundle.map,
    normalMap: ceilBundle.normalMap,
    roughness: 0.88,
    color: 0x8a847c,
  });

  box(32.4, 0.3, 21.4, sealedFloorMat, 0, floorY - 0.15, 2.0); // Massive sealed concrete floor
  box(32.4, 0.4, 21.4, ceilConcMat, 0, ceilY + 0.2, 2.0);      // Properly tiled ceiling slab

  // Outer perimeter walls
  box(32.4, roomH, 0.5, bunkerWallMat, 0, midY, -8.5);
  box(32.4, roomH, 0.5, bunkerWallMat, 0, midY, 12.5);
  box(0.5, roomH, 21.4, bunkerWallMat, -16.0, midY, 2.0);
  box(0.5, roomH, 21.4, bunkerWallMat, 16.0, midY, 2.0);

  // Heavy Overhead Ribbed Concrete Ceiling Girders (signature bunker look!)
  for (let gz = -7.0; gz <= 11.5; gz += 3.7) {
    box(31.8, 0.42, 0.45, ribMat, 0, ceilY - 0.21, gz);
  }
  for (let gx = -12.0; gx <= 12.0; gx += 4.8) {
    box(0.36, 0.28, 20.8, ribMat, gx, ceilY - 0.14, 2.0);
  }

  // Heavy Square Structural Support Columns inside Great Hall
  const columnCoords = [
    [-7.2, -3.3], [-2.4, -3.3], [2.4, -3.3], [6.8, -3.3],
    [-7.2, 2.8], [-2.4, 2.8], [2.4, 2.8], [6.8, 2.8],
  ];
  columnCoords.forEach(([cx, cz]) => {
    box(0.72, roomH, 0.72, bunkerWallMat, cx, midY, cz);
    // Column plinth & capital
    box(0.86, 0.22, 0.86, ribMat, cx, floorY + 0.11, cz);
    box(0.92, 0.24, 0.92, ribMat, cx, ceilY - 0.12, cz);
  });

  // -------------------------------------------------------------------------
  // 2. ZONE 4: MASSIVE GREAT HALL (X: -11..8, Z: -7.5..7.5)
  // -------------------------------------------------------------------------
  // Left foreground warm lounge group matching Great Hall reference panel
  const rug1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.03, 3.0), rugMat);
  rug1.position.set(-5.8, floorY + 0.015, 0.8);
  rug1.receiveShadow = true;
  group.add(rug1);

  // Plush lounge sofa facing right
  box(0.95, 0.42, 2.6, taupeMat, -7.8, floorY + 0.28, 0.8);
  box(0.24, 0.65, 2.6, taupeMat, -8.18, floorY + 0.65, 0.8);
  // Second sofa angled on left-rear
  box(2.4, 0.42, 0.95, taupeMat, -5.8, floorY + 0.28, -0.8);
  box(2.4, 0.65, 0.24, taupeMat, -5.8, floorY + 0.65, -1.18);
  // Lounge coffee table
  box(1.55, 0.08, 0.95, woodMat, -5.8, floorY + 0.48, 0.8);
  [[-0.65, -0.38], [0.65, -0.38], [-0.65, 0.38], [0.65, 0.38]].forEach(([dx, dz]) => {
    box(0.08, 0.46, 0.08, woodMat, -5.8 + dx, floorY + 0.23, 0.8 + dz);
  });
  // Side table & glowing warm floor lamp
  box(0.55, 0.58, 0.55, woodMat, -8.0, floorY + 0.29, 2.45);
  lampEmitMat.emissiveIntensity = 1.05;
  const flBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.28, 14), lampEmitMat);
  flBulb.position.set(-8.0, floorY + 0.92, 2.45);
  group.add(flBulb);
  const loungeLampLight = new THREE.PointLight(0xffa447, 7.5, 11, 1.6);
  loungeLampLight.position.set(-8.0, floorY + 1.15, 2.45);
  group.add(loungeLampLight);

  // Central Walnut Dining Table & 6 Wooden Chairs
  box(2.6, 0.08, 1.32, woodMat, -0.8, floorY + 0.78, 0.2);
  [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]].forEach(([dx, dz]) => {
    box(0.1, 0.76, 0.1, woodMat, -0.8 + dx, floorY + 0.38, 0.2 + dz);
  });
  for (let i = -1; i <= 1; i++) {
    [-0.95, 0.95].forEach((cz) => {
      const cx = -0.8 + i * 0.82;
      const pz = 0.2 + cz;
      box(0.46, 0.06, 0.46, woodMat, cx, floorY + 0.46, pz);
      box(0.46, 0.52, 0.06, woodMat, cx, floorY + 0.72, pz + (cz > 0 ? 0.2 : -0.2));
      [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].forEach(([lx, lz]) => {
        box(0.05, 0.44, 0.05, woodMat, cx + lx, floorY + 0.22, pz + lz);
      });
    });
  }

  // Rear 10m Study Wall (built-in bookshelves packed with 400+ instanced books)
  box(11.2, 2.65, 0.42, woodMat, -1.2, floorY + 1.325, -8.0);
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const bMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  const bCount = 420;
  const bInst = new THREE.InstancedMesh(bGeo, bMat, bCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const bookPalette = [0x5e211b, 0x223828, 0x1e2c44, 0x6e5128, 0x452b20, 0x7d3a24, 0x876a3c];
  for (let i = 0; i < bCount; i++) {
    const row = i % 5;
    const col = Math.floor(i / 5);
    const bx = -6.5 + col * 0.125 + (rand() - 0.5) * 0.02;
    const by = floorY + 0.38 + row * 0.48;
    const bh = 0.24 + rand() * 0.12;
    dummy.position.set(bx, by + bh * 0.5, -7.76);
    dummy.rotation.set(0, 0, rand() < 0.1 ? (rand() - 0.5) * 0.2 : 0);
    dummy.scale.set(0.05 + rand() * 0.03, bh, 0.22);
    dummy.updateMatrix();
    bInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(bookPalette[Math.floor(rand() * bookPalette.length)]);
    bInst.setColorAt(i, cTmp);
  }
  bInst.instanceMatrix.needsUpdate = true;
  if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
  group.add(bInst);

  // Great Hall warm industrial pendant fixtures
  addPendantLight(-5.8, -2.95, 0.6, 13, 14);
  addPendantLight(-0.8, -2.95, 0.2, 16, 16);
  addPendantLight(4.2, -2.95, -1.8, 13, 14);
  addPendantLight(4.0, -2.95, 3.6, 11, 13);
  addPendantLight(-3.8, -2.95, -5.8, 12, 12);

  // Arrival concrete stairwell from Library secret hatch (solid grounded steps — never floating!)
  for (let s = 0; s < 10; s++) {
    const sh = 0.24 + s * 0.34;
    box(1.25, sh, 0.34, ribMat, -4.2, floorY + sh * 0.5, 4.4 + s * 0.28);
  }
  // Steel blast door framing stairwell base
  box(1.4, 2.25, 0.16, new THREE.MeshStandardMaterial({ color: 0x353b40, metalness: 0.78, roughness: 0.36 }), -4.2, floorY + 1.12, 7.15);

  // Decorative plants & framed paintings
  addPottedPlant(-8.8, floorY, -1.4, 1.25);
  addPottedPlant(5.6, floorY, -5.8, 1.1);
  addFramedArt(-10.72, floorY + 1.85, 0.8, 1.5, 1.05, Math.PI / 2, 0, 1);
  addFramedArt(-0.8, floorY + 1.9, -8.22, 1.4, 0.95, 0, 1, 0);

  // Partition walls dividing Basement wings
  // West Cold Room divider (X = -11.0) with doorway at Z = 1.6
  box(0.35, roomH, 9.0, bunkerWallMat, -11.0, midY, -4.0);
  box(0.35, roomH, 6.2, bunkerWallMat, -11.0, midY, 5.2);
  // South divider for Battery Vault & Satellite WiFi (Z = 7.4) with wide arch openings
  box(4.8, roomH, 0.35, bunkerWallMat, -8.6, midY, 7.4);
  box(4.0, roomH, 0.35, bunkerWallMat, -2.0, midY, 7.4);
  box(3.0, roomH, 0.35, bunkerWallMat, 6.2, midY, 7.4);
  // Divider between Battery Vault (-11..-0.5) and Satellite WiFi (-0.5..7.5)
  box(0.35, roomH, 5.0, bunkerWallMat, -0.5, midY, 10.0);

  // -------------------------------------------------------------------------
  // 3. ZONE 5: PRIVATE BEDROOMS & HIDDEN COMFORT SUITE (X: 8.0..15.6, Z: -8.2..7.2)
  // -------------------------------------------------------------------------
  // East divider wall with cozy doorway openings
  box(0.32, roomH, 4.2, bunkerWallMat, 8.0, midY, -6.2);
  box(0.32, roomH, 4.8, bunkerWallMat, 8.0, midY, -0.1);
  box(0.32, roomH, 3.8, bunkerWallMat, 8.0, midY, 5.4);
  // Internal wall separating Master Bedroom (-8.2..-1.2) and Hidden Comfort Lounge (-1.2..7.2)
  box(7.6, roomH, 0.28, bunkerWallMat, 11.8, midY, -1.2);

  // Master Bedroom (Z: -8.2..-1.2)
  const bedRug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 2.6), rugMat);
  bedRug.position.set(12.2, floorY + 0.015, -4.8);
  group.add(bedRug);
  box(2.1, 0.38, 2.25, woodMat, 13.6, floorY + 0.22, -4.8); // Bed frame
  box(1.98, 0.24, 2.1, creamMat, 13.6, floorY + 0.5, -4.8); // Mattress
  box(2.02, 0.16, 1.35, new THREE.MeshStandardMaterial({ color: 0x8b6745, roughness: 0.92 }), 13.6, floorY + 0.62, -4.8);
  box(0.14, 1.1, 2.15, woodMat, 14.68, floorY + 0.72, -4.8); // Headboard
  box(0.42, 0.18, 0.66, creamMat, 14.32, floorY + 0.7, -5.25);
  box(0.42, 0.18, 0.66, creamMat, 14.32, floorY + 0.7, -4.35);
  // Bedroom nightstands, lamps & dresser
  box(0.55, 0.62, 0.55, woodMat, 14.2, floorY + 0.31, -6.25);
  box(0.55, 0.62, 0.55, woodMat, 14.2, floorY + 0.31, -3.35);
  const bedLamp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 0.22, 12), lampEmitMat);
  bedLamp1.position.set(14.2, floorY + 0.85, -6.25);
  const bedLamp2 = bedLamp1.clone();
  bedLamp2.position.set(14.2, floorY + 0.85, -3.35);
  group.add(bedLamp1, bedLamp2);
  addPendantLight(12.2, -3.0, -4.8, 11, 12);
  addFramedArt(15.7, floorY + 1.9, -4.8, 1.3, 0.92, -Math.PI / 2, 1, 1);

  // Hidden Comfort Lounge (Z: -1.2..7.2) with faux-daylight frosted window panel!
  const comfortRug = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.03, 2.5), rugMat);
  comfortRug.position.set(12.1, floorY + 0.015, 2.8);
  group.add(comfortRug);
  box(2.5, 0.42, 0.95, taupeMat, 12.1, floorY + 0.26, 4.35);
  box(2.5, 0.65, 0.24, taupeMat, 12.1, floorY + 0.62, 4.72);
  box(0.92, 0.42, 0.92, leatherMat, 10.2, floorY + 0.26, 2.8);
  box(1.4, 0.08, 0.82, woodMat, 12.1, floorY + 0.48, 2.8);
  // Subtle backlit circadian frosted skylight-style wall window simulating quiet outdoor twilight
  const circadianWin = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.35),
    new THREE.MeshStandardMaterial({
      color: 0xd9e8f5,
      emissive: 0x9fc2de,
      emissiveIntensity: 0.95,
      roughness: 0.4,
    })
  );
  circadianWin.position.set(15.7, floorY + 1.85, 2.8);
  circadianWin.rotation.y = -Math.PI / 2;
  group.add(circadianWin);
  // Flush concealed ceiling acoustic air-return diffusers (nearly invisible!)
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, metalness: 0.4, roughness: 0.7 });
  box(1.2, 0.04, 0.16, ventMat, 12.2, ceilY - 0.02, -6.5);
  box(1.2, 0.04, 0.16, ventMat, 12.2, ceilY - 0.02, 5.2);
  addPendantLight(12.1, -3.0, 2.8, 19, 12);
  addPottedPlant(14.5, floorY, 0.8, 1.0);
  addPottedPlant(14.5, floorY, 5.2, 0.9);

  // -------------------------------------------------------------------------
  // 4. Concealed Ventilation & Underground Utility X-Ray Network
  // -------------------------------------------------------------------------
  const xCyan = createXRayMaterial(0x38d9ff, 0.78);
  const xAmber = createXRayMaterial(0xff9f38, 0.82);
  const xGreen = createXRayMaterial(0x45f59c, 0.75);
  const xShell = createXRayMaterial(0x64b5f6, 0.18);

  const addTube = (pts, radius, mat) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, radius, 10, false), mat);
    xrayGroup.add(mesh);
  };

  // Translucent bunker structural envelope outline
  const shellMesh = new THREE.Mesh(new THREE.BoxGeometry(32.2, roomH, 21.2), xShell);
  shellMesh.position.set(0, midY, 2.0);
  xrayGroup.add(shellMesh);

  // Hidden HEPA H14 air handling unit + ducts reaching disguised forest vents
  const hepaBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.8), xCyan);
  hepaBox.position.set(16.8, floorY + 1.8, -1.2);
  xrayGroup.add(hepaBox);
  addTube([[16.8, -3.4, -1.2], [12.2, -2.5, -1.2], [12.2, -2.5, -6.5]], 0.22, xCyan);
  addTube([[12.2, -2.5, -1.2], [12.2, -2.5, 5.2], [0, -2.5, 5.2], [-8.0, -2.5, 0.5]], 0.22, xCyan);
  // Hidden underground intake snorkel out to mossy boulder vent in forest!
  addTube([[17.8, -4.2, -1.2], [23.5, -3.8, -5.5], [24.2, 0.2, -5.5]], 0.26, xCyan);
  addTube([[16.8, -4.2, 1.2], [22.0, -3.6, 12.0], [22.0, 0.4, 12.0]], 0.24, xCyan);

  // Camouflaged mossy-stump forest vents on surface (visible even normally as discreet stumps)
  const stumpMat = new THREE.MeshStandardMaterial({ map: pbr.forestBark.map, roughness: 0.95, color: 0x3a3228 });
  [[24.2, -5.5], [22.0, 12.0]].forEach(([vx, vz]) => {
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.72, 9), stumpMat);
    stump.position.set(vx, 0.25, vz);
    group.add(stump);
  });

  // Underground HV Power Conduits from all 4 Generators -> Battery Vault (-5.8, -4.8, 10.0)
  addTube([[-22.0, -1.6, -3.5], [-16.0, -3.8, 1.0], [-10.0, -4.8, 9.6]], 0.16, xAmber); // Dam Hydro
  addTube([[23.0, 3.0, -20.0], [18.0, -3.5, -6.0], [-5.2, -4.8, 10.0]], 0.16, xAmber);  // Windmill
  addTube([[17.0, 2.2, -13.0], [12.0, -3.8, -2.0], [-5.8, -4.8, 10.0]], 0.14, xAmber);  // Solar Array
  addTube([[14.5, 0.0, 4.5], [10.0, -4.2, 8.8], [-4.8, -4.8, 10.0]], 0.14, xAmber);     // Biogas Dome

  // Rainwater filtration supply pipe from Cisterns (-12.5, 0, 3.5) -> Basement
  addTube([[-12.5, 0.0, 3.5], [-12.5, -4.5, 3.5], [-9.2, -4.5, 3.5]], 0.14, xGreen);

  scene.add(group);
  scene.add(xrayGroup);

  const setXRay = (visible) => {
    xrayGroup.visible = visible;
  };

  const update = (dt, elapsed) => {
    if (xrayGroup.visible) {
      xCyan.uniforms.uTime.value = elapsed;
      xAmber.uniforms.uTime.value = elapsed;
      xGreen.uniforms.uTime.value = elapsed;
      xShell.uniforms.uTime.value = elapsed;
    }
  };

  return { group, xrayGroup, setXRay, update };
}
