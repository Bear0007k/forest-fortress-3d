import * as THREE from 'three';

/**
 * Occlusion-aware interaction raycaster:
 * - Explore mode casts from camera center (2.5m max reach, blocked by walls & closed doors!)
 * - Orbit mode casts from mouse NDC (22m reach, still occluded by walls!)
 */
export function createInteractionSystem({ camera, registry, collisionWorld, poseController, hud }) {
  const raycaster = new THREE.Raycaster();
  const centerNdc = new THREE.Vector2(0, 0);
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let hovered = null;

  const update = (mode, mouseNdc) => {
    if (poseController.isSleeping()) {
      hovered = null;
      hud?.setInteractPrompt('', false);
      return null;
    }

    if (poseController.isSeated()) {
      hovered = null;
      hud?.setInteractPrompt('[E / Space] Stand Up', true);
      return null;
    }

    const useCenter = mode === 'explore';
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(useCenter ? centerNdc : mouseNdc, camera);
    origin.copy(raycaster.ray.origin);
    dir.copy(raycaster.ray.direction).normalize();

    const maxDist = useCenter ? 2.6 : 22.0;
    const hit = collisionWorld.raycastFirst(origin, dir, maxDist, registry.interactProxies);
    hovered = hit && hit.interactable ? hit.interactable : null;

    if (hovered) {
      const prompt = hovered.getPrompt ? hovered.getPrompt() : `[E] ${hovered.label}`;
      hud?.setInteractPrompt(useCenter ? prompt : prompt.replace('[E]', '[Click / E]'), true);
    } else {
      hud?.setInteractPrompt('', false);
    }
    return hovered;
  };

  const trigger = () => {
    if (poseController.isSeated()) {
      return poseController.standUp();
    }
    if (poseController.isSleeping()) return null;
    if (hovered && hovered.action) {
      return hovered.action();
    }
    return null;
  };

  return {
    update,
    trigger,
    getHovered: () => hovered,
  };
}
