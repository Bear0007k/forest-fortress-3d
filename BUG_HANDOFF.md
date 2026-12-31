# Hidden Forest Fortress 3D — Bug Audit & Handoff Guide

This document hands off the complete results of a **5-worker read-only bug audit + skeptical verifier pass** covering ~9.8k LOC, Three.js v0.188 internals, Node physics/`mapLint` simulations, and 42+ headless Playwright SwiftShader screenshots.

**Total verified canonical bugs found**: **77** (3 P0, 20 P1, 40 P2, 14 P3; 0 false positives).  
**Already fixed & verified in this pass**: **29 bugs** (all **3 P0**, all **20 P1**, and **6 tightly coupled P2/P3 dependencies**).  
**Remaining for the next agent**: **48 bugs** (P2 & P3 — detailed below with post-edit line numbers, root causes, fix directions, and hazards).

---

## 1. Completed & Verified Fixes (Do Not Re-Audit or Regress)

| ID | Severity | File(s) Modified | What Was Fixed |
| :--- | :---: | :--- | :--- |
| **`RUN-1`** | P0 | `src/main.js`, `src/utils/random.js`, `src/app/environment.js` | **Cold-boot solid white landing screen** (84.6% white). `new THREE.Timer()` recorded `_startTime` before shader compile; first rAF `ts < _startTime` produced negative `dt`, exploding `damp()` by `-3999×`. Fixed with `timer.connect(document)`, `timer.reset()` right before rAF, `dt = Math.max(0, Math.min(0.08, timer.getDelta()))`, and `dt <= 0` guards in `damp()`/`dampAngle()` and `environment.update()`. |
| **`PLAY-1`** | P0 | `src/physics/collisionWorld.js` | **Step-up broken on porch & stairs.** Replaced unsigned `Math.hypot` with signed dot-product progress, aborted step-up on `hitCeiling`, added multi-offset downward probes (center + forward rim), re-ran `resolveAll` on `landSeg`, and tracked `steppedUp` so downward snap never ping-pongs the player back off the step. |
| **`BASE-1`** | P0 | `src/world/stairShaft.js` | **Spiral staircase 100% unclimbable going up.** Set visual wooden treads `collide: false` and registered a smooth, invisible, upward-wound helical ramp collider (`BufferGeometry` strip from `0° / topY - rise` to `810° / botY`, `r = 0.12..0.92`, `side: THREE.DoubleSide`). |
| **`PLAY-7`** | P2* | `src/physics/collisionWorld.js` | **Downward-snap horizontal ejection bursts.** Snap now runs on scratch `snapSeg` with `resolveAll`, probes leading rim high-point so it never yanks off a step/ramp, skips after `steppedUp`, and aborts if horizontal ejection `>= 0.04 m`. |
| **`BASE-8`** | P2* | `src/world/stairShaft.js` | **Bottom tread `i = 35` Z-fighting at `Y = -6.000`.** Changed `rise = totalDrop / (steps + 1)` so step 35 sits 1 rise above the basement floor. |
| **`PLAY-2`** | P1 | `src/physics/collisionWorld.js` | **`isCapsuleBlocked` false negatives when pinched.** Added read-only `checkBvhOverlap()` (converting plain `{start, end}` into `THREE.Line3` `tmpSeg`) checking static BVH, dynamic doors, tree trunks, and world boundary without mutating `workSeg`. |
| **`PLAY-3`** | P1 | `src/anim/doorAnimator.js` | **Door capsule-block state desync & OOB clamp.** Clamped `safeProg` to `[0, 1]` before `applyDoorTransform()`, synced `d.open = d.progress > 0.5` when blocked, and added `d.handleActive` (partial `PLAY-11` fix: stops handle snapping on close; remaining duration scaling is listed in Section 2). |
| **`PLAY-15`** | P2* | `src/debug/mapLint.js` | **`mapLint` undersized capsule & missing floor lower bound.** Matched `testCapsule` to real player dimensions (`radius: 0.30`, `y: [+0.32, +1.50]`) and required `0.70 <= floorHit.distance <= 1.15`. |
| **`CORE-1`** | P1 | `src/main.js` | **Zone caption & `#energy-subnav` immediately overwritten.** Synced `lastZoneLabel` in `onPresetChanged`, reset `lastZoneLabel = null` when returning to `'explore'`, and added `activePresetIsEnergy` to keep outdoor `energy_*` subnav/caption active. |
| **`CORE-2`** | P1 | `src/styles/main.css` | **Hidden HUD intercepted clicks.** Added `visibility: hidden;` on `#hud.hud-hidden` and `#hud.hud-hidden * { pointer-events: none !important; }`. |
| **`CORE-3`** | P1 | `src/app/hud.js` | **Crosshair & explore hint lost after toggling `H` twice.** Added `currentMode`, `pointerLockHintWanted`, `isFlying` state and `syncOverlayVisibility()`. |
| **`CORE-4`** | P1 | `src/engine/renderer.js` | **HiDPI half-res initial boot.** Called `composer.setSize(w, h)` right after pass setup via `syncComposerSizes(w, h)` (did **not** pre-multiply `composerTarget` by `dpr`, avoiding Three.js `dpr²` bug). |
| **`CORE-8`** | P3* | `src/engine/renderer.js` | **`UnrealBloomPass` sizing no-op.** Removed no-op `bloomPass.resolution.set(...)` and called `bloomPass.setSize(Math.floor(w * dpr * 0.5), Math.floor(h * dpr * 0.5))` after `composer.setSize(w, h)`. |
| **`CORE-5`** | P1 | `src/materials/surfaceNoise.js` | **Atlas/painting UV bleed & dark blotches.** Disabled `uSnAntiTile` unless `map.wrapS === RepeatWrapping && map.wrapT === RepeatWrapping`; changed `mix(..., altTex.rgb * diffuseColor.rgb * 1.45, ...)` to `mix(..., diffuse * altTex.rgb, ...)`. |
| **`CORE-6`** | P1 | `src/app/zones.js`, `src/app/environment.js`, `src/world/stairShaft.js` | **`stairshaft` shadowed by `basement` & dark shaft when looking down open hatch.** Moved `stairshaft` before `basement` (`group: 'basement'`, `dirMul = 0.0`), tagged `shaftLight.userData.keepLitOnHatchOpen = true`, and kept `shaftLight` lit in `library` when `secretHatch` is open. |
| **`CORE-7` + `PLAY-5`** | P1 | `src/main.js`, `src/interaction/interactionSystem.js` | **Orbit/Tour vs pose state-machine conflict.** Called `poseController.forceFree()` when leaving `'explore'`, and blocked `kind === 'seat' \| 'bed'` interactions outside `'explore'`. |
| **`PLAY-6`** | P1 | `src/controls/cameraDirector.js` | **Tour target stale `(0,0,0)` & `flyState` fighting `OrbitControls`/Tour.** Initialized `controls.target` ahead in `setMode('tour')`, synced `tourIdx`/`tourTimer` in `goToPreset()`, cancelled `flyState` on user drag, and returned early during `flyState` lerp using `camera.lookAt(controls.target)`. |
| **`BASE-2`** | P1 | `src/world/stairShaft.js` | **Newel & handrail pierced closed floor hatch.** Capped `newel` top at `topY - 0.12` (`+0.16`) and started `railPoints` only when `y + 0.90 <= topY - 0.10` (`+0.18`). |
| **`BASE-3`** | P1 | `src/world/stairShaft.js`, `src/world/massiveBasement.js`, `src/world/cozyInterior.js` | **4 open corner holes around shaft & rim Z-fighting.** Stopped shaft staves at `topY - 0.06` (`+0.22`), added circular concrete ceiling collar (`Y: [-2.20, -1.80]`, hole `innerR = 0.92`) in `massiveBasement.js`, and added circular wood floor collar (`top = 0.278`, hole `innerR = 0.92`) in `cozyInterior.js`. |
| **`BASE-4`** | P1 | `src/world/massiveBasement.js` | **Painting hanging across Cold Room doorway & thermostat.** Relocated `addFramedArt` to solid Cold Room wall `(-10.79, floorY + 1.85, -2.5)`. |
| **`BASE-5`** | P1 | `src/world/massiveBasement.js` | **Column `[-7.2, -3.3]` impaled Lounge Sofa B.** Shifted Great Hall Lounge `lZ` from `-1.2` to `-0.45` (`38 cm` clear of column plinth). |
| **`BASE-6`** | P1 | `src/world/massiveBasement.js` | **`sofa_bunker_a` & `sofa_comfort` exits blocked at `r = 0.30`.** Shifted Lounge coffee table `+0.25 m` east (`lX + 0.55`), `sofa_bunker_a` exit to `lX - 0.60`, and Comfort Lounge coffee table north to `Z = 2.50`. |
| **`SURF-1`** | P1 | `src/world/cozyInterior.js` | **Buried `lamp_mantel` & brass clock inside stone chimney.** Placed both on exposed mantel ledge at `x = fpX - 0.52` (`lamp_mantel` at `z = fpZ - 0.72`). |
| **`SURF-2`** | P1 | `src/world/cozyInterior.js` | **`bed_living` exit blocked.** Moved `bed_living.exitPos` to `(2.70, floorTopY, -0.45)`. |
| **`SURF-15`** | P2* | `src/world/cozyInterior.js` | **Fireplace/archway/bookcase/coffee-table conflicts.** Trimmed North bookcase width `4.4 -> 4.2`, moved fireplace to `fpX = -0.58, fpZ = -2.15`, and nudged Library coffee table + props to `(-2.00, -0.58)` (clears hearth & North bookcase). |
| **`SURF-3`** | P1 | `src/world/selfSufficiency.js`, `src/shaders/customShaders.js`, `src/controls/cameraDirector.js` | **Dam weir/waterfall/stream & underwater spawn.** Extended weir base to `Y = -2.85`, notched central spillway crest at `Y = +0.72`, moved `wfPlane` cleanly outside concrete (`Z_local = 0.96, rx = -0.17`), reversed `createStreamShader` UV scroll to `+uTime` + `DoubleSide`, and moved `energy_dam.spawn` to dry west bank `[-26.2, null, 4.5, -0.58, -0.10]`. |
| **`SURF-4`** | P1 | `src/world/cottageExterior.js` | **Cottage roof slopes 42 cm short of walls & apex Z-fight.** Widened `gableShape` base to `±5.40`, recomputed `roofAngle`, placed `slopeLeft`/`slopeRight` cleanly from ridge apex past `±5.85` without crossing. |
| **`SURF-12`** | P2* | `src/world/cottageExterior.js` | **Roof dish sunk `+17 cm` after roof widen & backface-culled.** Updated `slopeYAtDish` to divide by `5.40` and added `side: THREE.DoubleSide` on `dishMat`. |
| **`SURF-5`** | P1 | `src/controls/cameraDirector.js` | **`energy_wind` spawn trapped in Solar Array.** Moved `energy_wind.spawn` to clear `[16.8, null, -9.2, -0.30, 0.45]`. |

