// Plans a road over real terrain. Pure logic.
// 1. Corners become exact-radius arcs. 2. The path is resampled every `ds` m. 3. A vertical profile follows the
// land under a grade limit. 4. Deep fills become bridges and deep cuts become tunnels.
// Items: { x, z, r (corner radius, default 40, 0 = sharp) } or { arc: { cx, cz, r, a0, a1 } } (degrees).
// Item flags hold from that corner onward until changed: mode ('auto' | 'g' | 'b' | 't'), style (bridge look),
// w (width in m), grip, lift (raise above the land, m), gl, gr. Item 0 resets every flag to its default.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

function expand(items, defaultR) {
  const corners = [];
  items.forEach((it, k) => {
    if (it.arc) {
      const { cx, cz, r, a0, a1 } = it.arc;
      const A0 = (a0 * Math.PI) / 180;
      const A1 = (a1 * Math.PI) / 180;
      const steps = Math.max(2, Math.ceil((Math.abs(A1 - A0) * r) / 4));
      for (let s = 0; s <= steps; s++) {
        const a = A0 + ((A1 - A0) * s) / steps;
        corners.push({ x: cx + r * Math.cos(a), z: cz + r * Math.sin(a), r: 0, item: k });
      }
    } else corners.push({ x: it.x, z: it.z, r: it.r ?? defaultR, item: k });
  });
  return corners;
}

// Rounds every corner with a circular arc of the requested radius (shrunk when the legs are short).
function fillet(corners) {
  const n = corners.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = corners[(i - 1 + n) % n];
    const b = corners[i];
    const c = corners[(i + 1) % n];
    const l1 = Math.hypot(b.x - a.x, b.z - a.z);
    const l2 = Math.hypot(c.x - b.x, c.z - b.z);
    const d1 = [(b.x - a.x) / l1, (b.z - a.z) / l1];
    const d2 = [(c.x - b.x) / l2, (c.z - b.z) / l2];
    const cross = d1[0] * d2[1] - d1[1] * d2[0];
    const theta = Math.acos(clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1));
    if (!(b.r > 0) || theta < 0.02) {
      out.push({ x: b.x, z: b.z, item: b.item });
      continue;
    }
    const cap = Math.min(l1 * (a.r > 0 ? 0.5 : 1), l2 * (c.r > 0 ? 0.5 : 1));
    const t = Math.min(b.r * Math.tan(theta / 2), cap * 0.999);
    const R = t / Math.tan(theta / 2);
    const sgn = cross >= 0 ? 1 : -1;
    const p0 = [b.x - d1[0] * t, b.z - d1[1] * t];
    const cx = p0[0] + sgn * R * -d1[1];
    const cz = p0[1] + sgn * R * d1[0];
    const a0 = Math.atan2(p0[1] - cz, p0[0] - cx);
    const steps = Math.max(3, Math.ceil((R * theta) / 2.5));
    for (let s = 0; s <= steps; s++) {
      const ang = a0 + (sgn * theta * s) / steps;
      out.push({ x: cx + R * Math.cos(ang), z: cz + R * Math.sin(ang), item: b.item });
    }
  }
  return out;
}

function resample(poly, ds) {
  const n = poly.length;
  const cum = [0];
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const length = cum[n];
  const count = Math.round(length / ds);
  const step = length / count;
  const pts = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const s = k * step;
    while (seg < n - 1 && cum[seg + 1] <= s) seg++;
    const a = poly[seg];
    const b = poly[(seg + 1) % n];
    const len = cum[seg + 1] - cum[seg];
    const f = len > 0 ? (s - cum[seg]) / len : 0;
    pts.push({ s, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, item: a.item });
  }
  return { pts, length, step };
}

// Moving average over +-w samples, wrapping.
function average(v, w) {
  const n = v.length;
  const out = new Float64Array(n);
  let sum = 0;
  for (let k = -w; k <= w; k++) sum += v[((k % n) + n) % n];
  for (let i = 0; i < n; i++) {
    out[i] = sum / (2 * w + 1);
    sum += v[(i + w + 1) % n] - v[(((i - w) % n) + n) % n];
  }
  return out;
}

function limitGrade(y, gmax) {
  const n = y.length;
  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (let k = 0; k < 2 * n; k++) {
      const i = k % n;
      const j = (i + 1) % n;
      const lo = y[i] - gmax;
      const hi = y[i] + gmax;
      if (y[j] < lo) {
        y[j] = lo;
        changed = true;
      } else if (y[j] > hi) {
        y[j] = hi;
        changed = true;
      }
    }
    for (let k = 2 * n; k > 0; k--) {
      const i = k % n;
      const j = (i - 1 + n) % n;
      const lo = y[i] - gmax;
      const hi = y[i] + gmax;
      if (y[j] < lo) {
        y[j] = lo;
        changed = true;
      } else if (y[j] > hi) {
        y[j] = hi;
        changed = true;
      }
    }
    if (!changed) break;
  }
}

