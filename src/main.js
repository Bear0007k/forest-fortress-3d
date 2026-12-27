import './styles/main.css';
import * as THREE from 'three';
import { createRendererEngine } from './engine/renderer.js';
import { createPBRFactory, referenceThumbUrl } from './textures/pbrFactory.js';
import { createRainSystem } from './shaders/customShaders.js';
import { buildForestAndBoundary } from './world/forestAndBoundary.js';
import { buildCottageExterior } from './world/cottageExterior.js';
import { buildCozyInterior } from './world/cozyInterior.js';
import { buildMassiveBasement } from './world/massiveBasement.js';
import { buildBasementVaults } from './world/basementVaults.js';
import { buildSelfSufficiency } from './world/selfSufficiency.js';
import { createCameraDirector, PRESETS, ENERGY_SUB_PRESETS } from './controls/cameraDirector.js';
import { createAmbientAudio } from './audio/ambientAudio.js';

async function boot() {
  const loader = document.getElementById('loader');
  const loaderFill = document.getElementById('loader-fill');
  const loaderSub = document.getElementById('loader-sub');

  const container = document.getElementById('canvas-container');
  const engine = createRendererEngine(container);
  const { scene, camera, dirLight, hemiLight, bloomPass } = engine;

  loaderFill.style.width = '55%';
  loaderSub.textContent = 'Decoding Nano Banana PBR textures & normal maps...';

  const pbr = await createPBRFactory();

  // Bind reference match thumbnail image
  const refImg = document.getElementById('ref-img');
  if (refImg) refImg.src = referenceThumbUrl;

  loaderFill.style.width = '82%';
  loaderSub.textContent = 'Constructing forest canopy, cottage, basement & vaults...';

  // Assemble all 3D world modules inside one continuous spatial coordinate system
  const forest = buildForestAndBoundary(scene, pbr);
  const cottage = buildCottageExterior(scene, pbr);
  const interior = buildCozyInterior(scene, pbr);
  const basement = buildMassiveBasement(scene, pbr);
  const vaults = buildBasementVaults(scene, pbr);
  const energy = buildSelfSufficiency(scene, pbr, forest.getTerrainHeight);
  const rain = createRainSystem(1500);
  scene.add(rain.lines);

  const interactables = [
    ...forest.interactables,
    ...cottage.interactables,
    ...interior.interactables,
    ...vaults.interactables,
  ];

  const audio = createAmbientAudio();

  // Live UI State
  let weather = 'night'; // 'night' | 'noon' | 'rain'
  let xrayEnabled = false;
  let hudVisible = true;
  const telemetry = { hydro: 4.2, wind: 3.8, solar: 0.0, bio: 2.1, soc: 94.2, netKw: 6.2, water: 28400 };

  const hud = document.getElementById('hud');
  const btnShowHud = document.getElementById('btn-show-hud');
  const toastEl = document.getElementById('toast');
  const promptEl = document.getElementById('interact-prompt');
  const energySubnav = document.getElementById('energy-subnav');
  const mainNav = document.getElementById('main-nav');
  const btnXray = document.getElementById('btn-xray');

  let toastTimer = null;
  const showToast = (msg) => {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2200);
  };

  const applyWeather = (mode) => {
    weather = mode;
    rain.lines.visible = mode === 'rain';

    if (mode === 'noon') {
      // Midday sun blazing above dense canopy dome — floor stays heavily shaded!
      dirLight.color.setHex(0xfff1d6);
      dirLight.intensity = 2.6;
      dirLight.position.set(12, 42, 8);
      hemiLight.color.setHex(0x526b5c);
      hemiLight.groundColor.setHex(0x162119);
      hemiLight.intensity = 0.85;
      scene.background.setHex(0x111d18);
      bloomPass.strength = 0.12;
      telemetry.solar = 5.6;
      telemetry.hydro = 3.9;
      telemetry.wind = 2.9;
    } else if (mode === 'rain') {
      dirLight.color.setHex(0x557594);
      dirLight.intensity = 1.05;
      dirLight.position.set(-16, 26, 12);
      hemiLight.color.setHex(0x22384a);
      hemiLight.groundColor.setHex(0x09100e);
      hemiLight.intensity = 0.52;
      scene.background.setHex(0x04080e);
      bloomPass.strength = 0.20;
      telemetry.solar = 0.2;
      telemetry.hydro = 6.1;
      telemetry.wind = 5.9;
      telemetry.water = 29850;
    } else {
      // Midnight exact reference match with crisp deep pine readability
      dirLight.color.setHex(0x7ba4d1);
      dirLight.intensity = 1.65;
      dirLight.position.set(-18, 30, 16);
      hemiLight.color.setHex(0x365978);
      hemiLight.groundColor.setHex(0x0d1712);
      hemiLight.intensity = 0.72;
      scene.background.setHex(0x060d15);
      bloomPass.strength = 0.16;
      telemetry.solar = 0.0;
      telemetry.hydro = 4.2;
      telemetry.wind = 3.8;
      telemetry.water = 28400;
    }
    telemetry.netKw = telemetry.hydro + telemetry.wind + telemetry.solar + telemetry.bio - 3.9;

    document.querySelectorAll('[data-weather]').forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === mode);
    });
    updateTelemetryDOM();
  };

  const updateTelemetryDOM = () => {
    document.getElementById('t-hydro').textContent = `${telemetry.hydro.toFixed(1)} kW`;
    document.getElementById('t-wind').textContent = `${telemetry.wind.toFixed(1)} kW`;
    document.getElementById('t-solar').textContent = `${telemetry.solar.toFixed(1)} kW`;
    document.getElementById('t-bio').textContent = `${telemetry.bio.toFixed(1)} kW`;
    document.getElementById('t-soc').textContent = `${telemetry.soc.toFixed(1)}% (480 kWh)`;
    document.getElementById('t-water').textContent = `${telemetry.water.toLocaleString()} L`;
  };

  const setXRay = (next) => {
    xrayEnabled = next;
    basement.setXRay(next);
    btnXray.classList.toggle('active', next);
  };

  const setHudVisible = (vis) => {
    hudVisible = vis;
    hud.classList.toggle('hud-hidden', !vis);
    btnShowHud.classList.toggle('hidden', vis);
  };

  // Update narrative caption & active nav pills
  const onPresetChanged = (p) => {
    document.getElementById('hud-eyebrow').textContent = `${p.key ? p.key.padStart(2, '0') : '09'} • ${p.label.toUpperCase()}`;
    document.getElementById('hud-title').textContent = p.title;
    document.getElementById('hud-sub').textContent = p.subtitle;

    const isEnergy = p.id.startsWith('energy_');
    energySubnav.classList.toggle('hidden', !isEnergy);

    document.querySelectorAll('#main-nav .nav-pill').forEach((btn) => {
      const match = btn.dataset.id === p.id || (isEnergy && btn.dataset.id === 'energy_dam');
      btn.classList.toggle('active', match);
    });
    document.querySelectorAll('#energy-subnav .nav-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.id === p.id);
    });

    if (p.autoXRay && !xrayEnabled) {
      setXRay(true);
    } else if (!p.autoXRay && p.id !== 'xray' && xrayEnabled) {
      // Keep X-Ray off on standard presets unless toggled explicitly
    }
    audio.updateZone(p.id, weather);
  };

  const director = createCameraDirector(
    camera,
    engine.renderer.domElement,
    scene,
    engine,
    onPresetChanged,
    (hovered) => {
      if (hovered && hudVisible) {
        promptEl.textContent = `[Click / E] ${hovered.label}`;
        promptEl.classList.remove('hidden');
      } else {
        promptEl.classList.add('hidden');
      }
    }
  );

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
    mainNav.appendChild(btn);
  });

  ENERGY_SUB_PRESETS.forEach((ep) => {
    const btn = document.createElement('button');
    btn.className = 'nav-pill' + (ep.id === 'energy_dam' ? ' active' : '');
    btn.dataset.id = ep.id;
    btn.textContent = ep.label;
    btn.addEventListener('click', () => director.goToPreset(ep.id));
    energySubnav.appendChild(btn);
  });

  // Toolbar event wiring
  document.querySelectorAll('[data-weather]').forEach((b) => {
    b.addEventListener('click', () => applyWeather(b.dataset.weather));
  });
  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('[data-mode]').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      director.setMode(b.dataset.mode);
    });
  });
  btnXray.addEventListener('click', () => setXRay(!xrayEnabled));
  document.getElementById('btn-telemetry').addEventListener('click', (e) => {
    const panel = document.getElementById('telemetry-panel');
    panel.classList.toggle('hidden');
    e.currentTarget.classList.toggle('active', !panel.classList.contains('hidden'));
  });
  const refPanel = document.getElementById('ref-panel');
  const btnRef = document.getElementById('btn-ref');
  const toggleRef = () => {
    refPanel.classList.toggle('hidden');
    btnRef.classList.toggle('active', !refPanel.classList.contains('hidden'));
  };
  btnRef.addEventListener('click', toggleRef);
  document.getElementById('ref-close').addEventListener('click', toggleRef);
  document.getElementById('btn-audio').addEventListener('click', (e) => {
    const on = audio.toggle();
    e.currentTarget.classList.toggle('active', on);
    if (on) audio.updateZone(director.getActivePreset().id, weather);
  });
  document.getElementById('btn-hide').addEventListener('click', () => setHudVisible(false));
  btnShowHud.addEventListener('click', () => setHudVisible(true));

  // Click raycast interaction
  engine.renderer.domElement.addEventListener('click', () => {
    const msg = director.triggerHovered();
    if (msg) showToast(msg);
  });

  // Keyboard shortcuts (1-0, E, X, R, H)
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    const match = PRESETS.find((p) => p.key === e.key);
    if (match) {
      if (match.autoXRay) setXRay(true);
      director.goToPreset(match.id);
      return;
    }
    const lower = e.key.toLowerCase();
    if (lower === 'x') setXRay(!xrayEnabled);
    if (lower === 'r') toggleRef();
    if (lower === 'h') setHudVisible(!hudVisible);
    if (lower === 'e') {
      const msg = director.triggerHovered();
      if (msg) showToast(msg);
    }
  });

  // Zone-based visibility/light culling: massive FPS win on every GPU & eliminates underground/interior light bleed
  const applyZoneVisibility = (zone) => {
    const isExt = zone === 'exterior';
    const isInt = zone === 'interior';
    const isBase = zone === 'basement';
    // Toggle interior/basement light sources strictly by active zone (xray keeps all visible)
    interior.group.traverse((o) => {
      if (o.isPointLight) o.visible = isInt || isExt || xrayEnabled;
    });
    basement.group.traverse((o) => {
      if (o.isPointLight) o.visible = isBase || xrayEnabled;
    });
    vaults.group.traverse((o) => {
      if (o.isPointLight) o.visible = isBase || xrayEnabled;
    });
    energy.group.traverse((o) => {
      if (o.isPointLight) o.visible = isExt || xrayEnabled;
    });
    cottage.group.traverse((o) => {
      if (o.isPointLight) o.visible = isExt || xrayEnabled;
    });
  };

  let loopPaused = false;

  // Deterministic Verification API
  window.__FORTRESS__ = {
    goToPreset: (id, instant = true) => {
      director.goToPreset(id, instant);
      applyZoneVisibility(director.getActivePreset().zone);
      engine.renderer.shadowMap.needsUpdate = true;
      engine.render();
    },
    setWeather: (mode) => {
      applyWeather(mode);
      engine.renderer.shadowMap.needsUpdate = true;
      engine.render();
    },
    setXRay: (v) => {
      setXRay(v);
      hemiLight.intensity = v ? 1.15 : (weather === 'noon' ? 0.85 : weather === 'rain' ? 0.52 : 0.72);
      applyZoneVisibility(director.getActivePreset().zone);
      engine.render();
    },
    setHudVisible: (v) => setHudVisible(v),
    setLoopPaused: (p) => {
      loopPaused = Boolean(p);
    },
    capturePng: () => {
      engine.render();
      return engine.renderer.domElement.toDataURL('image/png');
    },
    triggerInteract: (name) => {
      if (name === 'gate') return forest.toggleGate();
      if (name === 'frontDoor') return cottage.toggleFrontDoor();
      if (name === 'secretHatch') return interior.toggleHatch();
      if (name === 'coldDoor') return vaults.toggleColdDoor();
      return null;
    },
    getStats: () => ({
      preset: director.getActivePreset().id,
      weather,
      xray: xrayEnabled,
      drawCalls: engine.renderer.info.render.calls,
      triangles: engine.renderer.info.render.triangles,
    }),
  };

  applyWeather('night');
  onPresetChanged(PRESETS[0]);
  applyZoneVisibility(PRESETS[0].zone);

  // Render first frame & reveal
  const clock = new THREE.Clock();
  let elapsed = 0;

  const animate = () => {
    requestAnimationFrame(animate);
    if (loopPaused) return;
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;

    director.update(dt, interactables);
    const activeZone = director.getActivePreset().zone;
    applyZoneVisibility(activeZone);
    forest.update(dt, elapsed, weather);
    cottage.update(dt, elapsed, weather);
    interior.update(dt, elapsed);
    basement.update(dt, elapsed);
    vaults.update(dt, elapsed, telemetry);
    energy.update(dt, elapsed, weather);
    rain.update(dt);

    engine.render();
  };

  // Warm one frame before hiding loader
  engine.render();
  loaderFill.style.width = '100%';
  setTimeout(() => loader.classList.add('done'), 260);
  animate();
}

boot().catch((err) => {
  console.error('Boot failed:', err);
  const sub = document.getElementById('loader-sub');
  if (sub) sub.textContent = 'Error initializing WebGL: ' + err.message;
});