*\*Coupled dependency fixes included to prevent regressions.*  
*(Also applied the `err?.message || String(err)` fallback half of `CORE-17` in `src/main.js:515`; the `pbrFactory.js` half remains below.)*

---

## 2. Remaining Verified Bugs (48 P2 & P3 Bugs)

### A. Renderer, Shaders, Sky, Materials & Audio

| ID | Sev | File:Line & Symbol | Root Cause & Fix Direction |
| :--- | :---: | :--- | :--- |
| **`CORE-9` + `SURF-19(3)`** | P2 | `src/engine/renderer.js:68-98` (`buildFallbackEnv`, `rebuildEnvironment`), `src/world/sky.js:172-192` | Every weather switch allocates & uploads 3 `SphereGeometry` + 3 `MeshBasicMaterial` objects via `pmrem.fromScene()` without disposing them (called twice per transition). Also `compileEquirectangularShader()` (`renderer.js:69`) and `envScene.background = bg` (`sky.js:175`) are dead. **Fix**: Dispose temporary meshes/materials right after `pmrem.fromScene()` (or reuse persistent env-scene meshes in `sky.js`), and remove dead lines. |
| **`CORE-10`** | P2 | `src/shaders/customShaders.js:59, 132, 219, 221, 227, 230, 279` & `src/world/sky.js:148` | **8 inverted GLSL `smoothstep(edge0, edge1, x)` calls** with `edge0 > edge1` (undefined in GLSL ES 1.00/3.00 §8.3; breaks on strict Metal/Safari/Adreno/Mali drivers). **Fix**: Rewrite each `smoothstep(hi, lo, x)` as `1.0 - smoothstep(lo, hi, x)`. |
| **`CORE-11`** | P2 | `src/shaders/customShaders.js:247-290` (`createGodRaysShader`) | Combines `AdditiveBlending` with `#include <fog_fragment>`, adding bright sky-blue fog luminance onto the scene during Noon instead of fading distant shafts out. **Fix**: Compute `fogFactor` manually and multiply `gl_FragColor.rgb *= (1.0 - fogFactor)`. |
| **`CORE-12`** | P2 | `src/materials/surfaceNoise.js:125-127` | Hard cutoff `vSnWorldPos.y > -0.2` creates a sharp horizontal brightness seam across the dam weir, shaft walls, and sloped boundary walls. **Fix**: Multiply by `smoothstep(-0.35, 0.0, vSnWorldPos.y)` to taper off smoothly below ground. |
| **`CORE-13`** | P2 | `src/audio/ambientAudio.js:125-127`, `src/app/zones.js` | `ambientAudio.updateZone` checks `lastZone === 'energy_dam'` for roaring waterfall audio (`0.72`/`0.90`), which is never emitted by `zones.js`. **Fix**: Add an `'energy_dam'` zone around `(-22, -4.2)` with `group: 'exterior'` in `zones.js` (or pass dam proximity). |
| **`CORE-14`** | P2 | `src/audio/ambientAudio.js:88-96, 143-268` | `toggle()` calls `ctx.resume()` without `.catch()` even when muting (leaving 4 looping nodes running at gain 0). `playFootstep`/`playDoorSound` don't check `ctx.state === 'running'`, stacking one-shots into a loud burst on resume. **Fix**: Only call `ctx.resume().catch(() => {})` on unmute, suspend after mute fade-out, and guard SFX on `ctx.state === 'running'`. |
| **`RUN-3`** | P2 | `src/app/environment.js:214-230` | Sealed concrete basement reflects bright noon sky-blue daylight IBL (`scene.environmentIntensity` stays `1.0` and `hemiLight.color` stays `0x88b6d8` underground). **Fix**: Damp `engine.scene.environmentIntensity` down to `~0.10` when `isBasement` and blend `hemiLight.color` toward neutral dark slate. |
| **`CORE-16`** | P3 | `src/textures/pbrFactory.js:711-714` (`framedArtMap`) | Calls `deriveMapsFromImage(artImg, { size: 512, tileable: false }).canvas` then wraps `.canvas` in a new `CanvasTexture`, wasting full Sobel normal/roughness passes and leaking 3 discarded textures. **Fix**: Draw `artImg` directly to a 512×512 canvas and wrap once with `configureTex`. |
| **`CORE-17` (remaining)** | P3 | `src/textures/pbrFactory.js:21-29` (`loadImageFromUrl`) | `img.onerror = (err) => reject(err)` rejects with a DOM `Event` (`err.message === undefined`). (`main.js` fallback is already added.) **Fix**: Reject with `new Error(\`Failed to load texture: ${url}\`)`. |
| **`CORE-18`** | P3 | `src/shaders/customShaders.js:377, 403` (`createRainSystem`) | Rain drifts `-X` (`offsets[oi] -= dy * 0.14`) but upper streak vertex is at `x - 0.12` (leans opposite fall velocity). **Fix**: Set upper vertex X to `x + 0.14 * l`. |
| **`RUN-9`** | P3 | `src/world/sky.js:83-98`, `src/world/forestAndBoundary.js:421-472` | Stars ignore `uOvercast` (visible through 94% rain storm clouds), and distant horizon backdrop cards show coarse sawtooth white sky triangles. **Fix**: Multiply star brightness by `clamp(1.0 - uOvercast * 1.3, 0.0, 1.0)` and smooth silhouette outlines / deepen base fill. |

