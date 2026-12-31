import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Camera presets with both Orbit framing AND walkable Explore spawn points [x, y|null, z, yaw]
export const PRESETS = [
  {
    id: 'exterior',
    key: '1',
    label: 'Exterior',
    title: 'Hidden in the Deepest Forest',
    subtitle: 'Disguised weathered concrete shell behind a mossy boundary wall and wrought-iron gate.',
    zone: 'exterior',
    pos: [1.5, 2.55, 16.5],
    target: [0.6, 3.15, 0.5],
    fov: 52,
    spawn: [1.7, 0.06, 14.5, 0.04, 0.14],
  },
  {
    id: 'library',
    key: '2',
    label: 'Library',
    title: 'Cozy Library',
    subtitle: 'Warm walnut timber interiors, 700+ bound volumes, stone hearth, and concealed spiral stair hatch.',
    zone: 'interior',
    pos: [-2.45, 1.85, 2.65],
    target: [-1.45, 1.15, -1.75],
    fov: 58,
    spawn: [-2.25, 0.28, 2.05, -0.35, -0.04],
  },
  {
    id: 'living',
    key: '3',
    label: 'Living Space',
    title: 'Comfortable Living Space',
    subtitle: 'Restful wooden sanctuary looking straight out real glass windows into midnight pines.',
    zone: 'interior',
    pos: [0.95, 1.75, 2.75],
    target: [2.75, 1.15, -2.0],
    fov: 56,
    spawn: [1.15, 0.28, 2.35, -0.45, -0.04],
  },
  {
    id: 'basement',
    key: '4',
    label: 'Basement Hall',
    title: 'Massive Basement — A Home of Its Own',
    subtitle: 'Monolithic concrete bunker reached via the concealed spiral staircase beneath the cottage.',
    zone: 'basement',
    pos: [-9.2, -3.55, 5.8],
    target: [1.5, -4.65, -2.5],
    fov: 58,
    spawn: [-5.4, -6.0, 5.0, -0.78, 0.02],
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
    fov: 58,
    spawn: [10.4, -6.0, -4.8, -Math.PI / 2, -0.04],
  },
  {
    id: 'coldroom',
    key: '6',
    label: 'Cold Room',
    title: 'Cold Room — 10-Year Food Storage',
    subtitle: 'Sealed climate-controlled 2.4°C vault holding 650+ preserve jars, ration crates, and grain drums.',
    zone: 'basement',
    pos: [-13.55, -4.05, 5.1],
    target: [-13.55, -4.45, -6.8],
    fov: 58,
    spawn: [-13.55, -6.0, 3.8, 0.0, -0.03],
  },
  {
    id: 'battery',
    key: '7',
    label: 'Battery Vault',
    title: 'Huge Battery Storage',
    subtitle: '480 kWh LiFePO₄ industrial rack bank consolidating hydro, wind, solar, and biogas energy.',
    zone: 'basement',
    pos: [-1.85, -4.0, 8.2],
    target: [-8.4, -4.85, 10.75],
    fov: 58,
    spawn: [-2.6, -6.0, 8.6, 1.18, -0.04],
  },
  {
    id: 'wifi',
    key: '8',
    label: 'Satellite WiFi',
    title: 'Personal Satellite WiFi',
    subtitle: 'Direct orbital link from a hidden deep-forest bunker — encrypted, private, 24 ms latency.',
    zone: 'basement',
    pos: [2.85, -4.15, 7.85],
    target: [3.0, -4.72, 10.35],
    fov: 52,
    spawn: [3.2, -6.0, 8.15, Math.PI, -0.08],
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
    fov: 52,
    spawn: [-26.2, null, 4.5, -0.58, -0.10],
    group: 'energy',
  },
  {
    id: 'xray',
    key: '0',
    label: 'X-Ray & Access',
    title: 'Concealed Infrastructure X-Ray',
    subtitle: 'Hidden HEPA ventilation snorkels, buried HV power conduits, rainwater mains, and bunker shell.',
    zone: 'exterior',
    pos: [24.0, 15.5, 24.0],
    target: [0.0, -1.8, 0.0],
    fov: 50,
    spawn: [1.7, 0.06, 14.5, 0.0, 0.1],
    autoXRay: true,
    forceOrbit: true,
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
    fov: 52,
    spawn: [-26.2, null, 4.5, -0.58, -0.10],
  },
  {
    id: 'energy_wind',
    label: 'Windmill',
    title: 'Ridge Wind Turbine',
    subtitle: 'Towering above the dense canopy ridge to capture steady night and storm gusts (3.8 kW).',
    zone: 'exterior',
    pos: [12.5, 19.5, -1.5],
    target: [23.0, 26.8, -20.0],
    fov: 52,
    spawn: [16.8, null, -9.2, -0.30, 0.45],
  },
  {
    id: 'energy_solar',
    label: 'Solar Energy',
    title: 'Solar Photovoltaic Array',
    subtitle: 'Camouflaged monocrystalline panels positioned on a rocky northeast outcrop (5.6 kW peak).',
    zone: 'exterior',
    pos: [14.8, 6.4, -6.5],
    target: [17.0, 4.1, -13.0],
    fov: 48,
    spawn: [15.5, null, -7.8, -0.22, -0.1],
  },
  {
    id: 'energy_rain',
    label: 'Rainwater',
    title: 'Rainwater Harvesting',
    subtitle: 'Dual corrugated 15,000 L cistern tanks with first-flush diversion and UV filtration.',
    zone: 'exterior',
    pos: [-17.4, 2.35, 7.6],
    target: [-12.5, 1.4, 3.5],
    fov: 48,
    spawn: [-16.0, null, 6.6, -0.82, -0.04],
  },
  {
    id: 'energy_biogas',
    label: 'Biogas Dome',
    title: 'Biogas Digester Dome',
    subtitle: 'Riveted anaerobic steel dome converting organic waste into steady methane fuel (2.1 kW).',
    zone: 'exterior',
    pos: [9.8, 2.9, 10.6],
    target: [14.5, 1.6, 4.5],
    fov: 48,
    spawn: [10.6, null, 8.6, -0.78, -0.04],
  },
];

