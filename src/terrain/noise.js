// Deterministic noise for terrain. Pure logic. Integer hashing and + - * / only (no Math.sin / exp), so every
// device builds the same land.

export function hash2(ix, iz, seed = 0) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) + Math.imul(seed | 0, 144665) + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const dfade = (t) => 30 * t * t * (t - 1) * (t - 1);
const tmp = [0, 0, 0];

const R = 0.70710678;
const GX = [1, -1, 1, -1, R, -R, R, -R];
const GZ = [1, 1, -1, -1, R, R, -R, -R];
const gi = (ix, iz, seed) => Math.floor(hash2(ix, iz, seed) * 8);

// Gradient noise about 0..1 (0.5 average) with derivatives written to out = [value, d/dx, d/dz].
export function noiseD(x, z, seed, out = tmp) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fade(fx);
  const v = fade(fz);
  const du = dfade(fx);
  const dv = dfade(fz);
  const ga = gi(ix, iz, seed);
  const gb = gi(ix + 1, iz, seed);
  const gc = gi(ix, iz + 1, seed);
  const gd = gi(ix + 1, iz + 1, seed);
  const va = GX[ga] * fx + GZ[ga] * fz;
  const vb = GX[gb] * (fx - 1) + GZ[gb] * fz;
  const vc = GX[gc] * fx + GZ[gc] * (fz - 1);
  const vd = GX[gd] * (fx - 1) + GZ[gd] * (fz - 1);
  const k = va - vb - vc + vd;
  const S = 0.7;
  out[0] = 0.5 + S * (va + u * (vb - va) + v * (vc - va) + u * v * k);
  out[1] = S * (GX[ga] + u * (GX[gb] - GX[ga]) + v * (GX[gc] - GX[ga]) + u * v * (GX[ga] - GX[gb] - GX[gc] + GX[gd]) + du * (v * k + vb - va));
  out[2] = S * (GZ[ga] + u * (GZ[gb] - GZ[ga]) + v * (GZ[gc] - GZ[ga]) + u * v * (GZ[ga] - GZ[gb] - GZ[gc] + GZ[gd]) + dv * (u * k + vc - va));
  return out;
}

export const noise = (x, z, seed = 0) => noiseD(x, z, seed)[0];

export function fbm(x, z, octaves = 5, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * f, z * f, seed + i * 17);
    amp *= 0.5;
    f *= 2;
  }
  return sum; // about 0..1
}

// Ridged noise 0..1: sharp crests, soft valleys.
export function ridged(x, z, octaves = 4, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const r = 1 - Math.abs(2 * noise(x * f, z * f, seed + i * 31) - 1);
    sum += amp * r * r;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

// Erosion-like terrain: every octave is damped by the slope built up so far, so slopes stay smooth and
// valleys and gullies keep sharp detail, like water-worn mountains. Returns about -0.5..0.5.
export function erodedFbm(x, z, octaves = 8, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let dx = 0;
  let dz = 0;
  let px = x;
  let pz = z;
  const n = [0, 0, 0];
  for (let i = 0; i < octaves; i++) {
    noiseD(px, pz, seed + i * 13, n);
    dx += n[1];
    dz += n[2];
    sum += (amp * (n[0] - 0.5)) / (1 + dx * dx + dz * dz);
    amp *= 0.5;
    const rx = 0.8 * px - 0.6 * pz;
    pz = 2 * (0.6 * px + 0.8 * pz);
    px = 2 * rx;
  }
  return sum;
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
