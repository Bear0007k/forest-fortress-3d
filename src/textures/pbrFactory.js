import * as THREE from 'three';
import { mulberry32, hash2D, fbm2D } from '../utils/random.js';

import weatheredConcreteUrl from '../assets/textures/tex_weathered_concrete.jpg';
import woodInteriorUrl from '../assets/textures/tex_wood_interior.jpg';
import persianRugUrl from '../assets/textures/tex_persian_rug.jpg';
import framedArtUrl from '../assets/textures/tex_framed_art.jpg';
import bunkerConcreteUrl from '../assets/textures/tex_bunker_concrete.jpg';
import slateRoofUrl from '../assets/textures/tex_slate_roof.jpg';
import solarPanelsUrl from '../assets/textures/tex_solar_panels.jpg';
import satelliteScreenUrl from '../assets/textures/tex_satellite_screen.jpg';
import forestBackdropUrl from '../assets/textures/tex_forest_backdrop.jpg';
import crateStencilsUrl from '../assets/textures/tex_crate_stencils.jpg';
import referenceThumbUrl from '../assets/textures/reference_thumb.jpg';
import pineBoughAtlasUrl from '../assets/textures/tex_pine_bough_atlas.png';
import barkPineTileUrl from '../assets/textures/tex_bark_pine_tile.jpg';

export { referenceThumbUrl };

