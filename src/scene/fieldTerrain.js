// Terrain meshes for a baked Heightfield: square tiles with a level of detail chosen by distance to the road,
// skirts against cracks, a far ring out to the horizon, and tunnel bores cut out. Vertices sit exactly on field
// nodes, so the picture matches what the car drives on.
import * as THREE from 'three';
import { fbm } from '../terrain/noise.js';
import { cullTunnelTriangles } from '../track/tunnelCut.js';
import { groundDetail } from '../track/terrainMesh.js';

const TILE = 64; // cells per tile side
const DETAIL_METRES = 14;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function palette(theme) {
  const g = theme.ground ?? {};
  return {
    low: new THREE.Color(g.low ?? 0x2f5d2a),
    high: new THREE.Color(g.high ?? 0x6b8f3c),
    rock: new THREE.Color(g.rock ?? 0x7b7468),
    snow: new THREE.Color(g.snow ?? 0xffffff),
    dry: new THREE.Color(g.dry ?? new THREE.Color(g.high ?? 0x6b8f3c).lerp(new THREE.Color(0xb9ab7a), 0.4)),
    snowLine: g.snowLine,
    water: theme.waterLevel,
  };
}

// Colour of the ground at a vertex: height, steepness (from the normal), patches and shading.
function shade(out, pal, x, y, z, ny, minY, rangeY, waterLevel, around, cell) {
  const steep = smooth(0.05, 0.28, 1 - ny);
  out.copy(pal.low).lerp(pal.high, Math.min(1, Math.max(0, (y - minY) / rangeY)));
  const patch = smooth(0.42, 0.72, fbm(x / 170 + 5.1, z / 170, 3));
  out.lerp(pal.dry, 0.55 * patch * (1 - steep));
  const band = 0.86 + 0.28 * (0.5 + 0.5 * Math.sin(y * 0.7 + 5 * fbm(x / 70, z / 70, 3)));
  out.lerp(pal.rock.clone().multiplyScalar(band), steep);
  if (pal.snowLine !== undefined) out.lerp(pal.snow, smooth(pal.snowLine, pal.snowLine + 30, y + 25 * fbm(x / 40, z / 40)) * (1 - 0.6 * steep));
  if (y < waterLevel + 2) out.lerp(pal.rock, 0.6).multiplyScalar(0.7);
  out.multiplyScalar(0.88 + 0.24 * fbm(x / 9, z / 9, 2));
  out.multiplyScalar(1.08 * (1 + 0.22 * Math.max(-1, Math.min(1, (y - around) / (cell * 0.3)))));
}

// Builds one mesh over cells [i0, i0 + span] x [j0, j0 + span] with the given stride. `hole(x, z)` leaves a cell out.
function tileMesh(field, pal, i0, j0, span, stride, ctx, hole) {
  const { minY, rangeY, waterLevel } = ctx;
  const cell = field.cell;
  const per = Math.floor(span / stride) + 1;
  const pos = [];
  const col = [];
  const nrm = [];
  const idx = [];
  const uv = [];
  const c = new THREE.Color();
  const step = cell * stride;
  const vid = new Int32Array(per * per);
  for (let b = 0; b < per; b++) {
    for (let a = 0; a < per; a++) {
      const i = i0 + a * stride;
      const j = j0 + b * stride;
      const x = field.x0 + i * cell;
      const z = field.z0 + j * cell;
      const y = field.at(i, j);
      const gx = field.at(i + stride, j) - field.at(i - stride, j);
      const gz = field.at(i, j + stride) - field.at(i, j - stride);
      const nx = -gx;
      const nz = -gz;
      const ny = 2 * step;
      const len = Math.hypot(nx, ny, nz);
      const around = (field.at(i - stride, j) + field.at(i + stride, j) + field.at(i, j - stride) + field.at(i, j + stride)) / 4;
      shade(c, pal, x, y, z, ny / len, minY, rangeY, waterLevel, around, step);
      vid[b * per + a] = pos.length / 3;
      pos.push(x, y, z);
      nrm.push(nx / len, ny / len, nz / len);
      col.push(c.r, c.g, c.b);
      uv.push(x / DETAIL_METRES, z / DETAIL_METRES);
    }
  }
  for (let b = 0; b < per - 1; b++) {
    for (let a = 0; a < per - 1; a++) {
      const x = field.x0 + (i0 + (a + 0.5) * stride) * cell;
      const z = field.z0 + (j0 + (b + 0.5) * stride) * cell;
      if (hole && hole(x, z)) continue;
      const p = vid[b * per + a];
      const q = vid[b * per + a + 1];
      const r = vid[(b + 1) * per + a];
      const s = vid[(b + 1) * per + a + 1];
      idx.push(p, r, q, q, r, s);
    }
  }
  // Skirts: a strip hanging 14 m down from each edge hides cracks between tiles of different detail.
  const edge = [];
  for (let a = 0; a < per; a++) edge.push([a, 0], [a, per - 1]);
  for (let b = 1; b < per - 1; b++) edge.push([0, b], [per - 1, b]);
  for (const [a, b] of edge) {
    const k = vid[b * per + a];
    const n = pos.length / 3;
    pos.push(pos[k * 3], pos[k * 3 + 1] - 14, pos[k * 3 + 2]);
    nrm.push(0, 1, 0);
    col.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]);
    uv.push(uv[k * 2], uv[k * 2 + 1]);
    ctx.skirt.set(k, n);
  }
  const link = (a1, b1, a2, b2) => {
    const k1 = vid[b1 * per + a1];
    const k2 = vid[b2 * per + a2];
    const s1 = ctx.skirt.get(k1);
    const s2 = ctx.skirt.get(k2);
    idx.push(k1, s1, k2, k2, s1, s2, k1, k2, s1, k2, s2, s1);
  };
  for (let a = 0; a < per - 1; a++) {
    link(a, 0, a + 1, 0);
    link(a, per - 1, a + 1, per - 1);
  }
  for (let b = 0; b < per - 1; b++) {
    link(0, b, 0, b + 1);
    link(per - 1, b, per - 1, b + 1);
  }
  ctx.skirt.clear();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return { geometry: g, positions: pos, indices: idx };
}

