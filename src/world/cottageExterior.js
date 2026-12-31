import * as THREE from 'three';
import { createPlumeParticles } from '../shaders/customShaders.js';
import { COTTAGE } from './cottageSpec.js';
import { addBox, boxGeo, makeMesh, wallWithOpenings, RADIUS_WALL, RADIUS_FURNITURE } from '../utils/geometry.js';

export function buildCottageExterior(scene, pbr, registry) {
  const group = new THREE.Group();
  group.name = 'CottageExterior';

  const extConc = pbr.cloneTiled(pbr.weatheredConcrete, 2.2, 1.4);
  const concreteMat = new THREE.MeshStandardMaterial({
    map: extConc.map,
    normalMap: extConc.normalMap,
    roughnessMap: extConc.roughnessMap,
    roughness: 0.90,
    metalness: 0.03,
    color: 0xa2a49c,
  });
  concreteMat.userData.noise = 'concrete';

  const roofBundle = pbr.cloneTiled(pbr.slateRoof, 3.6, 2.2);
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofBundle.map,
    normalMap: roofBundle.normalMap,
    roughnessMap: roofBundle.roughnessMap,
    roughness: 0.80,
    metalness: 0.08,
    color: 0x8e9390,
    side: THREE.DoubleSide,
  });
  roofMat.userData.noise = 'stone';

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2a241d,
    roughness: 0.86,
    metalness: 0.05,
  });
  darkTrimMat.userData.noise = 'wood';

  // Real physical transparent window glass (crystal-clear inside & out!)
  const realGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ab8cc,
    transparent: true,
    opacity: 0.08,
    roughness: 0.18,
    metalness: 0.05,
    reflectivity: 0.35,
    envMapIntensity: 0.35,
    emissive: 0x000000,
    emissiveIntensity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  realGlassMat.userData.noise = 'none';

  // Upper attic gable window glass (warm cozy glow)
  const atticGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffd089,
    emissive: 0xffa642,
    emissiveIntensity: 1.85,
    roughness: 0.25,
    metalness: 0.1,
  });
  atticGlassMat.userData.noise = 'none';

  const { W, D, H, T, hatch } = COTTAGE;

  // Perimeter foundation plinth beams (leaving interior hole open for hatch & spiral stairs!)
  const pH = 0.25;
  addBox(group, W + 0.36, pH, 0.72, concreteMat, 0, pH / 2, D / 2 - 0.12, { surface: 'concrete', registry });
  addBox(group, W + 0.36, pH, 0.72, concreteMat, 0, pH / 2, -D / 2 + 0.12, { surface: 'concrete', registry });
  addBox(group, 0.72, pH, D - 0.8, concreteMat, -W / 2 + 0.12, pH / 2, 0, { surface: 'concrete', registry });
  addBox(group, 0.72, pH, D - 0.8, concreteMat, W / 2 - 0.12, pH / 2, 0, { surface: 'concrete', registry });
  // Fill slab under non-hatch floor area (y 0..0.24)
  const addPlinthSlab = (x0, x1, z0, z1) => {
    const sw = x1 - x0;
    const sd = z1 - z0;
    if (sw <= 0.01 || sd <= 0.01) return;
    addBox(group, sw, 0.22, sd, concreteMat, (x0 + x1) * 0.5, 0.11, (z0 + z1) * 0.5, {
      radius: 0.01,
      collide: false,
      cast: true,
      receive: true,
      surface: 'concrete',
    });
  };
  addPlinthSlab(-5.0, 5.0, -3.8, hatch.cutZ0);
  addPlinthSlab(-5.0, 5.0, hatch.cutZ1, 3.8);
  addPlinthSlab(-5.0, hatch.cutX0, hatch.cutZ0, hatch.cutZ1);
  addPlinthSlab(hatch.cutX1, 5.0, hatch.cutZ0, hatch.cutZ1);

  // Exterior concrete perimeter walls with REAL cutouts matching cottageSpec.js (fixes M1 & M6!)
  const frontWall = wallWithOpenings(W, H, T, COTTAGE.frontOpenings, concreteMat, { surface: 'concrete', registry });
  frontWall.position.set(0, 0, 3.975);
  group.add(frontWall);

  const backWall = wallWithOpenings(W, H, T, COTTAGE.backOpenings, concreteMat, { surface: 'concrete', registry });
  backWall.position.set(0, 0, -3.975);
  group.add(backWall);

  const innerSideLen = D - T * 2;
  const leftWall = wallWithOpenings(innerSideLen, H, T, COTTAGE.leftOpenings, concreteMat, { surface: 'concrete', registry });
  leftWall.position.set(-5.175, 0, 0);
  leftWall.rotation.y = -Math.PI / 2;
  group.add(leftWall);

  const rightWall = wallWithOpenings(innerSideLen, H, T, COTTAGE.rightOpenings, concreteMat, { surface: 'concrete', registry });
  rightWall.position.set(5.175, 0, 0);
  rightWall.rotation.y = -Math.PI / 2;
  group.add(rightWall);

  // Front doorway timber jambs & threshold bridging exterior concrete to interior wood
  const doorOpening = COTTAGE.frontOpenings[0];
  addBox(group, 0.08, 2.22, 0.56, darkTrimMat, doorOpening.x0 + 0.02, 1.38, 3.96, { radius: 0.01, surface: 'wood', registry });
  addBox(group, 0.08, 2.22, 0.56, darkTrimMat, doorOpening.x1 - 0.02, 1.38, 3.96, { radius: 0.01, surface: 'wood', registry });
  addBox(group, 1.36, 0.08, 0.56, darkTrimMat, 0.80, 2.48, 3.96, { radius: 0.01, surface: 'wood', registry });
  addBox(group, 1.34, 0.06, 0.62, darkTrimMat, 0.80, 0.26, 3.96, { radius: 0.01, surface: 'wood', registry });

  // Beveled Steep Gable Roof Prism matching full COTTAGE.W (±5.40) (SURF-4!)
  const halfSpan = 5.40;
  const ridgeH = 3.12;
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-halfSpan, 0);
  gableShape.lineTo(halfSpan, 0);
  gableShape.lineTo(0, ridgeH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 8.6,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  gableGeo.translate(0, 0, -4.3);
  const gableMesh = makeMesh(gableGeo, concreteMat, {
    collide: true,
    cast: true,
    receive: true,
    surface: 'concrete',
    pos: [0, 4.18, 0],
  });
  group.add(gableMesh);
  if (registry) registry.addStaticCollider(gableMesh);

  // Clean eave soffit filler beneath roof slopes
  addBox(group, 11.2, 0.24, 8.8, darkTrimMat, 0, 4.12, 0, { radius: RADIUS_WALL, surface: 'wood', registry });

  // Main Pitched Mossy Slate Roof Slopes meeting cleanly at apex and overhanging walls past ±5.85 (SURF-4)
  const roofAngle = Math.atan2(ridgeH, halfSpan);
  const horizRun = halfSpan + 0.45;
  const slopeLen = Math.hypot(horizRun, horizRun * (ridgeH / halfSpan));
  const apexY = 4.18 + ridgeH + 0.11;
  const midX = Math.cos(roofAngle) * slopeLen * 0.5;
  const midY = apexY - Math.sin(roofAngle) * slopeLen * 0.5;
  const slopeLeft = addBox(group, slopeLen, 0.22, 9.7, roofMat, -midX, midY, 0, {
    radius: 0.025,
    surface: 'stone',
    rz: roofAngle,
    registry,
  });
  const slopeRight = addBox(group, slopeLen, 0.22, 9.7, roofMat, midX, midY, 0, {
    radius: 0.025,
    surface: 'stone',
    rz: -roofAngle,
    registry,
  });
  // Ridge cap beam sealing apex cleanly
  addBox(group, 0.34, 0.24, 9.8, darkTrimMat, 0, 7.36, 0, { radius: 0.05, surface: 'stone', registry });
  void slopeLeft;
  void slopeRight;

  // Lower Front Covered Porch Roof & Weathered Timber Posts + Entry Step
  addBox(group, 11.3, 0.18, 2.25, roofMat, 0, 2.95, 4.95, { radius: 0.025, rx: 0.24, surface: 'stone', registry });
  // Front Porch Deck (top at Y = 0.28 matching cottage floor!)
  addBox(group, 10.6, 0.28, 1.9, darkTrimMat, 0, 0.14, 4.95, { radius: RADIUS_WALL, surface: 'wood', registry });
  // Wide Porch Entry Step for effortless human walk-up (courtyard 0.05 -> step 0.14 -> porch 0.28)
  addBox(group, 3.0, 0.14, 0.56, concreteMat, 0.8, 0.07, 6.18, { radius: 0.02, surface: 'concrete', registry });
  [-4.6, -1.6, 2.2, 4.6].forEach((px) => {
    addBox(group, 0.18, 2.65, 0.18, darkTrimMat, px, 1.55, 5.65, { radius: 0.02, surface: 'wood', registry });
  });

  // Tall Weathered Concrete Chimney anchored solidly into roof
  addBox(group, 1.05, 4.1, 1.05, concreteMat, 2.2, 6.55, -0.4, { radius: 0.03, surface: 'concrete', registry });
  addBox(group, 1.32, 0.20, 1.32, concreteMat, 2.2, 8.66, -0.4, { radius: 0.03, surface: 'concrete', registry });
  const chimneySmoke = createPlumeParticles(pbr.softGlow, {
    count: 34,
    color: 0xaab4bd,
    size: 1.65,
    opacity: 0.20,
    spread: 0.35,
    height: 4.8,
    speed: 0.55,
  });
  chimneySmoke.points.position.set(2.2, 8.76, -0.4);
  group.add(chimneySmoke.points);

  // Real recessed window builder bridging exterior concrete to interior wood
  const addWindowAssembly = (x, y, z, w, h, rotY = 0, glassMat = realGlassMat, crooked = false, solidPane = true) => {
    const win = new THREE.Group();
    win.position.set(x, y, z);
    win.rotation.y = rotY;
    const depth = 0.54; // spans exterior concrete (0.45) + interior lining (0.06)

    // 4-sided perimeter jamb box
    addBox(win, w + 0.14, 0.08, depth, darkTrimMat, 0, h * 0.5 + 0.02, 0, { radius: 0.01, collide: false, surface: 'wood' });
    addBox(win, w + 0.14, 0.08, depth, darkTrimMat, 0, -h * 0.5 - 0.02, 0, { radius: 0.01, collide: false, surface: 'wood' });
    addBox(win, 0.08, h, depth, darkTrimMat, -w * 0.5 - 0.02, 0, 0, { radius: 0.01, collide: false, surface: 'wood' });
    addBox(win, 0.08, h, depth, darkTrimMat, w * 0.5 + 0.02, 0, 0, { radius: 0.01, collide: false, surface: 'wood' });

    // Mullion cross bars
    addBox(win, 0.055, h, 0.07, darkTrimMat, 0, 0, 0.04, { radius: 0.008, collide: false });
    addBox(win, w, 0.055, 0.07, darkTrimMat, 0, 0, 0.04, { radius: 0.008, collide: false });

    // Transparent glass pane (solid collider so player can't jump through windows!)
    const pane = makeMesh(boxGeo(w, h, 0.03, 0), glassMat, {
      collide: solidPane,
      cast: false,
      receive: false,
      surface: 'concrete',
    });
    win.add(pane);
    if (registry && solidPane) registry.addStaticCollider(pane);

    // Exterior stone sill
    addBox(win, w + 0.34, 0.10, 0.24, concreteMat, 0, -h * 0.5 - 0.06, 0.26, { radius: 0.02, collide: false, surface: 'concrete' });

    if (crooked) {
      addBox(win, 0.32, h, 0.05, darkTrimMat, -w * 0.5 - 0.24, 0, 0.27, { radius: 0.01, collide: false, rz: 0.06 });
      addBox(win, 0.32, h, 0.05, darkTrimMat, w * 0.5 + 0.24, -0.02, 0.27, { radius: 0.01, collide: false, rz: -0.09 });
    }
    group.add(win);
  };

  // Front Ground Floor REAL See-Through Windows (exact match to COTTAGE.frontOpenings)
  addWindowAssembly(-2.7, 1.85, 3.96, 1.35, 1.15, 0, realGlassMat, true);
  addWindowAssembly(2.6, 1.85, 3.96, 1.65, 1.15, 0, realGlassMat, true);
  addWindowAssembly(4.05, 1.85, 3.96, 0.85, 1.15, 0, realGlassMat, false);
  // Back Living REAL Forest-View Window (exact match to COTTAGE.backOpenings)
  addWindowAssembly(1.85, 1.95, -3.96, 1.42, 1.26, Math.PI, realGlassMat, false);
  // Side REAL Windows (exact match to COTTAGE.leftOpenings / rightOpenings)
  addWindowAssembly(-5.16, 1.85, 2.45, 1.15, 1.15, -Math.PI / 2, realGlassMat, true);
  addWindowAssembly(5.16, 1.85, 1.40, 1.40, 1.15, Math.PI / 2, realGlassMat, true);

  // Clean Front Gable Attic Windows (replaces protruding attic box & buried dormer — fixes M4 & M5!)
  const addAtticWindow = (x, y, z, w, h) => {
    const win = new THREE.Group();
    win.position.set(x, y, z);
    addBox(win, w + 0.16, h + 0.16, 0.14, darkTrimMat, 0, 0, 0, { radius: 0.015, collide: false });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), atticGlassMat);
    pane.position.z = 0.08;
    win.add(pane);
    addBox(win, 0.06, h, 0.06, darkTrimMat, 0, 0, 0.09, { radius: 0.008, collide: false });
    addBox(win, w, 0.06, 0.06, darkTrimMat, 0, 0, 0.09, { radius: 0.008, collide: false });
    addBox(win, w + 0.28, 0.09, 0.24, concreteMat, 0, -h * 0.5 - 0.07, 0.06, { radius: 0.02, collide: false });
    group.add(win);
  };
  // Verify inside gable triangle: at |x|=1.18, roof height = 4.18 + 3.12*(1 - 1.68/4.85) = 6.22 -> top 5.56 fits cleanly!
  addAtticWindow(-1.18, 5.02, 4.35, 0.96, 1.05);
  addAtticWindow(1.18, 5.02, 4.35, 0.92, 0.96);

  // Exterior creeping moss/ivy foliage cards flush against concrete façade
  const ivyCardMat = new THREE.MeshStandardMaterial({
    map: pbr.pineBough,
    alphaTest: 0.45,
    alphaToCoverage: false,
    side: THREE.DoubleSide,
    roughness: 0.94,
    color: 0x3f623e,
  });
  ivyCardMat.userData.noise = 'none';
  [
    [-4.3, 3.25, 4.24, 1.6, 1.1],
    [-3.1, 3.85, 4.24, 1.4, 0.95],
    [0.2, 3.85, 4.24, 1.35, 0.95],
    [3.9, 3.35, 4.24, 1.4, 0.95],
    [-0.1, 6.25, 4.39, 1.2, 0.95],
  ].forEach(([mx, my, mz, sx, sy]) => {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), ivyCardMat);
    card.position.set(mx, my, mz);
    card.rotation.z = Math.PI + mx * 0.07;
    group.add(card);
  });

  // Cool moonlight rim washing cottage & pines (+ rear fill so trees outside living room window read at night)
  const moonRim = new THREE.PointLight(0x6490be, 32, 34, 1.4);
  moonRim.position.set(-7.5, 11.5, 2.8);
  const rearMoonFill = new THREE.PointLight(0x5d88b5, 18, 22, 1.4);
  rearMoonFill.position.set(1.85, 3.4, -7.8);
  group.add(moonRim, rearMoonFill);
  if (registry) {
    registry.registerLight('exterior', moonRim);
    registry.registerLight('exterior', rearMoonFill);
  }

  // Heavy Disguised Timber-Faced Armored Front Door (hinge at X=0.17, swings INWARD into cottage!)
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(0.17, 0.28, 3.92);
  const doorMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.78,
    color: 0x523c2c,
  });
  doorMat.userData.noise = 'wood';

  const doorLeaf = addBox(frontDoorPivot, 1.26, 2.18, 0.11, doorMat, 0.63, 1.09, 0, {
    radius: RADIUS_FURNITURE,
    collide: false,
    cast: true,
    receive: true,
    surface: 'wood',
  });
  // Animated dual lever handles (exterior & interior)
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29a56, metalness: 0.85, roughness: 0.26 });
  brassMat.userData.noise = 'metal';
  const handlePivot = new THREE.Group();
  handlePivot.position.set(1.06, 1.0, 0);
  const leverOut = addBox(handlePivot, 0.15, 0.032, 0.032, brassMat, -0.055, 0, 0.095, { radius: 0.008, collide: false });
  const leverIn = addBox(handlePivot, 0.15, 0.032, 0.032, brassMat, -0.055, 0, -0.095, { radius: 0.008, collide: false });
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.21, 8), brassMat);
  spindle.rotation.x = Math.PI / 2;
  handlePivot.add(spindle);
  void leverOut;
  void leverIn;
  frontDoorPivot.add(handlePivot);
  group.add(frontDoorPivot);

  let frontDoorDef = null;
  if (registry) {
    registry.addDynamicCollider({ id: 'frontDoor', mesh: doorLeaf, group: frontDoorPivot, surface: 'wood' });
    frontDoorDef = registry.addDoor({
      id: 'frontDoor',
      type: 'hinged',
      open: false,
      progress: 0,
      duration: 0.85,
      handlePivot,
      handleAxis: 'z',
      handleAngle: -0.58,
      leaves: [{ pivot: frontDoorPivot, axis: 'y', closed: 0, open: 1.48, colliderId: 'frontDoor' }],
      pitch: 0.88,
      label: 'Armored Front Door',
      width: 1.26,
    });
    registry.addInteractable({
      id: 'frontDoor',
      kind: 'door',
      label: 'Armored Front Door',
      proxy: doorLeaf,
      getPrompt: () => (frontDoorDef.open ? '[E] Close Front Door' : '[E] Open Front Door'),
      action: () => frontDoorDef.toggle(),
    });
  }

  // Warm porch bounce light spilling out onto front yard & gate
  const porchGlow = new THREE.PointLight(0xff9f40, 26, 17, 1.6);
  porchGlow.position.set(0.75, 2.25, 5.2);
  group.add(porchGlow);
  if (registry) registry.registerLight('exterior', porchGlow);

  // Exterior camouflaged micro satellite dish ANCHORED directly on roof slope (fixes M13!)
  const dishX = -2.6;
  const dishZ = -1.5;
  const slopeYAtDish = 4.18 + 3.12 * (1 - Math.abs(dishX) / 5.40) + 0.08;
  const canopyDishGroup = new THREE.Group();
  canopyDishGroup.position.set(dishX, slopeYAtDish, dishZ);
  const dishMat = new THREE.MeshStandardMaterial({ color: 0x3b4244, roughness: 0.45, metalness: 0.65, side: THREE.DoubleSide });
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 10), dishMat);
  flange.position.y = 0.02;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 8), dishMat);
  mast.position.y = 0.48;
  const smallDish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.35), dishMat);
  smallDish.rotation.x = Math.PI * 0.72;
  smallDish.position.set(0, 0.95, 0);
  canopyDishGroup.add(flange, mast, smallDish);
  group.add(canopyDishGroup);

  scene.add(group);

  const toggleFrontDoor = () => (frontDoorDef ? frontDoorDef.toggle() : null);

  const update = (dt, elapsed, weather) => {
    chimneySmoke.update(dt, weather === 'rain' ? 2.6 : 1.0, true);
    const flick = 1 + Math.sin(elapsed * 7.2) * 0.05 + Math.cos(elapsed * 11.4) * 0.04;
    porchGlow.userData.dynamicFactor = (weather === 'noon' ? 0.45 : 1.0) * flick;
    // Keep glass crystal-clear; interior lights shine naturally through!
    realGlassMat.emissiveIntensity = 0.0;
    atticGlassMat.emissiveIntensity = weather === 'noon' ? 0.25 : 1.85;
  };

  return { group, toggleFrontDoor, update };
}
