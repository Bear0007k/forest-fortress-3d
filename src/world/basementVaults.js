import * as THREE from 'three';
import { createPlumeParticles, createWifiHoloShader } from '../shaders/customShaders.js';
import { mulberry32 } from '../utils/random.js';
import { addBox, makeMesh, RADIUS_FURNITURE, RADIUS_CRATE } from '../utils/geometry.js';

export function buildBasementVaults(scene, pbr, registry, actions = {}) {
  const group = new THREE.Group();
  group.name = 'BasementVaults';
  const rand = mulberry32(1010);
  const floorY = -6.0;

  // =========================================================================
  // 1. ZONE 6: COLD ROOM — 10-YEAR FOOD STORAGE (X: -15.8..-11.2, Z: -8.2..7.2)
  // =========================================================================
  const coolLight = new THREE.PointLight(0xd6ecff, 15, 18, 1.38);
  coolLight.position.set(-13.5, -2.9, -1.2);
  group.add(coolLight);
  if (registry) registry.registerLight('basement', coolLight);

  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4ff,
    emissive: 0xc2e2ff,
    emissiveIntensity: 0.92,
    roughness: 0.2,
  });
  stripMat.userData.noise = 'none';
  [-4.2, 0.2, 3.8].forEach((sz) => {
    addBox(group, 0.18, 0.06, 2.2, stripMat, -13.5, -2.52, sz, { radius: 0.01, collide: false, cast: false });
  });

  // Heavy Interactive Insulated Stainless Vault Door at X = -11.0, Z = 0.65..2.00 (starts CLOSED, swings wide to 1.50 rad! fixes M8)
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x8e98a0, metalness: 0.78, roughness: 0.34 });
  steelMat.userData.noise = 'metal';
  const vaultDoorPivot = new THREE.Group();
  vaultDoorPivot.position.set(-11.0, floorY, 0.67);
  const doorSlab = addBox(vaultDoorPivot, 0.22, 2.22, 1.30, steelMat, 0, 1.11, 0.65, {
    radius: 0.025,
    collide: false,
    cast: false,
    surface: 'metal',
  });
  const latchPivot = new THREE.Group();
  latchPivot.position.set(0.14, 1.08, 1.08);
  addBox(latchPivot, 0.08, 0.34, 0.07, new THREE.MeshStandardMaterial({ color: 0x202428, metalness: 0.6 }), 0, 0, 0, {
    radius: 0.012,
    collide: false,
    cast: false,
  });
  vaultDoorPivot.add(latchPivot);
  group.add(vaultDoorPivot);

  let coldDoorDef = null;
  if (registry) {
    registry.addDynamicCollider({ id: 'coldDoor', mesh: doorSlab, group: vaultDoorPivot, surface: 'metal' });
    coldDoorDef = registry.addDoor({
      id: 'coldDoor',
      type: 'hinged',
      open: false,
      progress: 0,
      duration: 0.95,
      handlePivot: latchPivot,
      handleAxis: 'x',
      handleAngle: -0.55,
      leaves: [{ pivot: vaultDoorPivot, axis: 'y', closed: 0, open: 1.50, colliderId: 'coldDoor' }],
      pitch: 0.68,
      label: '10-Year Cold Room Door',
      width: 1.30,
    });
    registry.addInteractable({
      id: 'coldDoor',
      kind: 'door',
      label: '10-Year Cold Room Door',
      proxy: doorSlab,
      getPrompt: () => (coldDoorDef.open ? '[E] Seal Cold Room Door' : '[E] Open Cold Room Door'),
      action: () => coldDoorDef.toggle(),
    });
  }

  // Digital thermostat readout panel next to vault door
  const thermCanvas = document.createElement('canvas');
  thermCanvas.width = 256;
  thermCanvas.height = 128;
  const tCtx = thermCanvas.getContext('2d', { willReadFrequently: true });
  tCtx.fillStyle = '#091118';
  tCtx.fillRect(0, 0, 256, 128);
  tCtx.strokeStyle = '#38b6ff';
  tCtx.lineWidth = 4;
  tCtx.strokeRect(4, 4, 248, 120);
  tCtx.fillStyle = '#7ad5ff';
  tCtx.font = 'bold 46px monospace';
  tCtx.fillText('2.4°C', 22, 62);
  tCtx.fillStyle = '#b4c9d8';
  tCtx.font = 'bold 20px monospace';
  tCtx.fillText('10-YR VAULT • 42% RH', 18, 102);
  const thermMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.21),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(thermCanvas) })
  );
  thermMesh.position.set(-10.8, floorY + 1.55, 0.35);
  thermMesh.rotation.y = Math.PI / 2;
  group.add(thermMesh);

  // Double-Aisle Industrial Galvanized Steel Shelving Racks
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x5c646a, metalness: 0.72, roughness: 0.42 });
  rackMat.userData.noise = 'metal';
  const jarTransforms = [];
  const jarColors = [];
  const lidTransforms = [];
  const foodPalette = [0xb87624, 0x6b222a, 0x4b5e2e, 0x9c3b20, 0xc7a35c, 0x8c5a2c, 0x3b4d3e];
  const shelfLevels = [0.68, 1.18, 1.68, 2.18, 2.68];

  const buildColdRack = (rx, rz, len, rotY) => {
    const rack = new THREE.Group();
    rack.position.set(rx, floorY, rz);
    rack.rotation.y = rotY;
    const h = 2.85;
    const d = 0.68;
    const segs = Math.max(2, Math.round(len / 2.2));
    for (let i = 0; i <= segs; i++) {
      const px = -len / 2 + (i / segs) * len;
      for (const pz of [-d / 2, d / 2]) {
        addBox(rack, 0.05, h, 0.05, rackMat, px, h / 2, pz, { radius: 0.008, collide: false, cast: false });
      }
    }
    shelfLevels.forEach((sy) => {
      addBox(rack, len, 0.035, d, rackMat, 0, sy, 0, { radius: 0.006, collide: false, cast: false });
      const cols = Math.floor(len / 0.24);
      for (let c = 0; c < cols; c++) {
        for (const zRow of [-0.17, 0.14]) {
          if (rand() < 0.08) continue;
          const jx = -len / 2 + 0.16 + c * 0.24 + (rand() - 0.5) * 0.03;
          const jh = 0.22 + rand() * 0.14;
          const jr = 0.068 + rand() * 0.022;
          const wp = new THREE.Vector3(jx, sy + 0.02 + jh * 0.5, zRow + (rand() - 0.5) * 0.04);
          wp.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
          wp.add(rack.position);
          jarTransforms.push({ pos: wp, r: jr, h: jh });
          jarColors.push(foodPalette[Math.floor(rand() * foodPalette.length)]);
          const lp = wp.clone();
          lp.y += jh * 0.5 + 0.015;
          lidTransforms.push({ pos: lp, r: jr * 0.88 });
        }
      }
    });
    group.add(rack);

    const col = new THREE.Mesh(
      new THREE.BoxGeometry(rotY === 0 ? len : d, h, rotY === 0 ? d : len),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    col.position.set(rx, floorY + h * 0.5, rz);
    group.add(col);
    if (registry) registry.addStaticCollider(col);
  };

  buildColdRack(-15.22, -2.5, 9.6, Math.PI / 2);
  buildColdRack(-11.88, -3.5, 7.6, Math.PI / 2);
  buildColdRack(-13.55, -7.85, 3.6, 0);

  const jarGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const jarMat = new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.12 });
  jarMat.userData.noise = 'none';
  const jarInst = new THREE.InstancedMesh(jarGeo, jarMat, jarTransforms.length);
  const lidGeo = new THREE.CylinderGeometry(1, 1, 0.03, 10);
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xb9b098, metalness: 0.82, roughness: 0.3 });
  const lidInst = new THREE.InstancedMesh(lidGeo, lidMat, lidTransforms.length);

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  jarTransforms.forEach((j, i) => {
    dummy.position.copy(j.pos);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(j.r, j.h, j.r);
    dummy.updateMatrix();
    jarInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(jarColors[i]);
    jarInst.setColorAt(i, cTmp);
  });
  jarInst.instanceMatrix.needsUpdate = true;
  if (jarInst.instanceColor) jarInst.instanceColor.needsUpdate = true;
  lidTransforms.forEach((l, i) => {
    dummy.position.copy(l.pos);
    dummy.scale.set(l.r, 1, l.r);
    dummy.updateMatrix();
    lidInst.setMatrixAt(i, dummy.matrix);
  });
  lidInst.instanceMatrix.needsUpdate = true;
  group.add(jarInst, lidInst);

  // Stenciled Wooden 10-Year Ration Crates
  const crateMat = new THREE.MeshStandardMaterial({
    map: pbr.crateStencils.map,
    normalMap: pbr.crateStencils.normalMap,
    roughnessMap: pbr.crateStencils.roughnessMap,
    roughness: 0.85,
  });
  crateMat.userData.noise = 'wood';
  [
    [-14.95, 0.28, -5.2], [-14.95, 0.28, -4.1], [-14.95, 0.28, -2.6],
    [-14.95, 0.28, -1.4], [-14.95, 0.28, 0.2], [-14.95, 0.28, 1.3],
    [-12.15, 0.28, -5.6], [-12.15, 0.28, -4.5], [-12.15, 0.28, -2.2],
  ].forEach(([cx, cy, cz]) => {
    addBox(group, 0.62, 0.56, 0.78, crateMat, cx, floorY + cy, cz, {
      radius: RADIUS_CRATE,
      collide: false,
      cast: false,
      ry: (rand() - 0.5) * 0.08,
    });
  });

  // Sealed bulk grain HDPE drums
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x264459, roughness: 0.5, metalness: 0.1 });
  [[-12.2, 4.2], [-12.2, 5.1], [-14.9, 4.4], [-14.9, 5.3]].forEach(([dx, dz]) => {
    const drum = makeMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.92, 14), drumMat, {
      collide: true,
      cast: false,
      receive: true,
      surface: 'metal',
      pos: [dx, floorY + 0.46, dz],
    });
    group.add(drum);
    if (registry) registry.addStaticCollider(drum);
  });

  // Ceiling Evaporator Unit + Twin Spinning Fans + Chill Mist
  addBox(group, 1.9, 0.58, 0.65, steelMat, -13.5, -2.75, -7.2, { radius: 0.03, collide: false, cast: false });
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x22262a, metalness: 0.7 });
  const fans = [];
  [-14.0, -13.0].forEach((fx) => {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.03), fanMat);
    blade.position.set(fx, -2.75, -6.85);
    fans.push(blade);
    group.add(blade);
  });
  const coldMist = createPlumeParticles(pbr.softGlow, {
    count: 55,
    color: 0xd9efff,
    size: 1.5,
    opacity: 0.14,
    spread: 3.0,
    height: 1.2,
    speed: 0.22,
  });
  coldMist.points.position.set(-13.5, floorY + 0.05, -2.5);
  group.add(coldMist.points);

  // =========================================================================
  // 2. ZONE 7: HUGE BATTERY STORAGE VAULT (X: -10.8..-0.8, Z: 7.6..12.2)
  // =========================================================================
  const battBlueGlow = new THREE.PointLight(0x2e88ff, 22, 15, 1.45);
  battBlueGlow.position.set(-6.4, -4.4, 10.6);
  group.add(battBlueGlow);
  if (registry) registry.registerLight('basement', battBlueGlow);

  const blackCabMat = new THREE.MeshStandardMaterial({
    color: 0x121519,
    roughness: 0.42,
    metalness: 0.65,
  });
  blackCabMat.userData.noise = 'metal';
  const cableOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xd9681e,
    roughness: 0.55,
    metalness: 0.25,
  });

  const makeLedFaceTexture = (seed, rows = 14) => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#0d1014';
    ctx.fillRect(0, 0, 128, 256);
    const r = mulberry32(seed);
    const rh = 256 / rows;
    for (let i = 0; i < rows; i++) {
      ctx.strokeStyle = '#20262e';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, i * rh + 3, 120, rh - 6);
      const leds = 3 + Math.floor(r() * 4);
      for (let l = 0; l < leds; l++) {
        const lx = 16 + l * 16;
        const ly = i * rh + rh * 0.5;
        ctx.fillStyle = r() > 0.14 ? '#4da6ff' : '#80e5ff';
        ctx.fillRect(lx, ly - 3, 8, 6);
      }
      if (r() > 0.45) {
        ctx.fillStyle = '#2678ff';
        ctx.fillRect(92, i * rh + rh * 0.5 - 3, 22, 6);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const ledMaterials = [];
  for (let m = 0; m < 3; m++) {
    const lTex = makeLedFaceTexture(300 + m * 71);
    const lm = new THREE.MeshStandardMaterial({
      map: lTex,
      emissiveMap: lTex,
      emissive: 0x3b96ff,
      emissiveIntensity: 2.5,
      roughness: 0.3,
      metalness: 0.4,
    });
    lm.userData.noise = 'none';
    ledMaterials.push(lm);
  }

  const addBatteryRack = (x, z, w = 0.88, h = 2.35, d = 0.92, rotY = 0, hasPipe = true) => {
    const rack = new THREE.Group();
    rack.position.set(x, floorY, z);
    rack.rotation.y = rotY;
    addBox(rack, w, h, d, blackCabMat, 0, h / 2, 0, { radius: 0.025, collide: false, cast: false });
    const faceMat = ledMaterials[Math.floor(rand() * ledMaterials.length)];
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.88), faceMat);
    face.position.set(0, h * 0.5, d * 0.5 + 0.01);
    rack.add(face);
    if (hasPipe) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, Math.max(0.2, 3.18 - h), 8), cableOrangeMat);
      pipe.position.set(0, h + Math.max(0.2, 3.18 - h) * 0.5, -0.1);
      rack.add(pipe);
    }
    group.add(rack);

    const col = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
    col.position.set(x, floorY + h * 0.5, z);
    group.add(col);
    if (registry) registry.addStaticCollider(col);
  };

  for (let i = 0; i < 6; i++) addBatteryRack(-9.8 + i * 1.15, 11.45, 0.94, 2.45, 0.88, Math.PI, true);
  for (let i = 0; i < 4; i++) addBatteryRack(-8.2 + i * 1.12, 9.55, 0.92, 2.25, 0.82, Math.PI, true);
  [-9.8, -8.3, -6.9].forEach((ix) => addBatteryRack(ix, 8.65, 1.18, 1.02, 0.78, Math.PI, false));
  addBox(group, 8.5, 0.1, 0.52, rackMat, -6.5, floorY + 3.15, 9.55, { radius: 0.01, collide: false, cast: false });
  addBox(group, 8.5, 0.1, 0.52, rackMat, -6.5, floorY + 3.15, 11.45, { radius: 0.01, collide: false, cast: false });

  // Live BMS Wall Telemetry Screen
  const bmsCanvas = document.createElement('canvas');
  bmsCanvas.width = 384;
  bmsCanvas.height = 192;
  const bCtx = bmsCanvas.getContext('2d', { willReadFrequently: true });
  const bmsTex = new THREE.CanvasTexture(bmsCanvas);
  const bmsMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshBasicMaterial({ map: bmsTex }));
  bmsMesh.position.set(-10.72, floorY + 1.85, 9.8);
  bmsMesh.rotation.y = Math.PI / 2;
  group.add(bmsMesh);

  const drawBmsScreen = (soc, netKw) => {
    bCtx.fillStyle = '#070c14';
    bCtx.fillRect(0, 0, 384, 192);
    bCtx.strokeStyle = '#2d82ff';
    bCtx.lineWidth = 4;
    bCtx.strokeRect(4, 4, 376, 184);
    bCtx.fillStyle = '#6db3ff';
    bCtx.font = 'bold 20px monospace';
    bCtx.fillText('LIFEPO4 BANK • 480 kWh', 20, 38);
    bCtx.fillStyle = '#ffffff';
    bCtx.font = 'bold 54px monospace';
    bCtx.fillText(`${soc.toFixed(1)}%`, 20, 108);
    bCtx.fillStyle = '#4de8a0';
    bCtx.font = 'bold 24px monospace';
    bCtx.fillText(`NET ${netKw >= 0 ? '+' : ''}${netKw.toFixed(1)} kW`, 20, 156);
    for (let i = 0; i < 6; i++) {
      const h = 36 + (i % 3) * 28 + Math.sin(soc + i) * 14;
      bCtx.fillStyle = '#2f8cff';
      bCtx.fillRect(250 + i * 19, 158 - h, 13, h);
    }
    bmsTex.needsUpdate = true;
  };
  drawBmsScreen(94.2, 6.2);

  // =========================================================================
  // 3. ZONE 8: PERSONAL SATELLITE WIFI COMMAND STATION (X: -0.2..7.5, Z: 7.6..12.2)
  // =========================================================================
  const satBlueLight = new THREE.PointLight(0x3a92ff, 12, 11, 1.45);
  satBlueLight.position.set(3.2, -3.9, 9.2);
  group.add(satBlueLight);
  if (registry) registry.registerLight('basement', satBlueLight);

  const deskWoodMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.62,
    color: 0x6b472b,
  });
  deskWoodMat.userData.noise = 'wood';

  addBox(group, 3.4, 0.1, 1.35, deskWoodMat, 3.2, floorY + 0.85, 10.45, { radius: RADIUS_FURNITURE, cast: false, surface: 'wood', registry });
  [[1.7, 9.9], [4.7, 9.9], [1.7, 11.0], [4.7, 11.0]].forEach(([lx, lz]) => {
    addBox(group, 0.1, 0.84, 0.1, blackCabMat, lx, floorY + 0.42, lz, { radius: 0.015, collide: false, cast: false });
  });

  // Sittable Swivel Command Chair facing the Satellite WiFi desk!
  const chairBase = new THREE.Group();
  chairBase.position.set(3.68, floorY, 9.15);
  const cStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.44, 10), blackCabMat);
  cStem.position.y = 0.22;
  const cSeat = addBox(chairBase, 0.54, 0.08, 0.52, blackCabMat, 0, 0.46, 0, { radius: 0.03, collide: false, cast: false });
  addBox(chairBase, 0.52, 0.58, 0.08, blackCabMat, 0, 0.78, -0.22, { radius: 0.03, collide: false, cast: false });
  const cCross1 = addBox(chairBase, 0.58, 0.04, 0.05, steelMat, 0, 0.04, 0, { radius: 0.01, collide: false, cast: false });
  const cCross2 = addBox(chairBase, 0.05, 0.04, 0.58, steelMat, 0, 0.04, 0, { radius: 0.01, collide: false, cast: false });
  void cCross1;
  void cCross2;
  chairBase.add(cStem);
  group.add(chairBase);

  if (registry) {
    const deskChairSeat = registry.addSeat({
      id: 'chair_wifi',
      label: 'Command Desk Chair',
      seatPos: new THREE.Vector3(3.68, floorY + 0.48, 9.15),
      facingYaw: Math.PI, // facing +Z toward laptop
      exitPos: new THREE.Vector3(3.68, floorY, 8.35),
      proxy: cSeat,
    });
    registry.addInteractable({
      id: 'chair_wifi',
      kind: 'seat',
      label: deskChairSeat.label,
      proxy: cSeat,
      getPrompt: () => '[E] Sit at Satellite Desk',
      action: () => (actions.sitOn ? actions.sitOn(deskChairSeat) : 'Seated'),
    });
  }

  // Parabolic Satellite Dish Assembly
  addBox(group, 0.68, 0.16, 0.68, deskWoodMat, 2.25, floorY + 0.98, 10.35, { radius: 0.02, collide: false, cast: false });
  const yokeMat = new THREE.MeshStandardMaterial({ color: 0x7b838a, metalness: 0.72, roughness: 0.34 });
  const yokeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 12), yokeMat);
  yokeStem.position.set(2.25, floorY + 1.24, 10.35);
  group.add(yokeStem);

  const dishPivot = new THREE.Group();
  dishPivot.position.set(2.25, floorY + 1.56, 10.35);
  const dishPts = [];
  for (let i = 0; i <= 12; i++) {
    const r = (i / 12) * 0.56;
    dishPts.push(new THREE.Vector2(r, r * r * 0.68));
  }
  const dishGeo = new THREE.LatheGeometry(dishPts, 28);
  const dishMat = new THREE.MeshStandardMaterial({ color: 0xaab2ba, metalness: 0.35, roughness: 0.52, side: THREE.DoubleSide });
  const dishSub = new THREE.Group();
  dishSub.rotation.set(-0.98, Math.PI - 0.42, 0);
  dishSub.add(new THREE.Mesh(dishGeo, dishMat));
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.18, 10), blackCabMat);
  horn.position.set(0, 0.54, 0);
  dishSub.add(horn);
  [[0.44, 0], [-0.22, 0.38], [-0.22, -0.38]].forEach(([sx, sz]) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 6), yokeMat);
    strut.position.set(sx * 0.5, 0.34, sz * 0.5);
    strut.lookAt(0, 0.54, 0);
    strut.rotateX(Math.PI / 2);
    dishSub.add(strut);
  });
  dishPivot.add(dishSub);
  group.add(dishPivot);

  // Open Interactive Laptop
  const laptopGroup = new THREE.Group();
  laptopGroup.position.set(3.68, floorY + 0.9, 10.35);
  laptopGroup.rotation.y = Math.PI - 0.24;
  laptopGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.03, 0.64), blackCabMat));
  const lapLid = new THREE.Group();
  lapLid.position.set(0, 0.015, -0.31);
  lapLid.rotation.x = -0.22;
  const lidBack = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.58, 0.025), blackCabMat);
  lidBack.position.y = 0.29;
  lapLid.add(lidBack);

  const satCanvas = document.createElement('canvas');
  satCanvas.width = 640;
  satCanvas.height = 360;
  const sCtx = satCanvas.getContext('2d', { willReadFrequently: true });
  const satTex = new THREE.CanvasTexture(satCanvas);
  satTex.colorSpace = THREE.SRGBColorSpace;
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.52), new THREE.MeshBasicMaterial({ map: satTex }));
  screenMesh.position.set(0, 0.29, 0.016);
  lapLid.add(screenMesh);
  laptopGroup.add(lapLid);
  group.add(laptopGroup);

  let pingBoost = false;
  if (registry) {
    registry.addInteractable({
      id: 'wifi_laptop',
      kind: 'toggle',
      label: 'Satellite Terminal',
      proxy: screenMesh,
      getPrompt: () => '[E] Run Satellite Ping Test',
      action: () => {
        pingBoost = true;
        drawLaptopScreen(lastElapsed);
        return 'SAT-07 Uplink OK — 22 ms • 420 Mbps Encrypted';
      },
    });
  }

  let lastElapsed = 0;
  const drawLaptopScreen = (elapsed) => {
    sCtx.drawImage(pbr.satelliteScreenCanvas, 0, 0, 640, 360);
    sCtx.fillStyle = 'rgba(6, 14, 24, 0.78)';
    sCtx.fillRect(410, 18, 212, 92);
    sCtx.strokeStyle = pingBoost ? '#4de8a0' : '#48b8ff';
    sCtx.lineWidth = 2;
    sCtx.strokeRect(410, 18, 212, 92);
    sCtx.fillStyle = '#7ad5ff';
    sCtx.font = 'bold 16px monospace';
    sCtx.fillText('SAT-07 DIRECT LINK', 424, 44);
    const ms = pingBoost ? 22 : Math.round(23 + Math.sin(elapsed * 1.4) * 2);
    sCtx.fillStyle = '#ffffff';
    sCtx.font = 'bold 18px monospace';
    sCtx.fillText(`${ms} ms  420 Mbps`, 424, 72);
    sCtx.fillStyle = '#53f2a0';
    sCtx.font = '13px monospace';
    sCtx.fillText(pingBoost ? 'PING VERIFIED • ENCR' : 'ENCRYPTED MESH • ON', 424, 96);
    satTex.needsUpdate = true;
  };
  drawLaptopScreen(0);

  const wifiMat = createWifiHoloShader();
  const wifiArcs = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.98), wifiMat);
  wifiArcs.position.set(3.55, floorY + 2.02, 10.45);
  group.add(wifiArcs);

  const linkLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(2.45, floorY + 1.92, 10.75),
      new THREE.Vector3(3.55, floorY + 2.02, 10.45),
    ]),
    new THREE.LineBasicMaterial({ color: 0x4ca8ff, transparent: true, opacity: 0.5 })
  );
  group.add(linkLine);

  scene.add(group);

  let lastUiUpdate = 0;
  const update = (dt, elapsed, telemetry) => {
    lastElapsed = elapsed;
    fans.forEach((f, i) => {
      f.rotation.z += dt * (11 + i * 1.4);
    });
    coldMist.update(dt, 0.08, true);
    ledMaterials.forEach((m, i) => {
      m.emissiveIntensity = 2.2 + Math.sin(elapsed * 2.2 + i * 1.8) * 0.45;
    });
    dishPivot.rotation.y = Math.sin(elapsed * 0.25) * 0.16;
    wifiMat.uniforms.uTime.value = elapsed;

    if (elapsed - lastUiUpdate > 0.6) {
      lastUiUpdate = elapsed;
      drawLaptopScreen(elapsed);
      if (telemetry) drawBmsScreen(telemetry.soc, telemetry.netKw);
    }
  };

  return {
    group,
    toggleColdDoor: () => (coldDoorDef ? coldDoorDef.toggle() : null),
    update,
  };
}