// Runs of true values in a closed array of at least minLen samples, grown by `grow` samples each side.
function runs(flag, minLen, grow) {
  const n = flag.length;
  const out = new Uint8Array(n);
  const start = flag.findIndex((f) => !f);
  if (start < 0) return out.fill(1);
  let i = 0;
  while (i < n) {
    const k = (start + i) % n;
    if (!flag[k]) {
      i++;
      continue;
    }
    let len = 0;
    while (i + len < n && flag[(start + i + len) % n]) len++;
    if (len >= minLen) for (let m = -grow; m < len + grow; m++) out[(((start + i + m) % n) + n) % n] = 1;
    i += len;
  }
  return out;
}

export function planRoad(land, spec) {
  const { items, width = 12, ds = 3, maxGrade = 0.09, window = 45, bridgeAbove = 7, tunnelBelow = 16, bankGain = 450, bankMax = 6, defaultR = 40 } = spec;
  const { pts, length, step } = resample(fillet(expand(items, defaultR)), ds);
  const n = pts.length;

  // ---- Flags per point (held from the item that set them) ----
  const held = [];
  let cur = { mode: 'auto', style: 'slab', gl: false, gr: false, grip: 1, lift: 0 };
  const widthItems = [];
  const itemS = new Array(items.length).fill(null);
  pts.forEach((p, i) => {
    if (itemS[p.item] === null) itemS[p.item] = p.s;
  });
  items.forEach((it, k) => {
    if (k === 0) cur = { mode: 'auto', style: 'slab', gl: false, gr: false, grip: 1, lift: 0 };
    for (const key of ['mode', 'style', 'gl', 'gr', 'grip', 'lift']) if (it[key] !== undefined) cur[key] = it[key];
    held.push({ ...cur });
    if (k === 0 || it.w !== undefined) widthItems.push({ s: itemS[k] ?? 0, w: it.w ?? width });
  });

  // ---- Ground height and vertical profile ----
  const nat = new Float64Array(n);
  pts.forEach((p, i) => (nat[i] = land.height(p.x, p.z)));
  // lift: metres the road is raised above the land from an item onward (flyovers); the ramp is eased by the grade limit.
  const target = Float64Array.from(nat, (v, i) => v + held[pts[i].item].lift);
  let y = average(target, Math.round(window / step));
  y = average(y, Math.round(window / step / 2));
  const gmax = maxGrade * step;
  limitGrade(y, gmax);
  y = average(y, 3);
  y = average(y, 3);
  limitGrade(y, gmax);

  // ---- Bridges and tunnels ----
  const manual = pts.map((p) => held[p.item].mode);
  const dev = (i) => y[i] - nat[i];
  const mode = new Array(n).fill('g');
  const bridge = runs(Array.from(y, (v, i) => (manual[i] === 'auto' || manual[i] === 'b') && dev(i) > bridgeAbove), Math.round(30 / step), Math.round(9 / step));
  const tunnel = runs(Array.from(y, (v, i) => (manual[i] === 'auto' || manual[i] === 't') && dev(i) < -tunnelBelow), Math.round(60 / step), Math.round(12 / step));
  for (let i = 0; i < n; i++) {
    if (manual[i] === 'b' || manual[i] === 't') mode[i] = manual[i];
    else if (manual[i] === 'auto') mode[i] = bridge[i] ? 'b' : tunnel[i] ? 't' : 'g';
  }
  // Decks and tunnel floors run straight between their ends.
  const spans = [];
  let i0 = mode.findIndex((m) => m === 'g');
  if (i0 < 0) i0 = 0;
  for (let k = 0; k < n; ) {
    const i = (i0 + k) % n;
    if (mode[i] === 'g') {
      k++;
      continue;
    }
    const m = mode[i];
    let len = 0;
    while (len < n && mode[(i + len) % n] === m) len++;
    const a = (i - 1 + n) % n;
    const b = (i + len) % n;
    for (let q = 0; q < len; q++) y[(i + q) % n] = y[a] + ((y[b] - y[a]) * (q + 1)) / (len + 1);
    let style = 'slab';
    for (let q = 0; q < len; q++) if (held[pts[(i + q) % n].item].style !== 'slab') style = held[pts[(i + q) % n].item].style;
    spans.push({ mode: m, i0: i, len, style, s0: pts[i].s, s1: pts[i].s + len * step });
    k += len;
  }
  limitGrade(y, gmax * 1.15);

  // ---- Heading, curvature, bank ----
  const heading = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    return Math.atan2(b.z - a.z, b.x - a.x);
  });
  const wrapA = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
  const curv = new Float64Array(n);
  for (let i = 0; i < n; i++) curv[i] = wrapA(heading[(i + 1) % n] - heading[(i - 1 + n) % n]) / (2 * step);
  const bank = average(curv, 4).map((k) => clamp(k * bankGain, -bankMax, bankMax));

  // ---- Width: held, then eased over the last 60 m before the next width item ----
  const wAt = (s) => {
    let k = widthItems.length - 1;
    for (let q = 0; q < widthItems.length; q++) if (widthItems[q].s > s) {
      k = q - 1;
      break;
    }
    const a = widthItems[(k + widthItems.length) % widthItems.length];
    const b = widthItems[(k + 1) % widthItems.length];
    const sb = b.s > a.s ? b.s : b.s + length;
    const ss = s >= a.s ? s : s + length;
    const taper = Math.min(60, (sb - a.s) * 0.5);
    return a.w + (b.w - a.w) * smooth((ss - (sb - taper)) / taper);
  };

  const control = pts.map((p, i) => {
    const h = held[p.item];
    return { x: p.x, z: p.z, y: y[i], mode: mode[i], bank: bank[i], w: wAt(p.s), gl: h.gl, gr: h.gr, grip: h.grip };
  });

  // ---- Report ----
  let minRadius = Infinity;
  let maxG = 0;
  let maxCut = 0;
  let maxFill = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs(curv[i]) > 1e-6) minRadius = Math.min(minRadius, 1 / Math.abs(curv[i]));
    maxG = Math.max(maxG, Math.abs(y[(i + 1) % n] - y[i]) / step);
    if (mode[i] === 'g') {
      maxCut = Math.max(maxCut, -dev(i));
      maxFill = Math.max(maxFill, dev(i));
    }
  }
  return { control, length, report: { length, minRadius, maxGrade: maxG, maxCut, maxFill, spans, count: n } };
}

