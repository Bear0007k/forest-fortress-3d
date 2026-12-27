import * as THREE from 'three';
import { createGodRaysShader } from '../shaders/customShaders.js';
import { mulberry32, fbm2D } from '../utils/random.js';
import { addBox, makeMesh, RADIUS_WALL } from '../utils/geometry.js';

// Shared terrain heightfield with organic fbm micro-undulation outside courtyard
export function getTerrainHeight(x, z) {
  // Flat compound courtyard & front entry path
  if (x > -10.5 && x < 10.5 && z > -9 && z < 18) {
    return 0;
  }
  let h = 0;

  // Western rocky stream gorge (X around -22)
  const gorgeDist = Math.abs(x + 22);
  if (gorgeDist < 8.5) {
    const t = 1 - gorgeDist / 8.5;
    h -= t * t * 2.3;
    if (z < -4.2) {
      const up = Math.min(1, (-4.2 - z) / 2.2);
      h += up * 2.1;
    }
  }

  // Northeast elevated rocky knoll for Solar Array (+17, -13) and Windmill (+23, -20)
  const dx = x - 22;
  const dz = z + 18;
  const knollDist = Math.sqrt(dx * dx + dz * dz);
  if (knollDist < 18) {
    const k = Math.cos((knollDist / 18) * Math.PI * 0.5);
    h += k * k * 4.4;
  }

  // Surrounding bowl hills framing forest horizon
  const r = Math.sqrt(x * x + z * z);
  if (r > 24) {
    h += Math.min(6.8, (r - 24) * 0.14);
  }

  // Organic multi-octave fbm forest floor displacement
  h += (fbm2D(x * 0.045 + 10, z * 0.045 + 10, 4, 71) - 0.5) * 1.45;
  h += Math.sin(x * 0.11) * Math.cos(z * 0.12) * 0.25;

  // Smooth blend to flat courtyard
  const cx = Math.max(0, Math.abs(x) - 10.5);
  const cz = z > 18 ? z - 18 : z < -9 ? -9 - z : 0;
  const blend = Math.min(1, Math.sqrt(cx * cx + cz * cz) / 5.5);
  return h * blend * blend;
}

// Fast attribute-safe indexed BufferGeometry merger (normalizes to non-indexed pos/norm/uv/color)
function mergeNonIndexed(geos) {
  let totalVerts = 0;
  const normalized = geos.map((src) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const u = new Float32Array(g.attributes.position.count * 2);
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    }
    if (!g.attributes.color) {
      const c = new Float32Array(g.attributes.position.count * 3);
      c.fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    totalVerts += g.attributes.position.count;
    return g;
  });

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const g of normalized) {
    const cnt = g.attributes.position.count;
    pos.set(g.attributes.position.array, offset * 3);
    norm.set(g.attributes.normal.array, offset * 3);
    uv.set(g.attributes.uv.array, offset * 2);
    col.set(g.attributes.color.array, offset * 3);
    offset += cnt;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

// Build a tapered curved trunk + branch stubs with aspect-scaled bark UVs (fixes M16)
function buildWoodTemplate(height, baseRadius, leanX, leanZ, branchCount, seed, isBroadleaf = false) {
  const rand = mulberry32(seed);
  const parts = [];

  // Slightly bowed multi-segment trunk (world-unit UV tiling: no vertical stretching!)
  const radSegs = 8;
  const hSegs = 7;
  const trunk = new THREE.CylinderGeometry(baseRadius * (isBroadleaf ? 0.24 : 0.14), baseRadius, height, radSegs, hSegs, false);
  trunk.translate(0, height * 0.5, 0);
  const tp = trunk.attributes.position;
  const tu = trunk.attributes.uv;
  const circumference = Math.PI * 2 * baseRadius;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    const t = Math.max(0, y / height);
    const bow = Math.sin(t * Math.PI) * 0.18 + t * t * 0.35;
    // Slight root flare near base
    const flare = t < 0.12 ? 1.0 + (1.0 - t / 0.12) * 0.32 : 1.0;
    tp.setX(i, tp.getX(i) * flare + leanX * bow);
    tp.setZ(i, tp.getZ(i) * flare + leanZ * bow);
    // Aspect-correct UVs so bark furrows tile naturally
    tu.setXY(i, tu.getX(i) * Math.max(1.0, Math.round(circumference * 0.9)), y * 0.48);
  }
  trunk.computeVertexNormals();
  parts.push(trunk);

  // Structural branch stubs inside crown
  for (let b = 0; b < branchCount; b++) {
    const t = isBroadleaf ? 0.36 + (b / branchCount) * 0.38 : 0.24 + (b / branchCount) * 0.64;
    const by = height * t;
    const bow = Math.sin(t * Math.PI) * 0.18 + t * t * 0.35;
    const ang = b * 2.39996 + rand() * 0.45;
    const bLen = isBroadleaf ? (2.2 + rand() * 1.4) : ((1.0 - t * 0.68) * 3.1 + 0.6);
    const bRad = Math.max(0.03, baseRadius * (isBroadleaf ? 0.32 : 0.26) * (1.0 - t * 0.55));
    const br = new THREE.CylinderGeometry(bRad * 0.35, bRad, bLen, 5, 1, false);
    br.translate(0, bLen * 0.5, 0);
    const bu = br.attributes.uv;
    for (let i = 0; i < bu.count; i++) {
      bu.setXY(i, bu.getX(i), bu.getY(i) * bLen * 0.5);
    }
    const pitch = isBroadleaf ? 0.55 + rand() * 0.42 : 1.08 + rand() * 0.34;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, ang, 0, 'YXZ'));
    m.compose(new THREE.Vector3(leanX * bow, by, leanZ * bow), q, new THREE.Vector3(1, 1, 1));
    br.applyMatrix4(m);
    parts.push(br);
  }

  return mergeNonIndexed(parts);
}

