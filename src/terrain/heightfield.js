// A square grid of ground heights. Pure logic.
// The triangle split matches the terrain mesh (a, c, b and b, c, d), so a car and the picture agree.

export class Heightfield {
  // fallback(x, z): analytic height used outside the grid.
  constructor({ x0, z0, cell, n, fallback = () => 0 }) {
    this.x0 = x0;
    this.z0 = z0;
    this.cell = cell;
    this.n = n;
    this.fallback = fallback;
    this.data = new Float32Array(n * n);
    this.size = (n - 1) * cell;
    this.x1 = x0 + this.size;
    this.z1 = z0 + this.size;
  }

  fill(fn) {
    const { n, cell, x0, z0, data } = this;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = fn(x0 + i * cell, z0 + j * cell);
    return this;
  }

  at(i, j) {
    const n = this.n;
    return this.data[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  }

  height(x, z) {
    const u = (x - this.x0) / this.cell;
    const v = (z - this.z0) / this.cell;
    const i = Math.floor(u);
    const j = Math.floor(v);
    if (i < 0 || j < 0 || i >= this.n - 1 || j >= this.n - 1) return this.fallback(x, z);
    const fx = u - i;
    const fz = v - j;
    const n = this.n;
    const k = j * n + i;
    const d = this.data;
    const a = d[k];
    const b = d[k + 1];
    const c = d[k + n];
    if (fx + fz <= 1) return a + (b - a) * fx + (c - a) * fz;
    return d[k + n + 1] + (c - d[k + n + 1]) * (1 - fx) + (b - d[k + n + 1]) * (1 - fz);
  }

  // Rise over run, 0 = flat, 1 = 45 degrees.
  slope(x, z) {
    const e = this.cell * 0.5;
    const gx = this.height(x + e, z) - this.height(x - e, z);
    const gz = this.height(x, z + e) - this.height(x, z - e);
    return Math.hypot(gx, gz) / (2 * e);
  }

  contains(x, z, margin = 0) {
    return x >= this.x0 + margin && x <= this.x1 - margin && z >= this.z0 + margin && z <= this.z1 - margin;
  }

  // A few passes of talus erosion: slopes steeper than `talus` (rise/run) shed material downhill.
  thermal(iterations = 8, talus = 1.1, rate = 0.35) {
    const { n, cell, data } = this;
    const lim = talus * cell;
    const dh = new Float32Array(n * n);
    for (let it = 0; it < iterations; it++) {
      dh.fill(0);
      for (let j = 1; j < n - 1; j++) {
        for (let i = 1; i < n - 1; i++) {
          const k = j * n + i;
          const h = data[k];
          let total = 0;
          let maxd = 0;
          for (const o of [1, -1, n, -n]) {
            const d = h - data[k + o];
            if (d > lim) {
              total += d - lim;
              if (d > maxd) maxd = d;
            }
          }
          if (total <= 0) continue;
          const move = rate * (maxd - lim) * 0.5;
          for (const o of [1, -1, n, -n]) {
            const d = h - data[k + o];
            if (d > lim) dh[k + o] += (move * (d - lim)) / total;
          }
          dh[k] -= move;
        }
      }
      for (let k = 0; k < n * n; k++) data[k] += dh[k];
    }
    return this;
  }
}
