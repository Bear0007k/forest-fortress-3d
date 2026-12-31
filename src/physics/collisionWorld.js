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

  const checkBvhOverlap = (bvh, seg, radius, threshold, matrixToWorld = null, matrixToLocal = null) => {
    const workSeg = matrixToLocal
      ? localSeg.set(seg.start, seg.end).applyMatrix4(matrixToLocal)
      : tmpSeg.set(seg.start, seg.end);
    tmpBox.makeEmpty();
    tmpBox.expandByPoint(workSeg.start);
    tmpBox.expandByPoint(workSeg.end);
    tmpBox.expandByScalar(radius + 0.02);

    const worldScale = matrixToWorld ? matrixToWorld.getMaxScaleOnAxis() : 1.0;
    const localThreshold = threshold / Math.max(worldScale, 0.0001);
    let overlapped = false;

    bvh.shapecast({
      intersectsBounds: (box) => !overlapped && box.intersectsBox(tmpBox),
      intersectsTriangle: (tri) => {
        if (overlapped) return true;
        const dist = tri.closestPointToSegment(workSeg, triPt, capPt);
        if (radius - dist > localThreshold) {
          overlapped = true;
          return true;
        }
        return false;
      },
    });
    return overlapped;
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

    // Step-up check for stairs, porch step, and thresholds (PLAY-1)
    let steppedUp = false;
    const horizAttempt = Math.hypot(delta.x, delta.z);
    const dirX = horizAttempt > 0.002 ? delta.x / horizAttempt : 0;
    const dirZ = horizAttempt > 0.002 ? delta.z / horizAttempt : 0;
    if (allowStepUp && wasGrounded && horizAttempt > 0.002) {
      const signedActual = (tmpSeg.start.x - origStart.x) * dirX + (tmpSeg.start.z - origStart.z) * dirZ;

      if (signedActual < horizAttempt * 0.72) {
        const stepSeg = new THREE.Line3(
          new THREE.Vector3(origStart.x + delta.x, origStart.y + stepUp, origStart.z + delta.z),
          new THREE.Vector3(origEnd.x + delta.x, origEnd.y + stepUp, origEnd.z + delta.z)
        );
        const stepInfo = { grounded: false, hitCeiling: false, hit: false };
        for (let iter = 0; iter < 4; iter++) {
          resolveAll(stepSeg, capsule.radius, stepInfo);
        }
        const stepSigned = (stepSeg.start.x - origStart.x) * dirX + (stepSeg.start.z - origStart.z) * dirZ;

        if (!stepInfo.hitCeiling && stepSigned > signedActual + 0.002) {
          // Probe downward at capsule center AND forward rim edge so risers contacted before center clears still climb!
          const downDir = new THREE.Vector3(0, -1, 0);
          const probeY = origStart.y - capsule.radius + stepUp + 0.05;
          const probeOffsets = [0, capsule.radius * 0.55, capsule.radius * 0.85, capsule.radius * 1.02];
          let bestFeetY = -Infinity;
          for (let pIdx = 0; pIdx < probeOffsets.length; pIdx++) {
            const off = probeOffsets[pIdx];
            const probeOrigin = new THREE.Vector3(
              stepSeg.start.x + dirX * off,
              probeY,
              stepSeg.start.z + dirZ * off
            );
            const hit = raycastFirst(probeOrigin, downDir, stepUp + 0.25, []);
            if (hit && hit.distance <= stepUp + 0.16) {
              const candY = probeOrigin.y - hit.distance;
              if (candY >= startFeetY - 0.02 && candY <= startFeetY + stepUp + 0.02 && candY > bestFeetY) {
                bestFeetY = candY;
              }
            }
          }

          if (bestFeetY > startFeetY + 0.005) {
            const dy = bestFeetY - startFeetY;
            const landSeg = new THREE.Line3(
              new THREE.Vector3(stepSeg.start.x, origStart.y + dy, stepSeg.start.z),
              new THREE.Vector3(stepSeg.end.x, origEnd.y + dy, stepSeg.end.z)
            );
            const landInfo = { grounded: false, hitCeiling: false, hit: false };
            for (let iter = 0; iter < 3; iter++) {
              resolveAll(landSeg, capsule.radius, landInfo);
            }
            const landSigned = (landSeg.start.x - origStart.x) * dirX + (landSeg.start.z - origStart.z) * dirZ;
            const landFeetY = landSeg.start.y - capsule.radius;
            if (!landInfo.hitCeiling && landSigned > signedActual + 0.001 && landFeetY <= startFeetY + stepUp + 0.04) {
              tmpSeg.start.copy(landSeg.start);
              tmpSeg.end.copy(landSeg.end);
              info.grounded = true;
              info.hit = info.hit || landInfo.hit;
              steppedUp = true;
            }
          }
        }
      }
    }

    // Small downward snap probe when walking down stairs / slopes so player doesn't hop off treads! (PLAY-7)
    // Skip right after step-up and probe the capsule's leading rim so we never yank the player back off a step/ramp.
    if (allowStepUp && wasGrounded && !steppedUp && !info.grounded && delta.y <= 0.01) {
      const feetY = tmpSeg.start.y - capsule.radius;
      const downDir = new THREE.Vector3(0, -1, 0);
      const probeOffsets = horizAttempt > 0.002 ? [0, capsule.radius * 0.55, capsule.radius * 0.85, capsule.radius * 1.02] : [0];
      let highestDist = Infinity;
      let hitAny = false;
      for (let pIdx = 0; pIdx < probeOffsets.length; pIdx++) {
        const off = probeOffsets[pIdx];
        const probe = new THREE.Vector3(tmpSeg.start.x + dirX * off, feetY + 0.18, tmpSeg.start.z + dirZ * off);
        const down = raycastFirst(probe, downDir, 0.56, []);
        if (down && down.distance < highestDist) {
          highestDist = down.distance;
          hitAny = true;
        }
      }
      if (hitAny && highestDist > 0.18 && highestDist <= 0.54) {
        const snapDrop = highestDist - 0.18;
        const snapSeg = new THREE.Line3(
          new THREE.Vector3(tmpSeg.start.x, tmpSeg.start.y - snapDrop, tmpSeg.start.z),
          new THREE.Vector3(tmpSeg.end.x, tmpSeg.end.y - snapDrop, tmpSeg.end.z)
        );
        const snapInfo = { grounded: false, hitCeiling: false, hit: false };
        for (let iter = 0; iter < 2; iter++) {
          resolveAll(snapSeg, capsule.radius, snapInfo);
        }
        const horizShift = Math.hypot(snapSeg.start.x - tmpSeg.start.x, snapSeg.start.z - tmpSeg.start.z);
        if (horizShift < 0.04 && !snapInfo.hitCeiling) {
          tmpSeg.start.copy(snapSeg.start);
          tmpSeg.end.copy(snapSeg.end);
          info.grounded = true;
        }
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

  // Read-only overlap query so opposing surfaces (e.g. floor + low ceiling) never cancel out (PLAY-2)
  const isCapsuleBlocked = (capsule, threshold = 0.025) => {
    const r = capsule.radius;
    if (staticBvh && checkBvhOverlap(staticBvh, capsule, r, threshold)) {
      return true;
    }
    for (let i = 0; i < dynamicEntries.length; i++) {
      const entry = dynamicEntries[i];
      entry.mesh.updateMatrixWorld(true);
      invMat.copy(entry.mesh.matrixWorld).invert();
      if (checkBvhOverlap(entry.bvh, capsule, r, threshold, entry.mesh.matrixWorld, invMat)) {
        return true;
      }
    }
    const feetY = capsule.start.y - r;
    const headY = capsule.end.y + r;
    for (let i = 0; i < treeTrunks.length; i++) {
      const tr = treeTrunks[i];
      if (headY < tr.yMin || feetY > tr.yMax) continue;
      const dx = capsule.start.x - tr.x;
      const dz = capsule.start.z - tr.z;
      const d = Math.hypot(dx, dz);
      if (tr.r + r - d > threshold) {
        return true;
      }
    }
    const worldR = Math.hypot(capsule.start.x, capsule.start.z);
    if (worldR > WORLD_RADIUS - r + threshold) {
      return true;
    }
    return false;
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
