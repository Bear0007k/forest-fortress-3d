import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Volumetric Animated Fireplace Flame Shader
// ---------------------------------------------------------------------------
export function createFireShader() {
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
        col *= 2.1;

        gl_FragColor = vec4(col, alpha * 0.95);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Frothy Hydro Dam Waterfall Shader
// ---------------------------------------------------------------------------
export function createWaterfallShader() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalW;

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
        vec2 uv1 = vec2(vUv.x * 9.0, vUv.y * 3.0 + uTime * speed);
        vec2 uv2 = vec2(vUv.x * 16.0 + 3.1, vUv.y * 5.0 + uTime * speed * 1.45);
        float s1 = noise(uv1);
        float s2 = noise(uv2);
        float streaks = smoothstep(0.32, 0.85, s1 * 0.65 + s2 * 0.48);

        float crestFoam = smoothstep(0.84, 0.99, vUv.y) * 0.85;
        float baseFoam = smoothstep(0.22, 0.0, vUv.y) * 0.9;
        float foam = clamp(streaks * 0.72 + crestFoam + baseFoam, 0.0, 1.0);

        vec3 deepWater = vec3(0.07, 0.14, 0.20);
        vec3 froth = vec3(0.76, 0.86, 0.92);
        vec3 col = mix(deepWater, froth, foam);
        float alpha = clamp(0.68 + foam * 0.30, 0.0, 0.96);

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Rippling Forest Stream Water Shader
// ---------------------------------------------------------------------------
export function createStreamShader() {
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
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), u.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), u.x), u.y);
      }
      void main() {
        float n1 = noise(vUv * vec2(12.0, 26.0) + vec2(0.0, -uTime * 0.85));
        float n2 = noise(vUv * vec2(22.0, 14.0) + vec2(uTime * 0.25, -uTime * 0.45));
        float shimmer = smoothstep(0.62, 0.92, n1 * 0.6 + n2 * 0.5);
        vec3 base = vec3(0.04, 0.085, 0.12);
        vec3 moonSpec = vec3(0.38, 0.52, 0.64);
        gl_FragColor = vec4(mix(base, moonSpec, shimmer * 0.72), 0.84);
      }
    `,
    transparent: true,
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
        float angle = atan(p.x, p.y); // 0 is straight up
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
// Volumetric Canopy God Rays (shown only in Noon Canopy Light-Block Test)
// ---------------------------------------------------------------------------
export function createGodRaysShader() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        float rim = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.8);
        float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
        float a = rim * vertical * uOpacity;
        if (a < 0.005) discard;
        gl_FragColor = vec4(vec3(0.82, 0.92, 0.72), a);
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
// Slanted Nocturnal Rain Streak Particle System
// ---------------------------------------------------------------------------
export function createRainSystem(count = 1400) {
  const positions = new Float32Array(count * 6);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 62;
    const y = Math.random() * 24;
    const z = (Math.random() - 0.5) * 62;
    const len = 0.55 + Math.random() * 0.45;
    speeds[i] = 16 + Math.random() * 8;
    const o = i * 6;
    positions[o] = x;
    positions[o + 1] = y;
    positions[o + 2] = z;
    positions[o + 3] = x - 0.14;
    positions[o + 4] = y + len;
    positions[o + 5] = z + 0.08;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xaec8e0,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geom, mat);
  lines.visible = false;
  lines.frustumCulled = false;

  const update = (dt) => {
    if (!lines.visible) return;
    const attr = geom.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      const dy = speeds[i] * dt;
      arr[o + 1] -= dy;
      arr[o + 4] -= dy;
      arr[o] -= dy * 0.16;
      arr[o + 3] -= dy * 0.16;
      if (arr[o + 1] < -0.5) {
        const x = (Math.random() - 0.5) * 62;
        const z = (Math.random() - 0.5) * 62;
        const y = 20 + Math.random() * 6;
        const len = 0.65 + Math.random() * 0.45;
        arr[o] = x;
        arr[o + 1] = y;
        arr[o + 2] = z;
        arr[o + 3] = x - 0.14;
        arr[o + 4] = y + len;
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

  const update = (dt, wind = 1.0) => {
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
