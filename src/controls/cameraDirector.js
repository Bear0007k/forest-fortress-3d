import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Exact reference-matched camera presets (matched 1:1 to every panel of the uploaded image)
export const PRESETS = [
  {
    id: 'exterior',
    key: '1',
    label: 'Exterior',
    title: 'Hidden in the Deepest Forest',
    subtitle: 'Disguised weathered concrete shell behind a mossy boundary wall and wrought-iron gate.',
    zone: 'exterior',
    pos: [0.8, 2.55, 16.5],
    target: [0.2, 2.95, 0.5],
    fov: 48,
  },
  {
    id: 'library',
    key: '2',
    label: 'Library',
    title: 'Cozy Library',
    subtitle: 'Warm walnut timber interiors, 700+ bound volumes, stone hearth, and hidden basement hatch.',
    zone: 'interior',
    pos: [-2.45, 1.85, 2.65],
    target: [-1.45, 1.15, -1.75],
    fov: 56,
  },
  {
    id: 'living',
    key: '3',
    label: 'Living Space',
    title: 'Comfortable Living Space',
    subtitle: 'Restful wooden sanctuary looking straight out into impenetrable midnight pines.',
    zone: 'interior',
    pos: [0.95, 1.75, 2.75],
    target: [2.75, 1.15, -2.0],
    fov: 54,
  },
  {
    id: 'basement',
    key: '4',
    label: 'Basement Hall',
    title: 'Massive Basement — A Home of Its Own',
    subtitle: '832 m² monolithic concrete bunker beneath the cottage with ribbed beams and sealed reflective floor.',
    zone: 'basement',
    pos: [-9.8, -3.55, 6.2],
    target: [1.5, -4.65, -2.5],
    fov: 56,
  },
  {
    id: 'bedrooms',
    key: '5',
    label: 'Bedrooms & Vents',
    title: 'Bedrooms & Hidden Comfort',
    subtitle: 'Quiet underground quarters with circadian twilight panel and concealed HEPA forest ventilation.',
    zone: 'basement',
    pos: [9.0, -3.85, -6.9],
    target: [13.8, -4.75, -4.5],
    fov: 56,
  },
  {
    id: 'coldroom',
    key: '6',
    label: 'Cold Room',
    title: 'Cold Room — 10-Year Food Storage',
    subtitle: 'Climate-controlled 2.4°C vault holding 650+ preserve jars, dry-ration crates, and grain drums.',
    zone: 'basement',
    pos: [-13.55, -4.05, 5.1],
    target: [-13.55, -4.45, -6.8],
    fov: 56,
  },
  {
    id: 'battery',
    key: '7',
    label: 'Battery Vault',
    title: 'Huge Battery Storage',
    subtitle: '480 kWh LiFePO₄ industrial rack bank consolidating hydro, wind, solar, and biogas energy.',
    zone: 'basement',
    pos: [-1.85, -4.0, 7.95],
    target: [-8.4, -4.85, 10.75],
    fov: 56,
  },
  {
    id: 'wifi',
    key: '8',
    label: 'Satellite WiFi',
    title: 'Personal Satellite WiFi',
    subtitle: 'Direct orbital link from a hidden deep-forest bunker — encrypted, private, 24 ms latency.',
    zone: 'basement',
    pos: [2.85, -4.15, 7.65],
    target: [3.0, -4.72, 10.35],
    fov: 48,
  },
  {
    id: 'energy_dam',
    key: '9',
    label: 'Self-Sufficiency',
    title: 'Small Dam Energy System',
    subtitle: 'Forest-gorge concrete weir driving a continuous 4.2 kW micro-hydro turbine.',
    zone: 'exterior',
    pos: [-22.0, 1.85, 6.8],
    target: [-22.0, -0.35, -4.2],
    fov: 48,
    group: 'energy',
  },
  {
    id: 'xray',
    key: '0',
    label: 'X-Ray & Access',
    title: 'Concealed Infrastructure X-Ray',
    subtitle: 'Hidden HEPA ventilation snorkels, buried HV power conduits, rainwater mains, and bunker shell.',
    zone: 'exterior',
    pos: [26.0, 14.5, 24.5],
    target: [0.0, -2.2, 0.0],
    fov: 48,
    autoXRay: true,
  },
];

