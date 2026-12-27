// Position-based zone AABBs so fog, audio, lights, and rain always match the player's actual location

const ZONES = [
  {
    id: 'coldroom',
    group: 'basement',
    roofed: true,
    label: 'Cold Room',
    fogColor: 0x0c141c,
    fogDensity: 0.012,
    box: { x0: -16.2, x1: -10.95, y0: -6.5, y1: -1.8, z0: -8.7, z1: 7.45 },
  },
  {
    id: 'battery',
    group: 'basement',
    roofed: true,
    label: 'Battery Vault',
    fogColor: 0x080f18,
    fogDensity: 0.010,
    box: { x0: -11.05, x1: -0.45, y0: -6.5, y1: -1.8, z0: 7.35, z1: 12.7 },
  },
  {
    id: 'wifi',
    group: 'basement',
    roofed: true,
    label: 'Satellite WiFi',
    fogColor: 0x091018,
    fogDensity: 0.009,
    box: { x0: -0.45, x1: 8.05, y0: -6.5, y1: -1.8, z0: 7.35, z1: 12.7 },
  },
  {
    id: 'bedrooms',
    group: 'basement',
    roofed: true,
    label: 'Bedrooms & Suite',
    fogColor: 0x0e0c0a,
    fogDensity: 0.007,
    box: { x0: 7.95, x1: 16.2, y0: -6.5, y1: -1.8, z0: -8.7, z1: 12.7 },
  },
  {
    id: 'basement',
    group: 'basement',
    roofed: true,
    label: 'Basement Hall',
    fogColor: 0x0b0e12,
    fogDensity: 0.006,
    box: { x0: -16.2, x1: 16.2, y0: -6.5, y1: -1.8, z0: -8.7, z1: 12.7 },
  },
  {
    id: 'stairshaft',
    group: 'interior',
    roofed: true,
    label: 'Spiral Stair Shaft',
    fogColor: 0x0f0e0d,
    fogDensity: 0.009,
    box: { x0: -5.1, x1: -2.75, y0: -6.1, y1: 0.35, z0: 1.25, z1: 3.65 },
  },
  {
    id: 'library',
    group: 'interior',
    roofed: true,
    label: 'Cozy Library',
    fogColor: 0x160e08,
    fogDensity: 0.004,
    box: { x0: -5.25, x1: -0.05, y0: 0.05, y1: 4.1, z0: -4.1, z1: 4.1 },
  },
  {
    id: 'living',
    group: 'interior',
    roofed: true,
    label: 'Living Space',
    fogColor: 0x160e08,
    fogDensity: 0.004,
    box: { x0: -0.05, x1: 5.25, y0: 0.05, y1: 4.1, z0: -4.1, z1: 4.1 },
  },
];

const EXTERIOR_ZONE = {
  id: 'exterior',
  group: 'exterior',
  roofed: false,
  label: 'Forest Exterior',
  fogColor: 0x09131e,
  fogDensity: 0.013,
};

export function getZoneAt(pos) {
  const x = pos.x;
  const y = pos.y;
  const z = pos.z;
  for (let i = 0; i < ZONES.length; i++) {
    const b = ZONES[i].box;
    if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1) {
      return ZONES[i];
    }
  }
  return EXTERIOR_ZONE;
}

export function isPointUnderRoof(pos) {
  // Include front covered porch roof
  if (pos.x >= -5.65 && pos.x <= 5.65 && pos.z >= 3.8 && pos.z <= 6.0 && pos.y >= 0.0 && pos.y <= 3.1) {
    return true;
  }
  return getZoneAt(pos).roofed;
}