// Always load via Image() so data: URLs work under strict CSP (never fetch)
function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// Sobel 3x3 filter turning luminance heightfield into tangent-space normal map
function heightToNormalCanvas(srcCanvas, strength = 2.5, tileable = true) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const src = sCtx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    lum[i] = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
  }

  const outCanvas = createCanvas(w, h);
  const oCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  const outImg = oCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    if (tileable) {
      x = ((x % w) + w) % w;
      y = ((y % h) + h) % h;
    } else {
      x = Math.max(0, Math.min(w - 1, x));
      y = Math.max(0, Math.min(h - 1, y));
    }
    return lum[y * w + x];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  oCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function heightToRoughnessCanvas(srcCanvas, minR = 0.45, maxR = 0.92, invert = true) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const src = sCtx.getImageData(0, 0, w, h).data;
  const outCanvas = createCanvas(w, h);
  const oCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  const outImg = oCtx.createImageData(w, h);
  const dst = outImg.data;
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    let v = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
    if (invert) v = 1 - v;
    const r = Math.max(0, Math.min(255, Math.round((minR + (maxR - minR) * v) * 255)));
    dst[o] = r;
    dst[o + 1] = r;
    dst[o + 2] = r;
    dst[o + 3] = 255;
  }
  oCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function configureTex(tex, { repeatX = 1, repeatY = 1, srgb = false, wrap = THREE.RepeatWrapping, anisotropy = 8 } = {}) {
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function deriveMapsFromImage(img, opts = {}) {
  const {
    size = 512,
    height = size,
    normalStrength = 2.6,
    minR = 0.55,
    maxR = 0.94,
    invertRough = true,
    tileable = true,
    repeatX = 1,
    repeatY = 1,
    wrap = THREE.RepeatWrapping,
  } = opts;

  const canvas = createCanvas(size, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, height);

  const map = configureTex(new THREE.CanvasTexture(canvas), { repeatX, repeatY, srgb: true, wrap });
  const normalCanvas = heightToNormalCanvas(canvas, normalStrength, tileable);
  const normalMap = configureTex(new THREE.CanvasTexture(normalCanvas), { repeatX, repeatY, srgb: false, wrap });
  const roughCanvas = heightToRoughnessCanvas(canvas, minR, maxR, invertRough);
  const roughnessMap = configureTex(new THREE.CanvasTexture(roughCanvas), { repeatX, repeatY, srgb: false, wrap });

  return { map, normalMap, roughnessMap, canvas };
}

// Create a cloned texture view with custom tiling (shares GPU image)
export function cloneTiled(baseBundle, repeatX, repeatY) {
  const cloneTex = (t, srgb) => {
    const c = t.clone();
    c.repeat.set(repeatX, repeatY);
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    c.needsUpdate = true;
    return c;
  };
  return {
    map: cloneTex(baseBundle.map, true),
    normalMap: baseBundle.normalMap ? cloneTex(baseBundle.normalMap, false) : null,
    roughnessMap: baseBundle.roughnessMap ? cloneTex(baseBundle.roughnessMap, false) : null,
  };
}

// Slice one quadrant from the 2x2 framed art atlas
export function getArtQuadrantTexture(baseArtMap, col, row) {
  const t = baseArtMap.clone();
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(0.47, 0.47);
  t.offset.set(col === 0 ? 0.015 : 0.515, row === 0 ? 0.515 : 0.015);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Generators (fallbacks & organic props)
// ---------------------------------------------------------------------------

function makeSealedConcreteFloor() {
  const size = 512;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rC = createCanvas(size, size);
  const rCtx = rC.getContext('2d', { willReadFrequently: true });
  const rImg = rCtx.createImageData(size, size);
  const rd = rImg.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = fbm2D(x / 64, y / 64, 5, 11);
      const n2 = fbm2D(x / 18, y / 18, 3, 29);
      const speck = hash2D(x, y, 77) * 0.08;
      const swirl = Math.sin(x * 0.03 + n1 * 4.5) * 0.03 + Math.cos(y * 0.025 + n1 * 4.0) * 0.03;
      const base = Math.max(0.14, Math.min(0.48, 0.25 + (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.08 + swirl + speck - 0.04));
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(base * 255 * 1.04);
      d[idx + 1] = Math.round(base * 255 * 0.99);
      d[idx + 2] = Math.round(base * 255 * 0.91);
      d[idx + 3] = 255;

      const rv = Math.round((0.24 + (1 - n1) * 0.24 + n2 * 0.08) * 255);
      rd[idx] = rv;
      rd[idx + 1] = rv;
      rd[idx + 2] = rv;
      rd[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(20, 18, 15, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  rCtx.putImageData(rImg, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 1.1, true)), { srgb: false }),
    roughnessMap: configureTex(new THREE.CanvasTexture(rC), { srgb: false }),
  };
}

function makeForestSoil() {
  const size = 512;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rand = mulberry32(404);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n1 = fbm2D(x / 48, y / 48, 5, 13);
      const n2 = fbm2D(x / 10, y / 10, 3, 41);
      const n3 = hash2D(x, y, 131) * 0.08;
      const moss = Math.max(0, Math.min(1, (fbm2D(x / 36, y / 36, 4, 91) - 0.38) * 2.4));
      const soilR = 34 + n1 * 26 + n2 * 16 + n3 * 18;
      const soilG = 28 + n1 * 21 + n2 * 14 + n3 * 14;
      const soilB = 20 + n1 * 14 + n2 * 10 + n3 * 10;
      const mossR = 26 + n2 * 18;
      const mossG = 52 + n1 * 32 + n2 * 20;
      const mossB = 24 + n2 * 12;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(soilR * (1 - moss) + mossR * moss);
      d[idx + 1] = Math.round(soilG * (1 - moss) + mossG * moss);
      d[idx + 2] = Math.round(soilB * (1 - moss) + mossB * moss);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fallen pine needles, bark chips, and twigs
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 1200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 5 + rand() * 14;
    const pick = rand();
    ctx.strokeStyle = pick > 0.45 ? 'rgba(72,50,30,0.62)' : pick > 0.2 ? 'rgba(34,54,28,0.58)' : 'rgba(92,68,42,0.45)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
    ctx.stroke();
  }
  // Tiny pebbles & leaf bits
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(64,62,56,0.45)' : 'rgba(84,56,30,0.45)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 1.0 + rand() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 3.2, true)), { srgb: false }),
    roughnessMap: configureTex(new THREE.CanvasTexture(heightToRoughnessCanvas(c, 0.72, 0.98, true)), { srgb: false }),
  };
}

