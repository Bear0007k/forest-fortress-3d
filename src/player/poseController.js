import * as THREE from 'three';
import { clamp, easeInOutCubic } from '../utils/random.js';

/**
 * Smooth camera/player pose state machine for sitting on sofas/chairs
 * and Minecraft-style sleeping (lie down -> fade black -> skip night to noon -> wake up).
 */
export function createPoseController({ env, hud, audio, rendererEngine, onPoseFinish }) {
  // States: 'free' | 'entering_seat' | 'seated' | 'exiting_seat' | 'entering_bed' | 'sleeping_fade_in' | 'sleeping_hold' | 'sleeping_fade_out' | 'waking'
  let state = 'free';
  let activeSeat = null;
  let activeBed = null;
  let t = 0;
  let dur = 0.75;

  const fromPos = new THREE.Vector3();
  const toPos = new THREE.Vector3();
  const fromQuat = new THREE.Quaternion();
  const toQuat = new THREE.Quaternion();
  const curPos = new THREE.Vector3();
  const curQuat = new THREE.Quaternion();

  let lookYaw = 0;
  let lookPitch = 0;
  let seatBaseYaw = 0;

  const eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');

  const quatFromYawPitchRoll = (yaw, pitch, roll = 0, out = new THREE.Quaternion()) => {
    eulerTmp.set(pitch, yaw, roll, 'YXZ');
    return out.setFromEuler(eulerTmp);
  };

  const sitOn = (seat, currentCamPos, currentCamQuat) => {
    if (state !== 'free') return null;
    activeSeat = seat;
    state = 'entering_seat';
    t = 0;
    dur = 0.72;
    fromPos.copy(currentCamPos);
    fromQuat.copy(currentCamQuat);
    toPos.set(seat.seatPos.x, seat.seatPos.y + 0.72, seat.seatPos.z); // ~1.16m eye above floor
    seatBaseYaw = seat.facingYaw;
    lookYaw = seat.facingYaw;
    lookPitch = -0.05;
    quatFromYawPitchRoll(lookYaw, lookPitch, 0, toQuat);
    return `Sitting on ${seat.label}`;
  };

  const standUp = () => {
    if (state !== 'seated' || !activeSeat) return null;
    state = 'exiting_seat';
    t = 0;
    dur = 0.58;
    fromPos.copy(curPos);
    fromQuat.copy(curQuat);
    toPos.set(activeSeat.exitPos.x, activeSeat.exitPos.y + 1.65, activeSeat.exitPos.z);
    quatFromYawPitchRoll(seatBaseYaw, 0, 0, toQuat);
    return 'Standing up';
  };

  const sleepIn = (bed, currentCamPos, currentCamQuat) => {
    if (state !== 'free') return null;
    if (!env.isNight()) {
      hud?.showToast('You can only sleep at night', 2200);
      return 'You can only sleep at night';
    }
    activeBed = bed;
    state = 'entering_bed';
    t = 0;
    dur = 0.85;
    fromPos.copy(currentCamPos);
    fromQuat.copy(currentCamQuat);
    toPos.copy(bed.headPos);
    quatFromYawPitchRoll(bed.lyingYaw, 1.12, 0.05, toQuat);
    audio?.setSleepDuck(true);
    return 'Lying down to sleep…';
  };

  const applyLookDelta = (dx, dy) => {
    if (state !== 'seated') return;
    lookYaw -= dx * 0.0022;
    lookPitch = clamp(lookPitch - dy * 0.0022, -0.82, 0.92);
    // Clamp yaw relative to seatBaseYaw (±105 degrees)
    let rel = ((lookYaw - seatBaseYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (rel < -Math.PI) rel += Math.PI * 2;
    rel = clamp(rel, -1.83, 1.83);
    lookYaw = seatBaseYaw + rel;
    quatFromYawPitchRoll(lookYaw, lookPitch, 0, curQuat);
  };

  const fixedUpdate = (dt) => {
    if (state === 'free') return;

    t += dt;
    if (state === 'entering_seat') {
      const u = clamp(t / dur, 0, 1);
      const ease = easeInOutCubic(u);
      curPos.lerpVectors(fromPos, toPos, ease);
      curQuat.slerpQuaternions(fromQuat, toQuat, ease);
      if (u >= 1) {
        state = 'seated';
        curPos.copy(toPos);
        curQuat.copy(toQuat);
      }
      return;
    }

    if (state === 'seated') {
      // Subtle calm breathing sway while seated
      return;
    }

    if (state === 'exiting_seat') {
      const u = clamp(t / dur, 0, 1);
      const ease = easeInOutCubic(u);
      curPos.lerpVectors(fromPos, toPos, ease);
      curQuat.slerpQuaternions(fromQuat, toQuat, ease);
      if (u >= 1) {
        const exitFeet = activeSeat.exitPos.clone();
        const yaw = seatBaseYaw;
        activeSeat = null;
        state = 'free';
        if (onPoseFinish) onPoseFinish(exitFeet, yaw, 0);
      }
      return;
    }

    if (state === 'entering_bed') {
      const u = clamp(t / dur, 0, 1);
      const ease = easeInOutCubic(u);
      curPos.lerpVectors(fromPos, toPos, ease);
      curQuat.slerpQuaternions(fromQuat, toQuat, ease);
      if (activeBed?.blanketMesh) {
        activeBed.blanketMesh.position.y = activeBed.blanketBaseY + ease * 0.06;
      }
      if (u >= 1) {
        state = 'sleeping_fade_in';
        t = 0;
        dur = 2.0;
      }
      return;
    }

    if (state === 'sleeping_fade_in') {
      const u = clamp(t / dur, 0, 1);
      hud?.setSleepVeil(easeInOutCubic(u), 'Sleeping until morning…');
      if (u >= 1) {
        state = 'sleeping_hold';
        t = 0;
        dur = 0.55;
        // Skip night straight to morning (noon!) under black veil
        env.setWeather('noon', 0);
        rendererEngine?.requestShadowUpdate();
      }
      return;
    }

    if (state === 'sleeping_hold') {
      if (t >= dur) {
        state = 'sleeping_fade_out';
        t = 0;
        dur = 1.4;
      }
      return;
    }

    if (state === 'sleeping_fade_out') {
      const u = clamp(t / dur, 0, 1);
      hud?.setSleepVeil(1 - easeInOutCubic(u), 'Morning');
      if (u >= 1) {
        hud?.setSleepVeil(0);
        audio?.setSleepDuck(false);
        state = 'waking';
        t = 0;
        dur = 0.95;
        fromPos.copy(curPos);
        fromQuat.copy(curQuat);
        toPos.set(activeBed.exitPos.x, activeBed.exitPos.y + 1.65, activeBed.exitPos.z);
        quatFromYawPitchRoll(activeBed.lyingYaw, 0, 0, toQuat);
      }
      return;
    }

    if (state === 'waking') {
      const u = clamp(t / dur, 0, 1);
      const ease = easeInOutCubic(u);
      curPos.lerpVectors(fromPos, toPos, ease);
      curQuat.slerpQuaternions(fromQuat, toQuat, ease);
      if (activeBed?.blanketMesh) {
        activeBed.blanketMesh.position.y = activeBed.blanketBaseY + (1 - ease) * 0.06;
      }
      if (u >= 1) {
        const exitFeet = activeBed.exitPos.clone();
        const yaw = activeBed.lyingYaw;
        activeBed = null;
        state = 'free';
        hud?.showToast('Good morning — Daybreak', 2400);
        if (onPoseFinish) onPoseFinish(exitFeet, yaw, 0);
      }
    }
  };

  const applyToCamera = (camera) => {
    if (state === 'free') return false;
    camera.position.copy(curPos);
    camera.quaternion.copy(curQuat);
    return true;
  };

  const forceFree = () => {
    if (activeBed?.blanketMesh) activeBed.blanketMesh.position.y = activeBed.blanketBaseY;
    activeSeat = null;
    activeBed = null;
    state = 'free';
    hud?.setSleepVeil(0);
    audio?.setSleepDuck(false);
  };

  return {
    getState: () => state,
    isFree: () => state === 'free',
    isSeated: () => state === 'seated',
    isSleeping: () => state.startsWith('entering_bed') || state.startsWith('sleeping') || state === 'waking',
    sitOn,
    standUp,
    sleepIn,
    applyLookDelta,
    fixedUpdate,
    applyToCamera,
    forceFree,
  };
}
