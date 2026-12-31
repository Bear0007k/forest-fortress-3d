import * as THREE from 'three';

/**
 * World-wide procedural surface noise & anti-tiling shader patch applied to
 * MeshStandardMaterial / MeshPhysicalMaterial via onBeforeCompile.
 * Breaks up texture repetition and adds realistic micro-variation across
 * stone, concrete, wood, fabric, metal, and soil surfaces.
 */

const PRESETS = {
  concrete: { scale: 1.85, albedo: 0.14, rough: 0.18, antiTile: 0.34, dampGround: 0.24 },
  stone: { scale: 2.25, albedo: 0.15, rough: 0.18, antiTile: 0.32, dampGround: 0.20 },
  wood: { scale: 3.10, albedo: 0.09, rough: 0.12, antiTile: 0.22, dampGround: 0.0 },
  fabric: { scale: 6.50, albedo: 0.10, rough: 0.08, antiTile: 0.18, dampGround: 0.0 },
  metal: { scale: 3.60, albedo: 0.07, rough: 0.16, antiTile: 0.20, dampGround: 0.0 },
  soil: { scale: 0.85, albedo: 0.18, rough: 0.14, antiTile: 0.42, dampGround: 0.0 },
};

function inferPreset(mat) {
  if (mat.userData?.noise && mat.userData.noise !== 'auto') {
    return mat.userData.noise;
  }
  if (mat.alphaTest > 0 || mat.transparent || mat.transmission > 0) return 'none';
  if (mat.emissiveIntensity > 1.15) return 'none';
  if (mat.metalness >= 0.55) return 'metal';
  if (mat.roughness >= 0.88) return 'concrete';
  return 'wood';
}

function patchMaterial(mat, presetName) {
  const cfg = PRESETS[presetName];
  if (!cfg || mat.userData.__snPatched) return;
  mat.userData.__snPatched = true;
  const canAntiTile = Boolean(
    mat.map &&
    mat.map.wrapS === THREE.RepeatWrapping &&
    mat.map.wrapT === THREE.RepeatWrapping
  );
  mat.customProgramCacheKey = () => `sn_v2_${presetName}_${mat.map ? 'm' : 'n'}_${canAntiTile ? 'r' : 'c'}`;

  const prevCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);

    shader.uniforms.uSnScale = { value: cfg.scale };
    shader.uniforms.uSnAlbedo = { value: cfg.albedo };
    shader.uniforms.uSnRough = { value: cfg.rough };
    shader.uniforms.uSnAntiTile = { value: canAntiTile ? cfg.antiTile : 0.0 };
    shader.uniforms.uSnDamp = { value: cfg.dampGround };

    // Vertex: compute world position & normal safely (handles InstancedMesh too!)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vSnWorldPos;
         varying vec3 vSnWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 snPos = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
           snPos = instanceMatrix * snPos;
         #endif
         vSnWorldPos = (modelMatrix * snPos).xyz;
         vec3 snNorm = objectNormal;
         #ifdef USE_INSTANCING
           snNorm = mat3(instanceMatrix) * snNorm;
         #endif
         vSnWorldNormal = normalize(mat3(modelMatrix) * snNorm);`
      );

    // Fragment: 2-octave world-space triplanar value noise + anti-tiling + macro base damp
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSnScale;
         uniform float uSnAlbedo;
         uniform float uSnRough;
         uniform float uSnAntiTile;
         uniform float uSnDamp;
         varying vec3 vSnWorldPos;
         varying vec3 vSnWorldNormal;

         float snHash(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
         }
         float snNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           vec2 u = f * f * (3.0 - 2.0 * f);
           return mix(
             mix(snHash(i), snHash(i + vec2(1.0, 0.0)), u.x),
             mix(snHash(i + vec2(0.0, 1.0)), snHash(i + vec2(1.0, 1.0)), u.x),
             u.y
           );
         }
         float snTriNoise(vec3 wp, vec3 wn) {
           vec3 w = abs(wn);
           w = w / max(w.x + w.y + w.z, 0.0001);
           float nx = snNoise(wp.yz) * 0.65 + snNoise(wp.yz * 2.7 + 4.1) * 0.35;
           float ny = snNoise(wp.xz) * 0.65 + snNoise(wp.xz * 2.7 + 9.3) * 0.35;
           float nz = snNoise(wp.xy) * 0.65 + snNoise(wp.xy * 2.7 + 2.7) * 0.35;
           return nx * w.x + ny * w.y + nz * w.z;
         }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float snN = snTriNoise(vSnWorldPos * uSnScale, vSnWorldNormal);
         float snMacro = snTriNoise(vSnWorldPos * (uSnScale * 0.24) + 17.3, vSnWorldNormal);
         #ifdef USE_MAP
           if (uSnAntiTile > 0.01) {
             mat2 snRot = mat2(0.7986, -0.6018, 0.6018, 0.7986);
             vec2 altUv = snRot * vMapUv * 0.43 + vec2(0.31, 0.17);
             vec4 altTex = texture2D(map, altUv);
             float blend = smoothstep(0.32, 0.68, snMacro) * uSnAntiTile;
             diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * altTex.rgb, blend * 0.45);
           }
         #endif
         diffuseColor.rgb *= 1.0 + (snN - 0.5) * uSnAlbedo + (snMacro - 0.5) * (uSnAlbedo * 0.55);
         // Subtle ground-line moisture darkening on exterior concrete & stone
         if (uSnDamp > 0.001 && vSnWorldPos.y > -0.2 && vSnWorldPos.y < 1.35) {
           float dMask = (1.0 - smoothstep(0.0, 1.35, vSnWorldPos.y)) * (0.55 + 0.45 * snMacro);
           diffuseColor.rgb *= 1.0 - dMask * uSnDamp;
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float snRn = snTriNoise(vSnWorldPos * uSnScale + 5.7, vSnWorldNormal);
         roughnessFactor = clamp(roughnessFactor + (snRn - 0.5) * uSnRough, 0.06, 1.0);`
      );
  };
  mat.needsUpdate = true;
}

export function applyGlobalSurfaceNoise(scene) {
  const seen = new Set();
  let count = 0;
  scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      if (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) continue;
      const preset = inferPreset(m);
      if (preset === 'none' || !PRESETS[preset]) continue;
      patchMaterial(m, preset);
      count++;
    }
  });
  return count;
}
