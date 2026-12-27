import * as THREE from 'three';
import { createFireShader, createPlumeParticles } from '../shaders/customShaders.js';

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

export function buildCozyInterior(scene, pbr) {
  const group = new THREE.Group();
  group.name = 'CozyInterior';
  const rand = mulberry32(777);
  const interactables = [];

  // Shared warm interior timber materials (from Nano Banana wood planks!)
  const wallWoodBundle = pbr.cloneTiled(pbr.woodInterior, 3.0, 1.2);
  const wallWoodMat = new THREE.MeshStandardMaterial({
    map: wallWoodBundle.map,
    normalMap: wallWoodBundle.normalMap,
    roughnessMap: wallWoodBundle.roughnessMap,
    roughness: 0.65,
    color: 0xc2986e,
  });

  const floorWoodBundle = pbr.cloneTiled(pbr.woodInterior, 3.5, 3.5);
  floorWoodBundle.map.rotation = Math.PI / 2;
  const floorWoodMat = new THREE.MeshStandardMaterial({
    map: floorWoodBundle.map,
    normalMap: floorWoodBundle.normalMap,
    roughness: 0.42,
    metalness: 0.05,
    color: 0x9b714a,
  });

  const beamMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.72,
    color: 0x5c3e26,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89d54,
    metalness: 0.85,
    roughness: 0.28,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    map: pbr.cognacLeather.map,
    normalMap: pbr.cognacLeather.normalMap,
    roughnessMap: pbr.cognacLeather.roughnessMap,
    roughness: 0.48,
    metalness: 0.04,
    color: 0xb67a50,
  });

  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: 0xffa842,
    emissiveIntensity: 0.78,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  const rugMat = new THREE.MeshStandardMaterial({
    map: pbr.persianRug.map,
    normalMap: pbr.persianRug.normalMap,
    roughness: 0.92,
    color: 0xb69580,
  });

  const box = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // Helper: brass pleated table lamp with glowing warm bulb
  const addTableLamp = (x, y, z, lightIntensity = 0) => {
    const lamp = new THREE.Group();
    lamp.position.set(x, y, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.06, 12), brassMat);
    base.position.y = 0.03;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.34, 8), brassMat);
    stem.position.y = 0.22;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 0.22, 16, 1, true), shadeMat);
    shade.position.y = 0.42;
    lamp.add(base, stem, shade);
    if (lightIntensity > 0) {
      const pt = new THREE.PointLight(0xffaa4c, lightIntensity, 8.5, 1.7);
      pt.position.set(0, 0.42, 0);
      lamp.add(pt);
    }
    group.add(lamp);
    return lamp;
  };

  // Helper: framed oil painting using 2x2 Nano Banana art atlas
  const addFramedPainting = (x, y, z, w, h, rotY, col, row) => {
    const artTex = pbr.getArtQuadrantTexture(pbr.framedArtMap, col, row);
    const frame = new THREE.Group();
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    const border = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.05), beamMat);
    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.65 })
    );
    canvas.position.z = 0.028;
    frame.add(border, canvas);
    group.add(frame);
  };

  // Helper: rich potted parlor fern / forest plant
  const addPottedPlant = (x, y, z, scale = 1) => {
    const plant = new THREE.Group();
    plant.position.set(x, y, z);
    plant.scale.setScalar(scale);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.38, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.88 })
    );
    pot.position.y = 0.19;
    plant.add(pot);
    const fMat = new THREE.MeshStandardMaterial({
      map: pbr.fernFrond,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.72,
      color: 0x4b7843,
    });
    for (let i = 0; i < 9; i++) {
      const fGeo = new THREE.PlaneGeometry(0.32, 0.92, 1, 3);
      fGeo.translate(0, 0.46, 0);
      const frond = new THREE.Mesh(fGeo, fMat);
      frond.position.y = 0.34;
      frond.rotation.set(0.42 + rand() * 0.45, (i / 9) * Math.PI * 2 + rand() * 0.2, 0);
      plant.add(frond);
    }
    group.add(plant);
  };

  // -------------------------------------------------------------------------
  // Ground Floor Shell Interior Wood Lining (X: -4.92..4.92, Y: 0.25..3.35, Z: -3.72..3.72)
  // -------------------------------------------------------------------------
  box(9.88, 0.06, 7.48, floorWoodMat, 0, 0.25, 0); // Floor
  box(9.88, 0.08, 7.48, beamMat, 0, 3.38, 0);      // Ceiling

  // Exposed dark oak ceiling joists
  for (let bx = -4.2; bx <= 4.2; bx += 1.4) {
    box(0.22, 0.24, 7.4, beamMat, bx, 3.24, 0);
  }
  // Interior wood wall linings (offset inside 0.45m concrete exterior walls)
  box(9.84, 3.15, 0.06, wallWoodMat, 0, 1.82, -3.71);   // Back wood wall
  box(9.84, 3.15, 0.06, wallWoodMat, 0, 1.82, 3.71);    // Front wood wall
  box(0.06, 3.15, 7.44, wallWoodMat, -4.91, 1.82, 0);   // Left wood wall
  box(0.06, 3.15, 7.44, wallWoodMat, 4.91, 1.82, 0);    // Right wood wall

  // Center Divider Wall separating Cozy Library (left) & Comfortable Living Space (right) with wide timber archway
  box(0.18, 3.15, 2.7, wallWoodMat, 0.1, 1.82, -2.35);
  box(0.18, 3.15, 2.2, wallWoodMat, 0.1, 1.82, 2.6);
  box(0.22, 0.68, 2.6, beamMat, 0.1, 3.04, 0.2);

  // -------------------------------------------------------------------------
  // ZONE 2: COZY LIBRARY (X: -4.9..0.0)
  // -------------------------------------------------------------------------
  // Ornate Persian Rug
  const libRug = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.025, 2.4), rugMat);
  libRug.position.set(-2.35, 0.295, -0.35);
  libRug.receiveShadow = true;
  group.add(libRug);

  // Wrap-around Floor-to-Ceiling Wooden Bookshelves (West & North walls)
  const bookColors = [0x5e211b, 0x223828, 0x1e2c44, 0x6e5128, 0x452b20, 0x7d3a24, 0x3b3532, 0x876a3c];
  const bookTransforms = [];
  const bookPalette = [];

  const buildBookcase = (x, z, width, rotY) => {
    const bc = new THREE.Group();
    bc.position.set(x, 0.28, z);
    bc.rotation.y = rotY;
    const h = 2.95;
    const d = 0.38;
    // Backboard
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.04), beamMat);
    back.position.set(0, h / 2, -d / 2 + 0.02);
    bc.add(back);
    // Vertical bays
    const bays = Math.max(2, Math.round(width / 1.15));
    for (let i = 0; i <= bays; i++) {
      const sx = -width / 2 + (i / bays) * width;
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, d), beamMat);
      stile.position.set(sx, h / 2, 0);
      bc.add(stile);
    }
    // 6 horizontal shelves packed with 3D instanced books
    const shelfLevels = [0.16, 0.62, 1.08, 1.54, 2.02, 2.48, 2.92];
    shelfLevels.forEach((sy, sIdx) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, d), beamMat);
      shelf.position.set(0, sy, 0);
      bc.add(shelf);
      if (sIdx === shelfLevels.length - 1) return;

      const bayW = width / bays;
      for (let b = 0; b < bays; b++) {
        let bx = -width / 2 + b * bayW + 0.06;
        const maxBx = -width / 2 + (b + 1) * bayW - 0.06;
        while (bx < maxBx - 0.05) {
          if (rand() < 0.09) {
            bx += 0.07;
            continue;
          }
          const thick = 0.032 + rand() * 0.034;
          const bh = 0.24 + rand() * 0.14;
          const bd = 0.18 + rand() * 0.07;
          const local = new THREE.Vector3(bx + thick * 0.5, sy + 0.02 + bh * 0.5, (rand() - 0.5) * 0.04);
          local.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
          local.add(bc.position);
          bookTransforms.push({
            pos: local,
            rotY,
            tilt: (rand() < 0.12 ? (rand() - 0.5) * 0.24 : 0),
            scale: [thick, bh, bd],
          });
          bookPalette.push(bookColors[Math.floor(rand() * bookColors.length)]);
          bx += thick + 0.008;
        }
      }
    });
    group.add(bc);
  };

  buildBookcase(-4.68, -0.45, 5.4, Math.PI / 2); // Full West Library Wall
  buildBookcase(-2.35, -3.48, 4.4, 0);           // Full North Library Wall

  // Instanced Books (700+ rich leather/cloth spines!)
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 });
  const bookInst = new THREE.InstancedMesh(bookGeo, bookMat, bookTransforms.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  bookTransforms.forEach((b, i) => {
    dummy.position.copy(b.pos);
    dummy.rotation.set(0, b.rotY, b.tilt);
    dummy.scale.set(b.scale[0], b.scale[1], b.scale[2]);
    dummy.updateMatrix();
    bookInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(b.color || bookPalette[i]);
    bookInst.setColorAt(i, cTmp);
  });
  bookInst.instanceMatrix.needsUpdate = true;
  if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
  group.add(bookInst);

  // Grand Stone-Masonry Fireplace on Library East Divider Wall (X = -0.35, Z = -1.65)
  const stoneMat = new THREE.MeshStandardMaterial({
    map: pbr.stoneHearth.map,
    normalMap: pbr.stoneHearth.normalMap,
    roughnessMap: pbr.stoneHearth.roughnessMap,
    roughness: 0.88,
    color: 0xa0988e,
  });
  const fpX = -0.42;
  const fpZ = -1.85;
  box(0.85, 3.05, 1.85, stoneMat, fpX, 1.78, fpZ);        // Chimney breast
  box(1.15, 0.14, 2.25, stoneMat, fpX - 0.15, 0.35, fpZ); // Raised stone hearth
  box(1.02, 0.16, 2.15, beamMat, fpX - 0.12, 1.62, fpZ);  // Heavy carved oak mantel
  // Dark recessed firebox
  const fireboxMat = new THREE.MeshStandardMaterial({ color: 0x0c0908, roughness: 0.96 });
  box(0.55, 0.95, 1.05, fireboxMat, fpX - 0.2, 0.88, fpZ);
  // Glowing charred split logs sitting cleanly inside front recessed firebox opening
  const logMat = new THREE.MeshStandardMaterial({
    color: 0x22160f,
    emissive: 0xd44006,
    emissiveIntensity: 0.9,
    roughness: 0.95,
  });
  const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.72, 8), logMat);
  log1.position.set(fpX - 0.53, 0.56, fpZ);
  log1.rotation.set(Math.PI * 0.5, 0, 0.18);
  const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.65, 8), logMat);
  log2.position.set(fpX - 0.51, 0.64, fpZ + 0.06);
  log2.rotation.set(Math.PI * 0.44, 0.2, -0.15);
  group.add(log1, log2);

  // Volumetric Animated GLSL Fireplace Flames (in front of firebox backplate!)
  const fireMat = createFireShader();
  const firePlane1 = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.88), fireMat);
  firePlane1.position.set(fpX - 0.55, 0.92, fpZ);
  firePlane1.rotation.y = -Math.PI / 2;
  const firePlane2 = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.74), fireMat);
  firePlane2.position.set(fpX - 0.52, 0.88, fpZ + 0.04);
  firePlane2.rotation.y = -Math.PI / 2 + 0.22;
  group.add(firePlane1, firePlane2);

  // Hearth embers plume
  const embers = createPlumeParticles(pbr.softGlow, {
    count: 24,
    color: 0xffaa38,
    size: 0.1,
    opacity: 0.85,
    spread: 0.5,
    height: 1.05,
    speed: 0.75,
    additive: true,
  });
  embers.points.position.set(fpX - 0.54, 0.65, fpZ);
  group.add(embers.points);

  // Dynamic Flickering Fireplace Light (warm golden glow without glare)
  const fireLight = new THREE.PointLight(0xff892b, 14, 11.5, 1.5);
  fireLight.position.set(fpX - 0.95, 1.08, fpZ);
  group.add(fireLight);

  // Two Deep Tufted Cognac-Leather Armchairs angled toward fireplace
  const addLeatherChair = (x, z, rotY) => {
    const ch = new THREE.Group();
    ch.position.set(x, 0.28, z);
    ch.rotation.y = rotY;
    const addP = (w, h, d, py, pz, px = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), leatherMat);
      m.position.set(px, py, pz);
      m.castShadow = true;
      m.receiveShadow = true;
      ch.add(m);
    };
    addP(0.96, 0.36, 0.92, 0.26, 0);          // Base frame
    addP(0.72, 0.16, 0.72, 0.48, 0.06);       // Seat cushion
    addP(0.96, 0.76, 0.24, 0.68, -0.34);      // Tufted backrest
    addP(0.18, 0.48, 0.88, 0.52, 0.0, -0.4);  // Left rolled arm
    addP(0.18, 0.48, 0.88, 0.52, 0.0, 0.4);   // Right rolled arm
    group.add(ch);
  };
  addLeatherChair(-2.85, -1.65, Math.PI * 0.62);
  addLeatherChair(-2.65, 0.35, Math.PI * 0.34);

  // Library Oak Coffee Table + Open Illustrated Book + Steaming Tea Cup
  box(1.32, 0.07, 0.84, beamMat, -1.78, 0.72, -0.78);
  [[-0.56, -0.34], [0.56, -0.34], [-0.56, 0.34], [0.56, 0.34]].forEach(([lx, lz]) => {
    box(0.08, 0.44, 0.08, beamMat, -1.78 + lx, 0.5, -0.78 + lz);
  });
  // Open book on table
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xe9dec8, roughness: 0.9 });
  box(0.24, 0.03, 0.32, paperMat, -1.9, 0.77, -0.82, 0, 0.28, 0.06);
  box(0.24, 0.03, 0.32, paperMat, -1.68, 0.77, -0.76, 0, 0.28, -0.06);
  // Brass tea tray & porcelain cup with rising steam
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.02, 16), brassMat);
  tray.position.set(-1.55, 0.765, -0.55);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.08, 12), paperMat);
  mug.position.set(-1.55, 0.815, -0.55);
  group.add(tray, mug);
  const teaSteam = createPlumeParticles(pbr.softGlow, {
    count: 14,
    color: 0xffffff,
    size: 0.16,
    opacity: 0.24,
    spread: 0.04,
    height: 0.48,
    speed: 0.35,
  });
  teaSteam.points.position.set(-1.55, 0.86, -0.55);
  group.add(teaSteam.points);

  // Side tables & glowing brass library lamps (calibrated to avoid whiteout glare)
  box(0.55, 0.62, 0.55, beamMat, -3.55, 0.59, -2.15);
  addTableLamp(-3.55, 0.9, -2.15, 5.2);
  box(0.55, 0.62, 0.55, beamMat, -3.65, 0.59, 0.55);
  addTableLamp(-3.65, 0.9, 0.55, 4.8);
  // Mantel lamp & clock
  addTableLamp(fpX - 0.16, 1.7, fpZ - 0.78, 3.2);
  box(0.16, 0.26, 0.32, brassMat, fpX - 0.16, 1.82, fpZ);

  addFramedPainting(fpX - 0.45, 2.38, fpZ, 1.05, 0.78, -Math.PI / 2, 1, 0);

  // Concealed Secret Basement Hatch in Library Floor (X: -4.15, Z: 2.35)
  const hatchGroup = new THREE.Group();
  hatchGroup.position.set(-4.65, 0.29, 2.25);
  const hatchSlab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 1.45), floorWoodMat);
  hatchSlab.position.set(0.575, 0, 0);
  hatchSlab.receiveShadow = true;
  const hatchSteel = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.05, 1.42),
    new THREE.MeshStandardMaterial({ color: 0x383d42, metalness: 0.75, roughness: 0.38 })
  );
  hatchSteel.position.set(0.575, -0.05, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 16), brassMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(1.02, 0.052, 0);
  hatchGroup.add(hatchSlab, hatchSteel, ring);
  group.add(hatchGroup);

  // Recessed stairwell shaft glow underneath hatch when opened
  const stairWell = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.06, 1.45),
    new THREE.MeshStandardMaterial({ color: 0x0b0e12, emissive: 0x452f1a, emissiveIntensity: 0.65 })
  );
  stairWell.position.set(-4.075, 0.24, 2.25);
  group.add(stairWell);

  const hatchState = { open: false, angle: 0 };
  const toggleHatch = () => {
    hatchState.open = !hatchState.open;
    return hatchState.open ? 'Secret Basement Hatch Opened' : 'Secret Basement Hatch Sealed';
  };
  hatchSlab.userData.interact = { id: 'secretHatch', label: 'Concealed Basement Hatch', action: toggleHatch };
  interactables.push(hatchSlab);

  // -------------------------------------------------------------------------
  // ZONE 3: COMFORTABLE LIVING SPACE (X: 0.2..4.9)
  // -------------------------------------------------------------------------
  const livRug = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.025, 2.1), rugMat);
  livRug.position.set(1.75, 0.295, -0.4);
  livRug.receiveShadow = true;
  group.add(livRug);

  // Plush Taupe 3-Seat Sofa
  const sofaMat = new THREE.MeshStandardMaterial({
    map: pbr.linenTaupe.map,
    normalMap: pbr.linenTaupe.normalMap,
    roughness: 0.92,
    color: 0xa69884,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    map: pbr.linenCream.map,
    normalMap: pbr.linenCream.normalMap,
    roughness: 0.9,
    color: 0xdccbb4,
  });
  box(2.15, 0.36, 0.92, sofaMat, 1.55, 0.46, -1.65);  // Base
  box(2.15, 0.68, 0.24, sofaMat, 1.55, 0.88, -2.0);   // Back
  box(0.2, 0.48, 0.9, sofaMat, 0.56, 0.72, -1.65);    // Left arm
  box(0.2, 0.48, 0.9, sofaMat, 2.54, 0.72, -1.65);    // Right arm
  box(0.42, 0.38, 0.14, creamMat, 0.92, 0.78, -1.82, 0.2, 0.25, 0.1);
  box(0.42, 0.38, 0.14, leatherMat, 2.18, 0.78, -1.82, 0.2, -0.25, -0.1);

  // Rustic Coffee Table in front of sofa
  box(1.18, 0.06, 0.64, beamMat, 1.55, 0.66, -0.58);
  [[-0.5, -0.24], [0.5, -0.24], [-0.5, 0.24], [0.5, 0.24]].forEach(([lx, lz]) => {
    box(0.06, 0.38, 0.06, beamMat, 1.55 + lx, 0.47, -0.58 + lz);
  });
  box(0.28, 0.04, 0.2, paperMat, 1.4, 0.71, -0.55);

  // Cozy Solid-Wood Bed in right alcove (matching Comfortable Living Space reference panel!)
  box(1.62, 0.34, 2.1, beamMat, 3.88, 0.45, -1.85);
  box(1.52, 0.22, 1.98, creamMat, 3.88, 0.68, -1.85);
  // Warm quilted olive-tan folded throw blanket
  box(1.55, 0.14, 1.12, new THREE.MeshStandardMaterial({ color: 0x62503e, roughness: 0.94 }), 3.88, 0.78, -1.35);
  // Headboard & pillows
  box(1.66, 0.92, 0.1, beamMat, 3.88, 0.92, -2.9);
  box(0.62, 0.18, 0.38, creamMat, 3.52, 0.86, -2.62, -0.2, 0, 0);
  box(0.62, 0.18, 0.38, creamMat, 4.24, 0.86, -2.62, -0.2, 0, 0);

  // Bedside lamp & sofa lamp + ambient cozy fill (balanced)
  box(0.46, 0.56, 0.46, beamMat, 2.86, 0.56, -2.65);
  addTableLamp(2.86, 0.84, -2.65, 5.5);
  box(0.46, 0.56, 0.46, beamMat, 0.42, 0.56, -2.65);
  addTableLamp(0.42, 0.84, -2.65, 4.5);

  // Framed oil paintings on Living Space walls
  addFramedPainting(3.88, 2.02, -3.65, 1.15, 0.82, 0, 0, 0);
  addFramedPainting(4.85, 1.98, -1.75, 0.95, 0.72, -Math.PI / 2, 0, 1);
  addFramedPainting(4.85, 1.98, -0.45, 0.82, 0.65, -Math.PI / 2, 1, 1);

  // Indoor lush potted ferns
  addPottedPlant(0.55, 0.28, -0.25, 0.95);
  addPottedPlant(4.42, 0.28, 0.35, 0.85);
  addPottedPlant(-4.35, 0.28, 1.25, 0.78);

  // Rear mullioned forest-view window framing deep midnight pines
  const forestWindowFrame = new THREE.Group();
  forestWindowFrame.position.set(1.85, 1.95, -3.66);
  const fwGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 1.26),
    new THREE.MeshBasicMaterial({ map: pbr.forestBackdrop, color: 0x8fb8d6 })
  );
  forestWindowFrame.add(fwGlass);
  const fwV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.32, 0.08), beamMat);
  const fwH = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.08), beamMat);
  const fwTop = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 0.12), beamMat);
  fwTop.position.y = 0.66;
  const fwBot = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.1, 0.18), beamMat);
  fwBot.position.y = -0.66;
  forestWindowFrame.add(fwV, fwH, fwTop, fwBot);
  group.add(forestWindowFrame);

  // Cool moonlight rim subtly entering rear window
  const winMoon = new THREE.PointLight(0x6c92b8, 6.5, 6.5, 1.8);
  winMoon.position.set(1.85, 1.95, -3.2);
  group.add(winMoon);

  scene.add(group);

  const update = (dt, elapsed) => {
    fireMat.uniforms.uTime.value = elapsed;
    embers.update(dt, 0.1);
    teaSteam.update(dt, 0.08);

    // Dynamic fireplace flicker
    fireLight.intensity = 22 + Math.sin(elapsed * 8.4) * 3.2 + Math.cos(elapsed * 13.7) * 2.1;

    // Smooth secret basement hatch hinge
    const target = hatchState.open ? Math.PI * 0.52 : 0;
    hatchState.angle += (target - hatchState.angle) * Math.min(1, dt * 4.5);
    hatchGroup.rotation.z = hatchState.angle;
  };

  return { group, interactables, toggleHatch, update };
}