// Helper to create a curved bough card mapped to one quadrant (0..3) of a 2x2 botanical atlas
function makeAtlasCard(w, h, quad, arch, colorInner, colorOuter) {
  const g = new THREE.PlaneGeometry(w, h, 2, 3);
  g.translate(0, h * 0.5, 0);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const cols = new Float32Array(pos.count * 3);

  const qCol = quad % 2;
  const qRow = Math.floor(quad / 2);
  const u0 = qCol * 0.5 + 0.015;
  const v0 = qRow * 0.5 + 0.015;
  const span = 0.47;

  const cIn = new THREE.Color(colorInner);
  const cOut = new THREE.Color(colorOuter);
  const cMix = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const ty = Math.max(0, Math.min(1, py / h));
    const tx = Math.abs(px) / (w * 0.5);
    // Natural gentle drooping arch + subtle V-cupping along midrib
    pos.setZ(i, Math.pow(ty, 1.6) * arch + tx * tx * 0.16);
    pos.setY(i, py - Math.pow(ty, 2.2) * arch * 0.35);

    uv.setXY(i, u0 + uv.getX(i) * span, v0 + uv.getY(i) * span);

    // Ambient occlusion: darker near trunk, sunlit tips
    cMix.copy(cIn).lerp(cOut, Math.min(1, ty * 0.78 + tx * 0.25));
    cols[i * 3] = cMix.r;
    cols[i * 3 + 1] = cMix.g;
    cols[i * 3 + 2] = cMix.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

// Build true multi-tiered drooping conifer canopy from AI pine bough atlas (ZERO solid cones!)
function buildConiferCanopyTemplate(height, baseRadius, leanX, leanZ, tiers, seed) {
  const rand = mulberry32(seed);
  const cards = [];
  const crownCenterY = height * 0.62;
  const tmpV = new THREE.Vector3();
  const crownCenter = new THREE.Vector3(0, crownCenterY, 0);

  for (let tier = 0; tier < tiers; tier++) {
    const f = tier / Math.max(1, tiers - 1);
    const ty = height * (0.24 + f * 0.70);
    const bow = Math.sin((0.24 + f * 0.70) * Math.PI) * 0.18 + Math.pow(0.24 + f * 0.70, 2) * 0.35;
    const tx = leanX * bow;
    const tz = leanZ * bow;

    const ringCount = tier === tiers - 1 ? 4 : Math.max(4, Math.round(7 - f * 3.0));
    const cardW = (3.0 - f * 1.45) * (0.9 + baseRadius * 0.55);
    const cardH = (3.4 - f * 1.55) * (0.9 + baseRadius * 0.45);
    const ringOff = tier * 0.77 + rand() * 0.5;

    for (let k = 0; k < ringCount; k++) {
      const ang = (k / ringCount) * Math.PI * 2 + ringOff + (rand() - 0.5) * 0.28;
      const quad = Math.floor(rand() * 4);
      const card = makeAtlasCard(
        cardW * (0.85 + rand() * 0.3),
        cardH * (0.85 + rand() * 0.3),
        quad,
        0.55 + rand() * 0.35,
        0x364a3b,
        0x9cc09a
      );
      const tilt = tier === tiers - 1 ? 0.52 + rand() * 0.35 : 1.18 + (1 - f) * 0.28 + (rand() - 0.5) * 0.2;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(tilt, ang, (rand() - 0.5) * 0.24, 'YXZ')
      );
      const pos = new THREE.Vector3(tx + Math.sin(ang) * 0.22, ty + (rand() - 0.5) * 0.45, tz + Math.cos(ang) * 0.22);
      m.compose(pos, q, new THREE.Vector3(1, 1, 1));
      card.applyMatrix4(m);

      // Smooth outward-pointing crown normals for lush, coherent sunlight shading
      const pAttr = card.attributes.position;
      const nAttr = card.attributes.normal;
      for (let vi = 0; vi < pAttr.count; vi++) {
        tmpV.set(pAttr.getX(vi) - tx, pAttr.getY(vi) - crownCenter.y * 0.85, pAttr.getZ(vi) - tz);
        tmpV.y = tmpV.y * 0.7 + 0.55;
        if (tmpV.lengthSq() > 0.0001) tmpV.normalize();
        nAttr.setXYZ(vi, tmpV.x, tmpV.y, tmpV.z);
      }
      cards.push(card);
    }
  }
  // Vertical leader tuft at apex
  for (let a = 0; a < 2; a++) {
    const apex = makeAtlasCard(1.4, 2.2, a, 0.15, 0x4b684e, 0xa8cca0);
    apex.rotateY(a * Math.PI * 0.5);
    apex.translate(leanX * 0.35, height * 0.90, leanZ * 0.35);
    cards.push(apex);
  }
  return mergeNonIndexed(cards);
}