// Returns a THREE.Group. quality 0..2 scales the detail radii (0 = phones).
export function buildFieldTerrain(world, theme, { inTube = null, tunnelPoints = [], quality = 2 } = {}) {
  const field = world.field;
  const pal = palette({ ...theme, waterLevel: Number.isFinite(world.waterLevel) ? world.waterLevel : -1e9 });
  let minY = Infinity;
  let maxY = -Infinity;
  for (let k = 0; k < field.data.length; k += 7) {
    minY = Math.min(minY, field.data[k]);
    maxY = Math.max(maxY, field.data[k]);
  }
  const ctx = { minY, rangeY: Math.max(1, maxY - minY), waterLevel: pal.water, skirt: new Map() };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: groundDetail(), roughness: 1, metalness: 0 });
  const group = new THREE.Group();
  const scale = [0.5, 0.75, 1][quality] ?? 1;
  const tiles = Math.ceil((field.n - 1) / TILE);
  const half = (TILE * field.cell) / 2;
  const lod = [120, 330, 800].map((d) => d * scale);
  for (let tj = 0; tj < tiles; tj++) {
    for (let ti = 0; ti < tiles; ti++) {
      const i0 = ti * TILE;
      const j0 = tj * TILE;
      const cx = field.x0 + (i0 + TILE / 2) * field.cell;
      const cz = field.z0 + (j0 + TILE / 2) * field.cell;
      const d = world.roadDistance(cx, cz) - half * 1.2;
      const stride = d < lod[0] ? 1 : d < lod[1] ? 2 : d < lod[2] ? 4 : 8;
      const span = Math.min(TILE, field.n - 1 - i0, field.n - 1 - j0);
      const t = tileMesh(field, pal, i0, j0, span - (span % stride), stride, ctx, null);
      if (inTube && tunnelPoints.some((p) => Math.abs(p.x - cx) < half + 30 && Math.abs(p.z - cz) < half + 30)) {
        t.geometry.setIndex(cullTunnelTriangles(t.positions, t.indices, inTube));
      }
      const mesh = new THREE.Mesh(t.geometry, material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  // Far ring: coarse cells out to the horizon, leaving the field itself out.
  const FAR = 7000;
  const farCell = 96;
  const n = Math.round((2 * FAR) / farCell) + 1;
  const far = new Heightfield2(field, FAR, farCell, n);
  const farMesh = tileMesh(far, pal, 0, 0, n - 1, 1, ctx, (x, z) => field.contains(x, z, -farCell));
  const m = new THREE.Mesh(farMesh.geometry, material);
  m.receiveShadow = false;
  m.position.y = -2; // the detailed tiles win where they overlap
  group.add(m);
  return group;
}

// A sampler with the same interface tileMesh needs, over a larger area, using the field's own height().
class Heightfield2 {
  constructor(field, half, cell, n) {
    this.x0 = -half;
    this.z0 = -half;
    this.cell = cell;
    this.n = n;
    this.field = field;
  }

  at(i, j) {
    const x = this.x0 + Math.min(this.n - 1, Math.max(0, i)) * this.cell;
    const z = this.z0 + Math.min(this.n - 1, Math.max(0, j)) * this.cell;
    return this.field.height(x, z);
  }
}