// Horizontal outline only (no land needed): for menus.
export function outlineOf(spec, every = 12) {
  const { pts, length } = resample(fillet(expand(spec.items, spec.defaultR ?? 40)), 3);
  return { points: pts.filter((_, i) => i % every === 0).map((p) => [p.x, p.z]), length };
}

// Hairpin stacks that follow the land. The road keeps a constant grade; each leg ends where the land reaches the
// height the road has by then, so the earthworks stay small. Start at (x, z) with the first leg heading to toX.
// rising: the road climbs; dirZ: which way the stack advances in z; target: stop height. Returns corner items
// (the last hairpin pair is included: callers replace it with their own exit).
// With swap: true the legs run along z and the stack advances along x (dirZ then means dirX).
export function switchbacks(height, opts) {
  if (!opts.swap) return stack(height, opts);
  const out = stack((a, b) => height(b, a), { ...opts, x: opts.z, z: opts.x, toX: opts.toZ, limitZ: opts.limitX ?? null });
  return out.map((p) => ({ ...p, x: p.z, z: p.x }));
}

function stack(height, { x, z, toX, rising, dirZ, target, limitZ = null, grade = 0.085, radius = 18, maxLegs = 40 }) {
  const items = [];
  const sgn = rising ? 1 : -1;
  let y = height(x, z);
  let cx = x;
  let cz = z;
  let tx = toX;
  for (let k = 0; k < maxLegs; k++) {
    const yEnd = y + sgn * grade * Math.abs(tx - cx);
    let ze = cz;
    for (let d = 0; d < 500; d += 1) {
      ze = cz + dirZ * d;
      if (limitZ !== null && (ze - limitZ) * dirZ >= 0) {
        ze = limitZ;
        break;
      }
      const h = height(tx, ze);
      if (rising ? h >= yEnd : h <= yEnd) break;
    }
    items.push({ x: tx, z: ze, r: radius });
    y = yEnd + sgn * grade * Math.PI * radius;
    const zNext = ze + dirZ * (2 * radius + 2);
    items.push({ x: tx, z: zNext, r: radius });
    cz = zNext;
    const back = cx;
    cx = tx;
    tx = back;
    if ((rising ? y >= target : y <= target) || (limitZ !== null && Math.abs(ze - limitZ) < 1)) break;
  }
  return items;
}
