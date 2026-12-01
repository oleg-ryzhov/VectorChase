// Real 3D buildings: every part is geometry (walls, roofs, windows standing out of the wall, chimneys),
// never a texture on a flat box. Coloured triangles collected in a Mesher({ colors: true }).

const WALLS = [[0.88, 0.85, 0.77], [0.55, 0.37, 0.22], [0.62, 0.6, 0.56], [0.8, 0.72, 0.58]];
const ROOFS = [[0.32, 0.2, 0.15], [0.36, 0.36, 0.4], [0.55, 0.24, 0.16]];
const DARK = [0.1, 0.12, 0.16];

function frame(b) {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return (lx, ly, lz) => [b.cx + lx * c - lz * s, b.base + ly, b.cz + lx * s + lz * c];
}

// A box in the building's own frame (lx, lz centre, sizes along the frame axes), at height y0.
function part(m, b, lx, lz, y0, sx, sy, sz, col) {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  m.box(b.cx + lx * c - lz * s, b.base + y0, b.cz + lx * s + lz * c, sx, sy, sz, b.yaw, col);
}

// A house or chalet with a gable roof, door, windows, chimney and a balcony. b: { cx, cz, yaw, w, d, base, wallH,
// roofH, seed } where w runs along the ridge.
export function chalet(m, b) {
  const walls = b.palette?.walls ?? WALLS;
  const roofs = b.palette?.roofs ?? ROOFS;
  const wall = walls[b.seed % walls.length];
  const roof = roofs[(b.seed >> 2) % roofs.length];
  const found = b.found ?? 2;
  const hx = b.w / 2;
  const hz = b.d / 2;
  const P = frame(b);
  part(m, b, 0, 0, -found, b.w, b.wallH + found, b.d, wall);
  const ov = 0.9;
  const eave = b.wallH;
  const ridge = b.wallH + b.roofH;
  const lo = eave - 0.3;
  for (const side of [-1, 1]) {
    m.quad(P(-hx - ov, lo, side * (hz + ov)), P(hx + ov, lo, side * (hz + ov)), P(hx + ov, ridge, 0), P(-hx - ov, ridge, 0), undefined, roof);
    m.quad(P(-hx - ov, ridge - 0.15, 0), P(hx + ov, ridge - 0.15, 0), P(hx + ov, lo - 0.15, side * (hz + ov)), P(-hx - ov, lo - 0.15, side * (hz + ov)), undefined, roof);
    m.tri(P(side * hx, eave, -hz), P(side * hx, eave, hz), P(side * hx, ridge - 0.2, 0), [0, 0], [1, 0], [0.5, 1], wall);
  }
  part(m, b, hx * 0.45, -hz * 0.35, eave, 0.9, b.roofH + 0.9, 0.9, [0.45, 0.43, 0.41]); // chimney
  part(m, b, -hx * 0.3, hz + 0.03, 0, 1.1, 2.1, 0.12, DARK); // door
  const n = Math.max(1, Math.floor(b.w / 3.6));
  for (let k = 0; k < n; k++) {
    const x = -hx + ((k + 0.5) * b.w) / n;
    for (const floor of b.wallH > 5 ? [1.2, 4.2] : [1.2]) {
      part(m, b, x, hz + 0.03, floor, 1.2, 1.3, 0.12, DARK);
      part(m, b, x, -hz - 0.03, floor, 1.2, 1.3, 0.12, DARK);
    }
  }
  if (b.wallH > 5) {
    part(m, b, 0, hz + 0.7, 3.4, b.w * 0.6, 0.18, 1.4, [0.4, 0.27, 0.16]); // balcony floor
    part(m, b, 0, hz + 1.35, 3.4, b.w * 0.6, 1.0, 0.08, [0.4, 0.27, 0.16]); // rail
  }
}

// A village church: a nave with a gable roof and a square tower with a pyramid spire.
export function church(m, b) {
  chalet(m, { ...b, seed: 0, wallH: 7, roofH: 4.5 });
  const t = { ...b, cx: b.cx, cz: b.cz };
  const ox = b.w / 2 + 2.2;
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  const tower = { ...t, cx: b.cx + ox * c, cz: b.cz + ox * s };
  part(m, tower, 0, 0, -2, 5, 18 + 2, 5, WALLS[0]);
  const P = frame(tower);
  const apex = P(0, 18 + 9, 0);
  const corners = [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]].map(([x, z]) => P(x, 18, z));
  for (let k = 0; k < 4; k++) m.tri(corners[k], corners[(k + 1) % 4], apex, [0, 0], [1, 0], [0.5, 1], [0.3, 0.3, 0.34]);
  part(m, tower, 0, 2.52, 12, 1.2, 2.2, 0.12, DARK);
  part(m, tower, 0, -2.52, 12, 1.2, 2.2, 0.12, DARK);
}

// A stack of tiers (towers with setbacks, apartment blocks, shops). Every floor has a slab edge and every face has
// piers standing out of a recessed glass core, so there is real depth in the facade.
// b: { cx, cz, yaw, base, tiers: [{ w, d, h }], wall: [r, g, b], glass: [r, g, b], found }
export function block(m, b) {
  const trim = b.wall;
  const dark = [trim[0] * 0.62, trim[1] * 0.62, trim[2] * 0.62];
  let y0 = -(b.found ?? 2);
  b.tiers.forEach((t, k) => {
    const h = t.h + (k === 0 ? -y0 : 0);
    part(m, b, 0, 0, y0, t.w - 0.9, h, t.d - 0.9, b.glass); // recessed glass core
    const floors = Math.floor(t.h / 3.6);
    for (let i = 0; i <= floors; i++) part(m, b, 0, 0, (k === 0 ? 0 : y0) + i * 3.6, t.w, 0.55, t.d, trim); // floor slabs
    if (t.h > 16) {
      const nx = Math.max(2, Math.round(t.w / 4.4));
      const nz = Math.max(2, Math.round(t.d / 4.4));
      for (let i = 0; i <= nx; i++) {
        const x = -t.w / 2 + 0.3 + (i * (t.w - 0.6)) / nx;
        part(m, b, x, t.d / 2 - 0.2, y0, 0.6, h, 0.6, dark);
        part(m, b, x, -t.d / 2 + 0.2, y0, 0.6, h, 0.6, dark);
      }
      for (let i = 1; i < nz; i++) {
        const z = -t.d / 2 + 0.3 + (i * (t.d - 0.6)) / nz;
        part(m, b, t.w / 2 - 0.2, z, y0, 0.6, h, 0.6, dark);
        part(m, b, -t.w / 2 + 0.2, z, y0, 0.6, h, 0.6, dark);
      }
    }
    y0 += h;
    // parapet
    part(m, b, 0, t.d / 2 - 0.25, y0, t.w, 1, 0.5, trim);
    part(m, b, 0, -t.d / 2 + 0.25, y0, t.w, 1, 0.5, trim);
    part(m, b, t.w / 2 - 0.25, 0, y0, 0.5, 1, t.d - 1, trim);
    part(m, b, -t.w / 2 + 0.25, 0, y0, 0.5, 1, t.d - 1, trim);
  });
  const top = b.tiers[b.tiers.length - 1];
  part(m, b, top.w * 0.15, top.d * 0.1, y0, top.w * 0.3, 2.4, top.d * 0.3, [0.45, 0.46, 0.5]); // rooftop plant
  if (y0 > 70) part(m, b, -top.w * 0.2, 0, y0, 0.5, 16, 0.5, [0.6, 0.15, 0.12]); // mast
  return y0;
}
