import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const FilmicVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.36 },
    uContrast: { value: 1.07 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uContrast;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      // Gentle filmic S-curve micro contrast preserving deep moody forest darks
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * uVignette * 1.45;
      col *= clamp(vig, 0.48, 1.0);
      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export function createRendererEngine(container) {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050a10);
  scene.fog = new THREE.FogExp2(0x08111a, 0.021);

  const camera = new THREE.PerspectiveCamera(48, width / height, 0.12, 220);

  // Build synthetic PMREM environment map for crisp reflections on glass jars, wet stone, sealed floor & solar panels
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0a131c);

  const topSky = new THREE.Mesh(
    new THREE.SphereGeometry(20, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x1a2c3d, side: THREE.BackSide })
  );
  envScene.add(topSky);
  // Cool moonlight lobe
  const moonLobe = new THREE.Mesh(
    new THREE.SphereGeometry(2.5, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x99b8d4 })
  );
  moonLobe.position.set(-10, 12, -8);
  envScene.add(moonLobe);
  // Warm interior amber bounce lobes
  const warmLobe1 = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffb366 })
  );
  warmLobe1.position.set(10, 1, 6);
  envScene.add(warmLobe1);
  const warmLobe2 = new THREE.Mesh(
    new THREE.SphereGeometry(2.5, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xd98e48 })
  );
  warmLobe2.position.set(-8, 0, 10);
  envScene.add(warmLobe2);
  // Deep cool cobalt battery reflection hint
  const blueLobe = new THREE.Mesh(
    new THREE.SphereGeometry(1.8, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x388eff })
  );
  blueLobe.position.set(0, -8, -10);
  envScene.add(blueLobe);

  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  // Post-processing composer (Three r188 compatible)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
    0.16, // subtle cinema bloom — no lamp blowout
    0.34, // tight radius
    0.96  // high threshold — only true emissives bloom
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const vignettePass = new ShaderPass(FilmicVignetteShader);
  vignettePass.uniforms.uVignette.value = 0.28;
  vignettePass.uniforms.uContrast.value = 1.04;
  composer.addPass(vignettePass);

  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  // Global outdoor moon/sun directional light (Shadow Caster #1)
  const dirLight = new THREE.DirectionalLight(0x6d90b8, 1.35);
  dirLight.position.set(-18, 30, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 90;
  const d = 32;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  const hemiLight = new THREE.HemisphereLight(0x2a455e, 0x0b1210, 0.55);
  scene.add(hemiLight);

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  };
  window.addEventListener('resize', onResize);

  const render = () => {
    composer.render();
  };

  return {
    renderer,
    scene,
    camera,
    composer,
    bloomPass,
    vignettePass,
    dirLight,
    hemiLight,
    render,
    onResize,
  };
}
