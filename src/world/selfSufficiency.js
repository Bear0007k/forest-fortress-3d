import * as THREE from 'three';
import { createWaterfallShader, createStreamShader, createPlumeParticles } from '../shaders/customShaders.js';

export function buildSelfSufficiency(scene, pbr, getTerrainHeight) {
  const group = new THREE.Group();
  group.name = 'SelfSufficiencySystems';

  const concBundle = pbr.cloneTiled(pbr.weatheredConcrete, 2.0, 1.0);
  const concMat = new THREE.MeshStandardMaterial({
    map: concBundle.map,
    normalMap: concBundle.normalMap,
    roughness: 0.88,
    color: 0x8e958f,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x3b444b,
    metalness: 0.72,
    roughness: 0.36,
  });

  // =========================================================================
  // 1. SMALL DAM ENERGY SYSTEM (X: -22, Z: -4.2) — Western Forest Ravine
  // =========================================================================
  const damGroup = new THREE.Group();
  damGroup.position.set(-22, 0, -4.2);

  // Mossy concrete weir wall spanning the stream gorge
  const weir = new THREE.Mesh(new THREE.BoxGeometry(10.8, 3.6, 1.45), concMat);
  weir.position.set(0, -0.3, 0);
  weir.castShadow = true;
  weir.receiveShadow = true;
  damGroup.add(weir);
  // Concrete abutment flanks
  [-5.2, 5.2].forEach((ax) => {
    const abut = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.4, 2.8), concMat);
    abut.position.set(ax, 0.1, 0.4);
    damGroup.add(abut);
  });

  // Animated GLSL Cascading Waterfall
  const waterfallMat = createWaterfallShader();
  const wfPlane = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 3.1), waterfallMat);
  wfPlane.position.set(0, -0.45, 0.82);
  wfPlane.rotation.x = -0.14;
  damGroup.add(wfPlane);

  // Upper reservoir & lower plunge stream shaders
  const streamMat = createStreamShader();
  const upperPool = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 16), streamMat);
  upperPool.rotation.x = -Math.PI / 2;
  upperPool.position.set(0, 1.05, -8.5);
  const lowerPool = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 22), streamMat);
  lowerPool.rotation.x = -Math.PI / 2;
  lowerPool.position.set(0, -1.85, 11.8);
  damGroup.add(upperPool, lowerPool);

  // Rising frothy waterfall mist
  const wfMist = createPlumeParticles(pbr.softGlow, {
    count: 65,
    color: 0xd0e2f0,
    size: 0.95,
    opacity: 0.18,
    spread: 6.2,
    height: 2.2,
    speed: 0.55,
  });
  wfMist.points.position.set(0, -1.7, 1.35);
  damGroup.add(wfMist.points);

  // Micro-hydro concrete powerhouse box & steel penstock pipe
  const hydroHouse = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 2.4), concMat);
  hydroHouse.position.set(4.5, -0.9, 2.1);
  const penstock = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.8, 12), darkSteelMat);
  penstock.rotation.x = Math.PI * 0.44;
  penstock.position.set(3.8, -0.3, 1.0);
  damGroup.add(hydroHouse, penstock);

  // Subtle moonlight highlight so waterfall cascade glistens beautifully in night view!
  const damLight = new THREE.PointLight(0x9ac0de, 38, 22, 1.3);
  damLight.position.set(0, 2.5, 6.2);
  damGroup.add(damLight);
  group.add(damGroup);

  // =========================================================================
  // 2. WINDMILL (X: +23, Z: -20) — Towering Above Northeast Pine Ridge
  // =========================================================================
  const windY = getTerrainHeight(23, -20);
  const windGroup = new THREE.Group();
  windGroup.position.set(23, windY, -20);

  const whiteSteel = new THREE.MeshStandardMaterial({
    color: 0xbac6cf,
    metalness: 0.45,
    roughness: 0.42,
  });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.72, 24, 16), whiteSteel);
  tower.position.y = 12;
  tower.castShadow = true;
  windGroup.add(tower);

  // Base concrete pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.6, 12), concMat);
  pad.position.y = 0.1;
  windGroup.add(pad);

  // Nacelle & aviation red beacon
  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 2.8), whiteSteel);
  nacelle.position.set(0, 24.1, 0.2);
  windGroup.add(nacelle);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b2f })
  );
  beacon.position.set(0, 24.9, -0.6);
  windGroup.add(beacon);

  // 3-Blade Spinning Rotor Hub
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

  // Soft rim illumination so windmill stands out against midnight ridge sky
  const windLight = new THREE.PointLight(0x9abbd6, 48, 34, 1.3);
  windLight.position.set(-5.5, 23, 8);
  windGroup.add(windLight);
  group.add(windGroup);

  // =========================================================================
  // 3. SOLAR ENERGY ARRAY (X: +17, Z: -13) — Hidden Rocky Clearing Outcrop
  // =========================================================================
  const solarY = getTerrainHeight(17, -13);
  const solarGroup = new THREE.Group();
  solarGroup.position.set(17, solarY, -13);

  const solarTex = pbr.cloneTiled(pbr.solarPanels, 2, 1);
  const solarCellMat = new THREE.MeshStandardMaterial({
    map: solarTex.map,
    normalMap: solarTex.normalMap,
    roughnessMap: solarTex.roughnessMap,
    roughness: 0.24,
    metalness: 0.52,
    color: 0xbcd0f0,
  });

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const px = (col - 1) * 2.45;
      const pz = (row - 0.5) * 2.55;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 8), darkSteelMat);
      strut.position.set(px, 0.6, pz);
      solarGroup.add(strut);

      const panelFrame = new THREE.Group();
      panelFrame.position.set(px, 1.25, pz);
      panelFrame.rotation.x = 0.52;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.08, 1.55), darkSteelMat);
      const cell = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 1.42), solarCellMat);
      cell.rotation.x = -Math.PI / 2;
      cell.position.y = 0.048;
      panelFrame.add(frame, cell);
      solarGroup.add(panelFrame);
    }
  }
  const solarLight = new THREE.PointLight(0x9bc4ee, 42, 18, 1.35);
  solarLight.position.set(0, 4.8, 4.8);
  solarGroup.add(solarLight);
  group.add(solarGroup);

  // =========================================================================
  // 4. RAINWATER HARVESTING COMPLEX (X: -12.5, Z: +3.5) — Outside West Wall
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

  // Concrete pad & dual 15,000L corrugated steel cistern tanks
  const tankPad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 5.2), concMat);
  tankPad.position.y = 0.15;
  rainGroup.add(tankPad);
  [-1.2, 1.25].forEach((tz, i) => {
    const rad = i === 0 ? 1.15 : 0.92;
    const h = i === 0 ? 2.45 : 2.05;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 24), tankMat);
    tank.position.set(0, 0.3 + h / 2, tz);
    tank.castShadow = true;
    rainGroup.add(tank);
    const domeCap = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.85, rad + 0.04, 0.18, 24), darkSteelMat);
    domeCap.position.set(0, 0.3 + h + 0.09, tz);
    rainGroup.add(domeCap);
  });
  // First-flush & UV/carbon filter manifold pipes linking tanks
  const manPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 10), darkSteelMat);
  manPipe.rotation.x = Math.PI / 2;
  manPipe.position.set(1.25, 0.72, 0.0);
  rainGroup.add(manPipe);

  const rainLight = new THREE.PointLight(0x9ac0d8, 34, 15, 1.35);
  rainLight.position.set(-3.2, 3.5, 2.8);
  rainGroup.add(rainLight);
  group.add(rainGroup);

  // =========================================================================
  // 5. BIOGAS DIGESTER DOME (X: +14.5, Z: +4.5) — East Woodland Clearing
  // =========================================================================
  const bioY = getTerrainHeight(14.5, 4.5);
  const bioGroup = new THREE.Group();
  bioGroup.position.set(14.5, bioY, 4.5);

  // Concrete base ring
  const bioBase = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.25, 0.85, 24), concMat);
  bioBase.position.y = 0.42;
  bioGroup.add(bioBase);

  // Riveted weathered dark-iron hemispherical anaerobic dome (exact match to Biogas sub-panel!)
  const domeMat = new THREE.MeshStandardMaterial({
    map: pbr.biogasSteel.map,
    normalMap: pbr.biogasSteel.normalMap,
    roughnessMap: pbr.biogasSteel.roughnessMap,
    roughness: 0.56,
    metalness: 0.52,
    color: 0xb8a898,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.05, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), domeMat);
  dome.position.y = 0.82;
  dome.castShadow = true;
  bioGroup.add(dome);

  // Organic feedstock inlet chute & brass gas pressure gauge valve
  const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.35, 12), concMat);
  chute.position.set(-2.15, 0.85, 0.4);
  chute.rotation.z = 0.25;
  const gasPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 10), darkSteelMat);
  gasPipe.position.set(0, 3.0, 0);
  bioGroup.add(chute, gasPipe);

  const bioLight = new THREE.PointLight(0xe6b078, 42, 16, 1.35);
  bioLight.position.set(-3.2, 3.4, 3.8);
  bioGroup.add(bioLight);
  group.add(bioGroup);

  scene.add(group);

  const update = (dt, elapsed, weather) => {
    waterfallMat.uniforms.uTime.value = elapsed;
    waterfallMat.uniforms.uIntensity.value = weather === 'rain' ? 1.65 : 1.0;
    streamMat.uniforms.uTime.value = elapsed;
    wfMist.update(dt, weather === 'rain' ? 2.1 : 0.8);

    // Windmill rotor speed responds to weather
    const rpmSpeed = weather === 'rain' ? 2.6 : 1.15;
    rotorHub.rotation.z -= dt * rpmSpeed;

    // Blink red aviation beacon
    beacon.visible = Math.sin(elapsed * 3.1) > -0.2;
  };

  return { group, update };
}
