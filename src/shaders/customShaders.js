import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Volumetric Animated Fireplace Flame Shader
// ---------------------------------------------------------------------------
export function createFireShader() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        if (uIntensity < 0.01) discard;
        vec2 uv = vUv;
        float cx = (uv.x - 0.5) * 2.15;
        float cy = uv.y;

        float n = fbm(vec2(cx * 2.8, cy * 3.8 - uTime * 3.4));
        float n2 = fbm(vec2(cx * 5.2 + 1.3, cy * 6.5 - uTime * 5.2));
        float shape = (1.0 - cy) * 1.15 - abs(cx) * (0.8 + cy * 0.85);
        float flame = shape + (n * 0.58 + n2 * 0.25) - 0.14;

        float alpha = smoothstep(0.02, 0.28, flame) * smoothstep(1.0, 0.72, cy) * smoothstep(0.0, 0.1, cy);
        if (alpha < 0.01) discard;

        vec3 colOuter = vec3(0.95, 0.22, 0.03);
        vec3 colMid = vec3(1.0, 0.58, 0.09);
        vec3 colCore = vec3(1.0, 0.94, 0.65);

        vec3 col = mix(colOuter, colMid, smoothstep(0.05, 0.42, flame));
        col = mix(col, colCore, smoothstep(0.38, 0.72, flame));
        col *= 2.0 * uIntensity;

        gl_FragColor = vec4(col, alpha * 0.95 * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Frothy Hydro Dam Waterfall Shader (fog-aware, fixes C13)
// ---------------------------------------------------------------------------
export function createWaterfallShader() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      #include <fog_pars_fragment>

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(41.1, 289.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float speed = 1.65 * (0.7 + 0.5 * uIntensity);
        vec2 uv1 = vec2(vUv.x * 26.0, vUv.y * 4.5 + uTime * speed);
        vec2 uv2 = vec2(vUv.x * 42.0 + 3.1, vUv.y * 8.0 + uTime * speed * 1.45);
        float s1 = noise(uv1);
        float s2 = noise(uv2);
        float streaks = smoothstep(0.38, 0.88, s1 * 0.62 + s2 * 0.45);

        float crestFoam = smoothstep(0.86, 0.99, vUv.y) * 0.72;
        float baseFoam = smoothstep(0.20, 0.0, vUv.y) * 0.78;
        float foam = clamp(streaks * 0.68 + crestFoam + baseFoam, 0.0, 1.0);

        vec3 deepWater = vec3(0.025, 0.055, 0.09);
        vec3 froth = vec3(0.46, 0.58, 0.68);
        vec3 col = mix(deepWater, froth, foam);
        float alpha = clamp(0.76 + foam * 0.22, 0.0, 0.96);

        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Rippling Forest Stream Water Shader (fog-aware, fixes C13)
// ---------------------------------------------------------------------------
export function createStreamShader() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      #include <fog_pars_fragment>

      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), u.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), u.x), u.y);
      }
      void main() {
        float n1 = noise(vUv * vec2(26.0, 50.0) + vec2(0.0, uTime * 0.95));
        float n2 = noise(vUv * vec2(44.0, 28.0) + vec2(uTime * 0.25, uTime * 0.55));
        float shimmer = smoothstep(0.60, 0.92, n1 * 0.58 + n2 * 0.48);
        vec3 base = vec3(0.02, 0.05, 0.08);
        vec3 moonSpec = vec3(0.28, 0.42, 0.54);
        gl_FragColor = vec4(mix(base, moonSpec, shimmer * 0.65), 0.88);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Glowing Blue WiFi Holographic Signal Arcs
// ---------------------------------------------------------------------------
export function createWifiHoloShader() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - vec2(0.5, 0.16);
        float d = length(p);
        float angle = atan(p.x, p.y);
        float cone = smoothstep(0.88, 0.76, abs(angle));

        float dotCenter = smoothstep(0.085, 0.055, d);
        float wave = 0.0;
        for (int i = 1; i <= 3; i++) {
          float r = float(i) * 0.22;
          float phase = fract(uTime * 0.55 - float(i) * 0.22);
          float pulse = 0.58 + 0.42 * sin(phase * 6.28318);
          float ring = smoothstep(0.055, 0.022, abs(d - r)) * cone;
          wave += ring * pulse;
        }
        float glow = smoothstep(0.85, 0.0, d) * cone * 0.16;
        float alpha = clamp(dotCenter + wave + glow, 0.0, 1.0);
        if (alpha < 0.02) discard;

        vec3 col = mix(vec3(0.08, 0.45, 1.0), vec3(0.32, 0.72, 1.0), clamp(dotCenter + wave * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(col * 1.05, alpha * 0.90);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Volumetric Canopy God Rays (fog-aware, angled with sun during Noon)
// ---------------------------------------------------------------------------
export function createGodRaysShader() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uOpacity: { value: 0.0 },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      #include <fog_pars_fragment>
      void main() {
        float rim = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.8);
        float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        float a = rim * vertical * uOpacity;
        if (a < 0.005) discard;
        gl_FragColor = vec4(vec3(0.92, 0.90, 0.74), a);
        #include <fog_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Engineering X-Ray Fresnel Glow Material (Hidden Ducts & Underground Conduits)
// ---------------------------------------------------------------------------
export function createXRayMaterial(hexColor = 0x38d9ff, opacity = 0.72) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        float fresnel = pow(1.0 - abs(dot(vNormalV, vViewDir)), 1.6);
        float pulse = 0.65 + 0.35 * sin(vUv.x * 24.0 - uTime * 3.8);
        float alpha = (0.28 + fresnel * 0.72) * uOpacity * pulse;
        gl_FragColor = vec4(uColor * (1.2 + fresnel * 0.8), alpha);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Camera-centered Rain System (never falls inside roofed cottage/bunker, fixes C10)
// ---------------------------------------------------------------------------
export function createRainSystem(count = 1600) {
  const halfBox = 24;
  const maxH = 22;
  const offsets = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const lens = new Float32Array(count);
  const positions = new Float32Array(count * 6);

  for (let i = 0; i < count; i++) {
    offsets[i * 3] = (Math.random() - 0.5) * halfBox * 2;
    offsets[i * 3 + 1] = Math.random() * maxH;
    offsets[i * 3 + 2] = (Math.random() - 0.5) * halfBox * 2;
    speeds[i] = 17 + Math.random() * 9;
    lens[i] = 0.55 + Math.random() * 0.45;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xaec8e0,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geom, mat);
  lines.visible = false;
  lines.frustumCulled = false;

  const update = (dt, camPos, active) => {
    lines.visible = Boolean(active);
    if (!lines.visible || !camPos) return;
    const cx = camPos.x;
    const cz = camPos.z;
    const baseFloor = Math.max(-2.0, camPos.y - 6.0);
    const attr = geom.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < count; i++) {
      const oi = i * 3;
      const dy = speeds[i] * dt;
      offsets[oi] -= dy * 0.14;
      offsets[oi + 1] -= dy;
      if (offsets[oi + 1] < 0) {
        offsets[oi] = (Math.random() - 0.5) * halfBox * 2;
        offsets[oi + 1] = maxH + Math.random() * 3.0;
        offsets[oi + 2] = (Math.random() - 0.5) * halfBox * 2;
      }
      // Keep wrapped around camera XZ
      while (offsets[oi] < -halfBox) offsets[oi] += halfBox * 2;
      while (offsets[oi] > halfBox) offsets[oi] -= halfBox * 2;

      const x = cx + offsets[oi];
      const y = baseFloor + offsets[oi + 1];
      const z = cz + offsets[oi + 2];
      // Push drops that fall inside the cottage footprint above the roof
      const inCottage = Math.abs(x) < 5.6 && z > -4.5 && z < 5.9 && y < 7.2;
      const o = i * 6;
      if (inCottage) {
        arr[o] = arr[o + 3] = x;
        arr[o + 1] = arr[o + 4] = -50;
        arr[o + 2] = arr[o + 5] = z;
      } else {
        const l = lens[i];
        arr[o] = x;
        arr[o + 1] = y;
        arr[o + 2] = z;
        arr[o + 3] = x - 0.12;
        arr[o + 4] = y + l;
        arr[o + 5] = z + 0.08;
      }
    }
    attr.needsUpdate = true;
  };

  return { lines, update };
}

// ---------------------------------------------------------------------------
// Generic Rising Soft Particle Plume (Smoke / Tea Steam / Cold Mist / Spray)
// ---------------------------------------------------------------------------
export function createPlumeParticles(softGlowTex, {
  count = 45,
  color = 0xcad6e2,
  size = 1.2,
  opacity = 0.25,
  spread = 0.5,
  height = 3.5,
  speed = 0.55,
  additive = false,
} = {}) {
  const pos = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const driftX = new Float32Array(count);
  const driftZ = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    life[i] = Math.random();
    driftX[i] = (Math.random() - 0.5) * 0.55;
    driftZ[i] = (Math.random() - 0.5) * 0.55;
    pos[i * 3] = (Math.random() - 0.5) * spread;
    pos[i * 3 + 1] = life[i] * height;
    pos[i * 3 + 2] = (Math.random() - 0.5) * spread;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: softGlowTex,
    color,
    size,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false;

  const update = (dt, wind = 1.0, active = true) => {
    points.visible = active;
    if (!active) return;
    const arr = geom.attributes.position.array;
    for (let i = 0; i < count; i++) {
      life[i] += (dt * speed) / Math.max(0.5, height);
      if (life[i] >= 1) {
        life[i] = 0;
        arr[i * 3] = (Math.random() - 0.5) * spread;
        arr[i * 3 + 1] = 0;
        arr[i * 3 + 2] = (Math.random() - 0.5) * spread;
      } else {
        arr[i * 3] += (driftX[i] + 0.12 * wind) * dt;
        arr[i * 3 + 1] = life[i] * height;
        arr[i * 3 + 2] += driftZ[i] * dt;
      }
    }
    geom.attributes.position.needsUpdate = true;
  };

  return { points, update };
}
