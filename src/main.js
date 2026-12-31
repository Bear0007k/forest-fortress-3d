import './styles/main.css';
import * as THREE from 'three';
import { createRendererEngine } from './engine/renderer.js';
import { createPBRFactory, referenceThumbUrl } from './textures/pbrFactory.js';
import { createRainSystem } from './shaders/customShaders.js';
import { createWorldRegistry } from './world/registry.js';
import { createSkySystem } from './world/sky.js';
import { buildForestAndBoundary, getTerrainHeight } from './world/forestAndBoundary.js';
import { buildCottageExterior } from './world/cottageExterior.js';
import { buildCozyInterior } from './world/cozyInterior.js';
import { buildStairShaft } from './world/stairShaft.js';
import { buildMassiveBasement } from './world/massiveBasement.js';
import { buildBasementVaults } from './world/basementVaults.js';
import { buildSelfSufficiency } from './world/selfSufficiency.js';
import { createCameraDirector, PRESETS, ENERGY_SUB_PRESETS, PRESET_CAM_POSITIONS } from './controls/cameraDirector.js';
import { createInputManager } from './input/inputManager.js';
import { createCollisionWorld } from './physics/collisionWorld.js';
import { createDoorAnimator } from './anim/doorAnimator.js';
import { createPoseController } from './player/poseController.js';
import { createPlayerController } from './player/playerController.js';
import { createInteractionSystem } from './interaction/interactionSystem.js';
import { createEnvironmentManager } from './app/environment.js';
import { getZoneAt, isPointUnderRoof } from './app/zones.js';
import { createHUD } from './app/hud.js';
import { createAmbientAudio } from './audio/ambientAudio.js';
import { applyGlobalSurfaceNoise } from './materials/surfaceNoise.js';
import { runMapLint } from './debug/mapLint.js';

