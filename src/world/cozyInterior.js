import * as THREE from 'three';
import { createFireShader, createPlumeParticles } from '../shaders/customShaders.js';
import { COTTAGE } from './cottageSpec.js';
import { mulberry32 } from '../utils/random.js';
import { addBox, makeMesh, wallWithOpenings, RADIUS_WALL, RADIUS_FURNITURE, RADIUS_CUSHION } from '../utils/geometry.js';

export function buildCozyInterior(scene, pbr, registry, actions = {}) {
  const group = new THREE.Group();
  group.name = 'CozyInterior';
  const rand = mulberry32(777);

  const wallWoodBundle = pbr.cloneTiled(pbr.woodInterior, 3.0, 1.2);
  const wallWoodMat = new THREE.MeshStandardMaterial({
    map: wallWoodBundle.map,
    normalMap: wallWoodBundle.normalMap,
    roughnessMap: wallWoodBundle.roughnessMap,
    roughness: 0.65,
    color: 0xc2986e,
  });
  wallWoodMat.userData.noise = 'wood';

  const floorWoodBundle = pbr.cloneTiled(pbr.woodInterior, 3.5, 3.5);
  floorWoodBundle.map.rotation = Math.PI / 2;
  const floorWoodMat = new THREE.MeshStandardMaterial({
    map: floorWoodBundle.map,
    normalMap: floorWoodBundle.normalMap,
    roughness: 0.44,
    metalness: 0.05,
    color: 0x9b714a,
  });
  floorWoodMat.userData.noise = 'wood';

  const beamMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.72,
    color: 0x5c3e26,
  });
  beamMat.userData.noise = 'wood';

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89d54,
    metalness: 0.85,
    roughness: 0.28,
  });
  brassMat.userData.noise = 'metal';

  const leatherMat = new THREE.MeshStandardMaterial({
    map: pbr.cognacLeather.map,
    normalMap: pbr.cognacLeather.normalMap,
    roughnessMap: pbr.cognacLeather.roughnessMap,
    roughness: 0.48,
    metalness: 0.04,
    color: 0xb67a50,
  });
  leatherMat.userData.noise = 'fabric';

  const rugMat = new THREE.MeshStandardMaterial({
    map: pbr.persianRug.map,
    normalMap: pbr.persianRug.normalMap,
    roughness: 0.92,
    color: 0xb69580,
  });
  rugMat.userData.noise = 'fabric';

  const { hatch, floorTopY } = COTTAGE;
  const liningT = 0.06;
  const wallH = 3.16;
  const wallBaseY = 0.25;

  // Helper: interactive brass pleated table lamp (toggle on/off!)
  const lamps = [];
  const addTableLamp = (id, x, y, z, lightIntensity = 0) => {
    const lamp = new THREE.Group();
    lamp.position.set(x, y, z);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xffa842,
      emissiveIntensity: 0.95,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    shadeMat.userData.noise = 'none';
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.06, 12), brassMat);
    base.position.y = 0.03;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.34, 8), brassMat);
    stem.position.y = 0.22;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 0.22, 16, 1, true), shadeMat);
    shade.position.y = 0.42;
    lamp.add(base, stem, shade);

    let pt = null;
    if (lightIntensity > 0) {
      pt = new THREE.PointLight(0xffaa4c, lightIntensity, 10.5, 1.6);
      pt.position.set(0, 0.42, 0);
      lamp.add(pt);
      if (registry) registry.registerLight('interior', pt);
    }

    const state = { on: true };
    lamps.push({ state, shadeMat, pt });
    group.add(lamp);

    if (registry) {
      registry.addInteractable({
        id,
        kind: 'toggle',
        label: 'Brass Table Lamp',
        proxy: shade,
        getPrompt: () => (state.on ? '[E] Turn Off Lamp' : '[E] Turn On Lamp'),
        action: () => {
          state.on = !state.on;
          shadeMat.emissiveIntensity = state.on ? 0.95 : 0.0;
          if (pt) pt.userData.userOff = !state.on;
          return state.on ? 'Lamp Switched On' : 'Lamp Switched Off';
        },
      });
    }
    return lamp;
  };

  const addFramedPainting = (x, y, z, w, h, rotY, col, row) => {
    const artTex = pbr.getArtQuadrantTexture(pbr.framedArtMap, col, row);
    const frame = new THREE.Group();
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    addBox(frame, w + 0.1, h + 0.1, 0.05, beamMat, 0, 0, 0, { radius: 0.01, collide: false });
    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.65 })
    );
    canvas.position.z = 0.028;
    frame.add(canvas);
    group.add(frame);
  };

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
      alphaTest: 0.45,
      alphaToCoverage: false,
      side: THREE.DoubleSide,
      roughness: 0.92,
      color: 0x3b6335,
    });
    fMat.userData.noise = 'none';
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
  // Split Ground Floor Slab around Hatch Cutout (fixes M2!)
  // -------------------------------------------------------------------------
  const addFloorSlab = (x0, x1, z0, z1) => {
    const sw = x1 - x0;
    const sd = z1 - z0;
    if (sw <= 0.01 || sd <= 0.01) return;
    addBox(group, sw, 0.06, sd, floorWoodMat, (x0 + x1) * 0.5, 0.25, (z0 + z1) * 0.5, {
      radius: 0.008,
      collide: true,
      cast: true,
      receive: true,
      surface: 'wood',
      registry,
      segments: 1,
    });
  };
  addFloorSlab(-4.96, 4.96, -3.76, hatch.cutZ0);
  addFloorSlab(-4.96, 4.96, hatch.cutZ1, 3.76);
  addFloorSlab(-4.96, hatch.cutX0, hatch.cutZ0, hatch.cutZ1);
  addFloorSlab(hatch.cutX1, 4.96, hatch.cutZ0, hatch.cutZ1);

  // Circular wood collar closing the 4 corner holes between square floor cutout and circular stair shaft (BASE-3)
  {
    const hw = (hatch.cutX1 - hatch.cutX0) * 0.5;
    const hd = (hatch.cutZ1 - hatch.cutZ0) * 0.5;
    const collarShape = new THREE.Shape();
    collarShape.moveTo(-hw, -hd);
    collarShape.lineTo(hw, -hd);
    collarShape.lineTo(hw, hd);
    collarShape.lineTo(-hw, hd);
    collarShape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, hatch.innerR, 0, Math.PI * 2, true);
    collarShape.holes.push(hole);
    const collarGeo = new THREE.ExtrudeGeometry(collarShape, { depth: 0.06, bevelEnabled: false, curveSegments: 24 });
    collarGeo.rotateX(Math.PI / 2);
    const collarMesh = makeMesh(collarGeo, floorWoodMat, {
      collide: true,
      cast: true,
      receive: true,
      surface: 'wood',
      pos: [hatch.cx, floorTopY - 0.002, hatch.cz],
    });
    group.add(collarMesh);
    if (registry) registry.addStaticCollider(collarMesh);
  }

  // Ceiling slab & exposed oak joists
  addBox(group, 9.92, 0.08, 7.52, beamMat, 0, 3.40, 0, { radius: 0.01, surface: 'wood', registry });
  for (let bx = -4.2; bx <= 4.2; bx += 1.4) {
    addBox(group, 0.22, 0.24, 7.4, beamMat, bx, 3.24, 0, { radius: 0.02, collide: false, surface: 'wood' });
  }

  // Interior wood wall linings with EXACT openings matching exterior concrete (fixes M1 & M6!)
  const shiftOps = (ops) => ops.map((o) => ({ ...o, y0: Math.max(0, o.y0 - wallBaseY), y1: o.y1 - wallBaseY }));

  const frontLine = wallWithOpenings(9.88, wallH, liningT, shiftOps(COTTAGE.frontOpenings), wallWoodMat, {
    radius: 0.008,
    surface: 'wood',
    registry,
  });
  frontLine.position.set(0, wallBaseY, 3.71);
  group.add(frontLine);

  const backLine = wallWithOpenings(9.88, wallH, liningT, shiftOps(COTTAGE.backOpenings), wallWoodMat, {
    radius: 0.008,
    surface: 'wood',
    registry,
  });
  backLine.position.set(0, wallBaseY, -3.71);
  group.add(backLine);

  const leftLine = wallWithOpenings(7.44, wallH, liningT, shiftOps(COTTAGE.leftOpenings), wallWoodMat, {
    radius: 0.008,
    surface: 'wood',
    registry,
  });
  leftLine.position.set(-4.91, wallBaseY, 0);
  leftLine.rotation.y = -Math.PI / 2;
  group.add(leftLine);

  const rightLine = wallWithOpenings(7.44, wallH, liningT, shiftOps(COTTAGE.rightOpenings), wallWoodMat, {
    radius: 0.008,
    surface: 'wood',
    registry,
  });
  rightLine.position.set(4.91, wallBaseY, 0);
  rightLine.rotation.y = -Math.PI / 2;
  group.add(rightLine);

  // Center Divider Wall at X = -0.05 separating Cozy Library & Living Space with wide timber archway
  addBox(group, 0.18, 3.15, 2.71, wallWoodMat, COTTAGE.dividerX, 1.82, -2.35, { surface: 'wood', registry });
  addBox(group, 0.18, 3.15, 2.21, wallWoodMat, COTTAGE.dividerX, 1.82, 2.60, { surface: 'wood', registry });
  addBox(group, 0.22, 0.72, 2.52, beamMat, COTTAGE.dividerX, 3.04, 0.25, { surface: 'wood', registry });

  // -------------------------------------------------------------------------
  // ZONE 2: COZY LIBRARY (X: -4.9..-0.15)
  // -------------------------------------------------------------------------
  addBox(group, 3.5, 0.025, 2.4, rugMat, -2.35, floorTopY + 0.012, -0.35, { radius: 0.008, collide: false, cast: false });

  // Floor-to-ceiling wooden bookshelves (West shortened to clear hatch opening at Z=1.51! fixes M10)
  const bookColors = [0x5e211b, 0x223828, 0x1e2c44, 0x6e5128, 0x452b20, 0x7d3a24, 0x3b3532, 0x876a3c];
  const bookTransforms = [];
  const bookPalette = [];

  const buildBookcase = (x, z, width, rotY) => {
    const bc = new THREE.Group();
    bc.position.set(x, floorTopY, z);
    bc.rotation.y = rotY;
    const h = 2.92;
    const d = 0.36;
    addBox(bc, width, h, 0.04, beamMat, 0, h / 2, -d / 2 + 0.02, { radius: 0.008, collide: false });
    const bays = Math.max(2, Math.round(width / 1.15));
    for (let i = 0; i <= bays; i++) {
      const sx = -width / 2 + (i / bays) * width;
      addBox(bc, 0.06, h, d, beamMat, sx, h / 2, 0, { radius: 0.01, collide: false });
    }
    const shelfLevels = [0.16, 0.62, 1.08, 1.54, 2.02, 2.48, 2.88];
    shelfLevels.forEach((sy, sIdx) => {
      addBox(bc, width, 0.04, d, beamMat, 0, sy, 0, { radius: 0.008, collide: false });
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
          const bd = 0.18 + rand() * 0.06;
          const local = new THREE.Vector3(bx + thick * 0.5, sy + 0.02 + bh * 0.5, (rand() - 0.5) * 0.03);
          local.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
          local.add(bc.position);
          bookTransforms.push({
            pos: local,
            rotY,
            tilt: rand() < 0.12 ? (rand() - 0.5) * 0.22 : 0,
            scale: [thick, bh, bd],
          });
          bookPalette.push(bookColors[Math.floor(rand() * bookColors.length)]);
          bx += thick + 0.008;
        }
      }
    });
    group.add(bc);

    // Single solid collider box per bookcase
    const colBox = new THREE.Mesh(
      new THREE.BoxGeometry(rotY === 0 ? width : d, h, rotY === 0 ? d : width),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    colBox.position.set(x, floorTopY + h * 0.5, z);
    group.add(colBox);
    if (registry) registry.addStaticCollider(colBox);
  };

  buildBookcase(-4.68, -1.15, 4.6, Math.PI / 2); // Z: -3.45 .. +1.15 (clears hatch at Z=1.51!)
  buildBookcase(-2.35, -3.48, 4.2, 0); // X: -4.45 .. -0.25 (clears West bookcase at -4.50, SURF-15)

  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.08 });
  bookMat.userData.noise = 'none';
  const bookInst = new THREE.InstancedMesh(bookGeo, bookMat, bookTransforms.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  bookTransforms.forEach((b, i) => {
    dummy.position.copy(b.pos);
    dummy.rotation.set(0, b.rotY, b.tilt);
    dummy.scale.set(b.scale[0], b.scale[1], b.scale[2]);
    dummy.updateMatrix();
    bookInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(bookPalette[i]);
    bookInst.setColorAt(i, cTmp);
  });
  bookInst.instanceMatrix.needsUpdate = true;
  if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
  group.add(bookInst);

  // Grand Stone-Masonry Fireplace (toggleable fire!)
  const stoneMat = new THREE.MeshStandardMaterial({
    map: pbr.stoneHearth.map,
    normalMap: pbr.stoneHearth.normalMap,
    roughnessMap: pbr.stoneHearth.roughnessMap,
    roughness: 0.88,
    color: 0xa0988e,
  });
  stoneMat.userData.noise = 'stone';

  const fpX = -0.58;
  const fpZ = -2.15;
  addBox(group, 0.85, 3.05, 1.85, stoneMat, fpX, 1.78, fpZ, { radius: 0.03, surface: 'stone', registry });
  addBox(group, 1.15, 0.14, 2.25, stoneMat, fpX - 0.15, 0.35, fpZ, { radius: 0.03, surface: 'stone', registry });
  addBox(group, 1.02, 0.16, 2.15, beamMat, fpX - 0.12, 1.62, fpZ, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  const fireboxMat = new THREE.MeshStandardMaterial({ color: 0x0c0908, roughness: 0.96 });
  addBox(group, 0.55, 0.95, 1.05, fireboxMat, fpX - 0.2, 0.88, fpZ, { radius: 0.01, collide: false });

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

  const fireMat = createFireShader();
  const firePlane1 = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.88), fireMat);
  firePlane1.position.set(fpX - 0.55, 0.92, fpZ);
  firePlane1.rotation.y = -Math.PI / 2;
  const firePlane2 = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.74), fireMat);
  firePlane2.position.set(fpX - 0.52, 0.88, fpZ + 0.04);
  firePlane2.rotation.y = -Math.PI / 2 + 0.22;
  group.add(firePlane1, firePlane2);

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

  const fireLight = new THREE.PointLight(0xff892b, 18, 13.0, 1.5);
  fireLight.position.set(fpX - 0.95, 1.12, fpZ);
  group.add(fireLight);
  if (registry) registry.registerLight('interior', fireLight);

  const fireState = { lit: true };
  const fireProxy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 1.05), new THREE.MeshBasicMaterial({ visible: false }));
  fireProxy.position.set(fpX - 0.52, 0.88, fpZ);
  group.add(fireProxy);
  if (registry) {
    registry.addInteractable({
      id: 'fireplace',
      kind: 'toggle',
      label: 'Stone Hearth',
      proxy: fireProxy,
      getPrompt: () => (fireState.lit ? '[E] Extinguish Fireplace' : '[E] Light Fireplace'),
      action: () => {
        fireState.lit = !fireState.lit;
        logMat.emissiveIntensity = fireState.lit ? 0.9 : 0.0;
        fireLight.userData.userOff = !fireState.lit;
        return fireState.lit ? 'Fireplace Lit' : 'Fireplace Extinguished';
      },
    });
  }

  // Two Deep Tufted Cognac-Leather Armchairs (rounded cushions + sittable!)
  const addLeatherChair = (id, x, z, rotY) => {
    const ch = new THREE.Group();
    ch.position.set(x, floorTopY, z);
    ch.rotation.y = rotY;
    const base = addBox(ch, 0.96, 0.36, 0.92, leatherMat, 0, 0.26, 0, { radius: RADIUS_CUSHION, surface: 'fabric' });
    addBox(ch, 0.72, 0.16, 0.72, leatherMat, 0, 0.48, 0.06, { radius: RADIUS_CUSHION, surface: 'fabric' });
    addBox(ch, 0.96, 0.76, 0.24, leatherMat, 0, 0.68, -0.34, { radius: RADIUS_CUSHION, surface: 'fabric' });
    addBox(ch, 0.18, 0.48, 0.88, leatherMat, -0.4, 0.52, 0.0, { radius: RADIUS_CUSHION, surface: 'fabric' });
    addBox(ch, 0.18, 0.48, 0.88, leatherMat, 0.4, 0.52, 0.0, { radius: RADIUS_CUSHION, surface: 'fabric' });
    group.add(ch);

    const col = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.9, 0.92), new THREE.MeshBasicMaterial({ visible: false }));
    col.position.set(x, floorTopY + 0.45, z);
    col.rotation.y = rotY;
    group.add(col);
    if (registry) {
      registry.addStaticCollider(col);
      // Forward vector of chair in world space is (sin(rotY), 0, cos(rotY))
      const fx = Math.sin(rotY);
      const fz = Math.cos(rotY);
      const facingYaw = Math.atan2(-fx, -fz);
      const seat = registry.addSeat({
        id,
        label: 'Leather Armchair',
        seatPos: new THREE.Vector3(x + fx * 0.08, floorTopY + 0.44, z + fz * 0.08),
        facingYaw,
        exitPos: new THREE.Vector3(x + fx * 0.88, floorTopY, z + fz * 0.88),
        proxy: [base, col],
      });
      registry.addInteractable({
        id,
        kind: 'seat',
        label: seat.label,
        proxy: [base, col],
        getPrompt: () => `[E] Sit on ${seat.label}`,
        action: () => (actions.sitOn ? actions.sitOn(seat) : 'Seated'),
      });
    }
  };
  addLeatherChair('chair_lib_1', -2.85, -1.65, Math.PI * 0.62);
  addLeatherChair('chair_lib_2', -2.65, 0.35, Math.PI * 0.34);

  // Library Oak Coffee Table + Open Book + Steaming Tea (nudged clear of stone hearth, SURF-15)
  const ctX = -2.00;
  const ctZ = -0.58;
  addBox(group, 1.32, 0.07, 0.84, beamMat, ctX, 0.72, ctZ, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  [[-0.56, -0.34], [0.56, -0.34], [-0.56, 0.34], [0.56, 0.34]].forEach(([lx, lz]) => {
    addBox(group, 0.08, 0.44, 0.08, beamMat, ctX + lx, 0.5, ctZ + lz, { radius: 0.012, collide: false, surface: 'wood' });
  });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xe9dec8, roughness: 0.9 });
  addBox(group, 0.24, 0.03, 0.32, paperMat, ctX - 0.12, 0.77, ctZ - 0.04, { radius: 0.006, collide: false, ry: 0.28, rz: 0.06 });
  addBox(group, 0.24, 0.03, 0.32, paperMat, ctX + 0.10, 0.77, ctZ + 0.02, { radius: 0.006, collide: false, ry: 0.28, rz: -0.06 });
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.02, 16), brassMat);
  tray.position.set(ctX + 0.23, 0.765, ctZ + 0.23);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.08, 12), paperMat);
  mug.position.set(ctX + 0.23, 0.815, ctZ + 0.23);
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
  teaSteam.points.position.set(ctX + 0.23, 0.86, ctZ + 0.23);
  group.add(teaSteam.points);

  // Side tables & lamps (consolidated PointLights for performance!)
  addBox(group, 0.55, 0.62, 0.55, beamMat, -3.55, 0.59, -2.15, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  addTableLamp('lamp_lib_1', -3.55, 0.9, -2.15, 6.0);
  addBox(group, 0.55, 0.62, 0.55, beamMat, -3.65, 0.59, 0.55, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  addTableLamp('lamp_lib_2', -3.65, 0.9, 0.55, 0); // emissive only
  // Placed cleanly on exposed mantel ledge (outside chimney breast face fpX - 0.425, SURF-1!)
  addTableLamp('lamp_mantel', fpX - 0.52, 1.7, fpZ - 0.72, 0);
  addBox(group, 0.16, 0.26, 0.32, brassMat, fpX - 0.52, 1.82, fpZ, { radius: 0.015, collide: false });
  addFramedPainting(fpX - 0.45, 2.38, fpZ, 1.05, 0.78, -Math.PI / 2, 1, 0);

  // -------------------------------------------------------------------------
  // Double-Leaf Concealed Floor Hatch (centered X=-3.92, Z=2.45 -> covers cutout cleanly!)
  // -------------------------------------------------------------------------
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x383d42, metalness: 0.76, roughness: 0.38 });
  steelMat.userData.noise = 'metal';
  const leafW = hatch.cutX1 - hatch.cutX0; // 1.88m
  const leafD = (hatch.cutZ1 - hatch.cutZ0) * 0.5 - 0.01; // 0.93m

  // Rim frame trim
  addBox(group, leafW + 0.12, 0.04, 0.06, beamMat, hatch.cx, floorTopY + 0.01, hatch.cutZ0 - 0.03, { radius: 0.008, collide: false });
  addBox(group, leafW + 0.12, 0.04, 0.06, beamMat, hatch.cx, floorTopY + 0.01, hatch.cutZ1 + 0.03, { radius: 0.008, collide: false });

  // North leaf hinged at Z = cutZ0
  const hatchNPivot = new THREE.Group();
  hatchNPivot.position.set(hatch.cx, floorTopY - 0.02, hatch.cutZ0);
  const hatchNSlab = addBox(hatchNPivot, leafW, 0.08, leafD, floorWoodMat, 0, 0, leafD * 0.5, {
    radius: 0.01,
    collide: false,
    surface: 'wood',
  });
  addBox(hatchNPivot, leafW - 0.06, 0.04, leafD - 0.06, steelMat, 0, -0.045, leafD * 0.5, { radius: 0.008, collide: false });
  const ringPivot = new THREE.Group();
  ringPivot.position.set(0, 0.045, leafD - 0.14);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 16), brassMat);
  ring.rotation.x = Math.PI / 2;
  ringPivot.add(ring);
  hatchNPivot.add(ringPivot);
  group.add(hatchNPivot);

  // South leaf hinged at Z = cutZ1
  const hatchSPivot = new THREE.Group();
  hatchSPivot.position.set(hatch.cx, floorTopY - 0.02, hatch.cutZ1);
  const hatchSSlab = addBox(hatchSPivot, leafW, 0.08, leafD, floorWoodMat, 0, 0, -leafD * 0.5, {
    radius: 0.01,
    collide: false,
    surface: 'wood',
  });
  addBox(hatchSPivot, leafW - 0.06, 0.04, leafD - 0.06, steelMat, 0, -0.045, -leafD * 0.5, { radius: 0.008, collide: false });
  group.add(hatchSPivot);

  let hatchDoorDef = null;
  if (registry) {
    registry.addDynamicCollider({ id: 'hatchN', mesh: hatchNSlab, group: hatchNPivot, surface: 'wood' });
    registry.addDynamicCollider({ id: 'hatchS', mesh: hatchSSlab, group: hatchSPivot, surface: 'wood' });
    hatchDoorDef = registry.addDoor({
      id: 'secretHatch',
      type: 'double_hinged',
      open: false,
      progress: 0,
      duration: 1.0,
      handlePivot: ringPivot,
      handleAxis: 'x',
      handleAngle: -0.9,
      leaves: [
        { pivot: hatchNPivot, axis: 'x', closed: 0, open: -Math.PI * 0.49, colliderId: 'hatchN' },
        { pivot: hatchSPivot, axis: 'x', closed: 0, open: Math.PI * 0.49, colliderId: 'hatchS' },
      ],
      pitch: 0.78,
      label: 'Concealed Basement Hatch',
      width: 1.84,
    });
    registry.addInteractable({
      id: 'secretHatch',
      kind: 'door',
      label: 'Concealed Basement Hatch',
      proxy: [hatchNSlab, hatchSSlab],
      getPrompt: () => (hatchDoorDef.open ? '[E] Seal Basement Hatch' : '[E] Open Basement Hatch'),
      action: () => hatchDoorDef.toggle(),
    });
  }

  // -------------------------------------------------------------------------
  // ZONE 3: COMFORTABLE LIVING SPACE (X: 0.05..4.9)
  // -------------------------------------------------------------------------
  addBox(group, 2.6, 0.025, 2.1, rugMat, 1.75, floorTopY + 0.012, -0.35, { radius: 0.008, collide: false, cast: false });

  // Plush Rounded Taupe 3-Seat Sofa (sittable on all 3 cushions!)
  const sofaMat = new THREE.MeshStandardMaterial({
    map: pbr.linenTaupe.map,
    normalMap: pbr.linenTaupe.normalMap,
    roughness: 0.92,
    color: 0xb0a28d,
  });
  sofaMat.userData.noise = 'fabric';
  const creamMat = new THREE.MeshStandardMaterial({
    map: pbr.linenCream.map,
    normalMap: pbr.linenCream.normalMap,
    roughness: 0.9,
    color: 0xe2d2bc,
  });
  creamMat.userData.noise = 'fabric';

  const sofaBase = addBox(group, 2.15, 0.36, 0.92, sofaMat, 1.55, 0.46, -1.65, { radius: RADIUS_CUSHION, surface: 'fabric', registry });
  addBox(group, 2.15, 0.68, 0.24, sofaMat, 1.55, 0.88, -2.0, { radius: RADIUS_CUSHION, surface: 'fabric', registry });
  addBox(group, 0.22, 0.48, 0.9, sofaMat, 0.56, 0.72, -1.65, { radius: RADIUS_CUSHION, surface: 'fabric', registry });
  addBox(group, 0.22, 0.48, 0.9, sofaMat, 2.54, 0.72, -1.65, { radius: RADIUS_CUSHION, surface: 'fabric', registry });
  addBox(group, 0.42, 0.38, 0.14, creamMat, 0.92, 0.78, -1.82, { radius: 0.05, collide: false, rx: 0.2, ry: 0.25, rz: 0.1 });
  addBox(group, 0.42, 0.38, 0.14, leatherMat, 2.18, 0.78, -1.82, { radius: 0.05, collide: false, rx: 0.2, ry: -0.25, rz: -0.1 });

  if (registry) {
    const sofaProxy = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.95, 0.95), new THREE.MeshBasicMaterial({ visible: false }));
    sofaProxy.position.set(1.55, 0.78, -1.62);
    group.add(sofaProxy);
    const sofaSeat = registry.addSeat({
      id: 'sofa_living',
      label: 'Living Room Sofa',
      seatPos: new THREE.Vector3(1.55, floorTopY + 0.44, -1.55),
      facingYaw: Math.PI, // face +Z across coffee table
      exitPos: new THREE.Vector3(1.55, floorTopY, -0.82),
      proxy: [sofaBase, sofaProxy],
    });
    registry.addInteractable({
      id: 'sofa_living',
      kind: 'seat',
      label: sofaSeat.label,
      proxy: [sofaBase, sofaProxy],
      getPrompt: () => '[E] Sit on Sofa',
      action: () => (actions.sitOn ? actions.sitOn(sofaSeat) : 'Seated'),
    });
  }

  // Coffee Table moved slightly forward to Z = -0.15 for generous 0.75m legroom!
  addBox(group, 1.18, 0.06, 0.60, beamMat, 1.55, 0.64, -0.15, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  [[-0.5, -0.22], [0.5, -0.22], [-0.5, 0.22], [0.5, 0.22]].forEach(([lx, lz]) => {
    addBox(group, 0.06, 0.36, 0.06, beamMat, 1.55 + lx, 0.46, -0.15 + lz, { radius: 0.01, collide: false });
  });
  addBox(group, 0.28, 0.04, 0.2, paperMat, 1.4, 0.69, -0.12, { radius: 0.006, collide: false });

  // Cozy Solid-Wood Alcove Bed (Minecraft-style Sleepable!)
  addBox(group, 1.62, 0.34, 2.1, beamMat, 3.88, 0.45, -1.85, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  const mattress = addBox(group, 1.52, 0.22, 1.98, creamMat, 3.88, 0.68, -1.85, { radius: RADIUS_CUSHION, surface: 'fabric', registry });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x675440, roughness: 0.94 });
  blanketMat.userData.noise = 'fabric';
  const blanket = addBox(group, 1.55, 0.14, 1.12, blanketMat, 3.88, 0.78, -1.35, { radius: RADIUS_CUSHION, collide: false, surface: 'fabric' });
  const headboard = addBox(group, 1.66, 0.92, 0.1, beamMat, 3.88, 0.92, -2.9, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  const p1 = addBox(group, 0.62, 0.18, 0.38, creamMat, 3.52, 0.86, -2.62, { radius: 0.065, collide: false, rx: -0.2 });
  const p2 = addBox(group, 0.62, 0.18, 0.38, creamMat, 4.24, 0.86, -2.62, { radius: 0.065, collide: false, rx: -0.2 });

  if (registry) {
    const bedProxy = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.92, 2.12), new THREE.MeshBasicMaterial({ visible: false }));
    bedProxy.position.set(3.88, 0.82, -1.85);
    group.add(bedProxy);
    const bed = registry.addBed({
      id: 'bed_living',
      label: 'Cottage Bed',
      headPos: new THREE.Vector3(3.88, floorTopY + 0.78, -2.50),
      lyingYaw: Math.PI, // looking toward +Z ceiling
      exitPos: new THREE.Vector3(2.70, floorTopY, -0.45),
      blanketMesh: blanket,
      blanketBaseY: blanket.position.y,
      proxy: [mattress, blanket, headboard, p1, p2, bedProxy],
    });
    registry.addInteractable({
      id: 'bed_living',
      kind: 'bed',
      label: bed.label,
      proxy: [mattress, blanket, headboard, p1, p2, bedProxy],
      getPrompt: () => '[E] Sleep in Bed',
      action: () => (actions.sleepIn ? actions.sleepIn(bed) : 'Sleeping…'),
    });
  }

  // Bedside & sofa lamps (shared single PointLight to cut total light count)
  addBox(group, 0.46, 0.56, 0.46, beamMat, 2.86, 0.56, -2.65, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  addTableLamp('lamp_liv_1', 2.86, 0.84, -2.65, 8.5);
  addBox(group, 0.46, 0.56, 0.46, beamMat, 0.42, 0.56, -2.65, { radius: RADIUS_FURNITURE, surface: 'wood', registry });
  addTableLamp('lamp_liv_2', 0.42, 0.84, -2.65, 0);

  // Framed paintings on Living Space walls
  addFramedPainting(3.88, 2.02, -3.65, 1.15, 0.82, 0, 0, 0);
  addFramedPainting(4.85, 1.98, -1.75, 0.95, 0.72, -Math.PI / 2, 0, 1);
  addFramedPainting(4.85, 1.98, -0.45, 0.82, 0.65, -Math.PI / 2, 1, 1);

  // Lush indoor ferns (moved away from hatch clearing!)
  addPottedPlant(0.55, floorTopY, -0.25, 0.95);
  addPottedPlant(4.42, floorTopY, 0.35, 0.85);
  addPottedPlant(-2.52, floorTopY, 3.22, 0.78);

  // Warm ambient interior fill (guarantees readable warm timber even at noon/night)
  const roomFill = new THREE.PointLight(0xffbe7a, 9.5, 13.5, 1.5);
  roomFill.position.set(1.6, 2.85, 0.6);
  group.add(roomFill);
  if (registry) registry.registerLight('interior', roomFill);

  scene.add(group);

  const toggleHatch = () => (hatchDoorDef ? hatchDoorDef.toggle() : null);

  const update = (dt, elapsed) => {
    fireMat.uniforms.uTime.value = elapsed;
    fireMat.uniforms.uIntensity.value = fireState.lit ? 1.0 : 0.0;
    embers.update(dt, 0.1, fireState.lit);
    teaSteam.update(dt, 0.08, true);
    if (fireState.lit) {
      fireLight.userData.dynamicFactor = 1.0 + Math.sin(elapsed * 8.4) * 0.14 + Math.cos(elapsed * 13.7) * 0.08;
    }
  };

  return { group, toggleHatch, update };
}
