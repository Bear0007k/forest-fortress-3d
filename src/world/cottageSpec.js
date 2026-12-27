// Shared cottage dimensions & exact window/door/hatch openings
// Both cottageExterior.js and cozyInterior.js read these so walls NEVER cover openings!

export const COTTAGE = {
  W: 10.8,
  D: 8.4,
  H: 4.2,
  T: 0.45,
  floorTopY: 0.28,
  ceilY: 3.38,
  innerHalfX: 4.95, // Inside face of exterior concrete wall (5.4 - 0.45)
  innerHalfZ: 3.75, // Inside face of exterior concrete wall (4.2 - 0.45)
  dividerX: -0.05,
  // Front wall (+Z): local wall X matches world X
  frontOpenings: [
    { id: 'frontDoor', x0: 0.15, x1: 1.45, y0: 0.28, y1: 2.48 },
    { id: 'winFrontLeft', x0: -3.375, x1: -2.025, y0: 1.275, y1: 2.425 },
    { id: 'winFrontRight', x0: 1.775, x1: 3.425, y0: 1.275, y1: 2.425 },
    { id: 'winFrontFarRight', x0: 3.625, x1: 4.475, y0: 1.275, y1: 2.425 },
  ],
  // Back wall (-Z): when rotated rotY = Math.PI, local X = -worldX!
  // We place back wall unrotated (rotY = 0) so local X === world X directly!
  backOpenings: [
    { id: 'winBackLiving', x0: 1.14, x1: 2.56, y0: 1.32, y1: 2.58 },
  ],
  // Side walls rotated around Y:
  // Right wall at X = +5.175 with rotY = -Math.PI/2 -> local X = +world Z!
  // Left wall at X = -5.175 with rotY = -Math.PI/2 -> local X = +world Z!
  leftOpenings: [
    { id: 'winLeft', x0: 1.875, x1: 3.025, y0: 1.275, y1: 2.425 },
  ],
  rightOpenings: [
    { id: 'winRight', x0: 0.70, x1: 2.10, y0: 1.275, y1: 2.425 },
  ],
  // Shared hatch / spiral stair shaft coordinates
  hatch: {
    cx: -3.92,
    cz: 2.45,
    innerR: 0.92,
    outerR: 1.04,
    cutX0: -4.86,
    cutX1: -2.98,
    cutZ0: 1.51,
    cutZ1: 3.39,
  },
};