async function boot() {
  const loader = document.getElementById('loader');
  const loaderFill = document.getElementById('loader-fill');
  const loaderSub = document.getElementById('loader-sub');

  const container = document.getElementById('canvas-container');
  const engine = createRendererEngine(container);
  const { scene, camera } = engine;

  const hud = createHUD();
  const audio = createAmbientAudio();
  const registry = createWorldRegistry();

  loaderFill.style.width = '40%';
  loaderSub.textContent = 'Decoding AI foliage atlases, bark tiles & PBR maps…';
  const pbr = await createPBRFactory();

  const refImg = document.getElementById('ref-img');
  if (refImg) refImg.src = referenceThumbUrl;

  loaderFill.style.width = '68%';
  loaderSub.textContent = 'Constructing sky, forest canopy, cottage, spiral shaft & bunker…';

  // Real procedural atmospheric sky dome
  const sky = createSkySystem(scene);

  // Environment manager (smooth weather crossfades, zone light fades, fog & telemetry)
  const env = createEnvironmentManager({
    engine,
    sky,
    registry,
    audio,
    onWeatherChange: (w) => hud.setActiveWeather(w),
    onTelemetryChange: (t) => hud.updateTelemetry(t),
  });

  // Pose controller (sit on sofa/chairs + Minecraft-style sleep)
  let player = null;
  const poseController = createPoseController({
    env,
    hud,
    audio,
    rendererEngine: engine,
    onPoseFinish: (exitFeet, yaw, pitch) => {
      if (player) player.teleport(exitFeet.x, exitFeet.y, exitFeet.z, yaw, pitch);
    },
  });

  const actions = {
    sitOn: (seat) => poseController.sitOn(seat, camera.position, camera.quaternion),
    sleepIn: (bed) => poseController.sleepIn(bed, camera.position, camera.quaternion),
  };

  // Assemble all 3D world modules sharing one unified spatial registry
  const forest = buildForestAndBoundary(scene, pbr, registry, PRESET_CAM_POSITIONS);
  const cottage = buildCottageExterior(scene, pbr, registry);
  const interior = buildCozyInterior(scene, pbr, registry, actions);
  const stairShaft = buildStairShaft(scene, pbr, registry);
  const basement = buildMassiveBasement(scene, pbr, getTerrainHeight, registry, actions);
  const vaults = buildBasementVaults(scene, pbr, registry, actions);
  const energy = buildSelfSufficiency(scene, pbr, getTerrainHeight, registry);

  const rain = createRainSystem(1600);
  scene.add(rain.lines);

  loaderFill.style.width = '84%';
  loaderSub.textContent = 'Building BVH collision world & applying surface noise…';

  // Apply world-space triplanar surface noise & anti-tiling globally
  const patchedMaterials = applyGlobalSurfaceNoise(scene);

  // Build static + dynamic BVH collision world from registry
  const collisionWorld = createCollisionWorld();
  collisionWorld.build(scene, registry);

  // Animated 2-stage door system (handle turn -> eased swing/slide + capsule safety)
  const doorAnimator = createDoorAnimator({
    registry,
    collisionWorld,
    audio,
    rendererEngine: engine,
    getPlayerCapsule: () => (player ? player.getCapsule() : null),
  });
  doorAnimator.init();

  // Unified input manager (single global key/pointer owner)
  let director = null;
  let interaction = null;

  const setXRay = (next) => {
    const val = Boolean(next);
    env.setXRay(val);
    basement.setXRay(val);
    hud.btnXray?.classList.toggle('active', val);
  };

  const cycleMode = () => {
    const order = ['explore', 'orbit', 'tour'];
    const cur = director.getMode();
    director.setMode(order[(order.indexOf(cur) + 1) % order.length]);
  };

  const input = createInputManager(engine.renderer.domElement, {
    onKeyPressed: (code) => {
      if (code === 'Tab' || code === 'Slash') {
        hud.toggleControlsModal();
        return;
      }
      if (code === 'KeyE') {
        const msg = interaction?.trigger();
        if (msg) hud.showToast(msg);
        return;
      }
      if (code === 'KeyF') {
        player?.toggleFlashlight();
        return;
      }
      if (code === 'KeyX') {
        setXRay(!env.isXRay());
        return;
      }
      if (code === 'KeyR') {
        hud.toggleRef();
        return;
      }
      if (code === 'KeyH') {
        hud.setHudVisible(!hud.isHudVisible());
        return;
      }
      if (code === 'KeyM') {
        const on = audio.toggle();
        hud.btnAudio?.classList.toggle('active', on);
        if (on) audio.updateZone(currentZone.id, env.getWeather());
        hud.showToast(on ? 'Audio Enabled' : 'Audio Muted', 1400);
        return;
      }
      if (code === 'KeyV') {
        cycleMode();
        hud.showToast(`Mode: ${director.getMode().toUpperCase()}`, 1400);
        return;
      }
      if (code === 'Escape') {
        hud.toggleControlsModal(false);
        return;
      }
      // Number keys 1-0 jump to zone presets
      const digit = code.startsWith('Digit') ? code.slice(5) : null;
      if (digit !== null) {
        const match = PRESETS.find((p) => p.key === digit);
        if (match) {
          if (match.autoXRay) setXRay(true);
          director.goToPreset(match.id);
        }
      }
    },
    onCleanClick: (mouseNdc, wasLocked) => {
      if (director.getMode() === 'explore') {
        if (!wasLocked) {
          input.requestLock();
        }
        // Also allow clicking to interact while aiming directly at prompt target
        if (wasLocked) {
          const msg = interaction?.trigger();
          if (msg) hud.showToast(msg);
        }
      } else {
        // Orbit / Tour clean click triggers hovered interactable (never on drag!)
        interaction?.update(director.getMode(), mouseNdc);
        const msg = interaction?.trigger();
        if (msg) hud.showToast(msg);
      }
    },
    onPointerLockChange: (locked) => {
      hud.setPointerLockHintVisible(director.getMode() === 'explore' && !locked);
    },
  });

  // First-person human player controller
  player = createPlayerController({
    camera,
    scene,
    input,
    collisionWorld,
    poseController,
    audio,
    hud,
    getTerrainHeight,
  });

  // Occlusion-aware interaction system
  interaction = createInteractionSystem({
    camera,
    registry,
    collisionWorld,
    poseController,
    hud,
  });

  let currentZone = null;
  let lastZoneLabel = null;
  let activePresetIsEnergy = false;

  // Camera Director (Explore default + Orbit/Tour + preset teleports)
  director = createCameraDirector({
    camera,
    domElement: engine.renderer.domElement,
    input,
    getPlayer: () => player,
    onPresetChanged: (p) => {
      hud.setCaption(
        `${p.key ? p.key.padStart(2, '0') : '09'} • ${p.label.toUpperCase()}`,
        p.title,
        p.subtitle
      );
      hud.setActiveNav(p.id);
      activePresetIsEnergy = Boolean(p.id && p.id.startsWith('energy_'));
      lastZoneLabel = getZoneAt(camera.position).id;
      if (p.autoXRay) setXRay(true);
    },
    onModeChanged: (m) => {
      if (m !== 'explore') {
        poseController.forceFree();
      } else {
        lastZoneLabel = null;
      }
      hud.setActiveMode(m);
      hud.setPointerLockHintVisible(m === 'explore' && !input.isLocked());
    },
  });

  // Build bottom navigation pills
  PRESETS.forEach((p) => {
    const btn = document.createElement('button');
    btn.className = 'nav-pill' + (p.id === 'exterior' ? ' active' : '');
    btn.dataset.id = p.id;
    btn.innerHTML = `<span class="nav-key">${p.key}</span>${p.label}`;
    btn.addEventListener('click', () => {
      if (p.autoXRay) setXRay(true);
      director.goToPreset(p.id);
    });
    hud.mainNav.appendChild(btn);
  });
  ENERGY_SUB_PRESETS.forEach((ep) => {
    const btn = document.createElement('button');
    btn.className = 'nav-pill' + (ep.id === 'energy_dam' ? ' active' : '');
    btn.dataset.id = ep.id;
    btn.textContent = ep.label;
    btn.addEventListener('click', () => director.goToPreset(ep.id));
    hud.energySubnav.appendChild(btn);
  });

  // Toolbar event wiring
  document.querySelectorAll('[data-weather]').forEach((b) => {
    b.addEventListener('click', () => env.setWeather(b.dataset.weather, 2.2));
  });
  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.addEventListener('click', () => director.setMode(b.dataset.mode));
  });
  hud.btnXray?.addEventListener('click', () => setXRay(!env.isXRay()));
  hud.btnTelemetry?.addEventListener('click', () => hud.toggleTelemetry());
  hud.btnRef?.addEventListener('click', () => hud.toggleRef());
  document.getElementById('ref-close')?.addEventListener('click', () => hud.toggleRef());
  hud.btnControls?.addEventListener('click', () => hud.toggleControlsModal());
  document.getElementById('controls-close')?.addEventListener('click', () => hud.toggleControlsModal(false));
  hud.btnAudio?.addEventListener('click', (e) => {
    const on = audio.toggle();
    e.currentTarget.classList.toggle('active', on);
    if (on) audio.updateZone(currentZone.id, env.getWeather());
  });
  document.getElementById('btn-hide')?.addEventListener('click', () => hud.setHudVisible(false));
  hud.btnShowHud?.addEventListener('click', () => hud.setHudVisible(true));

  // Initial state: Night Exterior in Explore Mode
  currentZone = getZoneAt(camera.position);
  lastZoneLabel = currentZone.id;
  env.setWeather('night', 0);
  director.setMode('explore');
  director.goToPreset('exterior', true);

  // Sync sky dome & shadow map for first frame (visible shaders compile naturally on first render)
  sky.update(0.016, 0, { camPos: camera.position });
  engine.requestShadowUpdate();

  // Fixed-timestep simulation loop (120 Hz + THREE.Timer — fixes C14 & RUN-1!)
  const FIXED_STEP = 1 / 120;
  const timer = new THREE.Timer();
  let acc = 0;
  let elapsed = 0;
  let loopPaused = false;

  const stepFixed = (dt) => {
    doorAnimator.fixedUpdate(dt);
    const isExplore = director.getMode() === 'explore';
    player.fixedUpdate(dt, isExplore);
  };

  const renderOnce = (dt) => {
    currentZone = getZoneAt(camera.position);
    sky.update(dt, elapsed, { camPos: camera.position });
    env.update(dt, elapsed, currentZone);

    // Update HUD zone caption dynamically when player walks between zones (CORE-1)
    if (director.getMode() === 'explore' && currentZone.id !== lastZoneLabel) {
      lastZoneLabel = currentZone.id;
      if (currentZone.id === 'exterior' && activePresetIsEnergy) {
        // Keep active energy_* subnav & caption while wandering outdoors
      } else {
        activePresetIsEnergy = false;
        const match = PRESETS.find((p) => p.id === currentZone.id);
        if (match) {
          hud.setCaption(
            `${match.key.padStart(2, '0')} • ${match.label.toUpperCase()}`,
            match.title,
            match.subtitle
          );
          hud.setActiveNav(match.id);
        } else {
          hud.setCaption(`ZONE • ${currentZone.label.toUpperCase()}`, currentZone.label, 'Exploring Hidden Forest Fortress');
        }
      }
    }

    const w = env.getWeather();
    forest.update(dt, elapsed, w);
    cottage.update(dt, elapsed, w);
    interior.update(dt, elapsed);
    basement.update(dt, elapsed);
    vaults.update(dt, elapsed, env.getTelemetry());
    energy.update(dt, elapsed, w);

    // Rain follows camera & hides inside roofed zones (fixes C10!)
    rain.update(dt, camera.position, w === 'rain' && !isPointUnderRoof(camera.position));

    interaction.update(director.getMode(), input.getMouseNdc());
    engine.render();
  };

  // Deterministic Verification API for Playwright test suite
  window.__FORTRESS__ = {
    goToPreset: (id, instant = true, skipRender = false) => {
      director.goToPreset(id, instant);
      currentZone = getZoneAt(camera.position);
      for (let i = 0; i < 30; i++) env.update(0.05, elapsed, currentZone);
      if (director.getMode() === 'explore') player.interpolateAndApply(1, 0.016, true);
      engine.requestShadowUpdate();
      if (!skipRender) renderOnce(0.016);
    },
    setMode: (m, skipRender = false) => {
      director.setMode(m);
      if (m === 'explore') player.interpolateAndApply(1, 0.016, true);
      if (!skipRender) renderOnce(0.016);
    },
    setWeather: (mode, skipRender = false) => {
      env.setWeather(mode, 0);
      currentZone = getZoneAt(camera.position);
      for (let i = 0; i < 40; i++) env.update(0.05, elapsed, currentZone);
      engine.requestShadowUpdate();
      if (!skipRender) renderOnce(0.016);
    },
    setXRay: (v, skipRender = false) => {
      setXRay(v);
      currentZone = getZoneAt(camera.position);
      for (let i = 0; i < 40; i++) env.update(0.05, elapsed, currentZone);
      engine.requestShadowUpdate();
      if (!skipRender) renderOnce(0.016);
    },
    setHudVisible: (v) => hud.setHudVisible(v),
    setLoopPaused: (p) => {
      loopPaused = Boolean(p);
    },
    capturePng: () => {
      renderOnce(0.016);
      return engine.renderer.domElement.toDataURL('image/png');
    },
    triggerInteract: (name) => {
      if (name === 'gate') return forest.toggleGate();
      if (name === 'frontDoor') return cottage.toggleFrontDoor();
      if (name === 'secretHatch') return interior.toggleHatch();
      if (name === 'blastDoor') return stairShaft.toggleBlastDoor();
      if (name === 'coldDoor') return vaults.toggleColdDoor();
      return interaction.trigger();
    },
    setDoorInstant: (id, open) => {
      const d = registry.doors.find((x) => x.id === id);
      if (d) d.setInstant(open);
    },
    player: {
      teleport: (x, y, z, yaw = 0, pitch = 0, skipRender = false) => {
        director.setMode('explore');
        player.teleport(x, y, z, yaw, pitch);
        currentZone = getZoneAt(camera.position);
        for (let i = 0; i < 30; i++) env.update(0.05, elapsed, currentZone);
        if (!skipRender) renderOnce(0.016);
      },
      getState: () => {
        interaction.update('explore', input.getMouseNdc());
        return {
          ...player.getState(),
          zone: getZoneAt(camera.position).id,
          weather: env.getWeather(),
          hovered: interaction.getHovered()?.id || null,
          hoveredPrompt: interaction.getHovered()?.getPrompt ? interaction.getHovered().getPrompt() : null,
        };
      },
    },
    sim: (keysArray = [], seconds = 0.5, opts = {}) => {
      const wasExplore = director.getMode() === 'explore';
      if (!wasExplore) director.setMode('explore');
      if (opts.doubleSpace) input.triggerDoubleSpaceVirtual();
      for (const k of keysArray) input.setKeyVirtual(k, true);
      if (opts.pressE) {
        interaction.update('explore', input.getMouseNdc());
        const msg = interaction.trigger();
        if (msg) hud.showToast(msg);
      }
      const steps = Math.max(1, Math.round(seconds / FIXED_STEP));
      for (let i = 0; i < steps; i++) {
        stepFixed(FIXED_STEP);
        elapsed += FIXED_STEP;
        input.endFrame();
      }
      for (const k of keysArray) input.setKeyVirtual(k, false);
      player.interpolateAndApply(1, 0.016, true);
      currentZone = getZoneAt(camera.position);
      for (let i = 0; i < 15; i++) env.update(0.05, elapsed, currentZone);
      if (!opts.skipRender) renderOnce(0.016);
      return window.__FORTRESS__.player.getState();
    },
    debug: {
      lintMap: () => runMapLint({ registry, getTerrainHeight, collisionWorld }),
      getPatchedMaterials: () => patchedMaterials,
      getDoors: () => registry.doors.map((d) => ({ id: d.id, open: d.open, progress: +d.progress.toFixed(2), width: d.width })),
    },
    getStats: () => {
      const rs = engine.getRenderStats();
      return {
        preset: director.getActivePreset().id,
        mode: director.getMode(),
        zone: currentZone.id,
        weather: env.getWeather(),
        xray: env.isXRay(),
        drawCalls: rs.drawCalls,
        triangles: rs.triangles,
        lights:
          registry.lightsByGroup.exterior.length +
          registry.lightsByGroup.interior.length +
          registry.lightsByGroup.basement.length,
        patchedMaterials,
      };
    },
  };

  // Warm first frame before hiding loader
  player.interpolateAndApply(1, 0.016, true);
  renderOnce(0.016);
  loaderFill.style.width = '100%';
  setTimeout(() => loader.classList.add('done'), 260);

  // Connect & reset timer AFTER synchronous shader compile / warm frame so first rAF delta is never negative (RUN-1!)
  timer.connect(document);
  timer.reset();

  const animate = (ts) => {
    requestAnimationFrame(animate);
    timer.update(ts);
    if (loopPaused) return;
    const dt = Math.max(0, Math.min(0.08, timer.getDelta()));
    elapsed += dt;
    acc += dt;
    while (acc >= FIXED_STEP) {
      stepFixed(FIXED_STEP);
      acc -= FIXED_STEP;
    }
    const alpha = acc / FIXED_STEP;
    const isExplore = director.getMode() === 'explore';
    if (!isExplore) director.update(dt);
    player.interpolateAndApply(alpha, dt, isExplore);
    renderOnce(dt);
    input.endFrame();
  };
  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error('Boot failed:', err);
  const sub = document.getElementById('loader-sub');
  if (sub) sub.textContent = 'Error initializing WebGL: ' + (err?.message || String(err));
});