// Build airy broadleaf oak/beech canopy from procedural 2x2 leaf cluster atlas
function buildBroadleafCanopyTemplate(height, baseRadius, leanX, leanZ, seed) {
  const rand = mulberry32(seed);
  const cards = [];
  const centerY = height * 0.70;
  const tmpV = new THREE.Vector3();

  for (let i = 0; i < 42; i++) {
    const phi = Math.acos(1 - 2 * (0.12 + rand() * 0.88));
    const theta = rand() * Math.PI * 2;
    const rad = 1.4 + rand() * 2.9;
    const ox = leanX * 0.3 + Math.sin(phi) * Math.cos(theta) * rad;
    const oy = centerY + Math.cos(phi) * rad * 0.72;
    const oz = leanZ * 0.3 + Math.sin(phi) * Math.sin(theta) * rad;

    const w = 2.6 + rand() * 1.5;
    const card = makeAtlasCard(w, w, Math.floor(rand() * 4), 0.38, 0x3b5234, 0xb8d49c);
    card.translate(0, -w * 0.5, 0);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI));
    m.compose(new THREE.Vector3(ox, oy, oz), q, new THREE.Vector3(1, 1, 1));
    card.applyMatrix4(m);

    const pAttr = card.attributes.position;
    const nAttr = card.attributes.normal;
    for (let vi = 0; vi < pAttr.count; vi++) {
      tmpV.set(pAttr.getX(vi) - leanX * 0.3, pAttr.getY(vi) - centerY + 0.8, pAttr.getZ(vi) - leanZ * 0.3);
      if (tmpV.lengthSq() > 0.0001) tmpV.normalize();
      nAttr.setXYZ(vi, tmpV.x, tmpV.y, tmpV.z);
    }
    cards.push(card);
  }
  return mergeNonIndexed(cards);
}

// Create wind-animated foliage material (crisp alpha cutout with zero white speckle!)
function createWindFoliageMaterial(map, tintHex, cacheTag, windUniforms) {
  const mat = new THREE.MeshStandardMaterial({
    map,
    color: tintHex,
    alphaTest: 0.45,
    alphaToCoverage: false,
    side: THREE.DoubleSide,
    roughness: 0.90,
    metalness: 0.0,
    vertexColors: true,
  });
  mat.userData.noise = 'none';
  mat.customProgramCacheKey = () => `foliage_wind_${cacheTag}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWindTime;
         uniform float uWindStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float hFac = clamp((position.y - 2.5) / 14.0, 0.0, 1.0);
         hFac = hFac * hFac;
         float instPhase = 0.0;
         #ifdef USE_INSTANCING
           instPhase = instanceMatrix[3][0] * 0.19 + instanceMatrix[3][2] * 0.23;
         #endif
         float gust = sin(uWindTime * 1.15 + instPhase + position.y * 0.18) * 0.65
                    + sin(uWindTime * 2.4 + instPhase * 1.7) * 0.35;
         transformed.x += gust * hFac * uWindStrength;
         transformed.z += cos(uWindTime * 0.92 + instPhase * 1.3) * hFac * uWindStrength * 0.6;`
      );
  };
  return mat;
}