function makeMossStone() {
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const rock = fbm2D(x / 28, y / 28, 4, 307);
      const grain = fbm2D(x / 6, y / 6, 3, 509);
      const moss = Math.max(0, Math.min(1, (fbm2D(x / 22, y / 22, 4, 811) - 0.42) * 3.0));
      const rR = 54 + rock * 38 + grain * 18;
      const rG = 56 + rock * 36 + grain * 18;
      const rB = 54 + rock * 32 + grain * 16;
      const mR = 28 + grain * 24;
      const mG = 58 + rock * 34 + grain * 24;
      const mB = 26 + grain * 14;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(rR * (1 - moss) + mR * moss);
      d[idx + 1] = Math.round(rG * (1 - moss) + mG * moss);
      d[idx + 2] = Math.round(rB * (1 - moss) + mB * moss);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 3.6, true)), { srgb: false }),
    roughnessMap: configureTex(new THREE.CanvasTexture(heightToRoughnessCanvas(c, 0.72, 0.98, true)), { srgb: false }),
  };
}

function makeCognacLeather() {
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const cell = 64;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + y) % cell) / cell - 0.5;
      const v = ((x - y + size * 2) % cell) / cell - 0.5;
      const dist = Math.sqrt(u * u + v * v);
      const pillow = Math.max(0.25, 1 - Math.pow(Math.max(0, 0.52 - dist) * 0.2, 2));
      const button = dist < 0.08 ? 0.35 : 1.0;
      const seam = Math.min(Math.abs(u), Math.abs(v)) > 0.46 ? 0.58 : 1.0;
      const grain = fbm2D(x / 6, y / 6, 3, 21) * 0.16;
      const shade = Math.min(1.0, (0.7 + grain) * pillow * seam * button * (0.85 + 0.18 * (1 - dist * 1.6)));
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(118 * shade);
      d[idx + 1] = Math.round(62 * shade);
      d[idx + 2] = Math.round(32 * shade);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 3.0, true)), { srgb: false }),
    roughnessMap: configureTex(new THREE.CanvasTexture(heightToRoughnessCanvas(c, 0.38, 0.68, true)), { srgb: false }),
  };
}

function makeLinenFabric(baseHex = [110, 96, 80]) {
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin(x * 1.55) * 0.08;
      const weft = Math.sin(y * 1.55) * 0.08;
      const n = (fbm2D(x / 20, y / 20, 3, 55) - 0.5) * 0.18;
      const f = 0.92 + warp + weft + n;
      const idx = (y * size + x) * 4;
      d[idx] = Math.max(0, Math.min(255, Math.round(baseHex[0] * f)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(baseHex[1] * f)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(baseHex[2] * f)));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 1.4, true)), { srgb: false }),
  };
}

function makeStoneHearth() {
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#2d2925';
  ctx.fillRect(0, 0, size, size);
  const rand = mulberry32(99);
  const rows = 7;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 === 0 ? 0 : -24;
    while (x < size) {
      const w = 36 + rand() * 34;
      const shade = 70 + rand() * 48;
      const warm = rand() * 14;
      ctx.fillStyle = `rgb(${Math.round(shade + warm)}, ${Math.round(shade + warm * 0.5)}, ${Math.round(shade - 6)})`;
      ctx.beginPath();
      ctx.roundRect(x + 2.5, r * rh + 2.5, w - 5, rh - 5, 5);
      ctx.fill();
      ctx.fillStyle = `rgba(255,235,205,${0.05 + rand() * 0.08})`;
      ctx.fillRect(x + 5, r * rh + 4, w - 10, 5);
      x += w;
    }
  }
  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 3.8, true)), { srgb: false }),
    roughnessMap: configureTex(new THREE.CanvasTexture(heightToRoughnessCanvas(c, 0.72, 0.96, true)), { srgb: false }),
  };
}

