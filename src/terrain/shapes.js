// Building blocks for land shapes. Pure logic. Each returns metres (or 0..1) at (x, z).
import { smoothstep } from './noise.js';

export { smoothstep };

// Distance from (x, z) to a polyline [[x, z], ...]; s is the arc length at the closest point.
export function distToPoly(x, z, poly) {
  let best = Infinity;
  let bs = 0;
  let acc = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) {
      best = d;
      bs = acc + Math.sqrt(l2) * t;
    }
    acc += Math.sqrt(l2);
  }
  return { d: best, s: bs };
}

// 1 at the centre, 0 at distance r, smooth.
export const soft = (d, r) => 1 - smoothstep(0, r, d);

// Rounded hill of height h and radius r.
export const hill = (x, z, cx, cz, r, h, power = 1.6) => h * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / r) ** power;

// A ridge along a polyline with a flat-topped, smooth profile.
export const ridgeAlong = (x, z, poly, halfWidth, h) => h * soft(distToPoly(x, z, poly).d, halfWidth);

// Height of the rim that closes the map in: 0 inside, rising towards the edges of a square of half-size `half`.
export function rim(x, z, half, band = 420, h = 380) {
  const d = Math.min(half - Math.abs(x), half - Math.abs(z));
  return h * Math.pow(1 - smoothstep(0, band, d), 2);
}