export function buildForestAndBoundary(scene, pbr, registry, presetCameraPositions = []) {
  const group = new THREE.Group();
  group.name = 'ForestAndBoundary';
  const rand = mulberry32(2026);
  const windUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.18 },
  };

  // -------------------------------------------------------------------------
  // 1. Sculpted Forest Terrain (150m x 150m) with hole under cottage (fixes M2!)
  // -------------------------------------------------------------------------
  const terrainGeo = new THREE.PlaneGeometry(150, 150, 136, 136);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    pos.setY(i, getTerrainHeight(vx, vz));
  }
  // Drop terrain triangles completely inside cottage footprint so spiral shaft drops cleanly
  const idx = terrainGeo.index;
  const kept = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    if (cx > -5.25 && cx < 5.25 && cz > -4.05 && cz < 4.05) continue;
    kept.push(a, b, c);
  }
  terrainGeo.setIndex(kept);
  terrainGeo.computeVertexNormals();

  const soilTex = pbr.cloneTiled(pbr.forestSoil, 24, 24);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: soilTex.map,
    normalMap: soilTex.normalMap,
    roughnessMap: soilTex.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
    color: 0xa2b39d,
  });
  terrainMat.userData.noise = 'soil';
  const terrain = makeMesh(terrainGeo, terrainMat, {
    collide: true,
    cast: true, // Blocks sunlight underground (fixes R3!)
    receive: true,
    surface: 'soil',
    name: 'ForestTerrain',
  });
  group.add(terrain);
  if (registry) registry.addStaticCollider(terrain);

  // Damp cobblestone / mossy concrete path from foreground to wrought-iron gate
  const pathConc = pbr.cloneTiled(pbr.weatheredConcrete, 2, 4);
  const pathMat = new THREE.MeshStandardMaterial({
    map: pathConc.map,
    normalMap: pathConc.normalMap,
    roughness: 0.78,
    color: 0x6b746f,
  });
  pathMat.userData.noise = 'concrete';
  for (let i = 0; i < 8; i++) {
    addBox(group, 2.75 + (rand() - 0.5) * 0.3, 0.08, 1.32, pathMat, 1.7 + (rand() - 0.5) * 0.16, 0.02, 9.4 + i * 1.38, {
      radius: 0.02,
      collide: true,
      cast: false,
      receive: true,
      surface: 'concrete',
      ry: (rand() - 0.5) * 0.06,
      registry,
    });
  }
  // Courtyard flagstone pads surrounding cottage footprint (leaves spiral stair shaft completely open!)
  const addYardPad = (x0, x1, z0, z1) => {
    const w = x1 - x0;
    const d = z1 - z0;
    if (w <= 0.01 || d <= 0.01) return;
    addBox(group, w, 0.08, d, pathMat, (x0 + x1) * 0.5, 0.01, (z0 + z1) * 0.5, {
      radius: 0.015,
      collide: true,
      cast: false,
      receive: true,
      surface: 'concrete',
      registry,
    });
  };
  addYardPad(-8.25, 8.25, 4.15, 8.25);   // Front courtyard
  addYardPad(-8.25, 8.25, -6.25, -4.15); // Rear courtyard
  addYardPad(-8.25, -5.35, -4.15, 4.15); // West courtyard
  addYardPad(5.35, 8.25, -4.15, 4.15);   // East courtyard

  // -------------------------------------------------------------------------
  // 2. Distant Conifer Horizon Silhouette Ring (NO blackout dome — REAL sky!)
  // -------------------------------------------------------------------------
  const silGeo = new THREE.PlaneGeometry(14, 24);
  silGeo.translate(0, 11, 0);
  // Paint crisp dark treeline alpha silhouette card once
  const silCanvas = document.createElement('canvas');
  silCanvas.width = 256;
  silCanvas.height = 256;
  const sCtx = silCanvas.getContext('2d', { willReadFrequently: true });
  sCtx.clearRect(0, 0, 256, 256);
  const sRand = mulberry32(4242);
  sCtx.fillStyle = '#0d1a14';
  for (let t = 0; t < 5; t++) {
    const tx = 26 + t * 50 + (sRand() - 0.5) * 18;
    const th = 140 + sRand() * 98;
    const tw = 22 + sRand() * 14;
    sCtx.fillRect(tx - 3, 256 - th * 0.4, 6, th * 0.4);
    for (let tier = 0; tier < 6; tier++) {
      const f = tier / 5;
      const by = 256 - th * (0.2 + f * 0.72);
      const bw = tw * (1.2 - f * 0.72);
      sCtx.beginPath();
      sCtx.moveTo(tx, by - 36);
      sCtx.lineTo(tx - bw, by + 6);
      sCtx.lineTo(tx + bw, by + 6);
      sCtx.closePath();
      sCtx.fill();
    }
  }
  const silTex = new THREE.CanvasTexture(silCanvas);
  silTex.colorSpace = THREE.SRGBColorSpace;
  const silMat = new THREE.MeshBasicMaterial({
    map: silTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    color: 0x627c72,
    fog: true,
  });
  const silCount = 36;
  const silInst = new THREE.InstancedMesh(silGeo, silMat, silCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < silCount; i++) {
    const a = (i / silCount) * Math.PI * 2;
    const rad = 64 + (rand() - 0.5) * 6;
    const sx = Math.cos(a) * rad;
    const sz = Math.sin(a) * rad;
    dummy.position.set(sx, getTerrainHeight(sx, sz) - 1.5, sz);
    dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
    dummy.scale.set(1.15 + rand() * 0.35, 0.85 + rand() * 0.45, 1);
    dummy.updateMatrix();
    silInst.setMatrixAt(i, dummy.matrix);
  }
  silInst.instanceMatrix.needsUpdate = true;
  group.add(silInst);

  // Subtle volumetric god rays angled with noon sun through real canopy gaps
  const godRayMat = createGodRaysShader();
  const rayPositions = [
    [-4.2, 11, 2.5, 0.24],
    [5.8, 11, 5.2, 0.22],
    [-9.2, 12, -1.5, 0.26],
    [13.5, 13, -10.5, 0.20],
    [-19.5, 11, -3.5, 0.25],
  ];
  rayPositions.forEach(([rx, ry, rz, tilt]) => {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.3, 25, 12, 1, true), godRayMat);
    cone.position.set(rx, ry, rz);
    cone.rotation.z = -tilt;
    cone.rotation.x = 0.16;
    group.add(cone);
  });

  // -------------------------------------------------------------------------
  // 3. True Multi-Variant Instanced Old-Growth Pines & Broadleaf Trees
  // -------------------------------------------------------------------------
  const barkMat = new THREE.MeshStandardMaterial({
    map: pbr.forestBark.map,
    normalMap: pbr.forestBark.normalMap,
    roughnessMap: pbr.forestBark.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    color: 0xa2988c,
  });
  barkMat.userData.noise = 'none';

  const pineCanopyMat = createWindFoliageMaterial(pbr.pineAtlas, 0x8ea993, 'pine', windUniforms);
  const broadleafCanopyMat = createWindFoliageMaterial(pbr.broadleafAtlas, 0x8ea880, 'broad', windUniforms);

  const templates = [
    // 4 Conifer templates (tall Douglas fir, dense spruce, leaning pine, slender cedar)
    {
      name: 'douglas',
      kind: 'pine',
      wood: buildWoodTemplate(21, 0.42, 0.25, 0.08, 14, 101),
      canopy: buildConiferCanopyTemplate(21, 0.42, 0.25, 0.08, 9, 102),
    },
    {
      name: 'spruce',
      kind: 'pine',
      wood: buildWoodTemplate(18, 0.36, -0.18, 0.15, 12, 201),
      canopy: buildConiferCanopyTemplate(18, 0.36, -0.18, 0.15, 8, 202),
    },
    {
      name: 'oldpine',
      kind: 'pine',
      wood: buildWoodTemplate(23, 0.48, 0.55, -0.25, 14, 301),
      canopy: buildConiferCanopyTemplate(23, 0.48, 0.55, -0.25, 9, 302),
    },
    {
      name: 'cedar',
      kind: 'pine',
      wood: buildWoodTemplate(16, 0.30, -0.12, -0.12, 10, 401),
      canopy: buildConiferCanopyTemplate(16, 0.30, -0.12, -0.12, 7, 402),
    },
    // 2 Broadleaf woodland templates
    {
      name: 'oak',
      kind: 'broad',
      wood: buildWoodTemplate(14, 0.44, 0.35, 0.2, 8, 501, true),
      canopy: buildBroadleafCanopyTemplate(14, 0.44, 0.35, 0.2, 502),
    },
    {
      name: 'beech',
      kind: 'broad',
      wood: buildWoodTemplate(13, 0.36, -0.25, 0.3, 7, 601, true),
      canopy: buildBroadleafCanopyTemplate(13, 0.36, -0.25, 0.3, 602),
    },
  ];

  // Clear preset camera exclusion check (fixes M15 black X-Ray frame!)
  const isNearPresetCam = (x, z, pad = 5.2) => {
    for (let i = 0; i < presetCameraPositions.length; i++) {
      const p = presetCameraPositions[i];
      const dx = x - p[0];
      const dz = z - p[2];
      if (dx * dx + dz * dz < pad * pad) return true;
    }
    return false;
  };

  const placements = templates.map(() => []);
  const registerTree = (tIdx, x, z, scale, rot, tint) => {
    const y = getTerrainHeight(x, z);
    placements[tIdx].push({ x, y, z, scale, rot, tint });
    if (registry) {
      const baseR = tIdx === 2 ? 0.46 : tIdx === 0 || tIdx === 4 ? 0.40 : 0.32;
      registry.addTreeTrunk({ x, z, r: baseR * scale, yMin: y - 0.5, yMax: y + 12 * scale });
    }
  };

  // Hero flanking framing trees tightly around boundary wall (deliberately open overhead for real sky!)
  const heroTrees = [
    { t: 0, x: -10.8, z: 7.4, s: 1.0, r: 0.4 },
    { t: 2, x: -10.2, z: 1.8, s: 1.05, r: 1.1 },
    { t: 1, x: -11.8, z: -3.5, s: 0.98, r: 2.2 },
    { t: 0, x: -6.8, z: -9.4, s: 1.08, r: 0.9 },
    { t: 2, x: 0.6, z: -10.2, s: 1.12, r: 1.8 },
    { t: 1, x: 7.6, z: -9.0, s: 1.05, r: 2.7 },
    { t: 0, x: 11.2, z: -1.8, s: 0.98, r: 0.5 },
    { t: 3, x: 10.8, z: 4.5, s: 0.95, r: 1.9 },
    { t: 4, x: -7.8, z: 13.0, s: 0.92, r: 0.6 },
    { t: 5, x: 8.6, z: 13.4, s: 0.95, r: 1.4 },
  ];
  heroTrees.forEach((ht) => registerTree(ht.t, ht.x, ht.z, ht.s, ht.r, 0.92));

  // Scatter ~230 forest trees with clear sightlines and deliberate sky gaps
  let attempts = 0;
  let placed = 0;
  while (placed < 230 && attempts < 2600) {
    attempts++;
    const x = (rand() - 0.5) * 116;
    const z = (rand() - 0.5) * 116;
    const r = Math.hypot(x, z);
    if (r > 58) continue;
    // Clear compound & courtyard
    if (x > -10.8 && x < 10.8 && z > -9.2 && z < 10.4) continue;
    // Clear front hero gate sightline
    if (x > -5.5 && x < 7.0 && z > 8.5 && z < 22.0) continue;
    // Clear dam waterfall view cone
    if (x > -27.5 && x < -14.0 && z > -9.5 && z < 10.0) continue;
    // Clear solar & windmill clearings
    if (x > 12.5 && x < 22.5 && z > -17.5 && z < -6.5) continue;
    if (x > 18.0 && x < 28.5 && z > -25.0 && z < -14.0) continue;
    // Clear biogas & rainwater pads
    if (x > 8.2 && x < 19.0 && z > 0.5 && z < 13.0) continue;
    if (x > -18.5 && x < -10.0 && z > 0.0 && z < 9.5) continue;
    // Clear every preset camera (fixes X-Ray black frame!)
    if (isNearPresetCam(x, z, 5.2)) continue;
    // Keep sparse overhead around courtyard sky opening
    if (r < 17 && rand() < 0.45) continue;

    const pick = rand();
    const tIdx = pick < 0.22 ? 0 : pick < 0.44 ? 1 : pick < 0.62 ? 2 : pick < 0.78 ? 3 : pick < 0.90 ? 4 : 5;
    const sc = 0.78 + rand() * 0.48;
    const tint = 0.8 + rand() * 0.36;
    registerTree(tIdx, x, z, sc, rand() * Math.PI * 2, tint);
    placed++;
  }

  const cTmp = new THREE.Color();
  templates.forEach((tpl, tIdx) => {
    const list = placements[tIdx];
    if (list.length === 0) return;

    const woodInst = new THREE.InstancedMesh(tpl.wood, barkMat, list.length);
    woodInst.castShadow = true;
    woodInst.receiveShadow = true;

    const canopyInst = new THREE.InstancedMesh(
      tpl.canopy,
      tpl.kind === 'pine' ? pineCanopyMat : broadleafCanopyMat,
      list.length
    );
    canopyInst.castShadow = false;
    canopyInst.receiveShadow = true;

    list.forEach((item, i) => {
      dummy.position.set(item.x, item.y - 0.22, item.z);
      dummy.rotation.set((rand() - 0.5) * 0.03, item.rot, (rand() - 0.5) * 0.03);
      dummy.scale.setScalar(item.scale);
      dummy.updateMatrix();
      woodInst.setMatrixAt(i, dummy.matrix);
      canopyInst.setMatrixAt(i, dummy.matrix);

      cTmp.setRGB(item.tint * (0.94 + rand() * 0.12), item.tint * (0.98 + rand() * 0.08), item.tint * (0.92 + rand() * 0.12));
      canopyInst.setColorAt(i, cTmp);
    });
    woodInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    group.add(woodInst, canopyInst);
  });

  // Dramatic tapered gnarled pine limbs framing left/right of cottage roofline with drooping foliage boughs!
  const createGnarledBranch = (pts, rad0, rad1 = 0.03) => {
    const branchGroup = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubularSegs = 20;
    const radialSegs = 8;
    const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, rad0, radialSegs, false);
    const tp = tubeGeo.attributes.position;
    const tmpP = new THREE.Vector3();
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const center = curve.getPointAt(t);
      const scale = (1 - t) + t * (rad1 / rad0);
      for (let j = 0; j <= radialSegs; j++) {
        const vi = i * (radialSegs + 1) + j;
        tmpP.fromBufferAttribute(tp, vi).sub(center).multiplyScalar(scale).add(center);
        tp.setXYZ(vi, tmpP.x, tmpP.y, tmpP.z);
      }
    }
    tubeGeo.computeVertexNormals();
    branchGroup.add(makeMesh(tubeGeo, barkMat, { collide: false, cast: true, receive: true, surface: 'wood' }));

    // Dress outer half of limb with 6 drooping evergreen bough sprays
    const boughCardGeo = makeAtlasCard(2.2, 2.5, 0, 0.45, 0x263a2a, 0x567856);
    for (let b = 0; b < 6; b++) {
      const t = 0.46 + (b / 5) * 0.52;
      const bp = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const spray = new THREE.Mesh(boughCardGeo, pineCanopyMat);
      spray.position.copy(bp).add(new THREE.Vector3(0, -0.05, 0));
      const yaw = Math.atan2(tan.x, tan.z) + (b % 2 === 0 ? 0.55 : -0.55);
      spray.rotation.set(1.22 + (b % 2) * 0.14, yaw, (b % 2 === 0 ? 0.2 : -0.2));
      spray.scale.setScalar(0.85 + (1 - t) * 0.55);
      branchGroup.add(spray);
    }
    return branchGroup;
  };
  group.add(
    createGnarledBranch([
      new THREE.Vector3(-10.2, 1.5, 6.8),
      new THREE.Vector3(-8.4, 5.4, 6.0),
      new THREE.Vector3(-5.8, 7.9, 4.9),
      new THREE.Vector3(-3.0, 9.0, 4.2),
    ], 0.30, 0.03),
    createGnarledBranch([
      new THREE.Vector3(10.5, 2.0, 7.2),
      new THREE.Vector3(8.2, 6.0, 6.1),
      new THREE.Vector3(5.4, 8.6, 4.6),
    ], 0.27, 0.03)
  );

  // -------------------------------------------------------------------------
  // 4. Dense Understory Ferns & Fireflies
  // -------------------------------------------------------------------------
  const fernGeo = new THREE.PlaneGeometry(0.68, 1.55, 1, 5);
  fernGeo.translate(0, 0.775, 0);
  const fPos = fernGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = fPos.getY(i);
    const t = Math.max(0, fy / 1.55);
    fPos.setZ(i, Math.pow(t, 1.8) * 0.58);
    fPos.setY(i, fy - Math.pow(t, 2.3) * 0.25);
  }
  fernGeo.computeVertexNormals();

  const fernMat = new THREE.MeshStandardMaterial({
    map: pbr.fernFrond,
    alphaTest: 0.45,
    alphaToCoverage: false,
    side: THREE.DoubleSide,
    roughness: 0.90,
    color: 0x4d7348,
  });
  fernMat.userData.noise = 'none';

  const fernClumps = [];
  for (let i = 0; i < 36; i++) {
    fernClumps.push({ x: -1.8 - rand() * 7.8, z: 9.2 + rand() * 7.2, sc: 0.92 + rand() * 0.9 });
    fernClumps.push({ x: 4.8 + rand() * 7.8, z: 9.2 + rand() * 7.2, sc: 0.92 + rand() * 0.9 });
  }
  for (let i = 0; i < 150; i++) {
    const x = (rand() - 0.5) * 62;
    const z = (rand() - 0.5) * 62;
    if (x > -8.9 && x < 8.9 && z > -6.9 && z < 8.9) continue;
    if (x > -0.8 && x < 4.5 && z > 8.2 && z < 19.0) continue;
    if (x > -27.5 && x < -16.5 && z > -15 && z < 18) continue; // Keep western stream channel clear!
    if (isNearPresetCam(x, z, 2.2)) continue;
    fernClumps.push({ x, z, sc: 0.75 + rand() * 1.05 });
  }

  const frondsPerClump = 6;
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernClumps.length * frondsPerClump);
  let fi = 0;
  fernClumps.forEach((cl) => {
    const baseY = getTerrainHeight(cl.x, cl.z);
    for (let f = 0; f < frondsPerClump; f++) {
      dummy.position.set(cl.x, baseY - 0.04, cl.z);
      dummy.rotation.set(0.18 + rand() * 0.32, (f / frondsPerClump) * Math.PI * 2 + rand() * 0.4, (rand() - 0.5) * 0.16);
      const s = cl.sc * (0.85 + rand() * 0.35);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      fernInst.setMatrixAt(fi++, dummy.matrix);
    }
  });
  fernInst.instanceMatrix.needsUpdate = true;
  group.add(fernInst);

  // Subtle nocturnal forest fireflies drifting among the ferns
  const ffCount = 90;
  const ffPos = new Float32Array(ffCount * 3);
  const ffBase = new Float32Array(ffCount * 3);
  for (let i = 0; i < ffCount; i++) {
    const x = (rand() - 0.5) * 44;
    const z = (rand() - 0.5) * 44;
    const y = getTerrainHeight(x, z) + 0.8 + rand() * 4.5;
    ffPos[i * 3] = ffBase[i * 3] = x;
    ffPos[i * 3 + 1] = ffBase[i * 3 + 1] = y;
    ffPos[i * 3 + 2] = ffBase[i * 3 + 2] = z;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const ffMat = new THREE.PointsMaterial({
    map: pbr.softGlow,
    color: 0xd9f28a,
    size: 0.24,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  group.add(fireflies);

  // -------------------------------------------------------------------------
  // 5. Concrete Boundary Wall & Flush Non-Overlapping Wrought-Iron Gate (fixes M7!)
  // -------------------------------------------------------------------------
  const wallBundle = pbr.cloneTiled(pbr.weatheredConcrete, 3.2, 1.1);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallBundle.map,
    normalMap: wallBundle.normalMap,
    roughnessMap: wallBundle.roughnessMap,
    roughness: 0.92,
    metalness: 0.04,
    color: 0x9aa09a,
  });
  wallMat.userData.noise = 'concrete';

  const copingMat = new THREE.MeshStandardMaterial({
    map: pbr.weatheredConcrete.map,
    normalMap: pbr.weatheredConcrete.normalMap,
    roughness: 0.88,
    color: 0x7b8278,
  });
  copingMat.userData.noise = 'concrete';

  const addWallSegment = (x, z, w, d, h = 2.65) => {
    addBox(group, w, h, d, wallMat, x, h / 2, z, { radius: RADIUS_WALL, surface: 'concrete', registry });
    addBox(group, w + 0.12, 0.16, d + 0.14, copingMat, x, h + 0.08, z, { radius: 0.03, surface: 'concrete', registry });
  };

  // Front perimeter wall flush against piers at X = -8.5, -0.18, +3.58, +8.5 (pier width 0.76 -> faces at -8.12, -0.56, +3.96, +8.12)
  addWallSegment(-4.34, 8.5, 7.56, 0.48, 2.55);
  addWallSegment(6.04, 8.5, 4.16, 0.48, 2.55);
  // Side & rear walls flush between corner piers
  addWallSegment(-8.5, 1.0, 0.48, 14.24, 2.65);
  addWallSegment(8.5, 1.0, 0.48, 14.24, 2.65);
  addWallSegment(0, -6.5, 16.24, 0.48, 2.65);

  const addPier = (px, pz, h = 3.05) => {
    addBox(group, 0.76, h, 0.76, copingMat, px, h / 2, pz, { radius: 0.025, surface: 'concrete', registry });
    addBox(group, 0.92, 0.18, 0.92, copingMat, px, h + 0.09, pz, { radius: 0.03, surface: 'concrete', registry });
  };
  addPier(-0.18, 8.5, 2.85);
  addPier(3.58, 8.5, 2.85);
  addPier(-8.5, 8.5, 2.95);
  addPier(8.5, 8.5, 2.95);
  addPier(-8.5, -6.5, 2.95);
  addPier(8.5, -6.5, 2.95);

  // Subtle alpha-tested creeping moss/fern clusters along front wall coping
  const ivyCardMat = new THREE.MeshStandardMaterial({
    map: pbr.pineBough,
    alphaTest: 0.45,
    alphaToCoverage: false,
    side: THREE.DoubleSide,
    roughness: 0.94,
    color: 0x3f623e,
  });
  ivyCardMat.userData.noise = 'none';
  for (let i = 0; i < 28; i++) {
    const ix = -7.9 + rand() * 15.8;
    if (ix > -0.6 && ix < 4.0) continue;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.85 + rand() * 0.45, 0.72 + rand() * 0.4), ivyCardMat);
    card.position.set(ix, 2.48 - rand() * 0.25, 8.79);
    card.rotation.z = Math.PI + (rand() - 0.5) * 0.35;
    group.add(card);
  }

  // Interactive Double Wrought-Iron Gate: clear opening X in [0.20..3.20] = 3.00 m
  // Each leaf width = 1.48 m -> closed gap = 0.04 m (ZERO overlap / ZERO z-fighting!)
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f24,
    roughness: 0.44,
    metalness: 0.80,
  });
  ironMat.userData.noise = 'metal';

  const buildGateLeaf = (width, hingeDir) => {
    const pivot = new THREE.Group();
    const bars = 10;
    [0.25, 1.35, 2.38].forEach((ry) => {
      addBox(pivot, width, 0.06, 0.06, ironMat, hingeDir * width * 0.5, ry, 0.02, {
        radius: 0.008,
        collide: false,
        cast: true,
      });
    });
    for (let i = 0; i < bars; i++) {
      const bx = hingeDir * (0.06 + (i / (bars - 1)) * (width - 0.12));
      const archLift = Math.sin((i / (bars - 1)) * Math.PI * 0.5 * (hingeDir === 1 ? 1 : -1) + (hingeDir === 1 ? 0 : Math.PI * 0.5)) * 0.22;
      const barH = 2.45 + archLift;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.036, barH, 0.036), ironMat);
      bar.position.set(bx, barH * 0.5 + 0.06, 0.025);
      bar.castShadow = true;
      pivot.add(bar);
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 4), ironMat);
      spear.position.set(bx, barH + 0.12, 0.025);
      pivot.add(spear);
    }
    const plate = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 1.85, 0.04), ironMat);
    plate.position.set(hingeDir * width * 0.5, 1.02, -0.025);
    pivot.add(plate);

    // Invisible solid collision & interaction proxy box covering full gate leaf
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(width, 2.48, 0.10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(hingeDir * width * 0.5, 1.24, 0);
    pivot.add(proxy);

    return { pivot, proxy };
  };

  const gateL = buildGateLeaf(1.48, 1);
  gateL.pivot.position.set(0.21, 0, 8.5);
  const gateR = buildGateLeaf(1.48, -1);
  gateR.pivot.position.set(3.19, 0, 8.5);
  group.add(gateL.pivot, gateR.pivot);

  let gateDoorDef = null;
  if (registry) {
    registry.addDynamicCollider({ id: 'gateL', mesh: gateL.proxy, group: gateL.pivot, surface: 'metal' });
    registry.addDynamicCollider({ id: 'gateR', mesh: gateR.proxy, group: gateR.pivot, surface: 'metal' });
    gateDoorDef = registry.addDoor({
      id: 'gate',
      type: 'double_hinged',
      open: false,
      progress: 0,
      duration: 1.05,
      leaves: [
        { pivot: gateL.pivot, axis: 'y', closed: 0, open: 1.54, colliderId: 'gateL' },
        { pivot: gateR.pivot, axis: 'y', closed: 0, open: -1.54, colliderId: 'gateR' },
      ],
      pitch: 0.72,
      label: 'Iron Boundary Gate',
      width: 2.96,
    });
    registry.addInteractable({
      id: 'gate',
      kind: 'door',
      label: 'Iron Boundary Gate',
      proxy: [gateL.proxy, gateR.proxy],
      getPrompt: () => (gateDoorDef.open ? '[E] Close Iron Gate' : '[E] Open Iron Gate'),
      action: () => gateDoorDef.toggle(),
    });
  }

  // Organic noise-displaced mossy rocks outside camera sightlines
  const rockMat = new THREE.MeshStandardMaterial({
    map: pbr.mossStone.map,
    normalMap: pbr.mossStone.normalMap,
    roughnessMap: pbr.mossStone.roughnessMap,
    roughness: 0.92,
    color: 0x9aa69a,
  });
  rockMat.userData.noise = 'stone';

  for (let i = 0; i < 36; i++) {
    const rx = (rand() - 0.5) * 62;
    const rz = (rand() - 0.5) * 62;
    if (rx > -9.4 && rx < 9.4 && rz > -7.4 && rz < 9.4) continue;
    if (rx > -6.5 && rx < 7.5 && rz > 8.0 && rz < 21.0) continue;
    if (rx > -27.5 && rx < -16.5 && rz > -6.0 && rz < 9.0) continue;
    if (rx > 12.0 && rx < 22.0 && rz > -17.0 && rz < -5.0) continue;
    if (rx > 8.0 && rx < 19.0 && rz > 0.0 && rz < 13.0) continue;
    const rs = 0.42 + rand() * 0.85;
    const rGeo = new THREE.IcosahedronGeometry(rs, 2);
    const rp = rGeo.attributes.position;
    const rSeed = Math.floor(rand() * 1000);
    for (let vi = 0; vi < rp.count; vi++) {
      const vx = rp.getX(vi);
      const vy = rp.getY(vi);
      const vz = rp.getZ(vi);
      const disp = 0.78 + fbm2D(vx * 1.4 + rSeed, vz * 1.4 + vy * 1.1, 3, rSeed) * 0.44;
      rp.setXYZ(vi, vx * disp * 1.18, vy * disp * 0.62, vz * disp);
    }
    rGeo.computeVertexNormals();
    const ry = getTerrainHeight(rx, rz);
    const rMesh = makeMesh(rGeo, rockMat, {
      collide: true,
      cast: true,
      receive: true,
      surface: 'stone',
      pos: [rx, ry + rs * 0.22, rz],
      rot: [rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3],
    });
    group.add(rMesh);
    if (registry) registry.addStaticCollider(rMesh);
  }

  scene.add(group);

  const toggleGate = () => (gateDoorDef ? gateDoorDef.toggle() : null);

  const update = (dt, elapsed, weather) => {
    // Firefly drift
    const arr = ffGeo.attributes.position.array;
    for (let i = 0; i < ffCount; i++) {
      arr[i * 3] = ffBase[i * 3] + Math.sin(elapsed * 0.65 + i * 1.7) * 0.85;
      arr[i * 3 + 1] = ffBase[i * 3 + 1] + Math.cos(elapsed * 0.9 + i * 2.1) * 0.42;
      arr[i * 3 + 2] = ffBase[i * 3 + 2] + Math.cos(elapsed * 0.55 + i * 1.3) * 0.85;
    }
    ffGeo.attributes.position.needsUpdate = true;
    ffMat.opacity = weather === 'noon' ? 0.0 : weather === 'rain' ? 0.22 : 0.78;

    // God rays visible during Noon sky gaps
    godRayMat.uniforms.uOpacity.value = weather === 'noon' ? 0.11 : 0.0;

    // Live wind sway uniforms on every instanced tree canopy
    windUniforms.uWindTime.value = elapsed;
    windUniforms.uWindStrength.value = weather === 'rain' ? 0.52 : weather === 'noon' ? 0.20 : 0.14;
  };

  return { group, toggleGate, update, getTerrainHeight };
}