function makeCorrugatedSteel() {
  const size = 256;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const wave = Math.sin((y / size) * Math.PI * 2 * 18) * 0.5 + 0.5;
    for (let x = 0; x < size; x++) {
      const n = fbm2D(x / 18, y / 18, 3, 88) * 0.14;
      const stain = Math.max(0, (fbm2D(x / 32, y / 52, 3, 19) - 0.55) * 1.4);
      const base = (0.18 + wave * 0.22 + n) * (1 - stain * 0.28);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(base * 215);
      d[idx + 1] = Math.round(base * 228);
      d[idx + 2] = Math.round(base * 238);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 3.2, true)), { srgb: false }),
    roughnessMap: configureTex(new THREE.CanvasTexture(heightToRoughnessCanvas(c, 0.38, 0.72, true)), { srgb: false }),
  };
}

function makeBiogasRivetedSteel() {
  const size = 512;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm2D(x / 32, y / 32, 4, 101);
      const rust = Math.max(0, (fbm2D(x / 40, y / 40, 3, 211) - 0.58) * 2.2);
      const r = (48 + n * 30) * (1 - rust) + 96 * rust;
      const g = (48 + n * 28) * (1 - rust) + 52 * rust;
      const b = (50 + n * 26) * (1 - rust) + 34 * rust;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(r);
      d[idx + 1] = Math.round(g);
      d[idx + 2] = Math.round(b);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(18,16,14,0.65)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const px = (i * size) / 8;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, size);
    ctx.stroke();
    for (let ry = 12; ry < size; ry += 22) {
      ctx.fillStyle = '#201e1c';
      ctx.beginPath();
      ctx.arc(px + 8, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6c6862';
      ctx.beginPath();
      ctx.arc(px + 7.2, ry - 0.8, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return {
    map: configureTex(new THREE.CanvasTexture(c), { srgb: true }),
    normalMap: configureTex(new THREE.CanvasTexture(heightToNormalCanvas(c, 3.0, true)), { srgb: false }),
    roughnessMap: configureTex(new THREE.CanvasTexture(heightToRoughnessCanvas(c, 0.50, 0.86, true)), { srgb: false }),
  };
}

// High-detail procedural 2x2 broadleaf oak/beech twig cluster atlas (fallback when Gemini quota hit)
function makeBroadleafAtlas() {
  const size = 512;
  const half = size / 2;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, size, size);
  const rand = mulberry32(808);

  const drawLeaf = (cx, cy, ang, len, wid, shade) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const r = Math.round((34 + shade * 38));
    const g = Math.round((64 + shade * 58));
    const b = Math.round((28 + shade * 24));
    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, `rgb(${Math.max(10, r - 10)},${Math.max(20, g - 14)},${Math.max(10, b - 6)})`);
    grad.addColorStop(0.55, `rgb(${r},${g},${b})`);
    grad.addColorStop(1, `rgb(${Math.min(255, r + 14)},${Math.min(255, g + 16)},${Math.min(255, b + 8)})`);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    // Lobed oak/beech contour
    for (let s = 1; s <= 5; s++) {
      const t = s / 5;
      const lobe = 1.0 + 0.24 * Math.sin(t * Math.PI * 5);
      ctx.lineTo(len * t, -wid * Math.sin(t * Math.PI) * lobe);
    }
    ctx.lineTo(len + 2, 0);
    for (let s = 5; s >= 1; s--) {
      const t = s / 5;
      const lobe = 1.0 + 0.24 * Math.sin(t * Math.PI * 5);
      ctx.lineTo(len * t, wid * Math.sin(t * Math.PI) * lobe);
    }
    ctx.closePath();
    ctx.fill();
    // Midrib vein
    ctx.strokeStyle = 'rgba(18, 34, 16, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.9, 0);
    ctx.stroke();
    ctx.restore();
  };

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const ox = col * half + half * 0.5;
      const oy = row * half + half * 0.5;
      // Branching twigs radiating inside quadrant
      for (let b = 0; b < 5; b++) {
        const ba = (b / 5) * Math.PI * 2 + (rand() - 0.5) * 0.5;
        const bl = 52 + rand() * 34;
        const bx1 = ox + Math.cos(ba) * bl;
        const by1 = oy + Math.sin(ba) * bl;
        ctx.strokeStyle = '#3b2e22';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(bx1, by1);
        ctx.stroke();

        for (let l = 0; l < 7; l++) {
          const t = 0.25 + (l / 7) * 0.78;
          const lx = ox + (bx1 - ox) * t + (rand() - 0.5) * 14;
          const ly = oy + (by1 - oy) * t + (rand() - 0.5) * 14;
          const la = ba + (l % 2 === 0 ? 0.7 : -0.7) + (rand() - 0.5) * 0.5;
          drawLeaf(lx, ly, la, 30 + rand() * 20, 12 + rand() * 9, rand());
        }
      }
      // Dense center leaves
      for (let cL = 0; cL < 8; cL++) {
        drawLeaf(
          ox + (rand() - 0.5) * 28,
          oy + (rand() - 0.5) * 28,
          rand() * Math.PI * 2,
          28 + rand() * 20,
          12 + rand() * 8,
          0.25 + rand() * 0.65
        );
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// Alpha-tested realistic serrated fern frond texture
function makeFernFrondAlpha() {
  const w = 256;
  const h = 512;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = '#1b3117';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.quadraticCurveTo(w / 2 + 4, h * 0.45, w / 2, 16);
  ctx.stroke();

  const pairs = 19;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = h - 28 - t * (h - 58);
    const taper = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.96);
    const len = 18 + taper * 98;
    const thickness = 8 + taper * 12;

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(w / 2, y);
      ctx.rotate(side * (-0.32 - t * 0.14));
      const grad = ctx.createLinearGradient(0, 0, side * len, 0);
      grad.addColorStop(0, '#182f15');
      grad.addColorStop(0.55, '#254a21');
      grad.addColorStop(1, '#315d28');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      const steps = 6;
      for (let s = 1; s <= steps; s++) {
        const st = s / steps;
        const px = side * len * st;
        const py = -thickness * (1 - st * 0.85) * (s % 2 === 0 ? 0.65 : 1.0);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(side * (len + 4), 0);
      for (let s = steps; s >= 1; s--) {
        const st = s / steps;
        const px = side * len * st;
        const py = thickness * (1 - st * 0.85) * (s % 2 === 0 ? 0.65 : 1.0);
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function makeSoftGlowTexture() {
  const size = 128;
  const c = createCanvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export async function createPBRFactory() {
  const [
    concreteImg,
    woodImg,
    rugImg,
    artImg,
    bunkerImg,
    slateImg,
    solarImg,
    satScreenImg,
    forestBgImg,
    crateImg,
    pineAtlasImg,
    barkTileImg,
  ] = await Promise.all([
    loadImageFromUrl(weatheredConcreteUrl),
    loadImageFromUrl(woodInteriorUrl),
    loadImageFromUrl(persianRugUrl),
    loadImageFromUrl(framedArtUrl),
    loadImageFromUrl(bunkerConcreteUrl),
    loadImageFromUrl(slateRoofUrl),
    loadImageFromUrl(solarPanelsUrl),
    loadImageFromUrl(satelliteScreenUrl),
    loadImageFromUrl(forestBackdropUrl),
    loadImageFromUrl(crateStencilsUrl),
    loadImageFromUrl(pineBoughAtlasUrl),
    loadImageFromUrl(barkPineTileUrl),
  ]);

  const weatheredConcrete = deriveMapsFromImage(concreteImg, {
    size: 512,
    normalStrength: 3.1,
    minR: 0.72,
    maxR: 0.96,
  });
  const woodInterior = deriveMapsFromImage(woodImg, {
    size: 512,
    normalStrength: 1.9,
    minR: 0.48,
    maxR: 0.78,
  });
  const persianRug = deriveMapsFromImage(rugImg, {
    size: 512,
    height: 342,
    normalStrength: 1.2,
    minR: 0.85,
    maxR: 0.98,
    tileable: false,
    wrap: THREE.ClampToEdgeWrapping,
  });
  const framedArtMap = configureTex(
    new THREE.CanvasTexture(deriveMapsFromImage(artImg, { size: 512, tileable: false }).canvas),
    { srgb: true, wrap: THREE.ClampToEdgeWrapping }
  );
  const bunkerConcrete = deriveMapsFromImage(bunkerImg, {
    size: 512,
    normalStrength: 2.3,
    minR: 0.65,
    maxR: 0.92,
  });
  const slateRoof = deriveMapsFromImage(slateImg, {
    size: 512,
    normalStrength: 3.4,
    minR: 0.56,
    maxR: 0.88,
  });
  const solarPanels = deriveMapsFromImage(solarImg, {
    size: 512,
    normalStrength: 1.2,
    minR: 0.14,
    maxR: 0.36,
    invertRough: false,
  });
  const satelliteScreenCanvas = createCanvas(640, 360);
  satelliteScreenCanvas.getContext('2d', { willReadFrequently: true }).drawImage(satScreenImg, 0, 0, 640, 360);
  const forestBackdropCanvas = createCanvas(640, 360);
  forestBackdropCanvas.getContext('2d', { willReadFrequently: true }).drawImage(forestBgImg, 0, 0, 640, 360);
  const forestBackdrop = configureTex(new THREE.CanvasTexture(forestBackdropCanvas), {
    repeatX: 6,
    repeatY: 1,
    srgb: true,
    wrap: THREE.RepeatWrapping,
  });
  const crateStencils = deriveMapsFromImage(crateImg, {
    size: 512,
    normalStrength: 2.0,
    minR: 0.72,
    maxR: 0.95,
    tileable: false,
    wrap: THREE.ClampToEdgeWrapping,
  });

  // AI-generated pine bark tile (seamless!)
  const forestBark = deriveMapsFromImage(barkTileImg, {
    size: 512,
    normalStrength: 4.0,
    minR: 0.78,
    maxR: 0.98,
    tileable: true,
    wrap: THREE.RepeatWrapping,
  });

  // AI-generated 2x2 RGBA pine bough atlas (with white bg removed & RGB bleed)
  const pineAtlasTex = configureTex(new THREE.Texture(pineAtlasImg), {
    srgb: true,
    wrap: THREE.ClampToEdgeWrapping,
    anisotropy: 8,
  });

  // Single-quadrant bough texture for delicate ivy/moss draping cards
  const pineBough = pineAtlasTex.clone();
  pineBough.wrapS = THREE.ClampToEdgeWrapping;
  pineBough.wrapT = THREE.ClampToEdgeWrapping;
  pineBough.repeat.set(0.48, 0.48);
  pineBough.offset.set(0.01, 0.51);
  pineBough.colorSpace = THREE.SRGBColorSpace;
  pineBough.needsUpdate = true;

  // High-detail procedural broadleaf atlas + forest floor + moss stone
  const broadleafAtlas = makeBroadleafAtlas();
  const sealedConcreteFloor = makeSealedConcreteFloor();
  const forestSoil = makeForestSoil();
  const mossStone = makeMossStone();
  const cognacLeather = makeCognacLeather();
  const linenTaupe = makeLinenFabric([106, 92, 76]);
  const linenCream = makeLinenFabric([172, 158, 138]);
  const stoneHearth = makeStoneHearth();
  const corrugatedSteel = makeCorrugatedSteel();
  const biogasSteel = makeBiogasRivetedSteel();
  const fernFrond = makeFernFrondAlpha();
  const softGlow = makeSoftGlowTexture();

  return {
    weatheredConcrete,
    woodInterior,
    persianRug,
    framedArtMap,
    bunkerConcrete,
    slateRoof,
    solarPanels,
    satelliteScreenCanvas,
    forestBackdrop,
    crateStencils,
    sealedConcreteFloor,
    forestSoil,
    forestBark,
    mossStone,
    cognacLeather,
    linenTaupe,
    linenCream,
    stoneHearth,
    corrugatedSteel,
    biogasSteel,
    fernFrond,
    pineBough,
    pineAtlas: pineAtlasTex,
    broadleafAtlas,
    softGlow,
    cloneTiled,
    getArtQuadrantTexture,
  };
}