### B. Gameplay, Controls, Input, Pose & Presets

| ID | Sev | File:Line & Symbol | Root Cause & Fix Direction |
| :--- | :---: | :--- | :--- |
| **`PLAY-4`** | P2 | `src/player/poseController.js:34-78, 204-209` | `sitOn()` and `sleepIn()` do not initialize `curPos`/`curQuat` from `currentCamPos`/`currentCamQuat`, causing a 1-frame snap to `(0,0,0)` or previous seat on zero-substep frames (`>120Hz` or `triggerInteract` + `renderOnce`). **Fix**: Copy `curPos`/`curQuat` inside both `sitOn()` and `sleepIn()`. |
| **`PLAY-8`** | P2 | `src/input/inputManager.js:44-52, 226-229`, `src/player/playerController.js:146-161` | `doubleSpaceFlag` is never cleared by `endFrame()` or consumed when seated/sleeping/Orbit/Tour, launching player into Flight Mode unexpectedly when standing up or returning to Explore. **Fix**: Clear `doubleSpaceFlag` in `input.endFrame()` and on pose/mode transitions. |
| **`PLAY-9`** | P2 | `src/player/playerController.js:167-184` | Switching `walk -> fly` while crouched runs `else { crouched = false; }` without checking `collisionWorld.isCapsuleBlocked(standCap)`, clipping head into low ceilings. **Fix**: Clearance-gate uncrouching when entering fly mode. |
| **`PLAY-10`** | P2 | `src/interaction/interactionSystem.js:15-56` | Only checks `isSleeping()` and `isSeated()`, leaving `'entering_seat'` (0.72s) and `'exiting_seat'` (0.58s) unguarded. **Fix**: After the `isSeated()` branch, guard both `update()` and `trigger()` with `if (!poseController.isFree())`. |
| **`PLAY-11` (remaining)** | P2 | `src/anim/doorAnimator.js:88-100` | Mid-animation re-triggering uses full `d.duration` regardless of remaining travel `Math.abs(d.to - d.from)`. (`d.handleActive` snap fix is already done.) **Fix**: Scale move duration by `Math.max(0.15, Math.abs(d.to - d.from))`. |
| **`PLAY-12`** | P2 | `src/input/inputManager.js:62-71, 115-164` | `handlePointerLockChange` doesn't reset `down`/`isDragging`/`pointerDownPos`; missing `visibilitychange`, `pointercancel`, and `contextmenu` handlers cause stuck movement keys or drag-look. **Fix**: Clear drag state on lock exit/`pointercancel`, and call `handleBlur` on `visibilitychange` (`document.hidden`) and `contextmenu`. |
| **`PLAY-13`** | P2 | `src/input/inputManager.js:130-138` | Unlocked drag-look uses unclamped `e.movementX/Y` (spikes on re-entry; 0 on WebKit/touch) and re-tests distance from initial `pointerDownPos` (2px deadzone). **Fix**: Track `lastPointerPos` clamped `clientX/Y` delta (`±180`) with sticky `dragExceededThreshold`. |
| **`PLAY-14`** | P2 | `src/input/inputManager.js:28-56`, `src/main.js:132-183` | `onKeyPressed` ignores `ctrlKey`/`metaKey`/`altKey`, so `Ctrl+F/R/H` (note `Control` is Crouch!) triggers game toggles alongside browser shortcuts. Opening `#controls-modal` doesn't exit pointer lock or suppress gameplay input. **Fix**: Ignore when `metaKey \|\| altKey` (and `ctrlKey` when unlocked); exit pointer lock and gate gameplay input while modal is open. |
| **`PLAY-16`** | P3 | `src/player/playerController.js:273-276` | In Orbit/Tour, `flashlight.position.copy(camera.position)` moves the spotlight without updating `flashTarget.position`. **Fix**: Aim `flashTarget` along `camera.getWorldDirection` (or turn flashlight off outside Explore). |
| **`RUN-6`** | P2 | `src/main.js:179, 246, 266`, `src/controls/cameraDirector.js:126-127, 235-237` | `setXRay(true)` fires twice for `0 X-Ray & Access`, is never turned off when leaving the preset, and `forceOrbit: true` permanently mutates mode without restoring Explore. **Fix**: Remove duplicate `setXRay(true)` at `main.js:179, 266`; track `autoXRayActive` & `autoOrbitFromExplore` so leaving restores state unless manually toggled. |
| **`RUN-8`** | P2 | `src/controls/cameraDirector.js:49, 149` | Orbit preset `basement` (`[-9.2, -3.55, 5.8]`) is 25% blocked by column `[-7.2, 2.8]`; `energy_wind` (`[12.5, 19.5, -1.5]`) has a pine branch crossing top-left blade. (Biogas floating bark is `SURF-6`.) **Fix**: Shift `basement.pos` (e.g. `[-5.8, -3.6, 5.6]`) and nudge `energy_wind.pos` / widen tree exclusion along sightline. |
| **`BASE-13`** | P2 | `src/controls/cameraDirector.js:79-89` | `battery` Explore spawn uses `yaw = 1.18`, facing blank divider wall instead of battery racks. **Fix**: Change yaw to `1.93`. |
| **`RUN-2`** | P3 | `src/world/cozyInterior.js:33-38, 216`, `src/player/poseController.js:75` | Ceiling slab uses untiled `1×1` `beamMat` across `9.92 × 7.52 m` (stretches planks to ~1.5 m wide); steep sleep pitch `1.12` looks straight into oversized grain. (Not actual geometry clipping — raycasts confirm `2.34–3.03 m` clearance.) **Fix**: Use a cloned tiled wood bundle (`3.5×3.5`) on ceiling slab and soften sleep pitch to `~0.80 rad`. |

