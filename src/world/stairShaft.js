import * as THREE from 'three';
import { COTTAGE } from './cottageSpec.js';
import { addBox, boxGeo, makeMesh, RADIUS_WALL } from '../utils/geometry.js';

/**
 * Reinforced cylindrical spiral stair shaft linking the Cottage hatch (Y=+0.28)
 * smoothly down to the Basement Great Hall (Y=-6.00) with 36 human-scaled treads
 * (0.174m rise) and a hydraulic sliding steel blast door at the bottom exit.
 */
export function buildStairShaft(scene, pbr, registry) {
  const group = new THREE.Group();
  group.name = 'SpiralStairShaft';

  const { cx, cz, innerR, outerR } = COTTAGE.hatch;
  const topY = COTTAGE.floorTopY; // +0.28
  const botY = -6.0;
  const totalDrop = topY - botY; // 6.28 m
  const steps = 36;
  const rise = totalDrop / (steps + 1); // 0.1697 m — step 35 sits 1 rise above basement floor (BASE-8)
  const staveTopY = topY - 0.06; // tuck stave tops cleanly beneath cottage wood slab (BASE-3)
  const wallH = staveTopY - botY;
  const wallT = outerR - innerR; // 0.12 m

  const wallBundle = pbr.cloneTiled(pbr.bunkerConcrete, 2, 2);
  const shaftMat = new THREE.MeshStandardMaterial({
    map: wallBundle.map,
    normalMap: wallBundle.normalMap,
    roughness: 0.88,
    color: 0x8e887f,
  });
  shaftMat.userData.noise = 'concrete';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4248,
    metalness: 0.78,
    roughness: 0.36,
  });
  steelMat.userData.noise = 'metal';

  const treadMat = new THREE.MeshStandardMaterial({
    map: pbr.woodInterior.map,
    normalMap: pbr.woodInterior.normalMap,
    roughness: 0.62,
    color: 0x765334,
  });
  treadMat.userData.noise = 'wood';

  const nosingEmitMat = new THREE.MeshBasicMaterial({ color: 0xffc67d });

  // Build shaft cylinder from 16 flat concrete staves, omitting south doorway at bottom (Y: -6.0..-3.65)
  const segs = 16;
  const midR = (innerR + outerR) * 0.5;
  const staveW = (2 * Math.PI * midR) / segs + 0.04;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const deg = (a * 180) / Math.PI;
    const sx = cx + Math.cos(a) * midR;
    const sz = cz + Math.sin(a) * midR;
    const rotY = -a + Math.PI * 0.5;

    // South doorway (+Z is 90 degrees): open from 52° to 128° below Y=-3.65
    if (deg > 52 && deg < 128) {
      const upperH = staveTopY - -3.65;
      addBox(group, staveW, upperH, wallT, shaftMat, sx, -3.65 + upperH * 0.5, sz, {
        radius: 0.01,
        ry: rotY,
        surface: 'concrete',
        registry,
      });
    } else {
      addBox(group, staveW, wallH, wallT, shaftMat, sx, botY + wallH * 0.5, sz, {
        radius: 0.01,
        ry: rotY,
        surface: 'concrete',
        registry,
      });
    }
  }

  // Concrete doorway frame at basement exit (South face at Z = cz + outerR = 3.49)
  addBox(group, 0.24, 2.38, 0.28, shaftMat, cx - 0.72, botY + 1.19, cz + outerR + 0.02, {
    radius: RADIUS_WALL,
    surface: 'concrete',
    registry,
  });
  addBox(group, 0.24, 2.38, 0.28, shaftMat, cx + 0.72, botY + 1.19, cz + outerR + 0.02, {
    radius: RADIUS_WALL,
    surface: 'concrete',
    registry,
  });
  addBox(group, 1.68, 0.24, 0.30, shaftMat, cx, botY + 2.42, cz + outerR + 0.02, {
    radius: RADIUS_WALL,
    surface: 'concrete',
    registry,
  });

  // Central steel newel column — capped below closed hatch underside (topY - 0.12 = +0.16, BASE-2)
  const newelH = (topY - 0.12) - botY;
  const newel = makeMesh(new THREE.CylinderGeometry(0.11, 0.11, newelH, 14), steelMat, {
    collide: true,
    cast: true,
    receive: true,
    surface: 'metal',
    pos: [cx, botY + newelH * 0.5, cz],
  });
  group.add(newel);
  if (registry) registry.addStaticCollider(newel);

  // 36 spiral treads descending smoothly from East (0°) -> 2 full turns -> South (90° bottom exit!)
  // Visual treads have collide: false; smooth invisible helical ramp collider below ensures effortless climb up & down (BASE-1).
  const railPoints = [];
  for (let i = 0; i < steps; i++) {
    const a = THREE.MathUtils.degToRad(i * 22.5);
    const y = topY - (i + 1) * rise;
    const treadLen = innerR - 0.08;
    const rMid = 0.09 + treadLen * 0.5;
    const tx = cx + Math.cos(a) * rMid;
    const tz = cz + Math.sin(a) * rMid;

    // Visual thick wooden tread
    addBox(group, treadLen, 0.075, 0.38, treadMat, tx, y - 0.0375, tz, {
      radius: 0.015,
      ry: -a,
      surface: 'wood',
      collide: false,
      cast: false,
      receive: true,
    });

    // Subtle warm LED nosing strip on every 3rd step (emissive only, zero extra PointLights!)
    if (i % 3 === 0) {
      const strip = new THREE.Mesh(boxGeo(treadLen - 0.12, 0.015, 0.02, 0), nosingEmitMat);
      strip.position.set(cx + Math.cos(a) * rMid, y + 0.004, cz + Math.sin(a) * rMid);
      strip.rotation.y = -a;
      group.add(strip);
    }

    // Start handrail cleanly below closed hatch underside (Y <= topY - 0.10 = +0.18, BASE-2)
    if (y + 0.90 <= topY - 0.10) {
      railPoints.push(
        new THREE.Vector3(
          cx + Math.cos(a) * (innerR - 0.09),
          y + 0.90,
          cz + Math.sin(a) * (innerR - 0.09)
        )
      );
    }
  }

  // Smooth invisible helical ramp collider spanning from tread 0 (0°, topY - rise) to floor exit (810° = 90°, botY)
  const rampSegs = 72;
  const maxAngle = THREE.MathUtils.degToRad((steps) * 22.5); // 810° -> South 90° doorway exit
  const rIn = 0.12;
  const rOut = innerR;
  const rampPositions = [];
  const rampIndices = [];
  for (let i = 0; i <= rampSegs; i++) {
    const t = i / rampSegs;
    const a = t * maxAngle;
    const y = (topY - rise) + (botY - (topY - rise)) * t;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    rampPositions.push(cx + cosA * rIn, y, cz + sinA * rIn);
    rampPositions.push(cx + cosA * rOut, y, cz + sinA * rOut);
    if (i < rampSegs) {
      const b = i * 2;
      // Upward-facing winding: (v00, v10, v11) and (v00, v11, v01)
      rampIndices.push(b, b + 2, b + 3);
      rampIndices.push(b, b + 3, b + 1);
    }
  }
  const rampGeo = new THREE.BufferGeometry();
  rampGeo.setAttribute('position', new THREE.Float32BufferAttribute(rampPositions, 3));
  rampGeo.setIndex(rampIndices);
  rampGeo.computeVertexNormals();
  const rampMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  const rampMesh = makeMesh(rampGeo, rampMat, { collide: true, cast: false, receive: false, surface: 'wood' });
  group.add(rampMesh);
  if (registry) registry.addStaticCollider(rampMesh);

  // Smooth helical steel handrail
  const railCurve = new THREE.CatmullRomCurve3(railPoints);
  const railGeo = new THREE.TubeGeometry(railCurve, 72, 0.026, 8, false);
  const railMesh = makeMesh(railGeo, steelMat, { collide: false, cast: false, receive: true, surface: 'metal' });
  group.add(railMesh);

  // Single warm stairwell illumination PointLight
  const shaftLight = new THREE.PointLight(0xffbe7a, 13, 10, 1.5);
  shaftLight.position.set(cx, -2.9, cz);
  shaftLight.userData.keepLitOnHatchOpen = true;
  group.add(shaftLight);
  if (registry) registry.registerLight('basement', shaftLight);

  // Hydraulic Sliding Steel Blast Door at bottom South doorway (slides +X cleanly!)
  const blastPivot = new THREE.Group();
  blastPivot.position.set(cx, botY, cz + outerR + 0.19);
  const blastSlab = addBox(blastPivot, 1.24, 2.30, 0.12, steelMat, 0, 1.15, 0, {
    radius: 0.02,
    collide: false,
    surface: 'metal',
  });
  // Yellow/amber industrial stripe detail on blast door
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc29338, roughness: 0.55, metalness: 0.25 });
  addBox(blastPivot, 1.10, 0.10, 0.135, stripeMat, 0, 1.22, 0, { radius: 0.008, collide: false });
  group.add(blastPivot);

  let blastDoorDef = null;
  if (registry) {
    registry.addDynamicCollider({ id: 'blastDoor', mesh: blastSlab, group: blastPivot, surface: 'metal' });
    blastDoorDef = registry.addDoor({
      id: 'blastDoor',
      type: 'sliding',
      open: false,
      progress: 0,
      duration: 1.15,
      leaves: [{ pivot: blastPivot, axis: 'x', closed: cx, open: cx + 1.28, colliderId: 'blastDoor' }],
      pitch: 0.85,
      label: 'Steel Blast Door',
      width: 1.22,
    });
    registry.addInteractable({
      id: 'blastDoor',
      kind: 'door',
      label: 'Steel Blast Door',
      proxy: blastSlab,
      getPrompt: () => (blastDoorDef.open ? '[E] Close Blast Door' : '[E] Open Blast Door'),
      action: () => blastDoorDef.toggle(),
    });
  }

  scene.add(group);

  return {
    group,
    toggleBlastDoor: () => (blastDoorDef ? blastDoorDef.toggle() : null),
  };
}
