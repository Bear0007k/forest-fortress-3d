import * as THREE from 'three';
import { damp, clamp } from '../utils/random.js';

const WEATHER_STATES = {
  night: {
    day: 0.0,
    overcast: 0.08,
    dirColor: new THREE.Color(0x88b2de),
    dirIntensity: 1.55,
    dirPos: new THREE.Vector3(-24, 34, 20),
    hemiSky: new THREE.Color(0x3a6185),
    hemiGround: new THREE.Color(0x101c16),
    hemiIntensity: 0.72,
    bloom: 0.15,
    fogDensityExt: 0.0125,
    exposure: 1.18,
    telemetry: { hydro: 4.2, wind: 3.8, solar: 0.0, bio: 2.1, soc: 94.2, water: 28400 },
  },
  noon: {
    day: 1.0,
    overcast: 0.12,
    dirColor: new THREE.Color(0xfff4dc),
    dirIntensity: 2.85,
    dirPos: new THREE.Vector3(20, 44, 16),
    hemiSky: new THREE.Color(0x88b6d8),
    hemiGround: new THREE.Color(0x283622),
    hemiIntensity: 1.05,
    bloom: 0.11,
    fogDensityExt: 0.0085,
    exposure: 1.08,
    telemetry: { hydro: 3.9, wind: 2.9, solar: 5.6, bio: 2.1, soc: 98.4, water: 28400 },
  },
  rain: {
    day: 0.08,
    overcast: 0.94,
    dirColor: new THREE.Color(0x5b7c9c),
    dirIntensity: 0.92,
    dirPos: new THREE.Vector3(-18, 28, 12),
    hemiSky: new THREE.Color(0x2a4357),
    hemiGround: new THREE.Color(0x0c1512),
    hemiIntensity: 0.62,
    bloom: 0.18,
    fogDensityExt: 0.019,
    exposure: 1.16,
    telemetry: { hydro: 6.1, wind: 5.9, solar: 0.2, bio: 2.1, soc: 95.8, water: 29850 },
  },
};

