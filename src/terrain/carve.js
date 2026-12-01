// Cuts and fills a Heightfield around a built track, like real earthworks. Pure logic.
// Ground road: flat at road level for the road and a verge, then cut slopes (steeper in rock) uphill and fill
// slopes (1:2) downhill. Bridges keep the ground clear under the deck. Tunnel mouths get a cut-back portal.

export const ROAD_DEPTH = 0.3; // terrain under the road surface
export const VERGE = 4.5; // m of level ground beside the road edge
const FILL = 0.5; // rise per metre of fill slope (1:2)
const REACH = 90; // m beyond the verge that earthworks can reach
const PORTAL = 14; // m of tunnel next to a mouth that is cut back

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Returns { cut, fill } in m of the biggest cut and fill, for the report.
export function carveRoad(field, track, { cutSoil = 0.75, cutRock = 1.7 } = {}) {
  const { points } = track;
  const n = points.length;
  const { n: size, cell, x0, z0, data } = field;
  const nat = Float32Array.from(data);
  const lo = new Float32Array(size * size).fill(-1e9);
  const hi = new Float32Array(size * size).fill(1e9);
  const flatD = new Float32Array(size * size).fill(1e9); // distance of the segment that set `flat`
  const flat = new Float32Array(size * size).fill(NaN); // level ground under a road: always wins
  const gx = (i, j) => nat[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))];
  const rockiness = (i, j) => {
    const sx = (gx(i + 1, j) - gx(i - 1, j)) / (2 * cell);
    const sz = (gx(i, j + 1) - gx(i, j - 1)) / (2 * cell);
    return smooth(0.45, 1.1, Math.hypot(sx, sz));
  };

  for (let s = 0; s < n; s++) {
    const a = points[s];
    const b = points[(s + 1) % n];
    const ground = a.mode === 'g' || b.mode === 'g';
    const bridge = a.mode === 'b' || b.mode === 'b';
    // Tunnel mouths: the segment is a tunnel but a ground point is close by.
    let portal = false;
    if (!ground && !bridge && a.mode === 't') {
      for (let k = -Math.round(PORTAL / track.spacing); k <= Math.round(PORTAL / track.spacing); k++) {
        if (points[(s + k + n) % n].mode === 'g') portal = true;
      }
    }
    if (!ground && !bridge && !portal) continue;
    const halfA = a.width / 2;
    const halfB = b.width / 2;
    const reach = Math.max(halfA, halfB) + VERGE + REACH;
    const minX = Math.min(a.x, b.x) - reach;
    const maxX = Math.max(a.x, b.x) + reach;
    const minZ = Math.min(a.z, b.z) - reach;
    const maxZ = Math.max(a.z, b.z) + reach;
    const i0 = Math.max(0, Math.floor((minX - x0) / cell));
    const i1 = Math.min(size - 1, Math.ceil((maxX - x0) / cell));
    const j0 = Math.max(0, Math.floor((minZ - z0) / cell));
    const j1 = Math.min(size - 1, Math.ceil((maxZ - z0) / cell));
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    const len = Math.sqrt(len2);
    const nx = -dz / len;
    const nz = dx / len;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const px = x0 + i * cell;
        const pz = z0 + j * cell;
        const raw = ((px - a.x) * dx + (pz - a.z) * dz) / len2;
        // Beyond the end of a ground stretch that continues as a bridge, the bridge decides: the level patch of the
        // road must not spill past the abutment onto the deck.
        if (ground && ((raw > 1 && b.mode === 'b') || (raw < 0 && a.mode === 'b'))) continue;
        const t = clamp(raw, 0, 1);
        const qx = a.x + dx * t;
        const qz = a.z + dz * t;
        const d = Math.hypot(px - qx, pz - qz);
        const half = halfA + (halfB - halfA) * t;
        if (d > half + VERGE + REACH) continue;
        const off = (px - qx) * nx + (pz - qz) * nz;
        const y = a.y + (b.y - a.y) * t;
        const level = y - clamp(off, -half, half) * Math.tan(a.bank + (b.bank - a.bank) * t) - ROAD_DEPTH;
        const e = Math.max(0, d - half - VERGE);
        const k = j * size + i;
        if (ground) {
          if (e === 0 && d < flatD[k]) {
            flat[k] = level; // the nearest stretch of road decides, not the last one visited
            flatD[k] = d;
          }
          const g = cutSoil + (cutRock - cutSoil) * rockiness(i, j);
          lo[k] = Math.max(lo[k], level - e * FILL);
          hi[k] = Math.min(hi[k], level + e * g);
        } else if (bridge) {
          const e2 = Math.max(0, d - half - 2);
          hi[k] = Math.min(hi[k], y - 2.2 + e2 * 1.2);
        } else {
          const g = cutSoil + (cutRock - cutSoil) * rockiness(i, j);
          hi[k] = Math.min(hi[k], level + 9.5 + e * g); // portal cut-back, above the tunnel roof
        }
      }
    }
  }

  let cut = 0;
  let fill = 0;
  for (let k = 0; k < data.length; k++) {
    if (lo[k] === -1e9 && hi[k] === 1e9) continue;
    const v = flat[k] === flat[k] ? flat[k] : Math.min(Math.max(nat[k], lo[k]), hi[k]);
    cut = Math.max(cut, nat[k] - v);
    fill = Math.max(fill, v - nat[k]);
    data[k] = v;
  }
  // Under a bridge deck the ground always stays well below it, even where it meets the end of an embankment.
  for (let s = 0; s < n; s++) {
    const a = points[s];
    const b = points[(s + 1) % n];
    if (a.mode !== 'b' || b.mode !== 'b') continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    const reach = Math.max(a.width, b.width) / 2 + 1.5;
    const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - x0) / cell));
    const i1 = Math.min(size - 1, Math.ceil((Math.max(a.x, b.x) + reach - x0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach - z0) / cell));
    const j1 = Math.min(size - 1, Math.ceil((Math.max(a.z, b.z) + reach - z0) / cell));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const px = x0 + i * cell;
        const pz = z0 + j * cell;
        const t = ((px - a.x) * dx + (pz - a.z) * dz) / len2;
        if (t < 0 || t > 1) continue; // only beside the segment itself, not past its ends where the ground road may be
        const d = Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t));
        const half = (a.width + (b.width - a.width) * t) / 2;
        if (d > half + 1.5) continue;
        const k2 = j * size + i;
        const top = a.y + (b.y - a.y) * t - 1.6;
        if (data[k2] > top) data[k2] = top;
      }
    }
  }

  return { cut, fill };
}
