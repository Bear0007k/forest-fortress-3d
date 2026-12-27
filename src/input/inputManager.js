import * as THREE from 'three';

/**
 * Single owner of keyboard, pointer-lock, drag-vs-click, and double-Space detection.
 */
export function createInputManager(domElement, { onKeyPressed, onCleanClick, onPointerLockChange } = {}) {
  const down = new Set();
  const pressed = new Set();
  const lookDelta = { x: 0, y: 0 };
  const mouseNdc = new THREE.Vector2(0, 0);

  let pointerLocked = false;
  let wantsLock = false;
  let lastSpaceAt = -1000;
  let doubleSpaceFlag = false;

  // Drag vs clean click detection (fixes Orbit accidental door opens!)
  let pointerDownPos = null;
  let isDragging = false;
  let cleanClickFlag = false;

  const isTypingTarget = (el) => {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  };

  const handleKeyDown = (e) => {
    if (isTypingTarget(e.target)) return;

    if (
      e.code === 'Space' ||
      e.code === 'Tab' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      pressed.add(e.code);
      if (e.code === 'Space') {
        const now = performance.now();
        if (now - lastSpaceAt < 300) {
          doubleSpaceFlag = true;
          lastSpaceAt = -1000;
        } else {
          lastSpaceAt = now;
        }
      }
      if (onKeyPressed) onKeyPressed(e.code, e);
    }
    down.add(e.code);
  };

  const handleKeyUp = (e) => {
    down.delete(e.code);
  };

  const handleBlur = () => {
    down.clear();
    isDragging = false;
    pointerDownPos = null;
  };

  const handlePointerLockChange = () => {
    pointerLocked = document.pointerLockElement === domElement;
    if (onPointerLockChange) onPointerLockChange(pointerLocked);
  };

  const requestLock = () => {
    if (!domElement.requestPointerLock) return;
    try {
      const res = domElement.requestPointerLock({ unadjustedMovement: true });
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          // Retry without unadjustedMovement on browsers that reject it
          try {
            const fallback = domElement.requestPointerLock();
            if (fallback && typeof fallback.catch === 'function') fallback.catch(() => {});
          } catch {
            // Headless / sandboxed browser may deny pointer lock; drag-look fallback stays active
          }
        });
      }
    } catch {
      try {
        domElement.requestPointerLock();
      } catch {
        // Ignore
      }
    }
  };

  const exitLock = () => {
    if (document.pointerLockElement === domElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  };

  const updateMouseNdc = (e) => {
    const rect = domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    pointerDownPos = { x: e.clientX, y: e.clientY };
    isDragging = true;
    updateMouseNdc(e);
  };

  const handlePointerMove = (e) => {
    updateMouseNdc(e);
    if (pointerLocked) {
      // Guard against occasional huge pointer-lock spikes
      const mx = Math.max(-180, Math.min(180, e.movementX || 0));
      const my = Math.max(-180, Math.min(180, e.movementY || 0));
      lookDelta.x += mx;
      lookDelta.y += my;
    } else if (wantsLock && isDragging && pointerDownPos) {
      // Smooth drag-look fallback when pointer lock is unavailable or released
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) >= 2) {
        lookDelta.x += (e.movementX || 0) * 1.15;
        lookDelta.y += (e.movementY || 0) * 1.15;
      }
    }
  };

  const handlePointerUp = (e) => {
    if (e.button !== 0) return;
    updateMouseNdc(e);
    let wasClean = false;
    if (pointerDownPos) {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      wasClean = dist < 5;
    }
    pointerDownPos = null;
    isDragging = false;
    if (wasClean) {
      cleanClickFlag = true;
      if (onCleanClick) onCleanClick(mouseNdc, pointerLocked);
    }
  };

  window.addEventListener('keydown', handleKeyDown, { passive: false });
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleBlur);
  document.addEventListener('pointerlockchange', handlePointerLockChange);
  domElement.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);

  const moveVec = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();

  return {
    isDown: (code) => down.has(code),
    wasPressed: (code) => pressed.has(code),
    setKeyVirtual: (code, active) => {
      if (active) {
        if (!down.has(code)) pressed.add(code);
        down.add(code);
      } else {
        down.delete(code);
      }
    },
    triggerDoubleSpaceVirtual: () => {
      doubleSpaceFlag = true;
    },
    consumeDoubleSpace: () => {
      const v = doubleSpaceFlag;
      doubleSpaceFlag = false;
      return v;
    },
    consumeLookDelta: () => {
      const dx = lookDelta.x;
      const dy = lookDelta.y;
      lookDelta.x = 0;
      lookDelta.y = 0;
      return { dx, dy };
    },
    consumeCleanClick: () => {
      const c = cleanClickFlag;
      cleanClickFlag = false;
      return c;
    },
    getMouseNdc: () => mouseNdc,
    setWantsLock: (next) => {
      wantsLock = Boolean(next);
      if (!wantsLock) exitLock();
    },
    getWantsLock: () => wantsLock,
    requestLock,
    exitLock,
    isLocked: () => pointerLocked,
    isShiftDown: () => down.has('ShiftLeft') || down.has('ShiftRight'),
    isCrouchDown: () => down.has('ControlLeft') || down.has('ControlRight') || down.has('KeyC'),
    getMoveVector: (yaw) => {
      let f = 0;
      let r = 0;
      if (down.has('KeyW') || down.has('ArrowUp')) f += 1;
      if (down.has('KeyS') || down.has('ArrowDown')) f -= 1;
      if (down.has('KeyD') || down.has('ArrowRight')) r += 1;
      if (down.has('KeyA') || down.has('ArrowLeft')) r -= 1;
      moveVec.set(0, 0, 0);
      if (f !== 0 || r !== 0) {
        fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, -Math.sin(yaw));
        moveVec.addScaledVector(fwd, f).addScaledVector(right, r).normalize();
      }
      return moveVec;
    },
    endFrame: () => {
      pressed.clear();
      cleanClickFlag = false;
    },
    clearAll: () => {
      down.clear();
      pressed.clear();
      doubleSpaceFlag = false;
      cleanClickFlag = false;
    },
    dispose: () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    },
  };
}
