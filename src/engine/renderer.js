import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const FilmicVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.28 },
    uContrast: { value: 1.04 },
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
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // Capture true main-pass draw call / triangle stats (fixes C8)
  renderer.info.autoReset = false;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071018);
  scene.fog = new THREE.FogExp2(0x09131e, 0.015);

  // Far plane extended to 650m for real procedural sky dome
  const camera = new THREE.PerspectiveCamera(56, width / height, 0.08, 650);

  // PMREM environment generator (rebuilt whenever time-of-day sky changes)
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let currentEnvRT = null;

  const buildFallbackEnv = () => {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0a131c);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x1a2c3d, side: THREE.BackSide })
    );
    envScene.add(sky);
    const moonLobe = new THREE.Mesh(new THREE.SphereGeometry(2.5, 10, 10), new THREE.MeshBasicMaterial({ color: 0x99b8d4 }));
    moonLobe.position.set(-10, 12, -8);
    const warmLobe = new THREE.Mesh(new THREE.SphereGeometry(3.0, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffb366 }));
    warmLobe.position.set(10, 1, 6);
    envScene.add(moonLobe, warmLobe);
    const rt = pmrem.fromScene(envScene, 0.04);
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = rt;
    scene.environment = rt.texture;
  };
  buildFallbackEnv();

  const rebuildEnvironment = (envScene) => {
    if (!envScene) return;
    const rt = pmrem.fromScene(envScene, 0.03);
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = rt;
    scene.environment = rt.texture;
  };

  // 4x MSAA EffectComposer render target for silky geometric & alpha-to-coverage foliage edges (fixes C12)
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const samples = isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;
  const composerTarget = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples,
  });

  const composer = new EffectComposer(renderer, composerTarget);
  const renderPass = new RenderPass(scene, camera);

  // Intercept main renderPass to capture real scene drawCalls / triangles before post passes
  const stats = { drawCalls: 0, triangles: 0 };
  const origRenderPassRender = renderPass.render.bind(renderPass);
  renderPass.render = (...args) => {
    renderer.info.reset();
    origRenderPassRender(...args);
    stats.drawCalls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
  };
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
    0.14,
    0.34,
    0.96
  );
  composer.addPass(bloomPass);

  const vignettePass = new ShaderPass(FilmicVignetteShader);
  vignettePass.uniforms.uVignette.value = 0.24;
  vignettePass.uniforms.uContrast.value = 1.03;

  const outputPass = new OutputPass();
  composer.addPass(outputPass);
  composer.addPass(vignettePass);

  const syncComposerSizes = (w, h) => {
    const dpr = renderer.getPixelRatio();
    composer.setSize(w, h);
    bloomPass.setSize(Math.max(1, Math.floor(w * dpr * 0.5)), Math.max(1, Math.floor(h * dpr * 0.5)));
  };
  syncComposerSizes(width, height);

  // Primary directional moon/sun light (Shadow Caster #1)
  const dirLight = new THREE.DirectionalLight(0x7ba4d1, 1.65);
  dirLight.position.set(-18, 30, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 110;
  const d = 34;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.normalBias = 0.025;
  scene.add(dirLight);

  const hemiLight = new THREE.HemisphereLight(0x365978, 0x0d1712, 0.72);
  scene.add(hemiLight);

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    syncComposerSizes(w, h);
  };
  window.addEventListener('resize', onResize);

  const requestShadowUpdate = () => {
    renderer.shadowMap.needsUpdate = true;
  };

  const render = () => {
    composer.render();
  };

  const compileShaders = () => {
    renderer.compile(scene, camera);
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
    requestShadowUpdate,
    rebuildEnvironment,
    compileShaders,
    getRenderStats: () => ({ drawCalls: stats.drawCalls, triangles: stats.triangles }),
  };
}