### C. Underground World (`stairShaft.js`, `massiveBasement.js`, `basementVaults.js`)

| ID | Sev | File:Line & Symbol | Root Cause & Fix Direction |
| :--- | :---: | :--- | :--- |
| **`BASE-7`** | P2 | `src/world/stairShaft.js:195-204` (`blastPivot`, `blastSlab`) | Sliding `blastSlab` (`Z: [3.62..3.74]`) clips 3–4 cm through right concrete jamb (`Z: [3.37..3.65]`) and lintel (`Z: [3.36..3.66]`). **Fix**: Move `blastPivot.position.z` to `cz + outerR + 0.24` (`Z = 3.73`). |
| **`BASE-9`** | P2 | `src/world/massiveBasement.js:398, 408` | 14–15 cm vertical slits at East outer wall (Master Bedroom partition `line 408` ends at `15.60` vs wall `15.75`) and Storage West wall (WiFi divider `line 398` ends at `7.70` vs `7.84`). **Fix**: Extend `line 408` width `7.6 -> 7.9` (center `11.85`) and `line 398` width `3.0 -> 3.3` (center `6.35`). |
| **`BASE-10`** | P2 | `src/world/massiveBasement.js:315-317, 444-448, 454-461` | Comfort Lounge coffee table (`line 461`) has no legs (floats `44 cm`); `flBulb` (`line 315`) floats `20 cm` above side table; `bedLamp1/2` (`lines 444-448`) float `12 cm` above nightstands; sofa/chair bases hover `5–7 cm`. **Fix**: Add legs/stems/feet down to supporting surfaces. |
| **`BASE-11`** | P2 | `src/world/basementVaults.js:27-29`, `src/world/massiveBasement.js:477-478` | All 3 Cold Room LED strips clip transverse ceiling girders (`gz = -3.3, 0.4, 4.1`) while floating `29 cm` below ceiling; bedroom ceiling vents are bisected by longitudinal girder `gx = 12.0`. **Fix**: Center LED strips between girders (`Z = -5.15, -1.45, +2.25`) flush at `ceilY - 0.03`, and shift vents off `gx = 12.0` (`X = 13.4` or `10.6`). |
| **`BASE-12`** | P2 | `src/world/basementVaults.js:119-124, 156-157, 198-209` | 5 Cold Room ration crates intersect rack upright posts, and all 9 crates have `collide: false` while protruding `24 cm` into the aisle. **Fix**: Center crates inside rack bays (`X = -15.22 / -11.88`). |
| **`BASE-14`** | P2 | `src/world/massiveBasement.js:546` | Supply Room pendant calls `addPendantLight(12.0, -2.9, 9.9, 0, 0)` (zero light inside enclosed room). **Fix**: Pass real light params (e.g. `10, 11`). |
| **`BASE-15`** | P3 | `src/world/basementVaults.js:347, 397-408` | Satellite swivel chair (`chairBase`) has no static collider (`0.54 m` safe clearance to `exitPos` if added); Battery Vault `bmsMesh` floats `10.5 cm` off West wall (`X = -10.825`). **Fix**: Add collider to `chairBase` and mount `bmsMesh` at `X = -10.80` with thin bezel. |

