import * as THREE from 'three';
import { createXRayMaterial } from '../shaders/customShaders.js';
import { COTTAGE } from './cottageSpec.js';
import { mulberry32 } from '../utils/random.js';
import { addBox, makeMesh, RADIUS_WALL, RADIUS_FURNITURE, RADIUS_CUSHION, RADIUS_CRATE } from '../utils/geometry.js';

export function buildMassiveBasement(scene, pbr, getTerrainHeight, registry, actions = {}) {
  const group = new THREE.Group();
  group.name = 'MassiveBasement';
  const xrayGroup = new THREE.Group();
  xrayGroup.name = 'EngineeringXRayNetwork';
  xrayGroup.visible = false;
  const rand = mulberry32(1984);

  const wallConcBundle = pbr.cloneTiled(pbr.bunkerConcrete, 4, 1.2);
  const bunkerWallMat = new THREE.MeshStandardMaterial({
    map: wallConcBundle.map,
    normalMap: wallConcBundle.normalMap,
    roughnessMap: wallConcBundle.roughnessMap,
    roughness: 0.84,
    metalness: 0.05,
    color: 0xa29c94,
  });
  bunkerWallMat.userData.noise = 'concrete';

  const ribBundle = pbr.cloneTiled(pbr.bunkerConcrete, 2, 0.5);
  const ribMat = new THREE.MeshStandardMaterial({
    map: ribBundle.map,
    normalMap: ribBundle.normalMap,
    roughness: 0.86,
    color: 0x807a72,
  });
  ribMat.userData.noise = 'concrete';

  const floorBundle = pbr.cloneTiled(pbr.sealedConcreteFloor, 7, 6);
  const sealedFloorMat = new THREE.MeshStandardMaterial({
    map: floorBundle.map,
    normalMap: floorBundle.normalMap,
    roughnessMap: floorBundle.roughnessMap,
    roughness: 0.54,
    metalness: 0.06,
    color: 0x9b8e7c,
  });
  sealedFloorMat.userData.noise = 'concrete';

  const woodMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.58,
    color: 0x7c5434,
  });
  woodMat.userData.noise = 'wood';

  const rugMat = new THREE.MeshStandardMaterial({
    map: pbr.persianRug.map,
    normalMap: pbr.persianRug.normalMap,
    roughness: 0.92,
    color: 0xb08a74,
  });
  rugMat.userData.noise = 'fabric';

  const leatherMat = new THREE.MeshStandardMaterial({
    map: pbr.cognacLeather.map,
    normalMap: pbr.cognacLeather.normalMap,
    roughness: 0.5,
    color: 0xa06b44,
  });
  leatherMat.userData.noise = 'fabric';

  const taupeMat = new THREE.MeshStandardMaterial({
    map: pbr.linenTaupe.map,
    normalMap: pbr.linenTaupe.normalMap,
    roughness: 0.9,
    color: 0xa29582,
  });
  taupeMat.userData.noise = 'fabric';

  const creamMat = new THREE.MeshStandardMaterial({
    map: pbr.linenCream.map,
    normalMap: pbr.linenCream.normalMap,
    roughness: 0.9,
    color: 0xe0cfb8,
  });
  creamMat.userData.noise = 'fabric';

  const lampEmitMat = new THREE.MeshStandardMaterial({
    color: 0xffe0b0,
    emissive: 0xffa642,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  lampEmitMat.userData.noise = 'none';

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
  ceilConcMat.userData.noise = 'concrete';

  const addPendantLight = (x, y, z, intensity = 0, distance = 15) => {
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, Math.max(0.1, -2.25 - y), 6),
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
      const pt = new THREE.PointLight(0xffa94d, intensity, distance, 1.48);
      pt.position.set(x, y - 0.22, z);
      group.add(pt);
      if (registry) registry.registerLight('basement', pt);
    }
  };

  const addFramedArt = (x, y, z, w, h, rotY, col, row) => {
    const tex = pbr.getArtQuadrantTexture(pbr.framedArtMap, col, row);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    canvas.position.set(0, 0, 0.035);
    addBox(g, w + 0.12, h + 0.12, 0.06, woodMat, 0, 0, 0, { radius: 0.01, collide: false });
    g.add(canvas);
    group.add(g);
  };

  const addPottedPlant = (x, y, z, sc = 1) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    p.scale.setScalar(sc);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.44, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b3026, roughness: 0.9 })
    );
    pot.position.y = 0.22;
    p.add(pot);
    const fMat = new THREE.MeshStandardMaterial({
      map: pbr.fernFrond,
      alphaTest: 0.45,
      alphaToCoverage: false,
      side: THREE.DoubleSide,
      roughness: 0.92,
      color: 0x3b6335,
    });
    fMat.userData.noise = 'none';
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

  // Helper: register a seat with its interactable
  const registerSeat = (id, label, seatPos, facingYaw, exitPos, proxy) => {
    if (!registry) return;
    const seat = registry.addSeat({ id, label, seatPos, facingYaw, exitPos, proxy });
    registry.addInteractable({
      id,
      kind: 'seat',
      label,
      proxy,
      getPrompt: () => `[E] Sit on ${label}`,
      action: () => (actions.sitOn ? actions.sitOn(seat) : 'Seated'),
    });
  };

  // -------------------------------------------------------------------------
  // 1. Monolithic Reinforced Concrete Envelope (X: -16..16, Y: -6.0..-2.2, Z: -8.5..12.5)
  // -------------------------------------------------------------------------
  addBox(group, 32.4, 0.3, 21.4, sealedFloorMat, 0, floorY - 0.15, 2.0, {
    radius: 0.01,
    cast: false,
    receive: true,
    surface: 'concrete',
    registry,
    segments: 1,
  });

  // Split ceiling slab around spiral stair shaft cutout (fixes M3 & R3!)
  const { hatch } = COTTAGE;
  const cx0 = hatch.cx - hatch.outerR; // -4.96
  const cx1 = hatch.cx + hatch.outerR; // -2.88
  const cz0 = hatch.cz - hatch.outerR; // +1.41
  const cz1 = hatch.cz + hatch.outerR; // +3.49
  const addCeilSlab = (x0, x1, z0, z1) => {
    const w = x1 - x0;
    const d = z1 - z0;
    if (w <= 0.01 || d <= 0.01) return;
    addBox(group, w, 0.4, d, ceilConcMat, (x0 + x1) * 0.5, ceilY + 0.2, (z0 + z1) * 0.5, {
      radius: 0.01,
      cast: true, // Blocks directional sun/moonlight underground (fixes R3!)
      receive: true,
      surface: 'concrete',
      registry,
      segments: 1,
    });
  };
  addCeilSlab(-16.2, 16.2, -8.7, cz0);
  addCeilSlab(-16.2, 16.2, cz1, 12.7);
  addCeilSlab(-16.2, cx0, cz0, cz1);
  addCeilSlab(cx1, 16.2, cz0, cz1);

  // Circular spandrel collar closing the 4 triangular corner holes between square cutout and circular shaft (BASE-3)
  {
    const hw = hatch.outerR;
    const collarShape = new THREE.Shape();
    collarShape.moveTo(-hw, -hw);
    collarShape.lineTo(hw, -hw);
    collarShape.lineTo(hw, hw);
    collarShape.lineTo(-hw, hw);
    collarShape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, hatch.innerR, 0, Math.PI * 2, true);
    collarShape.holes.push(hole);
    const collarGeo = new THREE.ExtrudeGeometry(collarShape, { depth: 0.4, bevelEnabled: false, curveSegments: 24 });
    collarGeo.rotateX(Math.PI / 2);
    const collarMesh = makeMesh(collarGeo, ceilConcMat, {
      collide: true,
      cast: true,
      receive: true,
      surface: 'concrete',
      pos: [hatch.cx, ceilY + 0.4, hatch.cz],
    });
    group.add(collarMesh);
    if (registry) registry.addStaticCollider(collarMesh);
  }

  // Outer perimeter walls (castShadow = true blocks light leaks!)
  addBox(group, 32.4, roomH, 0.5, bunkerWallMat, 0, midY, -8.5, { cast: true, surface: 'concrete', registry });
  addBox(group, 32.4, roomH, 0.5, bunkerWallMat, 0, midY, 12.5, { cast: true, surface: 'concrete', registry });
  addBox(group, 0.5, roomH, 21.4, bunkerWallMat, -16.0, midY, 2.0, { cast: true, surface: 'concrete', registry });
  addBox(group, 0.5, roomH, 21.4, bunkerWallMat, 16.0, midY, 2.0, { cast: true, surface: 'concrete', registry });

  // Ribbed concrete ceiling girders (split around stair shaft opening!)
  for (let gz = -7.0; gz <= 11.5; gz += 3.7) {
    if (gz > cz0 - 0.3 && gz < cz1 + 0.3) {
      addBox(group, cx0 - -15.9, 0.36, 0.42, ribMat, (-15.9 + cx0) * 0.5, ceilY - 0.18, gz, { collide: false, cast: false });
      addBox(group, 15.9 - cx1, 0.36, 0.42, ribMat, (cx1 + 15.9) * 0.5, ceilY - 0.18, gz, { collide: false, cast: false });
    } else {
      addBox(group, 31.8, 0.36, 0.42, ribMat, 0, ceilY - 0.18, gz, { collide: false, cast: false });
    }
  }
  for (let gx = -12.0; gx <= 12.0; gx += 4.8) {
    if (gx > cx0 - 0.25 && gx < cx1 + 0.25) continue;
    addBox(group, 0.36, 0.26, 20.8, ribMat, gx, ceilY - 0.13, 2.0, { collide: false, cast: false });
  }

  // Structural columns ([-2.4, 2.8] shifted to [-1.7, 2.8] to clear sliding blast door cleanly!)
  const columnCoords = [
    [-7.2, -3.3], [-2.4, -3.3], [2.4, -3.3], [6.8, -3.3],
    [-7.2, 2.8], [-1.7, 2.8], [2.4, 2.8], [6.8, 2.8],
  ];
  columnCoords.forEach(([cx, cz]) => {
    addBox(group, 0.70, roomH, 0.70, bunkerWallMat, cx, midY, cz, { radius: 0.03, cast: false, surface: 'concrete', registry });
    addBox(group, 0.86, 0.20, 0.86, ribMat, cx, floorY + 0.10, cz, { radius: 0.025, collide: false, cast: false });
    addBox(group, 0.90, 0.22, 0.90, ribMat, cx, ceilY - 0.11, cz, { radius: 0.025, collide: false, cast: false });
  });

  // -------------------------------------------------------------------------
  // 2. ZONE 4: MASSIVE GREAT HALL (Lounge shifted clear of spiral stair shaft & column [-7.2,-3.3]! BASE-5)
  // -------------------------------------------------------------------------
  const lX = -7.3;
  const lZ = -0.45;
  addBox(group, 4.0, 0.03, 2.8, rugMat, lX + 0.3, floorY + 0.015, lZ, { radius: 0.008, collide: false, cast: false });

  // Plush Lounge Sofa A (facing +X toward hall)
  const sofaABase = addBox(group, 0.95, 0.42, 2.5, taupeMat, lX - 1.5, floorY + 0.28, lZ, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  addBox(group, 0.24, 0.65, 2.5, taupeMat, lX - 1.88, floorY + 0.65, lZ, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  registerSeat(
    'sofa_bunker_a',
    'Lounge Sofa',
    new THREE.Vector3(lX - 1.42, floorY + 0.44, lZ),
    -Math.PI / 2, // facing +X
    new THREE.Vector3(lX - 0.60, floorY, lZ),
    sofaABase
  );

  // Plush Lounge Sofa B (facing +Z toward table)
  const sofaBBase = addBox(group, 2.3, 0.42, 0.95, taupeMat, lX + 0.3, floorY + 0.28, lZ - 1.55, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  addBox(group, 2.3, 0.65, 0.24, taupeMat, lX + 0.3, floorY + 0.65, lZ - 1.92, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  registerSeat(
    'sofa_bunker_b',
    'Lounge Sofa',
    new THREE.Vector3(lX + 0.3, floorY + 0.44, lZ - 1.48),
    Math.PI, // facing +Z
    new THREE.Vector3(lX + 0.3, floorY, lZ - 0.72),
    sofaBBase
  );

  // Lounge coffee table (shifted +0.25m east for clean exitPos clearance, BASE-6) & side lamp
  addBox(group, 1.45, 0.08, 0.90, woodMat, lX + 0.55, floorY + 0.48, lZ + 0.15, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });
  [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]].forEach(([dx, dz]) => {
    addBox(group, 0.08, 0.46, 0.08, woodMat, lX + 0.55 + dx, floorY + 0.23, lZ + 0.15 + dz, { radius: 0.01, collide: false, cast: false });
  });
  addBox(group, 0.55, 0.58, 0.55, woodMat, lX - 1.65, floorY + 0.29, lZ + 1.65, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });
  const flBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.28, 14), lampEmitMat);
  flBulb.position.set(lX - 1.65, floorY + 0.92, lZ + 1.65);
  group.add(flBulb);

  // Central Walnut Dining Table & 6 Sittable Wooden Chairs
  addBox(group, 2.6, 0.08, 1.32, woodMat, -0.8, floorY + 0.78, 0.2, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });
  [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]].forEach(([dx, dz]) => {
    addBox(group, 0.1, 0.76, 0.1, woodMat, -0.8 + dx, floorY + 0.38, 0.2 + dz, { radius: 0.012, collide: false, cast: false });
  });
  for (let i = -1; i <= 1; i++) {
    [-0.98, 0.98].forEach((cz, sIdx) => {
      const cx = -0.8 + i * 0.82;
      const pz = 0.2 + cz;
      const seatSlab = addBox(group, 0.46, 0.06, 0.46, woodMat, cx, floorY + 0.46, pz, { radius: 0.015, cast: false, surface: 'wood', registry });
      addBox(group, 0.46, 0.52, 0.06, woodMat, cx, floorY + 0.72, pz + (cz > 0 ? 0.2 : -0.2), { radius: 0.015, collide: false, cast: false });
      [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].forEach(([lx, lz]) => {
        addBox(group, 0.05, 0.44, 0.05, woodMat, cx + lx, floorY + 0.22, pz + lz, { radius: 0.008, collide: false, cast: false });
      });
      registerSeat(
        `dining_${i + 1}_${sIdx}`,
        'Dining Chair',
        new THREE.Vector3(cx, floorY + 0.46, pz),
        cz > 0 ? 0 : Math.PI,
        new THREE.Vector3(cx, floorY, pz + (cz > 0 ? 0.65 : -0.65)),
        seatSlab
      );
    });
  }

  // Rear 10m Study Wall (books recessed cleanly inside frame! fixes M11)
  addBox(group, 11.2, 2.65, 0.40, woodMat, -1.2, floorY + 1.325, -8.04, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const bMat = new THREE.MeshStandardMaterial({ roughness: 0.72 });
  bMat.userData.noise = 'none';
  const bCount = 420;
  const bInst = new THREE.InstancedMesh(bGeo, bMat, bCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const bookPalette = [0x5e211b, 0x223828, 0x1e2c44, 0x6e5128, 0x452b20, 0x7d3a24, 0x876a3c];
  for (let i = 0; i < bCount; i++) {
    const row = i % 5;
    const col = Math.floor(i / 5);
    const bx = -6.5 + col * 0.125 + (rand() - 0.5) * 0.02;
    const by = floorY + 0.36 + row * 0.48;
    const bh = 0.24 + rand() * 0.12;
    dummy.position.set(bx, by + bh * 0.5, -7.82); // flush with shelf face!
    dummy.rotation.set(0, 0, rand() < 0.1 ? (rand() - 0.5) * 0.2 : 0);
    dummy.scale.set(0.05 + rand() * 0.03, bh, 0.20);
    dummy.updateMatrix();
    bInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(bookPalette[Math.floor(rand() * bookPalette.length)]);
    bInst.setColorAt(i, cTmp);
  }
  bInst.instanceMatrix.needsUpdate = true;
  if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
  group.add(bInst);

  // Great Hall warm industrial pendants (consolidated to 2 real PointLights + emissive fixtures!)
  addPendantLight(-5.8, -2.95, 0.2, 22, 18);
  addPendantLight(-0.8, -2.95, 0.2, 0, 0);
  addPendantLight(4.2, -2.95, -1.8, 22, 18);
  addPendantLight(4.0, -2.95, 3.6, 0, 0);
  addPendantLight(-3.8, -2.95, -5.8, 0, 0);

  // Decorative plants & framed paintings (moved painting off rear bookshelf onto east divider wall! fixes M11)
  addPottedPlant(-9.8, floorY, -3.2, 1.15);
  addPottedPlant(5.6, floorY, -5.8, 1.1);
  addFramedArt(-10.79, floorY + 1.85, -2.5, 1.5, 1.05, Math.PI / 2, 0, 1);
  addFramedArt(7.78, floorY + 1.9, -0.5, 1.4, 0.95, -Math.PI / 2, 1, 0);

  // -------------------------------------------------------------------------
  // SEALED Cold Room Divider Walls (fixes M9!)
  // -------------------------------------------------------------------------
  // West Cold Room divider (X = -11.0): doorway Z in [0.65..2.00]
  addBox(group, 0.35, roomH, 9.15, bunkerWallMat, -11.0, midY, -3.925, { cast: false, surface: 'concrete', registry }); // -8.5 .. +0.65
  addBox(group, 0.35, 1.55, 1.35, bunkerWallMat, -11.0, ceilY - 0.775, 1.325, { cast: false, surface: 'concrete', registry }); // lintel over door
  addBox(group, 0.35, roomH, 10.5, bunkerWallMat, -11.0, midY, 7.25, { cast: false, surface: 'concrete', registry }); // +2.00 .. +12.50 (seals Cold Room & backs Battery!)
  // Cold Room South sealed wall (Z = 7.4, X: -16.0..-11.0)
  addBox(group, 5.0, roomH, 0.35, bunkerWallMat, -13.5, midY, 7.4, { cast: false, surface: 'concrete', registry });

  // South divider for Battery Vault & Satellite WiFi (Z = 7.4) with wide arch openings
  addBox(group, 4.8, roomH, 0.35, bunkerWallMat, -8.6, midY, 7.4, { cast: false, surface: 'concrete', registry });
  addBox(group, 4.0, roomH, 0.35, bunkerWallMat, -2.0, midY, 7.4, { cast: false, surface: 'concrete', registry });
  addBox(group, 3.0, roomH, 0.35, bunkerWallMat, 6.2, midY, 7.4, { cast: false, surface: 'concrete', registry });
  // Divider between Battery Vault (-11..-0.5) and Satellite WiFi (-0.5..8.0)
  addBox(group, 0.35, roomH, 5.1, bunkerWallMat, -0.5, midY, 9.95, { cast: false, surface: 'concrete', registry });

  // -------------------------------------------------------------------------
  // 3. ZONE 5: PRIVATE BEDROOMS & HIDDEN COMFORT SUITE (X: 8.0..15.6, Z: -8.2..7.2)
  // -------------------------------------------------------------------------
  addBox(group, 0.32, roomH, 4.2, bunkerWallMat, 8.0, midY, -6.2, { cast: false, surface: 'concrete', registry });
  addBox(group, 0.32, roomH, 4.8, bunkerWallMat, 8.0, midY, -0.1, { cast: false, surface: 'concrete', registry });
  addBox(group, 0.32, roomH, 3.8, bunkerWallMat, 8.0, midY, 5.4, { cast: false, surface: 'concrete', registry });
  addBox(group, 7.6, roomH, 0.28, bunkerWallMat, 11.8, midY, -1.2, { cast: false, surface: 'concrete', registry });

  // Master Bedroom (Z: -8.2..-1.2) with Minecraft-style Sleepable Bed!
  addBox(group, 3.4, 0.03, 2.6, rugMat, 12.2, floorY + 0.015, -4.8, { radius: 0.008, collide: false, cast: false });
  addBox(group, 2.1, 0.38, 2.25, woodMat, 13.6, floorY + 0.22, -4.8, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });
  const mMattress = addBox(group, 1.98, 0.24, 2.1, creamMat, 13.6, floorY + 0.5, -4.8, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  const mBlanketMat = new THREE.MeshStandardMaterial({ color: 0x8b6745, roughness: 0.92 });
  mBlanketMat.userData.noise = 'fabric';
  const mBlanket = addBox(group, 1.38, 0.16, 2.02, mBlanketMat, 13.28, floorY + 0.62, -4.8, { radius: RADIUS_CUSHION, collide: false, cast: false, surface: 'fabric' });
  addBox(group, 0.14, 1.1, 2.15, woodMat, 14.68, floorY + 0.72, -4.8, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });
  const mp1 = addBox(group, 0.42, 0.18, 0.66, creamMat, 14.32, floorY + 0.7, -5.25, { radius: 0.065, collide: false, cast: false });
  const mp2 = addBox(group, 0.42, 0.18, 0.66, creamMat, 14.32, floorY + 0.7, -4.35, { radius: 0.065, collide: false, cast: false });

  if (registry) {
    const masterBed = registry.addBed({
      id: 'bed_master',
      label: 'Master Bunker Bed',
      headPos: new THREE.Vector3(14.15, floorY + 0.80, -4.8),
      lyingYaw: Math.PI / 2, // facing -X toward bedroom
      exitPos: new THREE.Vector3(12.0, floorY, -4.8),
      blanketMesh: mBlanket,
      blanketBaseY: mBlanket.position.y,
      proxy: [mMattress, mBlanket, mp1, mp2],
    });
    registry.addInteractable({
      id: 'bed_master',
      kind: 'bed',
      label: masterBed.label,
      proxy: [mMattress, mBlanket, mp1, mp2],
      getPrompt: () => '[E] Sleep in Master Bed',
      action: () => (actions.sleepIn ? actions.sleepIn(masterBed) : 'Sleeping…'),
    });
  }

  addBox(group, 0.55, 0.62, 0.55, woodMat, 14.2, floorY + 0.31, -6.25, { radius: RADIUS_FURNITURE, cast: false, registry });
  addBox(group, 0.55, 0.62, 0.55, woodMat, 14.2, floorY + 0.31, -3.35, { radius: RADIUS_FURNITURE, cast: false, registry });
  const bedLamp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 0.22, 12), lampEmitMat);
  bedLamp1.position.set(14.2, floorY + 0.85, -6.25);
  const bedLamp2 = bedLamp1.clone();
  bedLamp2.position.set(14.2, floorY + 0.85, -3.35);
  group.add(bedLamp1, bedLamp2);
  addPendantLight(12.2, -3.0, -4.8, 16, 15);
  addFramedArt(15.7, floorY + 1.9, -4.8, 1.3, 0.92, -Math.PI / 2, 1, 1);

  // Hidden Comfort Lounge (Z: -1.2..7.2)
  addBox(group, 3.5, 0.03, 2.5, rugMat, 12.1, floorY + 0.015, 2.8, { radius: 0.008, collide: false, cast: false });
  const cSofa = addBox(group, 2.5, 0.42, 0.95, taupeMat, 12.1, floorY + 0.26, 4.35, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  addBox(group, 2.5, 0.65, 0.24, taupeMat, 12.1, floorY + 0.62, 4.72, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  registerSeat('sofa_comfort', 'Comfort Lounge Sofa', new THREE.Vector3(12.1, floorY + 0.44, 4.25), 0, new THREE.Vector3(12.1, floorY, 3.45), cSofa);

  const cChair = addBox(group, 0.92, 0.42, 0.92, leatherMat, 10.2, floorY + 0.26, 2.8, { radius: RADIUS_CUSHION, cast: false, surface: 'fabric', registry });
  registerSeat('chair_comfort', 'Lounge Armchair', new THREE.Vector3(10.2, floorY + 0.44, 2.8), -Math.PI / 2, new THREE.Vector3(11.0, floorY, 2.8), cChair);

  addBox(group, 1.4, 0.08, 0.82, woodMat, 12.1, floorY + 0.48, 2.50, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });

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

  const ventMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, metalness: 0.4, roughness: 0.7 });
  addBox(group, 1.2, 0.04, 0.16, ventMat, 12.2, ceilY - 0.02, -6.5, { radius: 0.006, collide: false, cast: false });
  addBox(group, 1.2, 0.04, 0.16, ventMat, 12.2, ceilY - 0.02, 5.2, { radius: 0.006, collide: false, cast: false });
  addPendantLight(12.1, -3.0, 2.8, 18, 15);
  addPottedPlant(14.5, floorY, 0.8, 1.0);
  addPottedPlant(14.5, floorY, 5.2, 0.9);

  // -------------------------------------------------------------------------
  // East Storage / Supply Room (X: 8.0..15.75, Z: 7.4..12.25) — fixes M17 empty void!
  // -------------------------------------------------------------------------
  addBox(group, 3.2, roomH, 0.32, bunkerWallMat, 9.6, midY, 7.4, { cast: false, surface: 'concrete', registry }); // X: 8.0..11.2
  addBox(group, 1.2, 1.55, 0.32, bunkerWallMat, 11.8, ceilY - 0.775, 7.4, { cast: false, surface: 'concrete', registry }); // lintel X: 11.2..12.4
  addBox(group, 3.4, roomH, 0.32, bunkerWallMat, 14.1, midY, 7.4, { cast: false, surface: 'concrete', registry }); // X: 12.4..15.8
  // Wall dividing WiFi station from Storage Room along X = 8.0
  addBox(group, 0.32, roomH, 5.1, bunkerWallMat, 8.0, midY, 9.95, { cast: false, surface: 'concrete', registry });

  // Hinged Wooden Storage Door (X: 11.2..12.4)
  const storPivot = new THREE.Group();
  storPivot.position.set(11.22, floorY, 7.4);
  const storLeaf = addBox(storPivot, 1.16, 2.22, 0.09, woodMat, 0.58, 1.11, 0, {
    radius: RADIUS_FURNITURE,
    collide: false,
    cast: false,
    surface: 'wood',
  });
  const storHandlePivot = new THREE.Group();
  storHandlePivot.position.set(0.98, 1.0, 0);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29a56, metalness: 0.85, roughness: 0.28 });
  addBox(storHandlePivot, 0.14, 0.03, 0.18, brassMat, -0.05, 0, 0, { radius: 0.008, collide: false, cast: false });
  storPivot.add(storHandlePivot);
  group.add(storPivot);

  if (registry) {
    registry.addDynamicCollider({ id: 'storageDoor', mesh: storLeaf, group: storPivot, surface: 'wood' });
    const storDoorDef = registry.addDoor({
      id: 'storageDoor',
      type: 'hinged',
      open: false,
      progress: 0,
      duration: 0.8,
      handlePivot: storHandlePivot,
      handleAxis: 'z',
      handleAngle: -0.55,
      leaves: [{ pivot: storPivot, axis: 'y', closed: 0, open: 1.50, colliderId: 'storageDoor' }],
      pitch: 1.05,
      label: 'Supply Room Door',
      width: 1.16,
    });
    registry.addInteractable({
      id: 'storageDoor',
      kind: 'door',
      label: 'Supply Room Door',
      proxy: storLeaf,
      getPrompt: () => (storDoorDef.open ? '[E] Close Supply Door' : '[E] Open Supply Door'),
      action: () => storDoorDef.toggle(),
    });
  }

  // Supply shelves & stenciled crates inside storage room
  const crateMat = new THREE.MeshStandardMaterial({
    map: pbr.crateStencils.map,
    normalMap: pbr.crateStencils.normalMap,
    roughnessMap: pbr.crateStencils.roughnessMap,
    roughness: 0.85,
  });
  crateMat.userData.noise = 'wood';
  [[9.2, 11.4], [10.4, 11.4], [13.5, 11.4], [14.7, 11.4], [14.7, 9.6]].forEach(([cx, cz]) => {
    addBox(group, 0.72, 0.62, 0.78, crateMat, cx, floorY + 0.31, cz, { radius: RADIUS_CRATE, cast: false, surface: 'wood', registry });
    addBox(group, 0.64, 0.56, 0.68, crateMat, cx, floorY + 0.90, cz, { radius: RADIUS_CRATE, cast: false, surface: 'wood', registry });
  });
  addPendantLight(12.0, -2.9, 9.9, 0, 0);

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

  const shellMesh = new THREE.Mesh(new THREE.BoxGeometry(32.2, roomH, 21.2), xShell);
  shellMesh.position.set(0, midY, 2.0);
  xrayGroup.add(shellMesh);

  const hepaBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.8), xCyan);
  hepaBox.position.set(16.8, floorY + 1.8, -1.2);
  xrayGroup.add(hepaBox);
  addTube([[16.8, -3.4, -1.2], [12.2, -2.5, -1.2], [12.2, -2.5, -6.5]], 0.22, xCyan);
  addTube([[12.2, -2.5, -1.2], [12.2, -2.5, 5.2], [0, -2.5, 5.2], [-8.0, -2.5, 0.5]], 0.22, xCyan);
  addTube([[17.8, -4.2, -1.2], [23.5, -3.8, -5.5], [24.2, getTerrainHeight(24.2, -5.5) + 0.2, -5.5]], 0.26, xCyan);
  addTube([[16.8, -4.2, 1.2], [22.0, -3.6, 12.0], [22.0, getTerrainHeight(22.0, 12.0) + 0.3, 12.0]], 0.24, xCyan);

  // Camouflaged mossy-stump forest vents GROUNDED on getTerrainHeight (fixes M12!)
  const stumpMat = new THREE.MeshStandardMaterial({ map: pbr.forestBark.map, roughness: 0.95, color: 0x4b4236 });
  [[24.2, -5.5], [22.0, 12.0]].forEach(([vx, vz]) => {
    const vy = getTerrainHeight(vx, vz);
    const stump = makeMesh(new THREE.CylinderGeometry(0.42, 0.55, 0.85, 9), stumpMat, {
      collide: true,
      cast: true,
      receive: true,
      surface: 'wood',
      pos: [vx, vy + 0.32, vz],
    });
    group.add(stump);
    if (registry) registry.addStaticCollider(stump);
  });

  addTube([[-22.0, -1.6, -3.5], [-16.0, -3.8, 1.0], [-10.0, -4.8, 9.6]], 0.16, xAmber);
  addTube([[23.0, 3.0, -20.0], [18.0, -3.5, -6.0], [-5.2, -4.8, 10.0]], 0.16, xAmber);
  addTube([[17.0, 2.2, -13.0], [12.0, -3.8, -2.0], [-5.8, -4.8, 10.0]], 0.14, xAmber);
  addTube([[14.5, 0.0, 4.5], [10.0, -4.2, 8.8], [-4.8, -4.8, 10.0]], 0.14, xAmber);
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
