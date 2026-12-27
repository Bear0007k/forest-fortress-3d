import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const RADIUS_WALL = 0.015;
export const RADIUS_FURNITURE = 0.025;
export const RADIUS_CUSHION = 0.07;
export const RADIUS_CRATE = 0.01;

const geoCache = new Map();

/**
 * Return a cached RoundedBoxGeometry (or BoxGeometry if radius <= 0).
 * Radius is automatically clamped so thin boards/plates stay clean.
 */
export function boxGeo(w, h, d, radius = RADIUS_WALL, segments = 1) {
  const safeW = Math.max(0.004, w);
  const safeH = Math.max(0.004, h);
  const safeD = Math.max(0.004, d);
  const minDim = Math.min(safeW, safeH, safeD);
  const r = radius > 0 ? Math.min(radius, minDim * 0.44) : 0;
  const seg = r > 0.003 ? segments : 0;
  const key = `${Math.round(safeW * 1000)}_${Math.round(safeH * 1000)}_${Math.round(safeD * 1000)}_${Math.round(r * 1000)}_${seg}`;
  let geo = geoCache.get(key);
  if (!geo) {
    if (r > 0.003) {
      geo = new RoundedBoxGeometry(safeW, safeH, safeD, seg, r);
    } else {
      geo = new THREE.BoxGeometry(safeW, safeH, safeD);
    }
    geoCache.set(key, geo);
  }
  return geo;
}

/**
 * Construct a mesh tagged consistently for shadows, collision, surface footsteps, and surface noise.
 */
export function makeMesh(
  geo,
  mat,
  {
    collide = true,
    cast = true,
    receive = true,
    surface = 'concrete',
    noise = undefined,
    pos = null,
    rot = null,
    name = '',
  } = {}
) {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.userData.collide = collide;
  m.userData.surface = surface;
  if (noise !== undefined && mat) {
    mat.userData.noise = noise;
  }
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  return m;
}

export function addBox(
  parent,
  w,
  h,
  d,
  mat,
  x,
  y,
  z,
  {
    radius = RADIUS_WALL,
    collide = true,
    cast = true,
    receive = true,
    surface = 'concrete',
    noise = undefined,
    rx = 0,
    ry = 0,
    rz = 0,
    registry = null,
    segments = 1,
    lint = false,
  } = {}
) {
  const m = makeMesh(boxGeo(w, h, d, radius, segments), mat, {
    collide,
    cast,
    receive,
    surface,
    noise,
    pos: [x, y, z],
    rot: [rx, ry, rz],
  });
  parent.add(m);
  if (registry && collide) {
    registry.addStaticCollider(m);
  }
  if (registry && lint) {
    registry.addLintProp({ mesh: m, w, h, d, category: lint === true ? 'prop' : lint });
  }
  return m;
}

/**
 * Build a non-overlapping wall centered on local X in [-length/2, +length/2], Y in [0, height], Z in [-thickness/2, +thickness/2]
 * with exact rectangular openings: [{ x0, x1, y0, y1 }, ...].
 */
export function wallWithOpenings(
  length,
  height,
  thickness,
  openings,
  mat,
  {
    radius = RADIUS_WALL,
    collide = true,
    cast = true,
    receive = true,
    surface = 'concrete',
    registry = null,
  } = {}
) {
  const wallGroup = new THREE.Group();
  const half = length * 0.5;

  // Sort openings left-to-right and clamp strictly within wall bounds
  const sorted = (openings || [])
    .map((o) => ({
      x0: Math.max(-half, Math.min(half, o.x0)),
      x1: Math.max(-half, Math.min(half, o.x1)),
      y0: Math.max(0, Math.min(height, o.y0)),
      y1: Math.max(0, Math.min(height, o.y1)),
    }))
    .filter((o) => o.x1 - o.x0 > 0.01 && o.y1 - o.y0 > 0.01)
    .sort((a, b) => a.x0 - b.x0);

  let cursor = -half;
  const emit = (x0, x1, y0, y1) => {
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0.005 || h <= 0.005) return;
    addBox(wallGroup, w, h, thickness, mat, (x0 + x1) * 0.5, (y0 + y1) * 0.5, 0, {
      radius,
      collide,
      cast,
      receive,
      surface,
      registry,
      segments: 1,
    });
  };

  for (const op of sorted) {
    if (op.x0 > cursor + 0.005) {
      emit(cursor, op.x0, 0, height);
    }
    const sx0 = Math.max(cursor, op.x0);
    if (op.y0 > 0.005) {
      emit(sx0, op.x1, 0, op.y0); // Sill below opening
    }
    if (op.y1 < height - 0.005) {
      emit(sx0, op.x1, op.y1, height); // Lintel above opening
    }
    cursor = Math.max(cursor, op.x1);
  }
  if (cursor < half - 0.005) {
    emit(cursor, half, 0, height);
  }

  return wallGroup;
}

export function getGeoCacheSize() {
  return geoCache.size;
}