export const ENERGY_SUB_PRESETS = [
  {
    id: 'energy_dam',
    label: 'Small Dam',
    title: 'Small Dam Energy System',
    subtitle: 'Forest-gorge concrete weir driving a continuous 4.2 kW micro-hydro turbine.',
    zone: 'exterior',
    pos: [-22.0, 1.85, 6.8],
    target: [-22.0, -0.35, -4.2],
    fov: 48,
  },
  {
    id: 'energy_wind',
    label: 'Windmill',
    title: 'Ridge Wind Turbine',
    subtitle: 'Towering above the dense canopy ridge to capture steady night and storm gusts (3.8 kW).',
    zone: 'exterior',
    pos: [12.5, 19.5, -1.5],
    target: [23.0, 26.8, -20.0],
    fov: 50,
  },
  {
    id: 'energy_solar',
    label: 'Solar Energy',
    title: 'Solar Photovoltaic Array',
    subtitle: 'Camouflaged monocrystalline panels positioned on a rocky northeast outcrop (5.6 kW peak).',
    zone: 'exterior',
    pos: [14.8, 6.4, -6.5],
    target: [17.0, 4.1, -13.0],
    fov: 46,
  },
  {
    id: 'energy_rain',
    label: 'Rainwater',
    title: 'Rainwater Harvesting',
    subtitle: 'Dual corrugated 15,000 L cistern tanks with first-flush diversion and UV filtration.',
    zone: 'exterior',
    pos: [-17.4, 2.35, 7.6],
    target: [-12.5, 1.4, 3.5],
    fov: 46,
  },
  {
    id: 'energy_biogas',
    label: 'Biogas Dome',
    title: 'Biogas Digester Dome',
    subtitle: 'Riveted anaerobic steel dome converting organic waste into steady methane fuel (2.1 kW).',
    zone: 'exterior',
    pos: [9.8, 2.9, 10.6],
    target: [14.5, 1.6, 4.5],
    fov: 46,
  },
];

export const ALL_PRESETS = [...PRESETS, ...ENERGY_SUB_PRESETS.slice(1)];

