import * as THREE from 'three';

/**
 * Automated geometry & navigation integrity lint exposed on window.__FORTRESS__.debug.lintMap()
 */
export function runMapLint({ registry, getTerrainHeight, collisionWorld }) {
  const issues = [];
  const summary = {
    staticColliders: registry.staticColliders.length,
    dynamicColliders: registry.dynamicColliders.length,
    treeTrunks: registry.treeTrunks.length,
    doors: registry.doors.length,
    seats: registry.seats.length,
    beds: registry.beds.length,
    lights:
      registry.lightsByGroup.exterior.length +
      registry.lightsByGroup.interior.length +
      registry.lightsByGroup.basement.length,
  };

  // 1. Check every registered door clear width >= 0.85m
  for (const d of registry.doors) {
    if (!d.width || d.width < 0.85) {
      issues.push({ severity: 'error', type: 'door_width', id: d.id, detail: `width=${d.width}` });
    }
  }

  // 2. Check seat/bed exit points aren't trapped inside solid geometry (matches real player r=0.30, h=1.80, PLAY-15)
  const testCapsule = (pos) => {
    const cap = {
      start: new THREE.Vector3(pos.x, pos.y + 0.32, pos.z),
      end: new THREE.Vector3(pos.x, pos.y + 1.50, pos.z),
      radius: 0.30,
    };
    return collisionWorld.isCapsuleBlocked(cap);
  };

  for (const seat of registry.seats) {
    if (testCapsule(seat.exitPos)) {
      issues.push({
        severity: 'warn',
        type: 'seat_exit_blocked',
        id: seat.id,
        detail: `exit=(${seat.exitPos.x.toFixed(2)},${seat.exitPos.y.toFixed(2)},${seat.exitPos.z.toFixed(2)})`,
      });
    }
  }

  for (const bed of registry.beds) {
    if (testCapsule(bed.exitPos)) {
      issues.push({
        severity: 'warn',
        type: 'bed_exit_blocked',
        id: bed.id,
        detail: `exit=(${bed.exitPos.x.toFixed(2)},${bed.exitPos.y.toFixed(2)},${bed.exitPos.z.toFixed(2)})`,
      });
    }
  }

  // 3. Check ground clearance of exterior key landmarks (vent stumps)
  [[24.2, -5.5], [22.0, 12.0]].forEach(([vx, vz]) => {
    const y = getTerrainHeight(vx, vz);
    if (!Number.isFinite(y)) {
      issues.push({ severity: 'error', type: 'terrain_nan', id: `vent_${vx}_${vz}` });
    }
  });

  // 4. Waypoint reachability (check each landmark floor spot has floor support underneath & headroom)
  const navPoints = [
    { name: 'outside_gate', p: [1.7, 0.05, 14.5] },
    { name: 'porch', p: [0.8, 0.28, 4.9] },
    { name: 'inside_entry', p: [0.8, 0.28, 2.5] },
    { name: 'library', p: [-2.2, 0.28, 2.1] },
    { name: 'living', p: [1.5, 0.28, 1.8] },
    { name: 'basement_hall', p: [-3.9, -6.0, 4.8] },
    { name: 'coldroom', p: [-13.5, -6.0, 3.0] },
    { name: 'battery', p: [-3.8, -6.0, 8.8] },
    { name: 'wifi', p: [3.2, -6.0, 8.2] },
    { name: 'bedrooms', p: [10.5, -6.0, -4.8] },
  ];

  const navResults = navPoints.map(({ name, p }) => {
    const origin = new THREE.Vector3(p[0], p[1] + 0.9, p[2]);
    const floorHit = collisionWorld.raycastFirst(origin, new THREE.Vector3(0, -1, 0), 1.6, []);
    const blocked = testCapsule(new THREE.Vector3(p[0], p[1], p[2]));
    const ok = Boolean(floorHit && floorHit.distance >= 0.70 && floorHit.distance <= 1.15 && !blocked);
    if (!ok) {
      issues.push({
        severity: 'error',
        type: 'nav_point',
        id: name,
        detail: `floorDist=${floorHit ? floorHit.distance.toFixed(2) : 'none'} blocked=${blocked}`,
      });
    }
    return { name, ok, floorDist: floorHit ? +floorHit.distance.toFixed(2) : null, blocked };
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  return {
    ok: errorCount === 0,
    errorCount,
    warnCount: issues.length - errorCount,
    summary,
    navResults,
    issues,
  };
}