export const ALL_PRESETS = [...PRESETS, ...ENERGY_SUB_PRESETS.slice(1)];
export const PRESET_CAM_POSITIONS = ALL_PRESETS.map((p) => p.pos);

/**
 * Manages Explore (default first-person player), Orbit, and Tour modes + preset teleports.
 */
export function createCameraDirector({ camera, domElement, input, onPresetChanged, onModeChanged, getPlayer }) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.minDistance = 0.8;
  controls.maxDistance = 68;
  controls.maxPolarAngle = Math.PI * 0.94;
  controls.enabled = false; // Explore is default!

  let mode = 'explore'; // 'explore' | 'orbit' | 'tour'
  let activePreset = PRESETS[0];
  let flyState = null;
  let tourTimer = 0;
  let tourIdx = 0;

  controls.addEventListener('start', () => {
    if (flyState) flyState = null;
  });

  const findPreset = (id) => ALL_PRESETS.find((p) => p.id === id) || PRESETS[0];

  const initOrbitTargetAhead = () => {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    controls.target.copy(camera.position).addScaledVector(dir, 5.5);
    controls.update();
  };

  const setMode = (nextMode) => {
    const valid = ['explore', 'orbit', 'tour'].includes(nextMode) ? nextMode : 'explore';
    mode = valid;
    controls.enabled = mode !== 'explore';
    input.setWantsLock(mode === 'explore');
    if (mode === 'explore') {
      flyState = null;
    } else if (mode === 'orbit') {
      // Orbit around point slightly ahead of camera so transition feels natural
      initOrbitTargetAhead();
    } else if (mode === 'tour') {
      // Initialize target & sync tourIdx so Tour never orbits stale (0,0,0) (PLAY-6)
      initOrbitTargetAhead();
      tourTimer = 0;
      const idx = PRESETS.slice(0, 9).findIndex((p) => p.id === activePreset.id);
      if (idx >= 0) tourIdx = idx;
      flyState = null;
    }
    if (onModeChanged) onModeChanged(mode);
  };

  const goToPreset = (id, instant = false) => {
    const p = typeof id === 'string' ? findPreset(id) : id;
    activePreset = p;

    const pIdx = PRESETS.slice(0, 9).findIndex((x) => x.id === p.id);
    if (pIdx >= 0) tourIdx = pIdx;
    tourTimer = 0;

    if (p.forceOrbit && mode === 'explore') {
      setMode('orbit');
    }

    if (mode === 'explore' && !p.forceOrbit) {
      // Teleport player cleanly to floor spawn (fixes C6 fly-tween fighting WASD!)
      flyState = null;
      const pl = getPlayer ? getPlayer() : null;
      if (pl && p.spawn) {
        pl.teleport(p.spawn[0], p.spawn[1], p.spawn[2], p.spawn[3] || 0, p.spawn[4] || 0);
      }
      camera.fov = p.fov || 56;
      camera.updateProjectionMatrix();
    } else {
      const toPos = new THREE.Vector3(...p.pos);
      const toTarget = new THREE.Vector3(...p.target);
      if (instant) {
        flyState = null;
        camera.position.copy(toPos);
        camera.fov = p.fov || 50;
        camera.updateProjectionMatrix();
        controls.target.copy(toTarget);
        controls.update();
      } else {
        flyState = {
          t: 0,
          dur: 0.95,
          fromPos: camera.position.clone(),
          toPos,
          fromTarget: controls.target.clone(),
          toTarget,
          fromFov: camera.fov,
          toFov: p.fov || 50,
        };
      }
    }

    if (onPresetChanged) onPresetChanged(p);
  };

  const update = (dt) => {
    if (mode === 'explore') return;

    if (flyState) {
      flyState.t += dt;
      const u = Math.min(1, flyState.t / flyState.dur);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      camera.position.lerpVectors(flyState.fromPos, flyState.toPos, ease);
      controls.target.lerpVectors(flyState.fromTarget, flyState.toTarget, ease);
      camera.fov = flyState.fromFov + (flyState.toFov - flyState.fromFov) * ease;
      camera.updateProjectionMatrix();
      camera.lookAt(controls.target);
      if (u >= 1) {
        flyState = null;
        controls.update();
      }
      return;
    }

    if (mode === 'orbit') {
      controls.update();
    } else if (mode === 'tour') {
      tourTimer += dt;
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.06);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      if (tourTimer > 6.5) {
        tourTimer = 0;
        tourIdx = (tourIdx + 1) % 9;
        goToPreset(PRESETS[tourIdx], false);
      }
    }
  };

  return {
    controls,
    goToPreset,
    setMode,
    getMode: () => mode,
    getActivePreset: () => activePreset,
    update,
  };
}