### D. Above-Ground World (`cottageExterior.js`, `cozyInterior.js`, `selfSufficiency.js`, `forestAndBoundary.js`, `geometry.js`)

| ID | Sev | File:Line & Symbol | Root Cause & Fix Direction |
| :--- | :---: | :--- | :--- |
| **`SURF-6`** | P2 | `src/world/forestAndBoundary.js:689-701` | Both framing gnarled pine limbs start floating in mid-air (`0.85 m` / `2.72 m` from nearest trunks; also visible as floating bark in `energy_biogas` & `energy_rain`). **Fix**: Anchor first control points inside hero tree trunks `(-10.8, 4.2, 7.4)` and `(10.8, 4.2, 4.5)`. |
| **`SURF-7`** | P2 | `src/world/forestAndBoundary.js:871` (`buildGateLeaf`) | Inverted sine phase for `hingeDir === -1` makes right wrought-iron gate leaf drop from `2.67 m` (pier) to `2.45 m` (center seam), creating a `22 cm` mismatch. **Fix**: Use `Math.sin((i / (bars - 1)) * Math.PI * 0.5) * 0.22` for both leaves. |
| **`SURF-8`** | P2 | `src/world/cottageExterior.js:225-237` (`addWindowAssembly`) | `winFrontRight` (`crooked = true`) shutters clip `frontDoor` right jamb & `winFrontFarRight` glass; `w + 0.34` sills overlap by `14 cm` causing Z-fighting. **Fix**: Disable `crooked` on `winFrontRight` (or per-side shutters) and narrow sill overhang to `w + 0.16`. |
| **`SURF-9`** | P2 | `src/world/cottageExterior.js:173-180` | All 4 front porch timber posts poke `~2.6 cm` through the top of the sloped slate porch roof. **Fix**: Shorten posts to `h = 2.45` centered at `Y = 1.46`. |
| **`SURF-10`** | P2 | `src/world/cozyInterior.js:429-438` (`addLeatherChair`) | Both library armchairs (`chair_lib_1`, `chair_lib_2`) hover `8 cm` above the floor with zero legs. **Fix**: Lower `base` to `local y = 0.18` or add 4 corner feet down to `local y = 0`. |
| **`SURF-11`** | P2 | `src/world/forestAndBoundary.js:572` vs `src/world/selfSufficiency.js:199-213` | `heroTrees[1]` at `(-10.2, 1.8)` overlaps the Rainwater Harvesting concrete pad (`X: [-14.7, -10.3]`) by `56 cm`. **Fix**: Relocate `heroTrees[1]` (e.g. `(-9.5, -1.2)`). |
| **`SURF-13`** | P2 | `src/world/selfSufficiency.js:234-237` (`manPipe`) | Rainwater manifold pipe floats disconnect `31.5 cm` above the pad and `2/25 cm` clear of both tanks. **Fix**: Add horizontal branch tees into both tanks and vertical supports down to pad top. |
| **`SURF-14`** | P2 | `src/world/forestAndBoundary.js:476-489, 763-770` | `rayPositions[0]` and `[1]` god-ray cones slice straight through the opaque cottage roof into Library/Living at Noon; fireflies omit cottage exclusion and spawn inside Living Room. **Fix**: Move those cones outside the cottage footprint (hide indoors) and exclude `\|x\| < 5.6 && \|z\| < 4.5` from fireflies. |
| **`SURF-16`** | P2 | `src/world/cottageExterior.js:261-282` | Front façade ivy cards clip through sloped porch roof (`Y ≈ 3.12`) and bury top `24 cm` inside eave soffit (`Y: [4.00, 4.24]`). **Fix**: Constrain wall ivy cards to `Y ∈ [3.25, 3.98]` or move upper ivy out to `Z = 4.42`. |
| **`RUN-4`** | P2 | `src/world/selfSufficiency.js:203-217` | Shallow Rainwater Harvesting concrete pad SW corner floats above sloping terrain. **Fix**: Extend pad depth (`h = 1.15` at `local y = -0.25`, keeping top surface unchanged at `+0.325`). |
| **`SURF-17`** | P3 | `src/world/cozyInterior.js:22-30` | `floorWoodBundle.map.rotation = Math.PI / 2` without rotating `normalMap` (grain and grooves perpendicular). **Fix**: Set `floorWoodBundle.normalMap.rotation = Math.PI / 2`. |
| **`SURF-18`** | P3 | `src/world/cottageExterior.js:285-292, 380-387`, `src/world/selfSufficiency.js:80-299` | `moonRim`, `rearMoonFill`, and all 5 energy-station night spotlights never attenuate at `weather === 'noon'`. **Fix**: Scale `userData.dynamicFactor` down when `weather === 'noon'`. |
| **`SURF-19(1-2)`** | P3 | `src/world/selfSufficiency.js:118-123`, `src/world/forestAndBoundary.js:587-616, 732-740, 940-971` | Windmill `beacon` floats `11 cm` above nacelle top (`24.65`); scatter exclusions miss dam pool tails, rainwater pad, windmill pad, and solar array (rocks in `upperPool`, ferns clipping solar panels, trees at pool edges). **Fix**: Add mast under beacon and align scatter exclusion AABBs with all structure/pool footprints. |
| **`RUN-7`** | P3 | `src/utils/geometry.js:147` (`wallWithOpenings`) | Adjacent beveled sub-boxes (`radius = 0.008`) form a V-groove that catches point-light specular next to the back living-room window. (Note: blue strip at open front door is grazing specular + `SURF-14`/`CORE-11` god-ray glow, not a hole.) **Fix**: Pass `radius: 0` for `wallWithOpenings` sub-blocks. |