export function createEnvironmentManager({ engine, sky, registry, audio, onWeatherChange, onTelemetryChange }) {
  let weather = 'night';
  let xrayEnabled = false;
  let lastZoneId = 'exterior';
  let lastAudioWeather = 'night';

  // Live interpolated state
  let curDay = 0.0;
  let curOvercast = 0.08;
  const curDirColor = WEATHER_STATES.night.dirColor.clone();
  const curDirPos = WEATHER_STATES.night.dirPos.clone();
  let curDirIntensity = WEATHER_STATES.night.dirIntensity;
  const curHemiSky = WEATHER_STATES.night.hemiSky.clone();
  const curHemiGround = WEATHER_STATES.night.hemiGround.clone();
  let curHemiIntensity = WEATHER_STATES.night.hemiIntensity;
  let curBloom = WEATHER_STATES.night.bloom;
  let curFogDensityExt = WEATHER_STATES.night.fogDensityExt;
  let curExposure = WEATHER_STATES.night.exposure;

  // Transition tween state
  let transition = null;
  let lightningTimer = 6.5;
  let lightningPulse = 0;

  // Per-group smoothed light weights (constant light count = zero shader recompiles!)
  const groupWeights = {
    exterior: 1.0,
    interior: 1.0,
    basement: 0.0,
  };

  const telemetry = {
    hydro: 4.2,
    wind: 3.8,
    solar: 0.0,
    bio: 2.1,
    soc: 94.2,
    netKw: 6.2,
    water: 28400,
  };

  const tmpFogColor = new THREE.Color();
  const tmpSunDir = new THREE.Vector3();
  const tmpMoonDir = new THREE.Vector3(-24, 34, 20).normalize();

  const applyTelemetry = (mode) => {
    const t = WEATHER_STATES[mode].telemetry;
    Object.assign(telemetry, t);
    telemetry.netKw = telemetry.hydro + telemetry.wind + telemetry.solar + telemetry.bio - 3.9;
    if (onTelemetryChange) onTelemetryChange(telemetry);
  };

  const syncSkyPMREM = () => {
    if (!sky || !sky.buildEnvScene) return;
    engine.rebuildEnvironment(sky.buildEnvScene(curDay, curOvercast));
  };

  const setWeather = (mode, duration = 2.2) => {
    const next = WEATHER_STATES[mode] ? mode : 'night';
    const target = WEATHER_STATES[next];
    weather = next;
    applyTelemetry(next);

    if (duration <= 0.001) {
      transition = null;
      curDay = target.day;
      curOvercast = target.overcast;
      curDirColor.copy(target.dirColor);
      curDirPos.copy(target.dirPos);
      curDirIntensity = target.dirIntensity;
      curHemiSky.copy(target.hemiSky);
      curHemiGround.copy(target.hemiGround);
      curHemiIntensity = target.hemiIntensity;
      curBloom = target.bloom;
      curFogDensityExt = target.fogDensityExt;
      curExposure = target.exposure;
      if (sky) sky.update(0.016, 0, { day: curDay, overcast: curOvercast, sunDir: tmpSunDir.copy(curDirPos).normalize(), moonDir: tmpMoonDir, lightning: 0 });
      syncSkyPMREM();
      engine.requestShadowUpdate();
    } else {
      transition = {
        t: 0,
        dur: duration,
        from: {
          day: curDay,
          overcast: curOvercast,
          dirColor: curDirColor.clone(),
          dirPos: curDirPos.clone(),
          dirIntensity: curDirIntensity,
          hemiSky: curHemiSky.clone(),
          hemiGround: curHemiGround.clone(),
          hemiIntensity: curHemiIntensity,
          bloom: curBloom,
          fogDensityExt: curFogDensityExt,
          exposure: curExposure,
        },
        to: target,
        pmremRebuilt: false,
      };
    }

    if (onWeatherChange) onWeatherChange(next);
    if (audio && next !== lastAudioWeather) {
      lastAudioWeather = next;
      audio.updateZone(lastZoneId, weather);
    }
  };

  const setXRay = (next) => {
    xrayEnabled = Boolean(next);
    engine.requestShadowUpdate();
  };

  const update = (dt, elapsed, zone) => {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (transition) {
      transition.t += safeDt;
      const u = clamp(transition.t / transition.dur, 0, 1);
      const ease = u * u * (3 - 2 * u);
      const f = transition.from;
      const to = transition.to;
      curDay = f.day + (to.day - f.day) * ease;
      curOvercast = f.overcast + (to.overcast - f.overcast) * ease;
      curDirColor.lerpColors(f.dirColor, to.dirColor, ease);
      curDirPos.lerpVectors(f.dirPos, to.dirPos, ease);
      curDirIntensity = f.dirIntensity + (to.dirIntensity - f.dirIntensity) * ease;
      curHemiSky.lerpColors(f.hemiSky, to.hemiSky, ease);
      curHemiGround.lerpColors(f.hemiGround, to.hemiGround, ease);
      curHemiIntensity = f.hemiIntensity + (to.hemiIntensity - f.hemiIntensity) * ease;
      curBloom = f.bloom + (to.bloom - f.bloom) * ease;
      curFogDensityExt = f.fogDensityExt + (to.fogDensityExt - f.fogDensityExt) * ease;
      curExposure = f.exposure + (to.exposure - f.exposure) * ease;
      engine.requestShadowUpdate();
      if (u >= 0.5 && !transition.pmremRebuilt) {
        transition.pmremRebuilt = true;
        syncSkyPMREM();
      }
      if (u >= 1) {
        syncSkyPMREM();
        transition = null;
      }
    }

    // Subtle storm lightning during rain
    if (weather === 'rain') {
      lightningTimer -= safeDt;
      if (lightningTimer <= 0) {
        lightningTimer = 7.5 + ((Math.sin(elapsed * 3.7) * 0.5 + 0.5) * 8.0);
        lightningPulse = 1.0;
      }
    }
    lightningPulse = damp(lightningPulse, 0, 9.0, safeDt);

    // Update procedural sky dome
    tmpSunDir.set(20, 44, 16).normalize();
    if (sky) {
      sky.update(safeDt, elapsed, {
        day: curDay,
        overcast: curOvercast,
        sunDir: tmpSunDir,
        moonDir: tmpMoonDir,
        lightning: lightningPulse,
      });
    }

    // Fade outdoor sun/moon down to 0 underground so basement & stair shaft never have light bleed (R3!, CORE-6)
    const isStairShaft = zone.id === 'stairshaft';
    const isBasement = (zone.group === 'basement' || isStairShaft) && !xrayEnabled;
    const isInterior = zone.group === 'interior' && !xrayEnabled;
    const dirMul = isBasement ? 0.0 : isInterior ? 0.42 : 1.0;
    const hemiMul = isBasement ? 0.14 : isInterior ? 0.48 : 1.0;

    engine.dirLight.color.copy(curDirColor);
    engine.dirLight.position.copy(curDirPos);
    engine.dirLight.intensity = damp(engine.dirLight.intensity, (curDirIntensity + lightningPulse * 2.2) * dirMul, 6, safeDt);

    engine.hemiLight.color.copy(curHemiSky);
    engine.hemiLight.groundColor.copy(curHemiGround);
    const targetHemi = (xrayEnabled ? 1.15 : curHemiIntensity + lightningPulse * 0.85) * hemiMul;
    engine.hemiLight.intensity = damp(engine.hemiLight.intensity, targetHemi, 6, safeDt);

    engine.bloomPass.strength = damp(engine.bloomPass.strength, curBloom, 6, safeDt);
    engine.renderer.toneMappingExposure = damp(engine.renderer.toneMappingExposure, curExposure, 6, safeDt);

    // Fog smoothly follows sky horizon outdoors, warm wood haze indoors, cool slate underground
    if (zone.group === 'exterior' || xrayEnabled) {
      if (sky) {
        sky.getHorizonColor(tmpFogColor);
      } else {
        tmpFogColor.setHex(zone.fogColor);
      }
      engine.scene.fog.color.lerp(tmpFogColor, 1 - Math.exp(-4.5 * safeDt));
      engine.scene.fog.density = damp(engine.scene.fog.density, xrayEnabled ? 0.0055 : curFogDensityExt, 4.5, safeDt);
      engine.scene.background.copy(engine.scene.fog.color);
    } else {
      tmpFogColor.setHex(zone.fogColor);
      engine.scene.fog.color.lerp(tmpFogColor, 1 - Math.exp(-5.0 * safeDt));
      engine.scene.fog.density = damp(engine.scene.fog.density, zone.fogDensity, 5.0, safeDt);
      engine.scene.background.copy(tmpFogColor);
    }

    // Smooth per-group PointLight fading (never toggles .visible -> zero shader recompiles! fixes R2)
    const hatchDoor = registry?.doors?.find((d) => d.id === 'secretHatch');
    const hatchOpen = Boolean(hatchDoor && (hatchDoor.open || hatchDoor.progress > 0.05));
    const targetExt = xrayEnabled || zone.group === 'exterior' || zone.group === 'interior' ? 1.0 : 0.0;
    const targetInt = xrayEnabled || zone.group === 'interior' || zone.group === 'exterior' || (isStairShaft && hatchOpen) ? 1.0 : 0.25;
    const targetBase = xrayEnabled || zone.group === 'basement' || isStairShaft ? 1.0 : 0.0;
    groupWeights.exterior = damp(groupWeights.exterior, targetExt, 6, safeDt);
    groupWeights.interior = damp(groupWeights.interior, targetInt, 6, safeDt);
    groupWeights.basement = damp(groupWeights.basement, targetBase, 6, safeDt);

    if (registry && registry.lightsByGroup) {
      for (const gName of ['exterior', 'interior', 'basement']) {
        const w = groupWeights[gName];
        const lights = registry.lightsByGroup[gName];
        for (let i = 0; i < lights.length; i++) {
          const lt = lights[i];
          const mul = lt.userData.userOff ? 0.0 : (lt.userData.dynamicFactor !== undefined ? lt.userData.dynamicFactor : 1.0);
          const shaftOverride = lt.userData.keepLitOnHatchOpen && hatchOpen && zone.id === 'library' ? 1.0 : w;
          lt.intensity = (lt.userData.baseIntensity || 1.0) * shaftOverride * mul;
        }
      }
    }

    if (zone.id !== lastZoneId || weather !== lastAudioWeather) {
      lastZoneId = zone.id;
      lastAudioWeather = weather;
      if (audio) audio.updateZone(zone.id, weather);
    }
  };

  return {
    getWeather: () => weather,
    isNight: () => weather === 'night' || weather === 'rain',
    getDayFactor: () => curDay,
    getOvercast: () => curOvercast,
    getTelemetry: () => telemetry,
    setWeather,
    setXRay,
    isXRay: () => xrayEnabled,
    syncSkyPMREM,
    update,
  };
}
