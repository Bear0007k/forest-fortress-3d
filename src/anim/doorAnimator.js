import { easeInOutCubic, easeOutBack, easeInQuad } from '../utils/random.js';

/**
 * 2-stage animated door system (handle turn -> eased swing/slide + overshoot settle)
 * with Web Audio SFX, shadow map invalidation, and player-capsule safety blocking.
 */
export function createDoorAnimator({ registry, collisionWorld, audio, rendererEngine, getPlayerCapsule }) {
  const HANDLE_DUR = 0.14;

  // Bind toggle() helper onto every registered door definition
  const init = () => {
    registry.doors.forEach((d) => {
      d.phase = 'idle'; // 'idle' | 'handle' | 'move'
      d.phaseT = 0;
      d.handleActive = false;
      d.from = d.open ? 1 : 0;
      d.to = d.open ? 1 : 0;
      d.progress = d.open ? 1 : 0;
      d.handleT = 0;
      d.toggle = () => {
        d.open = !d.open;
        d.from = d.progress;
        d.to = d.open ? 1 : 0;
        d.phaseT = 0;
        if (d.handlePivot && d.open) {
          d.phase = 'handle';
          d.handleActive = true;
          audio?.playDoorSound('latch', d.pitch || 1.0);
        } else {
          d.phase = 'move';
          d.handleActive = false;
          if (d.type === 'sliding') audio?.playDoorSound('slide', d.pitch || 1.0);
          else audio?.playDoorSound('creak', d.pitch || 1.0);
        }
        rendererEngine?.requestShadowUpdate();
        return `${d.label} ${d.open ? 'Opened' : 'Closed'}`;
      };
      d.setInstant = (isOpen) => {
        d.open = Boolean(isOpen);
        d.progress = d.open ? 1 : 0;
        d.from = d.to = d.progress;
        d.phase = 'idle';
        d.handleActive = false;
        applyDoorTransform(d, d.progress, 0);
        rendererEngine?.requestShadowUpdate();
      };
      applyDoorTransform(d, d.progress, 0);
    });
  };

  const applyDoorTransform = (d, easedProgress, handleRotFrac) => {
    if (d.handlePivot) {
      d.handlePivot.rotation[d.handleAxis || 'z'] = (d.handleAngle || -0.55) * handleRotFrac;
    }
    for (let i = 0; i < d.leaves.length; i++) {
      const lf = d.leaves[i];
      const val = lf.closed + (lf.open - lf.closed) * easedProgress;
      if (d.type === 'sliding') {
        lf.pivot.position[lf.axis || 'x'] = val;
      } else {
        lf.pivot.rotation[lf.axis || 'y'] = val;
      }
      lf.pivot.updateMatrixWorld(true);
    }
  };

  const fixedUpdate = (dt) => {
    let anyMoving = false;
    const cap = getPlayerCapsule ? getPlayerCapsule() : null;

    for (let i = 0; i < registry.doors.length; i++) {
      const d = registry.doors[i];
      if (d.phase === 'idle') continue;
      anyMoving = true;

      if (d.phase === 'handle') {
        d.phaseT += dt;
        const u = Math.min(1, d.phaseT / HANDLE_DUR);
        const hFrac = Math.sin(u * Math.PI * 0.5);
        applyDoorTransform(d, d.progress, hFrac);
        if (u >= 1) {
          d.phase = 'move';
          d.phaseT = 0;
          if (d.type === 'sliding') audio?.playDoorSound('slide', d.pitch || 1.0);
          else audio?.playDoorSound('creak', d.pitch || 1.0);
        }
        continue;
      }

      if (d.phase === 'move') {
        d.phaseT += dt;
        const dur = d.duration || 0.88;
        const u = Math.min(1, d.phaseT / dur);

        let easedU;
        if (d.to > d.from && d.type !== 'sliding') {
          easedU = easeOutBack(u, 0.72); // subtle realistic settle overshoot
        } else if (d.to < d.from && d.type !== 'sliding') {
          easedU = easeInQuad(u) * 0.65 + easeInOutCubic(u) * 0.35;
        } else {
          easedU = easeInOutCubic(u);
        }

        const prevProg = d.progress;
        const nextProg = d.from + (d.to - d.from) * easedU;
        const handleRelax = d.handleActive ? Math.max(0, 1 - u * 2.5) : 0;

        applyDoorTransform(d, nextProg, handleRelax);

        // Capsule safety: never shove player through a wall with a swinging door! (PLAY-3)
        if (cap && d.type !== 'double_hinged') {
          let blocked = false;
          for (const lf of d.leaves) {
            if (lf.colliderId && collisionWorld.testDynamicOverlap(lf.colliderId, cap)) {
              blocked = true;
              break;
            }
          }
          if (blocked) {
            const safeProg = Math.max(0, Math.min(1, prevProg + (d.from - d.to) * 0.025));
            applyDoorTransform(d, safeProg, 0);
            d.progress = safeProg;
            d.open = d.progress > 0.5;
            d.handleActive = false;
            d.phase = 'idle';
            continue;
          }
        }

        d.progress = Math.max(0, Math.min(1, nextProg));
        if (u >= 1) {
          d.progress = d.to;
          applyDoorTransform(d, d.to, 0);
          d.phase = 'idle';
          if (d.to === 0) {
            audio?.playDoorSound('thud', d.pitch || 1.0);
          } else {
            audio?.playDoorSound('latch', (d.pitch || 1.0) * 0.85);
          }
        }
      }
    }

    if (anyMoving) rendererEngine?.requestShadowUpdate();
  };

  return { init, fixedUpdate };
}