### E. HUD / CSS & Offline Tooling

| ID | Sev | File:Line & Symbol | Root Cause & Fix Direction |
| :--- | :---: | :--- | :--- |
| **`CORE-15` + `RUN-5`** | P2 | `src/styles/main.css:235, 258, 370, 420, 529` | `.explore-hint` overlaps `#energy-subnav`; `#ref-panel` (`bottom: 78px`) overlaps `#telemetry-panel` (`top: 64px`) at 720p; `.tool-btn.active` is low-contrast over bright skies; `#main-nav` clips `9`/`0` at `900×600`. **Fix**: Move `#explore-hint` into `.nav-dock` flex column, stack right-hand drawers in a shared flex container below `.toolbar` (or mutually exclude on short viewports), darken `.tool-btn.active` fill (`rgba(28,24,16,0.85)`), and compact/wrap `.nav-pill` at `<= 960px`. |
| **`RUN-10`** | P3 | `scripts/process_textures.py:9, 94-129`, `scripts/gen-textures.sh:4, 14` | `make_seamless_tile` uses multiplicative 2D cosine weights (`w = wx[x] * wy[y]`), yielding `w = 0` at edge midpoints and preserving hard seams. `REPO_TEX_DIR` is hardcoded to `/home/antigravity/...`. **Fix**: Replace with separable 2-pass 1D X then 1D Y cross-blend and derive `REPO_TEX_DIR = Path(__file__).resolve().parent.parent / "src/assets/textures"`. |
| **`RUN-11`** | P3 | `scripts/verify.py:12, 29, 62, 182`, `src/main.js:403-410` | Hardcodes `URL` and `/usr/bin/google-chrome`; ignores `warnCount > 0`; omits `storageDoor` (also missing from `window.__FORTRESS__.triggerInteract`), `coldDoor`, and `energy_wind`/`energy_rain`/`energy_biogas` checks. **Fix**: Parameterize URL/browser fallback, fail on `warnCount > 0`, add `storageDoor` to `triggerInteract`, and extend test coverage. |

