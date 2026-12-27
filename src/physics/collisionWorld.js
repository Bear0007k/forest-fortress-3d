import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const WORLD_RADIUS = 56.0;

/**
 * BVH-backed capsule collision & occluded raycasting world built from the central registry.
 */
export function createCollisionWorld() {
  let staticBvh = null;
  let staticMergedMesh = null;
  let dynamicEntries = [];
  let treeTrunks = [];
  const floorSurfaceBoxes = [];

  // Reusable scratch objects (zero per-frame GC allocations)
  const tmpBox = new THREE.Box3();
  const tmpSeg = new THREE.Line3();
  const localSeg = new THREE.Line3();
  const triPt = new THREE.Vector3();
  const capPt = new THREE.Vector3();
  const pushVec = new THREE.Vector3();
  const invMat = new THREE.Matrix4();
  const normMat = new THREE.Matrix3();
  const raycaster = new THREE.Raycaster();
  const localRay = new THREE.Ray();

  const build = (scene, registry) => {
    scene.updateMatrixWorld(true);
    const meshes = registry.staticColliders.filter((m) => m && m.geometry && !m.userData.isDynamicCollider);

    // Record horizontal surface hints for footstep SFX (soil default outdoors)
    floorSurfaceBoxes.length = 0;
    for (const m of meshes) {
      if (m.userData.surface && m.userData.surface !== 'soil') {
        const b = new THREE.Box3().setFromObject(m);
        const size = b.getSize(new THREE.Vector3());
        // Only record floor-like slabs
        if (size.y < 0.85 && size.x > 0.35 && size.z > 0.35) {
          floorSurfaceBoxes.push({ box: b, surface: m.userData.surface });
        }
      }
    }

    // Normalize every static collider geometry to world-space non-indexed triangles.
    // RoundedBoxGeometry colliders use an exact matching 12-tri box for blazing fast BVH build & raycasts!
    let totalVerts = 0;
    const chunks = [];
    const v = new THREE.Vector3();
    for (const m of meshes) {
      const src = m.geometry;
      let g = src;
      let owned = false;
      if (src.type === 'RoundedBoxGeometry' && src.parameters) {
        g = new THREE.BoxGeometry(src.parameters.width, src.parameters.height, src.parameters.depth).toNonIndexed();
        owned = true;
      } else if (src.index) {
        g = src.toNonIndexed();
        owned = true;
      }
      const posAttr = g.attributes.position;
      if (!posAttr || posAttr.count === 0) {
        if (owned) g.dispose();
        continue;
      }
      const arr = new Float32Array(posAttr.count * 3);
      const mw = m.matrixWorld;
      for (let i = 0; i < posAttr.count; i++) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(mw);
        arr[i * 3] = v.x;
        arr[i * 3 + 1] = v.y;
        arr[i * 3 + 2] = v.z;
      }
      chunks.push(arr);
      totalVerts += posAttr.count;
      if (owned) g.dispose();
    }

    if (totalVerts > 0) {
      const allPos = new Float32Array(totalVerts * 3);
      let off = 0;
      for (const ch of chunks) {
        allPos.set(ch, off);
        off += ch.length;
      }
      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
      staticBvh = new MeshBVH(mergedGeo, { maxLeafTris: 8 });
      const mat = new THREE.MeshBasicMaterial({ visible: false });
      staticMergedMesh = new THREE.Mesh(mergedGeo, mat);
      staticMergedMesh.geometry.boundsTree = staticBvh;
    }

    // Build per-door local-space BVH colliders
    dynamicEntries = registry.dynamicColliders.map((entry) => {
      const geo = entry.mesh.geometry.clone();
      const bvh = new MeshBVH(geo, { maxLeafTris: 4 });
      return { ...entry, geo, bvh };
    });

    treeTrunks = registry.treeTrunks.slice();
  };

  const resolveBvhCapsule = (bvh, seg, radius, outInfo, matrixToWorld = null, matrixToLocal = null) => {
    const workSeg = matrixToLocal ? localSeg.copy(seg).applyMatrix4(matrixToLocal) : seg;
    tmpBox.makeEmpty();
    tmpBox.expandByPoint(workSeg.start);
    tmpBox.expandByPoint(workSeg.end);
    tmpBox.expandByScalar(radius + 0.02);

    const startStart = workSeg.start.clone();
    let maxNormalY = -2;
    let hitAny = false;
    let hitCeiling = false;

    bvh.shapecast({
      intersectsBounds: (box) => box.intersectsBox(tmpBox),
      intersectsTriangle: (tri) => {
        const dist = tri.closestPointToSegment(workSeg, triPt, capPt);
        if (dist < radius) {
          const depth = radius - dist;
          if (depth <= 0.0001) return;

          if (dist > 0.00001) {
            pushVec.subVectors(capPt, triPt).divideScalar(dist);
          } else {
            tri.getNormal(pushVec);
            if (pushVec.lengthSq() < 0.0001) pushVec.set(0, 1, 0);
            else pushVec.normalize();
          }

          workSeg.start.addScaledVector(pushVec, depth);
          workSeg.end.addScaledVector(pushVec, depth);
          hitAny = true;

          // Approximate world normal Y for grounding / ceiling detection
          let ny = pushVec.y;
          if (matrixToWorld) {
            normMat.getNormalMatrix(matrixToWorld);
            const wn = pushVec.clone().applyMatrix3(normMat).normalize();
            ny = wn.y;
          }
          if (ny > maxNormalY) maxNormalY = ny;
          if (ny < -0.55) hitCeiling = true;
        }
      },
    });

    if (hitAny) {
      if (matrixToWorld) {
        const dispLocal = workSeg.start.clone().sub(startStart);
        dispLocal.transformDirection(matrixToWorld);
        const worldScale = matrixToWorld.getMaxScaleOnAxis();
        const mag = workSeg.start.distanceTo(startStart) * worldScale;
        if (mag > 0.00001) {
          const dispWorld = workSeg.start.clone().applyMatrix4(matrixToWorld).sub(startStart.applyMatrix4(matrixToWorld));
          seg.start.add(dispWorld);
          seg.end.add(dispWorld);
        }
      }
      if (maxNormalY > 0.55) outInfo.grounded = true;
      if (hitCeiling) outInfo.hitCeiling = true;
      outInfo.hit = true;
    }
  };

  const resolveTreesAndBoundary = (seg, radius) => {
    const feetY = seg.start.y - radius;
    const headY = seg.end.y + radius;
    for (let i = 0; i < treeTrunks.length; i++) {
      const tr = treeTrunks[i];
      if (headY < tr.yMin || feetY > tr.yMax) continue;
      const dx = seg.start.x - tr.x;
      const dz = seg.start.z - tr.z;
      const minD = tr.r + radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.000001) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        const nx = dx / d;
        const nz = dz / d;
        seg.start.x += nx * push;
        seg.start.z += nz * push;
        seg.end.x += nx * push;
        seg.end.z += nz * push;
      }
    }
    // World boundary cylinder clamp (fixes M18!)
    const r = Math.hypot(seg.start.x, seg.start.z);
    if (r > WORLD_RADIUS - radius) {
      const scale = (WORLD_RADIUS - radius) / r;
      const nx = seg.start.x * scale;
      const nz = seg.start.z * scale;
      const dx = nx - seg.start.x;
      const dz = nz - seg.start.z;
      seg.start.x += dx;
      seg.start.z += dz;
      seg.end.x += dx;
      seg.end.z += dz;
    }
  };

  const resolveAll = (seg, radius, info) => {
    if (staticBvh) resolveBvhCapsule(staticBvh, seg, radius, info);
    for (let i = 0; i < dynamicEntries.length; i++) {
      const entry = dynamicEntries[i];
      invMat.copy(entry.mesh.matrixWorld).invert();
      resolveBvhCapsule(entry.bvh, seg, radius, info, entry.mesh.matrixWorld, invMat);
    }
    resolveTreesAndBoundary(seg, radius);
  };

  const sampleSurface = (feetPos) => {
    let best = 'soil';
    let bestTop = -999;
    for (let i = 0; i < floorSurfaceBoxes.length; i++) {
      const { box, surface } = floorSurfaceBoxes[i];
      if (
        feetPos.x >= box.min.x - 0.1 &&
        feetPos.x <= box.max.x + 0.1 &&
        feetPos.z >= box.min.z - 0.1 &&
        feetPos.z <= box.max.z + 0.1 &&
        feetPos.y >= box.max.y - 0.28 &&
        feetPos.y <= box.max.y + 0.35
      ) {
        if (box.max.y > bestTop) {
          bestTop = box.max.y;
          best = surface;
        }
      }
    }
    return best;
  };

  /**
   * Move capsule by delta with iterative BVH depenetration + stair step-up.
   */
  const moveCapsule = (capsule, delta, { stepUp = 0.35, allowStepUp = true, wasGrounded = false } = {}) => {
    const startFeetY = capsule.start.y - capsule.radius;
    const origStart = capsule.start.clone();
    const origEnd = capsule.end.clone();

    tmpSeg.start.copy(capsule.start).add(delta);
    tmpSeg.end.copy(capsule.end).add(delta);

    const info = { grounded: false, hitCeiling: false, hit: false };
    for (let iter = 0; iter < 4; iter++) {
      resolveAll(tmpSeg, capsule.radius, info);
    }

    // Step-up check for stairs, porch step, and thresholds
    const horizAttempt = Math.hypot(delta.x, delta.z);
    const horizActual = Math.hypot(tmpSeg.start.x - origStart.x, tmpSeg.start.z - origStart.z);
    if (allowStepUp && wasGrounded && horizAttempt > 0.002 && horizActual < horizAttempt * 0.72) {
      const stepSeg = new THREE.Line3(
        origStart.clone().add(new THREE.Vector3(delta.x, stepUp, delta.z)),
        origEnd.clone().add(new THREE.Vector3(delta.x, stepUp, delta.z))
      );
      const stepInfo = { grounded: false, hitCeiling: false, hit: false };
      for (let iter = 0; iter < 3; iter++) {
        resolveAll(stepSeg, capsule.radius, stepInfo);
      }
      const stepActual = Math.hypot(stepSeg.start.x - origStart.x, stepSeg.start.z - origStart.z);
      if (stepActual > horizActual + 0.002) {
        // Drop back down onto tread surface using a short downward raycast
        const feetX = stepSeg.start.x;
        const feetZ = stepSeg.start.z;
        const probeOrigin = new THREE.Vector3(feetX, origStart.y - capsule.radius + stepUp + 0.05, feetZ);
        const downHit = raycastFirst(probeOrigin, new THREE.Vector3(0, -1, 0), stepUp + 0.25, []);
        if (downHit && downHit.distance <= stepUp + 0.12) {
          const newFeetY = probeOrigin.y - downHit.distance;
          if (newFeetY >= startFeetY - 0.02 && newFeetY <= startFeetY + stepUp + 0.02) {
            const dy = newFeetY - startFeetY;
            tmpSeg.start.set(feetX, origStart.y + dy, feetZ);
            tmpSeg.end.set(feetX, origEnd.y + dy, feetZ);
            info.grounded = true;
          }
        }
      }
    }

    // Small downward snap probe when walking down stairs / slopes so player doesn't hop off treads!
    if (allowStepUp && wasGrounded && !info.grounded && delta.y <= 0.01) {
      const feetY = tmpSeg.start.y - capsule.radius;
      const probe = new THREE.Vector3(tmpSeg.start.x, feetY + 0.18, tmpSeg.start.z);
      const down = raycastFirst(probe, new THREE.Vector3(0, -1, 0), 0.56, []);
      if (down && down.distance > 0.18 && down.distance <= 0.54) {
        const snapDrop = down.distance - 0.18;
        tmpSeg.start.y -= snapDrop;
        tmpSeg.end.y -= snapDrop;
        info.grounded = true;
      }
    }

    capsule.start.copy(tmpSeg.start);
    capsule.end.copy(tmpSeg.end);

    const endFeet = new THREE.Vector3(capsule.start.x, capsule.start.y - capsule.radius, capsule.start.z);
    const steppedDy = endFeet.y - startFeetY;
    return {
      position: endFeet,
      grounded: info.grounded,
      hitCeiling: info.hitCeiling,
      hit: info.hit,
      steppedDy,
      surface: info.grounded ? sampleSurface(endFeet) : 'air',
    };
  };

  const isCapsuleBlocked = (capsule) => {
    tmpSeg.start.copy(capsule.start);
    tmpSeg.end.copy(capsule.end);
    const info = { grounded: false, hitCeiling: false, hit: false };
    resolveAll(tmpSeg, capsule.radius, info);
    return tmpSeg.start.distanceTo(capsule.start) > 0.025;
  };

  const testDynamicOverlap = (colliderId, capsule) => {
    const entry = dynamicEntries.find((e) => e.id === colliderId);
    if (!entry) return false;
    entry.mesh.updateMatrixWorld(true);
    invMat.copy(entry.mesh.matrixWorld).invert();
    tmpSeg.start.copy(capsule.start);
    tmpSeg.end.copy(capsule.end);
    const info = { grounded: false, hitCeiling: false, hit: false };
    resolveBvhCapsule(entry.bvh, tmpSeg, capsule.radius, info, entry.mesh.matrixWorld, invMat);
    return info.hit;
  };

  /**
   * Occlusion-aware raycast against static world BVH, dynamic door BVHs, and optional interactable proxies.
   * Returns closest hit; an interactable is only returned if NOT occluded by walls/closed doors!
   */
  const raycastFirst = (origin, direction, maxDist = 24, interactProxies = []) => {
    let bestWorldDist = maxDist;
    let bestPoint = null;
    let bestDoorId = null;

    localRay.origin.copy(origin);
    localRay.direction.copy(direction).normalize();

    if (staticBvh) {
      const hit = staticBvh.raycastFirst(localRay, THREE.DoubleSide, 0, bestWorldDist);
      if (hit && hit.distance < bestWorldDist) {
        bestWorldDist = hit.distance;
        bestPoint = hit.point.clone();
      }
    }

    // Also test dynamic door colliders (closed doors occlude objects behind them!)
    for (let i = 0; i < dynamicEntries.length; i++) {
      const entry = dynamicEntries[i];
      entry.mesh.updateMatrixWorld(true);
      invMat.copy(entry.mesh.matrixWorld).invert();
      const rLocal = new THREE.Ray(origin.clone().applyMatrix4(invMat), direction.clone().transformDirection(invMat).normalize());
      const dHit = entry.bvh.raycastFirst(rLocal, THREE.DoubleSide);
      if (dHit) {
        const wPt = dHit.point.clone().applyMatrix4(entry.mesh.matrixWorld);
        const wDist = wPt.distanceTo(origin);
        if (wDist < bestWorldDist) {
          bestWorldDist = wDist;
          bestPoint = wPt;
          bestDoorId = entry.id;
        }
      }
    }

    let bestInteract = null;
    let bestInteractDist = maxDist;
    if (interactProxies && interactProxies.length > 0) {
      raycaster.set(origin, direction);
      raycaster.near = 0.05;
      raycaster.far = maxDist;
      const hits = raycaster.intersectObjects(interactProxies, false);
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        const inter = h.object.userData?.interact;
        if (!inter) continue;
        // Allow hitting the door itself (h.distance <= bestWorldDist + 0.08) while blocking anything behind walls!
        if (h.distance <= bestWorldDist + 0.08) {
          bestInteract = inter;
          bestInteractDist = h.distance;
          break;
        }
      }
    }

    if (!bestPoint && !bestInteract) return null;
    return {
      distance: bestInteract ? bestInteractDist : bestWorldDist,
      point: bestPoint,
      doorId: bestDoorId,
      interactable: bestInteract,
    };
  };

  return {
    build,
    moveCapsule,
    isCapsuleBlocked,
    testDynamicOverlap,
    raycastFirst,
    sampleSurface,
    WORLD_RADIUS,
  };
}
