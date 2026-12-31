import * as THREE from 'three';
import { createWaterfallShader, createStreamShader, createPlumeParticles } from '../shaders/customShaders.js';
import { addBox, makeMesh, RADIUS_WALL } from '../utils/geometry.js';

export function buildSelfSufficiency(scene, pbr, getTerrainHeight, registry) {
  const group = new THREE.Group();
  group.name = 'SelfSufficiencySystems';

  const concBundle = pbr.cloneTiled(pbr.weatheredConcrete, 2.0, 1.0);
  const concMat = new THREE.MeshStandardMaterial({
    map: concBundle.map,
    normalMap: concBundle.normalMap,
    roughness: 0.88,
    color: 0x8e958f,
  });
  concMat.userData.noise = 'concrete';

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x3b444b,
    metalness: 0.72,
    roughness: 0.36,
  });
  darkSteelMat.userData.noise = 'metal';

  // =========================================================================
  // 1. SMALL DAM ENERGY SYSTEM (X: -22, Z: -4.2) — Fixed water alignment (M14!)
  // =========================================================================
  const damGroup = new THREE.Group();
  damGroup.position.set(-22, 0, -4.2);

  // Concrete weir extended down to Y=-2.85 (below riverbed -2.58m), notched at X:[-3.4..+3.4] for Y=+0.72 spillway crest (SURF-3)
  addBox(damGroup, 6.8, 3.57, 1.45, concMat, 0, -1.065, 0, { radius: RADIUS_WALL, surface: 'concrete', registry });
  [-4.4, 4.4].forEach((wx) => {
    addBox(damGroup, 2.0, 4.35, 1.45, concMat, wx, -0.675, 0, { radius: RADIUS_WALL, surface: 'concrete', registry });
  });
  [-5.2, 5.2].forEach((ax) => {
    addBox(damGroup, 1.4, 4.85, 2.8, concMat, ax, -0.25, 0.4, { radius: 0.03, surface: 'concrete', registry });
  });

  // Animated fog-aware GLSL waterfall cascading cleanly in front of weir spillway face (Z_local > 0.725!)
  const waterfallMat = createWaterfallShader();
  const wfPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 2.52), waterfallMat);
  wfPlane.position.set(0, -0.48, 0.96);
  wfPlane.rotation.x = -0.17;
  damGroup.add(wfPlane);

  const streamMat = createStreamShader();
  // Upper reservoir sits neatly behind weir crest (Z < -0.7, Y = 0.72)
  const upperPool = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 13.5), streamMat);
  upperPool.rotation.x = -Math.PI / 2;
  upperPool.position.set(0, 0.72, -7.45);
  // Lower plunge pool starts cleanly in front of weir (Z > +0.9, Y = -1.68 -> no terrain z-fight!)
  const lowerPool = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 17.5), streamMat);
  lowerPool.rotation.x = -Math.PI / 2;
  lowerPool.position.set(0, -1.68, 9.75);
  damGroup.add(upperPool, lowerPool);

  const wfMist = createPlumeParticles(pbr.softGlow, {
    count: 65,
    color: 0xd0e2f0,
    size: 0.95,
    opacity: 0.18,
    spread: 6.0,
    height: 2.2,
    speed: 0.55,
  });
  wfMist.points.position.set(0, -1.62, 1.35);
  damGroup.add(wfMist.points);

  addBox(damGroup, 2.6, 2.1, 2.4, concMat, 4.5, -0.9, 2.1, { radius: 0.03, surface: 'concrete', registry });
  const penstock = makeMesh(new THREE.CylinderGeometry(0.28, 0.28, 2.8, 12), darkSteelMat, {
    collide: true,
    surface: 'metal',
    pos: [3.8, -0.3, 1.0],
    rot: [Math.PI * 0.44, 0, 0],
  });
  damGroup.add(penstock);
  if (registry) registry.addStaticCollider(penstock);

  const damLight = new THREE.PointLight(0x9ac0de, 38, 24, 1.3);
  damLight.position.set(0, 2.5, 6.2);
  damGroup.add(damLight);
  if (registry) registry.registerLight('exterior', damLight);
  group.add(damGroup);

  // =========================================================================
  // 2. WINDMILL (X: +23, Z: -20)
  // =========================================================================
  const windY = getTerrainHeight(23, -20);
  const windGroup = new THREE.Group();
  windGroup.position.set(23, windY, -20);

  const whiteSteel = new THREE.MeshStandardMaterial({
    color: 0xbac6cf,
    metalness: 0.45,
    roughness: 0.42,
  });
  whiteSteel.userData.noise = 'metal';
  const tower = makeMesh(new THREE.CylinderGeometry(0.32, 0.72, 24, 16), whiteSteel, {
    collide: true,
    cast: true,
    receive: true,
    surface: 'metal',
    pos: [0, 12, 0],
  });
  windGroup.add(tower);
  if (registry) registry.addStaticCollider(tower);

  const pad = makeMesh(new THREE.CylinderGeometry(2.2, 2.5, 0.85, 12), concMat, {
    collide: true,
    surface: 'concrete',
    pos: [0, 0.05, 0],
  });
  windGroup.add(pad);
  if (registry) registry.addStaticCollider(pad);

  addBox(windGroup, 1.1, 1.1, 2.8, whiteSteel, 0, 24.1, 0.2, { radius: 0.14, collide: false });
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b2f })
  );
  beacon.position.set(0, 24.9, -0.6);
  windGroup.add(beacon);

  const rotorHub = new THREE.Group();
  rotorHub.position.set(0, 24.1, 1.65);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 14), whiteSteel);
  nose.rotation.x = Math.PI / 2;
  rotorHub.add(nose);
  for (let i = 0; i < 3; i++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 7.6, 0.12), whiteSteel);
    blade.position.y = 3.9;
    blade.rotation.y = 0.14;
    bladePivot.add(blade);
    rotorHub.add(bladePivot);
  }
  windGroup.add(rotorHub);

  const windLight = new THREE.PointLight(0x9abbd6, 44, 34, 1.3);
  windLight.position.set(-5.5, 23, 8);
  windGroup.add(windLight);
  if (registry) registry.registerLight('exterior', windLight);
  group.add(windGroup);

  // =========================================================================
  // 3. SOLAR ENERGY ARRAY (X: +17, Z: -13) — Per-strut terrain height (fixes M14!)
  // =========================================================================
  const solarTex = pbr.cloneTiled(pbr.solarPanels, 2, 1);
  const solarCellMat = new THREE.MeshStandardMaterial({
    map: solarTex.map,
    normalMap: solarTex.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: solarTex.roughnessMap,
    roughness: 0.36,
    metalness: 0.45,
    color: 0xbcd0f0,
  });
  solarCellMat.userData.noise = 'none';

  const solarGroup = new THREE.Group();
  const baseSX = 17;
  const baseSZ = -13;
  const baseSolarY = getTerrainHeight(baseSX, baseSZ);

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const wx = baseSX + (col - 1) * 2.45;
      const wz = baseSZ + (row - 0.5) * 2.55;
      const groundY = getTerrainHeight(wx, wz);
      const topY = groundY + 1.25;
      const strutH = 1.45; // embeds 0.20m firmly below exact slope height!
      const strut = makeMesh(new THREE.CylinderGeometry(0.06, 0.08, strutH, 8), darkSteelMat, {
        collide: true,
        cast: true,
        surface: 'metal',
        pos: [wx, groundY + strutH * 0.5 - 0.20, wz],
      });
      solarGroup.add(strut);
      if (registry) registry.addStaticCollider(strut);

      const panelFrame = new THREE.Group();
      panelFrame.position.set(wx, topY, wz);
      panelFrame.rotation.x = 0.52;
      addBox(panelFrame, 2.25, 0.08, 1.55, darkSteelMat, 0, 0, 0, { radius: 0.012, surface: 'metal', registry });
      const cell = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 1.42), solarCellMat);
      cell.rotation.x = -Math.PI / 2;
      cell.position.y = 0.048;
      panelFrame.add(cell);
      solarGroup.add(panelFrame);
    }
  }
  const solarLight = new THREE.PointLight(0x9bc4ee, 38, 18, 1.35);
  solarLight.position.set(baseSX, baseSolarY + 4.8, baseSZ + 4.8);
  solarGroup.add(solarLight);
  if (registry) registry.registerLight('exterior', solarLight);
  group.add(solarGroup);

  // =========================================================================
  // 4. RAINWATER HARVESTING COMPLEX (X: -12.5, Z: +3.5)
  // =========================================================================
  const rainY = getTerrainHeight(-12.5, 3.5);
  const rainGroup = new THREE.Group();
  rainGroup.position.set(-12.5, rainY, 3.5);

  const tankMat = new THREE.MeshStandardMaterial({
    map: pbr.corrugatedSteel.map,
    normalMap: pbr.corrugatedSteel.normalMap,
    roughnessMap: pbr.corrugatedSteel.roughnessMap,
    roughness: 0.45,
    metalness: 0.62,
    color: 0x768690,
  });
  tankMat.userData.noise = 'metal';

  addBox(rainGroup, 4.4, 0.55, 5.2, concMat, 0, 0.05, 0, { radius: 0.03, surface: 'concrete', registry });
  [-1.2, 1.25].forEach((tz, i) => {
    const rad = i === 0 ? 1.15 : 0.92;
    const h = i === 0 ? 2.45 : 2.05;
    const tank = makeMesh(new THREE.CylinderGeometry(rad, rad, h, 24), tankMat, {
      collide: true,
      cast: true,
      receive: true,
      surface: 'metal',
      pos: [0, 0.32 + h / 2, tz],
    });
    rainGroup.add(tank);
    if (registry) registry.addStaticCollider(tank);
    const domeCap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.85, rad + 0.04, 0.18, 24), darkSteelMat);
    domeCap.position.set(0, 0.32 + h + 0.09, tz);
    rainGroup.add(domeCap);
  });
  const manPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 10), darkSteelMat);
  manPipe.rotation.x = Math.PI / 2;
  manPipe.position.set(1.25, 0.72, 0.0);
  rainGroup.add(manPipe);

  const rainLight = new THREE.PointLight(0x9ac0d8, 32, 15, 1.35);
  rainLight.position.set(-3.2, 3.5, 2.8);
  rainGroup.add(rainLight);
  if (registry) registry.registerLight('exterior', rainLight);
  group.add(rainGroup);

  // =========================================================================
  // 5. BIOGAS DIGESTER DOME (X: +14.5, Z: +4.5)
  // =========================================================================
  const bioY = getTerrainHeight(14.5, 4.5);
  const bioGroup = new THREE.Group();
  bioGroup.position.set(14.5, bioY, 4.5);

  const bioBase = makeMesh(new THREE.CylinderGeometry(2.1, 2.25, 1.15, 24), concMat, {
    collide: true,
    surface: 'concrete',
    pos: [0, 0.28, 0],
  });
  bioGroup.add(bioBase);
  if (registry) registry.addStaticCollider(bioBase);

  const domeMat = new THREE.MeshStandardMaterial({
    map: pbr.biogasSteel.map,
    normalMap: pbr.biogasSteel.normalMap,
    roughnessMap: pbr.biogasSteel.roughnessMap,
    roughness: 0.56,
    metalness: 0.52,
    color: 0xb8a898,
  });
  domeMat.userData.noise = 'metal';
  const dome = makeMesh(new THREE.SphereGeometry(2.05, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), domeMat, {
    collide: true,
    cast: true,
    receive: true,
    surface: 'metal',
    pos: [0, 0.82, 0],
  });
  bioGroup.add(dome);
  if (registry) registry.addStaticCollider(dome);

  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.35, 12), concMat);
  chute.position.set(-2.15, 0.85, 0.4);
  chute.rotation.z = 0.25;
  const gasPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 10), darkSteelMat);
  gasPipe.position.set(0, 3.0, 0);
  bioGroup.add(chute, gasPipe);

  const bioLight = new THREE.PointLight(0xe6b078, 38, 16, 1.35);
  bioLight.position.set(-3.2, 3.4, 3.8);
  bioGroup.add(bioLight);
  if (registry) registry.registerLight('exterior', bioLight);
  group.add(bioGroup);

  scene.add(group);

  const update = (dt, elapsed, weather) => {
    waterfallMat.uniforms.uTime.value = elapsed;
    waterfallMat.uniforms.uIntensity.value = weather === 'rain' ? 1.65 : 1.0;
    streamMat.uniforms.uTime.value = elapsed;
    wfMist.update(dt, weather === 'rain' ? 2.1 : 0.8, true);

    const rpmSpeed = weather === 'rain' ? 2.6 : 1.15;
    rotorHub.rotation.z -= dt * rpmSpeed;
    beacon.visible = Math.sin(elapsed * 3.1) > -0.2;
  };

  return { group, update };
}