---

## 3. Architecture, Verification & Gotcha Playbook

- **Build command**: `npm --prefix /home/antigravity/Bear0007k/forest-fortress-3d run build` (single-file `dist/index.html` via `vite-plugin-singlefile`; ~1s build).
- **Playwright + SwiftShader flags**:
  `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`
  - **Perf tip**: Cold boot takes **~45–55s** in SwiftShader to compile all 92 patched shaders — use `timeout=120000` on `wait_for_function("() => window.__FORTRESS__ !== undefined")`.
  - After any unpaused boot check, call `window.__FORTRESS__.setLoopPaused(true)` and use `window.__FORTRESS__.capturePng()` rather than `page.screenshot()` to avoid competing with `requestAnimationFrame` on software rendering.
- **Python environment note**: `PIL` (`Pillow`) is installed; `numpy` is **not** installed.
- **`window.__FORTRESS__` API**: `goToPreset(id, instant, skipRender)`, `setMode(m, skipRender)`, `setWeather(mode, skipRender)`, `setXRay(v, skipRender)`, `setHudVisible(v)`, `setLoopPaused(p)`, `capturePng()`, `triggerInteract(name)`, `setDoorInstant(id, open)`, `player.teleport(x,y,z,yaw,pitch,skipRender)`, `player.getState()`, `sim(keys, seconds, opts)`, `debug.lintMap()`, `debug.getDoors()`, `getStats()`.
- **Critical Contracts to Preserve**:
  1. **Timer (`RUN-1`)**: Keep `timer.connect(document)`, `timer.reset()` after synchronous warm-up, and `Math.max(0, Math.min(0.08, timer.getDelta()))`.
  2. **Physics (`PLAY-1`/`PLAY-2`/`PLAY-7`)**: `isCapsuleBlocked()` MUST remain read-only and wrap plain `{start, end}` objects in `THREE.Line3` before calling `tri.closestPointToSegment()`. `moveCapsule()` must keep `steppedUp` and footprint-high-point probing in downward snap or porch/stair climbing will regress into ping-pong oscillation.
  3. **Spiral staircase (`BASE-1`/`BASE-2`/`BASE-3`)**: Visual treads stay `collide: false`; navigation relies on the invisible helical `rampMesh` (`0°..810°`). Keep `newel` top `<= +0.16`, handrail `<= +0.18`, staves `<= +0.22`, and both circular collar spandrels intact.
  4. **`EffectComposer` HiDPI (`CORE-4`)**: Never allocate `composerTarget` at `(w*dpr, h*dpr)` — `EffectComposer.addPass()` multiplies by `_pixelRatio` and would produce `dpr²`. Always call `syncComposerSizes(w, h)` (`composer.setSize(w, h)` then `bloomPass.setSize(...)`).
  5. **Node verification harness**: You can test collision, stairs, raycasts, and `runMapLint` directly in Node (`node --input-type=module`) in <1s by mocking `pbr` with a `Proxy` returning dummy `THREE.Texture` instances, stubbing `globalThis.document.createElement` for `basementVaults.js` canvases, and cutting the cottage hole `|cx|<5.0 && |cz|<3.85` out of the mock terrain plane.

