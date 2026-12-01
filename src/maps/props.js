// Placing things on a land map: trees, rocks, village houses. Pure logic. Everything returned that can be
// touched also comes with a collider (see world.solid): trunks are cylinders, houses are oriented boxes.
import { fbm, rng } from '../terrain/noise.js';

const TRUNK = 0.42; // m radius of a tree trunk at scale 1

// Forest on a jittered grid. Dense and solid near the road, sparse and visual only far away.
// opts: { seed, step, farStep, near, far, treeline, density(x, z) 0..1, avoid(x, z) true to keep clear, maxSlope }
export function scatterTrees(world, opts) {
  const { field } = world;
  const r = rng(opts.seed ?? 1);
  const { step = 13, farStep = 32, near = 260, far = 1000, treeline = 1e9, density = () => 1, avoid = () => false, maxSlope = 0.7 } = opts;
  const trees = [];
  const obstacles = [];
  const water = Number.isFinite(world.waterLevel) ? world.waterLevel + 2 : -1e9;
  const pass = (cell, lo, hi, solid) => {
    for (let z = field.z0 + 60; z < field.z1 - 60; z += cell) {
      for (let x = field.x0 + 60; x < field.x1 - 60; x += cell) {
        const px = x + (r() - 0.5) * cell * 0.9;
        const pz = z + (r() - 0.5) * cell * 0.9;
        const k = density(px, pz);
        if (r() > k) continue;
        const d = world.roadDistance(px, pz);
        if (d < lo || d >= hi || d < 6) continue;
        const y = field.height(px, pz);
        if (y < water || y > treeline || field.slope(px, pz) > maxSlope || avoid(px, pz)) continue;
        const s = 0.8 + r() * 0.9;
        trees.push({ x: px, y, z: pz, s });
        if (solid) obstacles.push({ cx: px, cz: pz, r: TRUNK * s, top: y + 9 * s, bottom: y - 0.5 }); // bottom: a road in a tunnel underneath is not blocked
      }
    }
  };
  pass(step, 0, near, true);
  pass(farStep, near, far, false);
  return { trees, obstacles };
}

// Boulders near the road, thickest where the ground is steep (rock falls and cut faces).
export function scatterRocks(world, track, { seed = 2, count = 700, reach = 70 }) {
  const r = rng(seed);
  const rocks = [];
  const obstacles = [];
  for (let k = 0; k < count * 6 && rocks.length < count; k++) {
    const p = track.points[Math.floor(r() * track.points.length)];
    if (p.mode !== 'g') continue;
    const s = 0.7 + r() * r() * 3.2;
    const off = (p.width / 2 + 1.8 + 1.1 * s + r() * reach) * (r() < 0.5 ? 1 : -1); // never reaching the wall line
    const x = p.x + p.nx * off;
    const z = p.z + p.nz * off;
    if (world.roadDistance(x, z) < 1.8 + 1.1 * s) continue; // another stretch of road may pass here
    const y = world.terrainHeight(x, z);
    const steep = world.field.slope(x, z);
    if (r() > 0.25 + steep) continue;
    if (y < (Number.isFinite(world.waterLevel) ? world.waterLevel + 1 : -1e9)) continue;
    rocks.push({ x, y: y - 0.2 * s, z, s });
    obstacles.push({ cx: x, cz: z, r: 0.9 * s, top: y + 1.1 * s, bottom: y - 0.5 });
  }
  return { rocks, obstacles };
}

// Houses on both sides of the road wherever `where(p)` is true. Each is an oriented box with its door to the road.
export function placeHouses(world, track, { seed = 3, where, gap = 5, spacing = 15, slope = 3 }) {
  const r = rng(seed);
  const houses = [];
  const obstacles = [];
  const field = world.field;
  let acc = -1e9;
  for (const p of track.points) {
    if (!where(p) || p.s - acc < spacing * (0.7 + r() * 0.6)) continue;
    acc = p.s;
    for (const side of [1, -1]) {
      const w = 9 + r() * 4;
      const d = 7.5 + r() * 2.5;
      const off = side * (p.width / 2 + gap + d / 2);
      const cx = p.x + p.nx * off;
      const cz = p.z + p.nz * off;
      const yaw = Math.atan2(p.tz, p.tx) + (side > 0 ? Math.PI : 0);
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + (a * w * c - b * d * s) / 2, cz + (a * w * s + b * d * c) / 2]);
      if (corners.some(([x, z]) => world.roadDistance(x, z) < gap - 1)) continue;
      const hs = corners.map(([x, z]) => field.height(x, z)).concat(field.height(cx, cz));
      const base = Math.min(...hs);
      if (Math.max(...hs) - base > slope) continue;
      if (houses.some((h) => Math.hypot(h.cx - cx, h.cz - cz) < (h.w + w) / 2 + 1)) continue;
      const wallH = r() < 0.5 ? 5.8 : 3.2;
      const roofH = 2.6 + r() * 1.6;
      const house = { cx, cz, yaw, w, d, base, wallH, roofH, seed: Math.floor(r() * 64), found: Math.max(...hs) - base + 1.5 };
      houses.push(house);
      obstacles.push({ cx, cz, hx: w / 2, hz: d / 2, yaw, top: base + wallH + roofH, bottom: base - 1 });
    }
  }
  return { houses, obstacles };
}