export function createCameraDirector(camera, domElement, scene, rendererEngine, onPresetChanged, onInteractPrompt) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.minDistance = 0.8;
  controls.maxDistance = 58;
  controls.maxPolarAngle = Math.PI * 0.94;

  let mode = 'orbit'; // 'orbit' | 'walk' | 'tour'
  let activePreset = PRESETS[0];
  let flyState = null;
  let tourTimer = 0;
  let tourIdx = 0;

  // First-person walkthrough keys
  const keys = new Set();
  let yaw = 0;
  let pitch = 0;
  let pointerLocked = false;

  const setFogForZone = (zone) => {
    if (zone === 'basement') {
      scene.fog.density = 0.0065;
      scene.fog.color.setHex(0x0b0e12);
    } else if (zone === 'interior') {
      scene.fog.density = 0.003;
      scene.fog.color.setHex(0x140d08);
    } else {
      scene.fog.density = 0.020;
      scene.fog.color.setHex(0x071018);
    }
  };

  const findPreset = (id) => ALL_PRESETS.find((p) => p.id === id) || PRESETS[0];

  const goToPreset = (id, instant = false) => {
    const p = typeof id === 'string' ? findPreset(id) : id;
    activePreset = p;
    setFogForZone(p.zone);

    const toPos = new THREE.Vector3(...p.pos);
    const toTarget = new THREE.Vector3(...p.target);

    if (instant) {
      flyState = null;
      camera.position.copy(toPos);
      camera.fov = p.fov || 48;
      camera.updateProjectionMatrix();
      controls.target.copy(toTarget);
      controls.update();
    } else {
      flyState = {
        t: 0,
        dur: 1.05,
        fromPos: camera.position.clone(),
        toPos,
        fromTarget: controls.target.clone(),
        toTarget,
        fromFov: camera.fov,
        toFov: p.fov || 48,
      };
    }

    // Sync walk yaw/pitch to new camera orientation
    const dir = toTarget.clone().sub(toPos).normalize();
    yaw = Math.atan2(-dir.x, -dir.z);
    pitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));

    if (onPresetChanged) onPresetChanged(p);
  };

  // Start immediately at Hero Night Exterior
  goToPreset('exterior', true);

  const setMode = (nextMode) => {
    mode = nextMode;
    controls.enabled = mode !== 'walk';
    if (mode === 'walk') {
      flyState = null;
      domElement.requestPointerLock?.();
    } else if (document.pointerLockElement === domElement) {
      document.exitPointerLock?.();
    }
    if (mode === 'tour') {
      tourTimer = 0;
    }
  };

  const onKeyDown = (e) => {
    keys.add(e.code);
  };
  const onKeyUp = (e) => {
    keys.delete(e.code);
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === domElement;
  });
  window.addEventListener('mousemove', (e) => {
    if (mode === 'walk' && pointerLocked) {
      yaw -= e.movementX * 0.0022;
      pitch = Math.max(-1.25, Math.min(1.25, pitch - e.movementY * 0.0022));
    }
  });

  // Raycaster for interactive doors / gate / secret hatch
  const raycaster = new THREE.Raycaster();
  const centerNdc = new THREE.Vector2(0, 0);
  const mouseNdc = new THREE.Vector2();
  let hoveredInteract = null;

  const checkInteractables = (interactables, useCenter = false) => {
    raycaster.setFromCamera(useCenter ? centerNdc : mouseNdc, camera);
    const hits = raycaster.intersectObjects(interactables, false);
    hoveredInteract = hits.length > 0 && hits[0].distance < 24 ? hits[0].object.userData.interact : null;
    if (onInteractPrompt) onInteractPrompt(hoveredInteract);
  };

  domElement.addEventListener('pointermove', (e) => {
    const rect = domElement.getBoundingClientRect();
    mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  });

  const triggerHovered = () => {
    if (hoveredInteract && hoveredInteract.action) {
      return hoveredInteract.action();
    }
    return null;
  };

  const update = (dt, interactables = []) => {
    if (flyState) {
      flyState.t += dt;
      const u = Math.min(1, flyState.t / flyState.dur);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      camera.position.lerpVectors(flyState.fromPos, flyState.toPos, ease);
      controls.target.lerpVectors(flyState.fromTarget, flyState.toTarget, ease);
      camera.fov = flyState.fromFov + (flyState.toFov - flyState.fromFov) * ease;
      camera.updateProjectionMatrix();
      if (u >= 1) flyState = null;
    }

    if (mode === 'orbit') {
      controls.update();
    } else if (mode === 'tour') {
      tourTimer += dt;
      // Gentle slow cinematic sway around target
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.06);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      if (tourTimer > 6.5) {
        tourTimer = 0;
        tourIdx = (tourIdx + 1) % 9;
        goToPreset(PRESETS[tourIdx], false);
      }
    } else if (mode === 'walk') {
      const speed = (keys.has('ShiftLeft') ? 7.0 : 3.8) * dt;
      const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      if (keys.has('KeyW') || keys.has('ArrowUp')) camera.position.addScaledVector(fwd, speed);
      if (keys.has('KeyS') || keys.has('ArrowDown')) camera.position.addScaledVector(fwd, -speed);
      if (keys.has('KeyD') || keys.has('ArrowRight')) camera.position.addScaledVector(right, speed);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) camera.position.addScaledVector(right, -speed);

      const lookDir = new THREE.Vector3(
        -Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch)
      );
      camera.lookAt(camera.position.clone().add(lookDir));
    }

    checkInteractables(interactables, mode === 'walk');
  };

  return {
    controls,
    goToPreset,
    setMode,
    getMode: () => mode,
    getActivePreset: () => activePreset,
    triggerHovered,
    update,
  };
}
