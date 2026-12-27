import * as THREE from 'three';
import { clamp, damp } from '../utils/random.js';

const RADIUS = 0.30;
const STAND_HEIGHT = 1.80;
const CROUCH_HEIGHT = 1.15;
const STAND_EYE = 1.65;
const CROUCH_EYE = 1.05;

const WALK_SPEED = 1.45;
const SPRINT_SPEED = 3.60;
const CROUCH_SPEED = 0.80;
const JUMP_VEL = 4.2;
const GRAVITY = 12.0;

const FLY_SPEED = 4.2;
const FLY_FAST_SPEED = 9.0;
const FLY_VERT = 4.0;
const STRIDE_LENGTH = 0.72;

/**
 * First-person human player controller with BVH capsule collision,
 * walk/sprint/crouch/jump, double-Space fly mode (Space up, Shift+Space down),
 * distance-driven head-bob, footstep triggers, step smoothing, and flashlight.
 */
export function createPlayerController({ camera, scene, input, collisionWorld, poseController, audio, hud, getTerrainHeight }) {
  const feet = new THREE.Vector3(1.7, 0.05, 14.5);
  const prevFeet = feet.clone();
  const vel = new THREE.Vector3();

  let yaw = 0;
  let pitch = 0;
  let prevYaw = 0;
  let prevPitch = 0;

  let moveMode = 'walk'; // 'walk' | 'fly'
  let grounded = true;
  let crouched = false;
  let curHeight = STAND_HEIGHT;
  let curEye = STAND_EYE;
  let curSurface = 'concrete';

  // Human head-bob & step smoothing state
  let strideDist = 0;
  let lastStepCount = 0;
  let bobWeight = 0;
  let stepSmoothY = 0;
  let landDip = 0;
  let prevVelY = 0;

  // Flashlight (F key)
  let flashlightOn = false;
  const flashlight = new THREE.SpotLight(0xfff1dc, 0, 26, Math.PI * 0.24, 0.58, 1.35);
  flashlight.castShadow = false;
  const flashTarget = new THREE.Object3D();
  scene.add(flashlight, flashTarget);
  flashlight.target = flashTarget;

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const lookDir = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpDelta = new THREE.Vector3();
  const tmpInterpFeet = new THREE.Vector3();

  const getCapsule = (targetFeet = feet, height = curHeight) => ({
    start: new THREE.Vector3(targetFeet.x, targetFeet.y + RADIUS, targetFeet.z),
    end: new THREE.Vector3(targetFeet.x, targetFeet.y + Math.max(RADIUS * 2 + 0.05, height) - RADIUS, targetFeet.z),
    radius: RADIUS,
  });

  const teleport = (x, y, z, nextYaw = 0, nextPitch = 0) => {
    poseController?.forceFree();
    let fy = y;
    if (fy === null || fy === undefined) {
      const origin = new THREE.Vector3(x, 25, z);
      const hit = collisionWorld.raycastFirst(origin, new THREE.Vector3(0, -1, 0), 50, []);
      if (hit) fy = origin.y - hit.distance + 0.02;
      else fy = getTerrainHeight ? getTerrainHeight(x, z) + 0.02 : 0.02;
    }
    feet.set(x, fy, z);
    prevFeet.copy(feet);
    vel.set(0, 0, 0);
    yaw = prevYaw = nextYaw;
    pitch = prevPitch = clamp(nextPitch, -1.48, 1.48);
    moveMode = 'walk';
    grounded = true;
    crouched = false;
    curHeight = STAND_HEIGHT;
    curEye = STAND_EYE;
    stepSmoothY = 0;
    landDip = 0;
    bobWeight = 0;
    hud?.setFlightBadge(false);
    applyCameraImmediate();
  };

  const applyCameraImmediate = () => {
    camera.position.set(feet.x, feet.y + curEye, feet.z);
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
    camera.updateMatrixWorld(true);
  };

  const toggleFlashlight = () => {
    flashlightOn = !flashlightOn;
    hud?.showToast(flashlightOn ? 'Flashlight On' : 'Flashlight Off', 1400);
    return flashlightOn;
  };

  const setFlight = (nextFly) => {
    if (moveMode === (nextFly ? 'fly' : 'walk')) return;
    moveMode = nextFly ? 'fly' : 'walk';
    if (nextFly) {
      vel.y = 0;
      grounded = false;
      hud?.setFlightBadge(true);
      hud?.showToast('Flight Mode Enabled — Space Up • Shift+Space Down', 2200);
    } else {
      hud?.setFlightBadge(false);
      hud?.showToast('Flight Mode Disabled', 1600);
    }
  };

  const fixedUpdate = (dt, controlsActive = true) => {
    prevFeet.copy(feet);
    prevYaw = yaw;
    prevPitch = pitch;

    // Handle look input even while seated (clamped inside poseController)
    if (controlsActive) {
      const { dx, dy } = input.consumeLookDelta();
      if (dx !== 0 || dy !== 0) {
        if (poseController.isSeated()) {
          poseController.applyLookDelta(dx, dy);
        } else if (poseController.isFree()) {
          yaw -= dx * 0.0022;
          pitch = clamp(pitch - dy * 0.0022, -1.48, 1.48);
        }
      }
    }

    // Advance pose animations (sit / sleep / wake)
    poseController.fixedUpdate(dt);

    // If seated and player presses Space or W, stand up smoothly
    if (poseController.isSeated() && controlsActive) {
      if (input.wasPressed('Space') || input.wasPressed('KeyW')) {
        const msg = poseController.standUp();
        if (msg) hud?.showToast(msg, 1200);
      }
      return;
    }

    if (!poseController.isFree() || !controlsActive) {
      return;
    }

    // Double-Space toggles walk <-> fly (Minecraft-style!)
    if (input.consumeDoubleSpace()) {
      setFlight(moveMode !== 'fly');
    }

    const shift = input.isShiftDown();
    const space = input.isDown('Space');
    const crouchKey = input.isCrouchDown();

    // Handle crouch with ceiling clearance check before standing back up
    if (moveMode === 'walk') {
      if (crouchKey) {
        crouched = true;
      } else if (crouched) {
        const standCap = getCapsule(feet, STAND_HEIGHT);
        if (!collisionWorld.isCapsuleBlocked(standCap)) {
          crouched = false;
        }
      }
    } else {
      crouched = false;
    }

    const targetHeight = crouched ? CROUCH_HEIGHT : STAND_HEIGHT;
    const targetEye = crouched ? CROUCH_EYE : STAND_EYE;
    curHeight = damp(curHeight, targetHeight, 14, dt);
    curEye = damp(curEye, targetEye, 14, dt);

    // Horizontal wish velocity
    const wish = input.getMoveVector(yaw);
    let targetSpeed = 0;
    if (moveMode === 'fly') {
      targetSpeed = shift && !space ? FLY_FAST_SPEED : FLY_SPEED;
    } else {
      targetSpeed = crouched ? CROUCH_SPEED : shift ? SPRINT_SPEED : WALK_SPEED;
    }

    const accel = moveMode === 'fly' ? 12 : grounded ? 14 : 4;
    vel.x = damp(vel.x, wish.x * targetSpeed, accel, dt);
    vel.z = damp(vel.z, wish.z * targetSpeed, accel, dt);

    if (moveMode === 'walk') {
      if (grounded) {
        if (input.wasPressed('Space')) {
          vel.y = JUMP_VEL;
          grounded = false;
        } else {
          vel.y = Math.max(vel.y, -0.5);
        }
      } else {
        vel.y -= GRAVITY * dt;
      }
    } else {
      // Fly mode vertical controls: Space = UP, Shift+Space = DOWN, Ctrl/C = DOWN
      let vert = 0;
      if (space && shift) vert = -FLY_VERT;
      else if (space) vert = FLY_VERT;
      else if (crouchKey) vert = -FLY_VERT;
      vel.y = damp(vel.y, vert, 10, dt);
    }

    prevVelY = vel.y;
    tmpDelta.set(vel.x * dt, vel.y * dt, vel.z * dt);

    const cap = getCapsule(feet, curHeight);
    const wasGrounded = grounded;
    const res = collisionWorld.moveCapsule(cap, tmpDelta, {
      stepUp: 0.35,
      allowStepUp: moveMode === 'walk',
      wasGrounded,
    });

    feet.copy(res.position);
    grounded = res.grounded;
    if (res.hitCeiling && vel.y > 0) vel.y = 0;
    if (grounded) {
      curSurface = res.surface || curSurface;
      if (!wasGrounded) {
        // Landing camera dip scaled by fall speed
        landDip = -Math.min(0.14, Math.abs(prevVelY) * 0.024);
        audio?.playFootstep(curSurface, Math.abs(prevVelY) > 5.0);
        // Auto-exit fly mode if descending onto ground
        if (moveMode === 'fly' && (shift || crouchKey) && vel.y <= -0.1) {
          setFlight(false);
        }
      }
      if (moveMode === 'walk') vel.y = -0.25;
      // Smooth stair step-up vertical transitions
      if (Math.abs(res.steppedDy) > 0.015 && Math.abs(res.steppedDy) <= 0.38) {
        stepSmoothY -= res.steppedDy;
      }
    }

    stepSmoothY = damp(stepSmoothY, 0, 14, dt);
    landDip = damp(landDip, 0, 12, dt);

    // Distance-driven human head-bob & footsteps
    const horizSpeed = Math.hypot(feet.x - prevFeet.x, feet.z - prevFeet.z) / Math.max(0.0001, dt);
    const isWalkingGrounded = moveMode === 'walk' && grounded && horizSpeed > 0.18;
    bobWeight = damp(bobWeight, isWalkingGrounded ? 1 : 0, 10, dt);

    if (isWalkingGrounded) {
      strideDist += horizSpeed * dt;
      const stepCount = Math.floor(strideDist / STRIDE_LENGTH);
      if (stepCount > lastStepCount) {
        lastStepCount = stepCount;
        audio?.playFootstep(curSurface, shift && !crouched);
      }
    }
  };

  const interpolateAndApply = (alpha, dt, activeExplore = true) => {
    // Update flashlight intensity smoothly
    flashlight.intensity = damp(flashlight.intensity, flashlightOn ? 22 : 0, 12, dt);

    if (!activeExplore) {
      flashlight.position.copy(camera.position);
      return;
    }

    // If pose controller owns camera (seated / sleeping / waking), apply it directly
    if (poseController.applyToCamera(camera)) {
      camera.getWorldDirection(lookDir);
      flashlight.position.copy(camera.position);
      flashTarget.position.copy(camera.position).addScaledVector(lookDir, 6);
      return;
    }

    tmpInterpFeet.lerpVectors(prevFeet, feet, alpha);
    const iYaw = prevYaw + (yaw - prevYaw) * alpha;
    const iPitch = prevPitch + (pitch - prevPitch) * alpha;

    // Human distance-driven bob (vertical |sin| at 2/stride, sway sin at 1/stride, gentle roll)
    const phase = (strideDist / STRIDE_LENGTH) * Math.PI;
    const ampScale = crouched ? 0.45 : input.isShiftDown() ? 1.55 : 1.0;
    const bobY = Math.abs(Math.sin(phase)) * 0.032 * ampScale * bobWeight;
    const bobX = Math.sin(phase) * 0.018 * ampScale * bobWeight;
    const bobRoll = Math.sin(phase) * 0.007 * ampScale * bobWeight;

    tmpRight.set(Math.cos(iYaw), 0, -Math.sin(iYaw));
    camera.position.set(
      tmpInterpFeet.x + tmpRight.x * bobX,
      tmpInterpFeet.y + curEye + stepSmoothY + landDip + bobY,
      tmpInterpFeet.z + tmpRight.z * bobX
    );

    euler.set(iPitch, iYaw, bobRoll, 'YXZ');
    camera.quaternion.setFromEuler(euler);

    camera.getWorldDirection(lookDir);
    flashlight.position.copy(camera.position);
    flashTarget.position.copy(camera.position).addScaledVector(lookDir, 6);
  };

  return {
    teleport,
    fixedUpdate,
    interpolateAndApply,
    toggleFlashlight,
    setFlight,
    getCapsule: () => getCapsule(feet, curHeight),
    getFeet: () => feet,
    getState: () => ({
      pos: [Number(feet.x.toFixed(3)), Number(feet.y.toFixed(3)), Number(feet.z.toFixed(3))],
      eyeY: Number((feet.y + curEye).toFixed(3)),
      yaw: Number(yaw.toFixed(4)),
      pitch: Number(pitch.toFixed(4)),
      mode: moveMode,
      flying: moveMode === 'fly',
      grounded,
      crouched,
      flashlight: flashlightOn,
      surface: curSurface,
      pose: poseController.getState(),
    }),
  };
}
