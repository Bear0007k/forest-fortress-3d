import * as THREE from 'three';

/**
 * Procedural atmospheric sky dome:
 * - Day: Rayleigh horizon-to-zenith blue gradient, glowing sun disc & drifting cumulus clouds
 * - Night: Star field with twinkle, faint Milky Way band, cratered moon disc & halo
 * - Rain: Overcast storm clouds with subtle lightning flash
 */
export function createSkySystem(scene) {
  const skyUniforms = {
    uTime: { value: 0 },
    uDay: { value: 0.0 },
    uOvercast: { value: 0.08 },
    uSunDir: { value: new THREE.Vector3(20, 44, 16).normalize() },
    uMoonDir: { value: new THREE.Vector3(-24, 34, 20).normalize() },
    uLightning: { value: 0.0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDay;
      uniform float uOvercast;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform float uLightning;
      varying vec3 vDir;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float hash3(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = rot * p * 2.02 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Night sky gradient
        vec3 nightZenith = vec3(0.012, 0.025, 0.062);
        vec3 nightHorizon = vec3(0.048, 0.088, 0.138);
        vec3 nightCol = mix(nightHorizon, nightZenith, pow(h, 0.62));

        // Subtle Milky Way diagonal glow at night
        float mwBand = exp(-pow((d.x * 0.62 + d.z * 0.52 - d.y * 0.42 + 0.1), 2.0) * 14.0);
        float mwTex = fbm(d.xz / (h + 0.45) * 2.8 + vec2(4.2, -1.7));
        nightCol += vec3(0.045, 0.060, 0.095) * mwBand * mwTex * smoothstep(0.05, 0.35, h);

        // Twinkling multi-scale star field
        if (uDay < 0.75 && d.y > 0.01) {
          vec3 grid = floor(d * 210.0);
          float s = hash3(grid);
          if (s > 0.992) {
            float tw = 0.62 + 0.38 * sin(uTime * (1.5 + s * 4.5) + s * 120.0);
            float br = smoothstep(0.992, 0.9995, s) * tw * smoothstep(0.02, 0.24, d.y);
            vec3 starHue = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.92, 0.76), fract(s * 71.3));
            nightCol += starHue * br * (1.5 - uDay * 1.9);
          }
          vec3 grid2 = floor(d * 115.0);
          float s2 = hash3(grid2 + 19.3);
          if (s2 > 0.9965) {
            float br2 = smoothstep(0.9965, 0.9999, s2) * smoothstep(0.04, 0.22, d.y);
            nightCol += vec3(0.92, 0.95, 1.0) * br2 * (1.8 - uDay * 2.2);
          }
        }

        // Moon disc & atmospheric halo
        float mDot = max(0.0, dot(d, normalize(uMoonDir)));
        float moonDisc = smoothstep(0.9986, 0.9992, mDot);
        float moonHalo = pow(mDot, 22.0) * 0.28 + pow(mDot, 4.5) * 0.09;
        float crater = 0.88 + 0.12 * noise2(d.xy * 110.0);
        nightCol += vec3(0.82, 0.90, 1.0) * moonDisc * crater * 1.85;
        nightCol += vec3(0.28, 0.42, 0.62) * moonHalo;

        // Day Rayleigh sky gradient
        vec3 dayZenith = vec3(0.11, 0.34, 0.68);
        vec3 dayHorizon = vec3(0.56, 0.74, 0.86);
        vec3 dayCol = mix(dayHorizon, dayZenith, pow(h, 0.52));

        // Sun disc & Mie aureole
        float sDot = max(0.0, dot(d, normalize(uSunDir)));
        float sunDisc = smoothstep(0.9988, 0.9994, sDot);
        float sunHalo = pow(sDot, 16.0) * 0.36 + pow(sDot, 3.0) * 0.16;
        dayCol += vec3(1.0, 0.93, 0.76) * sunDisc * 3.5;
        dayCol += vec3(1.0, 0.88, 0.68) * sunHalo;

        vec3 sky = mix(nightCol, dayCol, uDay);

        // Two drifting procedural cumulus cloud layers
        if (d.y > 0.015) {
          float plane = 1.0 / (d.y + 0.14);
          vec2 uv1 = d.xz * plane * 0.62 + vec2(uTime * 0.014, uTime * 0.008);
          vec2 uv2 = d.xz * plane * 1.18 + vec2(-uTime * 0.009, uTime * 0.012);
          float c1 = fbm(uv1);
          float c2 = fbm(uv2);
          float density = smoothstep(0.46 - uOvercast * 0.38, 0.78 - uOvercast * 0.18, c1 * 0.68 + c2 * 0.32);
          float horizonFade = smoothstep(0.015, 0.24, d.y);
          density *= horizonFade;

          vec3 cloudDark = mix(vec3(0.04, 0.06, 0.10), vec3(0.58, 0.64, 0.70), uDay);
          vec3 cloudLit = mix(vec3(0.18, 0.26, 0.36), vec3(0.96, 0.96, 0.95), uDay);
          vec3 cloudCol = mix(cloudDark, cloudLit, clamp(c2 * 0.85 + 0.15 + sDot * uDay * 0.4, 0.0, 1.0));
          // Darken clouds during storm overcast
          cloudCol = mix(cloudCol, vec3(0.08, 0.11, 0.15), uOvercast * 0.65);
          sky = mix(sky, cloudCol, density * (0.48 + uOvercast * 0.48));
        }

        // Storm lightning flash across overcast clouds
        sky += vec3(0.46, 0.58, 0.78) * uLightning * (0.35 + 0.65 * smoothstep(0.0, 0.5, h));

        // Subtle below-horizon blend matching ground fog
        if (d.y < 0.0) {
          vec3 groundHaze = mix(vec3(0.032, 0.055, 0.082), vec3(0.36, 0.46, 0.50), uDay);
          groundHaze = mix(groundHaze, vec3(0.05, 0.075, 0.10), uOvercast * 0.55);
          sky = mix(sky, groundHaze, smoothstep(0.0, -0.18, d.y));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), skyMat);
  dome.name = 'SkyDome';
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  const getHorizonColor = (out) => {
    const day = skyUniforms.uDay.value;
    const oc = skyUniforms.uOvercast.value;
    const nightH = new THREE.Color(0x0c1824);
    const dayH = new THREE.Color(0x7ca2bc);
    const stormH = new THREE.Color(0x14202b);
    out.copy(nightH).lerp(dayH, day).lerp(stormH, oc * 0.58);
    return out;
  };

  const buildEnvScene = (day, overcast) => {
    const envScene = new THREE.Scene();
    const bg = new THREE.Color(0x09131c).lerp(new THREE.Color(0x6e9bc0), day).lerp(new THREE.Color(0x182530), overcast * 0.6);
    envScene.background = bg;
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(18, 12, 8),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x102033).lerp(new THREE.Color(0x3a6fa8), day).lerp(new THREE.Color(0x1e2c36), overcast * 0.65),
        side: THREE.BackSide,
      })
    );
    envScene.add(top);
    const sunCol = new THREE.Color(0x99b8d4).lerp(new THREE.Color(0xfff0d0), day);
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 10), new THREE.MeshBasicMaterial({ color: sunCol }));
    lobe.position.set(day > 0.5 ? 10 : -10, 12, 8);
    envScene.add(lobe);
    const warmBounce = new THREE.Mesh(new THREE.SphereGeometry(3.0, 10, 10), new THREE.MeshBasicMaterial({ color: 0xbf8044 }));
    warmBounce.position.set(8, -1, 8);
    envScene.add(warmBounce);
    return envScene;
  };

  const update = (dt, elapsed, { day, overcast, sunDir, moonDir, lightning, camPos } = {}) => {
    skyUniforms.uTime.value = elapsed;
    if (day !== undefined) skyUniforms.uDay.value = day;
    if (overcast !== undefined) skyUniforms.uOvercast.value = overcast;
    if (sunDir) skyUniforms.uSunDir.value.copy(sunDir);
    if (moonDir) skyUniforms.uMoonDir.value.copy(moonDir);
    if (lightning !== undefined) skyUniforms.uLightning.value = lightning;
    if (camPos) dome.position.copy(camPos);
  };

  return { dome, uniforms: skyUniforms, update, getHorizonColor, buildEnvScene };
}
