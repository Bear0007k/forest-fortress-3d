import * as THREE from 'three';
import { createPlumeParticles } from '../shaders/customShaders.js';

export function buildCottageExterior(scene, pbr) {
  const group = new THREE.Group();
  group.name = 'CottageExterior';
  const interactables = [];

  // Disguised weathered cracked concrete shell (X: -5.4..5.4, Z: -4.2..4.2, Y: 0..4.2 + roof to 7.4)
  const extConc = pbr.cloneTiled(pbr.weatheredConcrete, 2.2, 1.4);
  const concreteMat = new THREE.MeshStandardMaterial({
    map: extConc.map,
    normalMap: extConc.normalMap,
    roughnessMap: extConc.roughnessMap,
    roughness: 0.90,
    metalness: 0.03,
    color: 0xa0a29a,
  });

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

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x26221c,
    roughness: 0.88,
    metalness: 0.05,
  });

  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffd089,
    emissive: 0xffa642,
    emissiveIntensity: 2.35,
    roughness: 0.25,
    metalness: 0.1,
  });

  const dimGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdca560,
    emissive: 0xd9802b,
    emissiveIntensity: 1.5,
    roughness: 0.35,
  });

  const T = 0.45; // Thick concrete structural shell
  const W = 10.8;
  const D = 8.4;
  const H = 4.2;

  const addBlock = (x, y, z, w, h, d, mat = concreteMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // Foundation plinth
  addBlock(0, 0.125, 0, W + 0.35, 0.25, D + 0.35);

  // Outer Concrete Perimeter Walls (thick 0.45m!)
  // Front wall (Z = +4.0) with doorway cutout (X: 0.1..1.4, Y: 0.25..2.45) and flanking windows
  addBlock(-2.65, 2.1, 3.975, 5.5, H, T);
  addBlock(3.4, 2.1, 3.975, 4.0, H, T);
  addBlock(0.75, 3.32, 3.975, 1.3, 1.76, T); // Over front door
  // Back wall (Z = -3.975)
  addBlock(0, 2.1, -3.975, W, H, T);
  // Left & right walls
  addBlock(-5.175, 2.1, 0, T, H, D - T * 2);
  addBlock(5.175, 2.1, 0, T, H, D - T * 2);

  // Upper Second-Story Attic Block (matches reference image proportions!)
  addBlock(-0.2, 5.2, 0.1, 8.6, 2.3, 6.4);

  // Steep Gable End Triangles
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-4.6, 0);
  gableShape.lineTo(4.6, 0);
  gableShape.lineTo(0, 2.95);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 8.8, bevelEnabled: false });
  gableGeo.translate(0, 0, -4.4);
  const gableMesh = new THREE.Mesh(gableGeo, concreteMat);
  gableMesh.position.set(0, 4.2, 0);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  group.add(gableMesh);

  // Main Pitched Mossy Slate Roof Slopes (left & right overhangs)
  const slopeLen = 5.75;
  const roofAngle = Math.atan2(2.95, 4.6);
  const slopeLeft = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.22, 9.6), roofMat);
  slopeLeft.position.set(-2.38, 5.7, 0);
  slopeLeft.rotation.z = roofAngle;
  slopeLeft.castShadow = true;
  slopeLeft.receiveShadow = true;
  group.add(slopeLeft);

  const slopeRight = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.22, 9.6), roofMat);
  slopeRight.position.set(2.38, 5.7, 0);
  slopeRight.rotation.z = -roofAngle;
  slopeRight.castShadow = true;
  slopeRight.receiveShadow = true;
  group.add(slopeRight);

  // Lower Front Covered Porch Roof & Weathered Timber Posts
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(11.3, 0.18, 2.2), roofMat);
  porchRoof.position.set(0, 2.95, 4.95);
  porchRoof.rotation.x = 0.24;
  porchRoof.castShadow = true;
  porchRoof.receiveShadow = true;
  group.add(porchRoof);

  // Front Porch Deck
  addBlock(0, 0.14, 4.95, 10.6, 0.28, 1.9, darkTrimMat);
  [-4.6, -1.6, 2.2, 4.6].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 0.18), darkTrimMat);
    post.position.set(px, 1.55, 5.65);
    post.castShadow = true;
    group.add(post);
  });

  // Tall Weathered Concrete Chimney (right of center ridge, matching hero image!)
  addBlock(2.2, 6.75, -0.4, 1.05, 3.6, 1.05);
  addBlock(2.2, 8.62, -0.4, 1.28, 0.18, 1.28);
  const chimneySmoke = createPlumeParticles(pbr.softGlow, {
    count: 34,
    color: 0x9aa4ad,
    size: 1.6,
    opacity: 0.22,
    spread: 0.35,
    height: 4.8,
    speed: 0.55,
  });
  chimneySmoke.points.position.set(2.2, 8.72, -0.4);
  group.add(chimneySmoke.points);

  // Right Upper Dormer Window matching hero reference
  addBlock(2.3, 5.1, 2.65, 1.55, 1.25, 1.4);
  const dormerCap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.7), roofMat);
  dormerCap.position.set(2.3, 5.8, 2.68);
  dormerCap.rotation.x = 0.22;
  group.add(dormerCap);

  // Mullioned Glowing Warm Window Builder
  const addWindow = (x, y, z, w, h, rotY = 0, glassMat = warmGlassMat, crooked = false) => {
    const win = new THREE.Group();
    win.position.set(x, y, z);
    win.rotation.y = rotY;
    // Recessed dark frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.14), darkTrimMat);
    win.add(frame);
    // Warm glowing glass pane
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    pane.position.z = 0.08;
    win.add(pane);
    // Cross mullions
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), darkTrimMat);
    vBar.position.z = 0.095;
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), darkTrimMat);
    hBar.position.z = 0.095;
    win.add(vBar, hBar);
    // Stone window sill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.1, 0.26), concreteMat);
    sill.position.set(0, -h * 0.5 - 0.08, 0.06);
    win.add(sill);

    // Slightly skewed abandoned wooden shutters on exterior
    if (crooked) {
      const shL = new THREE.Mesh(new THREE.BoxGeometry(0.32, h, 0.05), darkTrimMat);
      shL.position.set(-w * 0.5 - 0.24, 0, 0.08);
      shL.rotation.z = 0.07;
      const shR = new THREE.Mesh(new THREE.BoxGeometry(0.32, h, 0.05), darkTrimMat);
      shR.position.set(w * 0.5 + 0.24, -0.02, 0.08);
      shR.rotation.z = -0.11;
      win.add(shL, shR);
    }
    group.add(win);
  };

  // Hero Front Façade Windows (exact warm golden arrangement seen over iron gate!)
  addWindow(-2.2, 5.25, 4.44, 1.05, 1.15, 0, warmGlassMat, false); // Left upstairs square glowing window
  addWindow(2.3, 5.05, 3.38, 0.92, 0.85, 0, dimGlassMat, false);   // Right dormer warm window
  addWindow(-2.7, 1.85, 4.24, 1.35, 1.15, 0, warmGlassMat, true);  // Ground left library window
  addWindow(2.6, 1.85, 4.24, 1.65, 1.15, 0, warmGlassMat, true);   // Ground right living window
  addWindow(4.0, 1.85, 4.24, 0.95, 1.15, 0, dimGlassMat, false);
  // Side & rear exterior windows
  addWindow(-5.42, 1.85, 0.5, 1.4, 1.15, -Math.PI / 2, warmGlassMat, true);
  addWindow(5.42, 1.85, -1.2, 1.4, 1.15, Math.PI / 2, dimGlassMat, true);
  addWindow(2.0, 1.85, -4.24, 1.45, 1.25, Math.PI, dimGlassMat, false);

  // Exterior creeping ivy/moss foliage cards flush against concrete façade (replaces blobby spheres!)
  const ivyCardMat = new THREE.MeshStandardMaterial({
    map: pbr.pineBough,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.94,
    color: 0x3b583a,
  });
  const mossPositions = [
    [-4.3, 3.2, 4.24, 1.8, 1.2],
    [-3.1, 4.0, 4.24, 1.6, 1.1],
    [0.2, 3.9, 4.24, 1.4, 1.1],
    [3.8, 3.3, 4.24, 1.5, 1.0],
    [-1.1, 5.7, 4.44, 1.1, 0.9],
    [1.1, 6.1, 4.44, 1.3, 1.0],
  ];
  mossPositions.forEach(([mx, my, mz, sx, sy]) => {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), ivyCardMat);
    card.position.set(mx, my, mz);
    card.rotation.z = Math.PI + (mx * 0.08);
    group.add(card);
  });

  // Cool midnight moonlight rim washing dark forest behind cottage so roofline & pines read cleanly
  const moonRim = new THREE.PointLight(0x5d88b5, 34, 34, 1.4);
  moonRim.position.set(-7.5, 11.5, 2.5);
  group.add(moonRim);

  // Heavy Disguised Timber-Faced Armored Front Door (interactive!)
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(0.1, 0.25, 3.98);
  const doorMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.8,
    color: 0x4b3829,
  });
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.14), doorMat);
  doorLeaf.position.set(0.65, 1.1, 0);
  doorLeaf.castShadow = true;
  frontDoorPivot.add(doorLeaf);
  const handle = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xb8965a, metalness: 0.85, roughness: 0.28 })
  );
  handle.position.set(1.12, 1.02, 0.11);
  frontDoorPivot.add(handle);
  group.add(frontDoorPivot);

  const doorState = { open: false, angle: 0 };
  const toggleFrontDoor = () => {
    doorState.open = !doorState.open;
    return doorState.open ? 'Armored Front Door Opened' : 'Armored Front Door Closed';
  };
  doorLeaf.userData.interact = { id: 'frontDoor', label: 'Armored Front Door', action: toggleFrontDoor };
  interactables.push(doorLeaf);

  // Subtle warm porch bounce light spilling onto front yard & through iron gate bars!
  const porchGlow = new THREE.PointLight(0xff9f40, 26, 17, 1.6);
  porchGlow.position.set(0.5, 2.2, 5.2);
  group.add(porchGlow);

  // Exterior camouflaged micro satellite canopy dish tucked discreetly behind chimney ridge
  const canopyDishGroup = new THREE.Group();
  canopyDishGroup.position.set(-3.1, 6.25, -1.5);
  const dishMat = new THREE.MeshStandardMaterial({ color: 0x3b4244, roughness: 0.45, metalness: 0.65 });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.1, 8), dishMat);
  canopyDishGroup.add(mast);
  const smallDish = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.35), dishMat);
  smallDish.rotation.x = Math.PI * 0.72;
  smallDish.position.set(0, 0.52, 0);
  canopyDishGroup.add(smallDish);
  group.add(canopyDishGroup);

  scene.add(group);

  const update = (dt, elapsed, weather) => {
    const target = doorState.open ? -1.45 : 0;
    doorState.angle += (target - doorState.angle) * Math.min(1, dt * 4.5);
    frontDoorPivot.rotation.y = doorState.angle;

    chimneySmoke.update(dt, weather === 'rain' ? 2.6 : 1.0);
    // Subtle cozy hearth flicker inside exterior window light
    const flick = 1 + Math.sin(elapsed * 7.2) * 0.05 + Math.cos(elapsed * 11.4) * 0.04;
    porchGlow.intensity = (weather === 'noon' ? 14 : 28) * flick;
  };

  return { group, interactables, toggleFrontDoor, update };
}