---

## 4. Verification Results From This Pass

- **`npm run build`**: **PASS** (`0` errors, `0` warnings, `dist/index.html` = `3,130.40 kB` in `927 ms`).
- **Node physics / geometry / lint suite**:
  - `PLAY-2` pinch (`ceilFirst=true` & `false`): **PASS** (`blocked=true` both orders).
  - `PLAY-1` porch walk (`1.45 m/s`): **PASS** (`end=(0.80, 0.290, 4.27), grounded=true`).
  - `BASE-1` stair climb UP: **PASS** (`-6.00 -> +0.090`).
  - `BASE-1` stair descent DOWN: **PASS** (`+0.11 -> -5.911`).
  - `BASE-1` stair top exit (`+X` onto Library floor): **PASS** (`end=(-1.964, 0.280, 2.451), grounded=true`).
  - `BASE-3` all 4 shaft corners upward raycasts: **PASS** (`hitY = -2.200` on all 4 corners).
  - `SURF-1` `lamp_mantel` raycast from Library: **PASS** (`hit=lamp_mantel, dist=1.147`).
  - `CORE-6` lower shaft zone: **PASS** (`stairshaft`).
  - `runMapLint` at real `r = 0.30`: **PASS** (`ok: true, errorCount: 0, warnCount: 0, issues: []`).
- **Playwright + SwiftShader live verification (`0` console errors, `0` warnings, `0` page errors, `0` shader compile/link errors, `0` failed requests)**:
  - `RUN-1` live cold boot: **PASS** (`meanRGB = [29.0, 22.4, 19.1], whitePct = 0.0%` at `t+0.6s` and `t+2.1s`).
  - `CORE-1` zone caption/subnav sync: **PASS** (`library -> energy_dam` keeps `#energy-subnav` visible & `'09 • SELF-SUFFICIENCY'`; `orbit(coldroom) -> explore(library)` updates to `'02 • LIBRARY'`).
  - `CORE-2` / `CORE-3` hidden HUD & crosshair: **PASS** (`pointerEvents: none`, `visibility: hidden`, clicking hidden Noon keeps `weather='night'`, restoring HUD restores `#crosshair`).
  - `CORE-4` HiDPI boot (`deviceScaleFactor: 2`): **PASS** (`bufW: 1280, bufH: 720` for `cssW: 640, cssH: 360` before resize).
  - `CORE-6` lower shaft zone: **PASS** (`stairshaft`).
  - `CORE-7` + `PLAY-5` mid-sleep -> Orbit: **PASS** (`entering_bed -> free`, `sleep-veil opacity: 0`).
  - `PLAY-3` blocked `coldDoor`: **PASS** (`open: false, progress: 0.49` — state synced & clamped).
  - `PLAY-6` Tour mode init: **PASS** (`mode: tour`, no stale `(0,0,0)` target).
  - `SURF-3` `energy_dam` live spawn: **PASS** (`[-26.2, -0.423, 4.5]`, dry west bank overlooking dam).
  - `SURF-5` `energy_wind` live spawn: **PASS** (`[16.8, 1.803, -9.2]`, moved `0.496 m` unblocked).
  - `STAIR TOP EXIT` live (`+X` to Library): **PASS** (`[-2.354, 0.28, 2.451] zone: library`).
  - Parity checks: **PASS** (`walk=1.352 m/s`, `sprint=3.455 m/s`, closed hatch `y=0.3`, porch walk to inside living room `[0.8, 0.28, 3.456]`).
  - Visual screenshots verified: `00_cold_boot_t0`, `01_exterior_roof_noon`, `04_library_mantel_close`, `05_basement_lounge_night`, `06_cold_doorway_from_hall`, `07_stair_hatch_closed`, `08_stair_hatch_open`, `09_energy_dam_noon`, `10_energy_dam_explore_noon_fixed`, `11_energy_wind_explore_noon`.
