/**
 * Central world registry uniting static/dynamic colliders, trees, doors,
 * interactables, seats, beds, light groups, and map-lint metadata.
 */
export function createWorldRegistry() {
  const staticColliders = [];
  const dynamicColliders = [];
  const treeTrunks = [];
  const doors = [];
  const interactables = [];
  const seats = [];
  const beds = [];
  const lightsByGroup = {
    exterior: [],
    interior: [],
    basement: [],
  };
  const propsForLint = [];
  const interactProxies = [];

  return {
    staticColliders,
    dynamicColliders,
    treeTrunks,
    doors,
    interactables,
    seats,
    beds,
    lightsByGroup,
    propsForLint,
    interactProxies,

    addStaticCollider(mesh) {
      if (mesh && !staticColliders.includes(mesh)) {
        mesh.userData.collide = true;
        staticColliders.push(mesh);
      }
    },

    addDynamicCollider({ id, mesh, group = null, surface = 'metal' }) {
      if (!mesh) return;
      mesh.userData.collide = false; // Handled via dynamic BVH, never merged into static BVH
      mesh.userData.isDynamicCollider = true;
      mesh.userData.surface = surface;
      dynamicColliders.push({ id, mesh, group: group || mesh, surface, bvh: null });
    },

    addTreeTrunk({ x, z, r, yMin, yMax }) {
      treeTrunks.push({ x, z, r, yMin, yMax });
    },

    addDoor(doorDef) {
      doors.push(doorDef);
      return doorDef;
    },

    addInteractable(entry) {
      interactables.push(entry);
      const proxies = Array.isArray(entry.proxy) ? entry.proxy : [entry.proxy];
      proxies.forEach((p) => {
        if (p) {
          p.userData.interact = entry;
          interactProxies.push(p);
        }
      });
      return entry;
    },

    addSeat(seat) {
      seats.push(seat);
      return seat;
    },

    addBed(bed) {
      beds.push(bed);
      return bed;
    },

    registerLight(groupName, light) {
      const arr = lightsByGroup[groupName];
      if (!arr) return;
      light.userData.baseIntensity = light.intensity;
      arr.push(light);
    },

    addLintProp(info) {
      propsForLint.push(info);
    },
  };
}