// Colliders for a church built by scene/buildings.js church(): nave plus tower.
export function churchColliders(b, base) {
  const ox = b.w / 2 + 2.2;
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return [
    { cx: b.cx, cz: b.cz, hx: b.w / 2, hz: b.d / 2, yaw: b.yaw, top: base + 11.5, bottom: base - 1 },
    { cx: b.cx + ox * c, cz: b.cz + ox * s, hx: 2.5, hz: 2.5, yaw: b.yaw, top: base + 27, bottom: base - 1 },
  ];
}

// City lots on a grid: stepped towers near `centre`, lower blocks away from it. Every tier is a solid oriented box.
// opts: { seed, size, centre: [x, z], reach (m from the road), exclude(x, z), maxH, palette }
export function placeLots(world, track, opts) {
  const { seed = 21, size = 46, centre = [0, 0], reach = 150, exclude = () => false, maxH = 120, palette } = opts;
  const r = rng(seed);
  const field = world.field;
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const p of track.points) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  const lots = [];
  const obstacles = [];
  const water = Number.isFinite(world.waterLevel) ? world.waterLevel + 2 : -1e9;
  for (let gz = Math.floor((z0 - reach) / size); gz <= Math.ceil((z1 + reach) / size); gz++) {
    for (let gx = Math.floor((x0 - reach) / size); gx <= Math.ceil((x1 + reach) / size); gx++) {
      const cx = gx * size + size / 2;
      const cz = gz * size + size / 2;
      const rd = world.roadDistance(cx, cz);
      if (rd > reach || exclude(cx, cz)) continue;
      const w = size * (0.62 + r() * 0.3);
      const d = size * (0.62 + r() * 0.3);
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => [cx + (a * w) / 2, cz + (b * d) / 2]);
      if (pts.some(([x, z]) => world.roadDistance(x, z) < 5.5 || exclude(x, z))) continue;
      const hs = pts.map(([x, z]) => field.height(x, z));
      const base = Math.min(...hs);
      if (base < water || Math.max(...hs) - base > 7) continue;
      const k = Math.exp(-Math.hypot(cx - centre[0], cz - centre[1]) / 420);
      const H = Math.min(maxH, 9 + 130 * k * r() ** 1.6 + r() * 8);
      const tiers = [];
      let left = H;
      let tw = w;
      let td = d;
      while (left > 0.1) {
        const h = tiers.length === 0 ? Math.min(left, 14 + r() * 40) : Math.min(left, 14 + r() * 30);
        tiers.push({ w: tw, d: td, h });
        left -= h;
        tw *= 0.78 + r() * 0.1;
        td *= 0.78 + r() * 0.1;
        if (tw < 9 || td < 9) break;
      }
      const lot = { cx, cz, yaw: 0, base, tiers, found: Math.max(...hs) - base + 2, wall: palette.walls[Math.floor(r() * palette.walls.length)], glass: palette.glass[Math.floor(r() * palette.glass.length)] };
      lots.push(lot);
      let y = base;
      for (const t of tiers) {
        y += t.h;
        obstacles.push({ cx, cz, hx: t.w / 2, hz: t.d / 2, yaw: 0, top: y, bottom: base - 1 });
      }
    }
  }
  return { lots, obstacles };
}

// Street lamps every `every` m on alternating sides of ordinary road. Poles are solid.
export function placeLamps(world, track, { every = 42, offset = 1.5, height = 8 }) {
  const lamps = [];
  const obstacles = [];
  let acc = 0;
  let side = 1;
  for (const p of track.points) {
    if (p.mode === 't' || p.s - acc < every) continue;
    acc = p.s;
    side = -side;
    const o = side * (p.width / 2 + offset);
    const x = p.x + p.nx * o;
    const z = p.z + p.nz * o;
    if (world.roadDistance(x, z) < 0.5 && p.mode === 'b') continue;
    lamps.push({ x, y: p.y, z, h: height });
    obstacles.push({ cx: x, cz: z, r: 0.22, top: p.y + height, bottom: p.y - 1 });
  }
  return { lamps, obstacles };
}

export { fbm };
