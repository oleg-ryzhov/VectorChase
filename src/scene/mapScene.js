// Builds everything you see for a prepared map: roads, walls, bridges, tunnels, terrain, water, sky and scenery.
import * as THREE from 'three';
import { Mesher } from './mesher.js';
import { buildTerrainMesh } from '../track/terrainMesh.js';
import { WALL_GAP, WALL_HEIGHT } from '../track/world.js';
import { createTunnelCutter } from '../track/tunnelCut.js';
import { buildFieldTerrain } from './fieldTerrain.js';
import { bridgePiers, BRIDGE_DEPTH as DECK } from '../terrain/bridges.js';
import { chalet, church, block } from './buildings.js';

const TILE = 20; // m of road per texture repeat
const TUNNEL_WALL = 3.4; // m
const BRIDGE_DEPTH = 1.3; // m of deck under the road
const PILLAR_EVERY = 24; // m

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roadTexture(night) {
  const r = rng(7);
  return makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = night ? '#2b2e38' : '#3d4048';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(40 + r() * 40);
      g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    g.fillStyle = '#e8e8e8'; // edge lines
    g.fillRect(8, 0, 6, h);
    g.fillRect(w - 14, 0, 6, h);
    g.fillStyle = '#f2f2f2'; // dashed centre line
    g.fillRect(w / 2 - 3, 0, 6, h * 0.4);
  });
}

function checkerTexture() {
  return makeCanvas(128, 32, (g) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  });
}

// Window textures for buildings: 8 x 8 windows per tile.
function facadeTextures() {
  const r = rng(11);
  const lit = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) lit.push(r() < 0.45 ? ['#ffd98a', '#dfe8ff', '#6fe3ff', '#ff6fd8'][Math.floor(r() * 4)] : null);
  const draw = (emit) => (g, w) => {
    g.fillStyle = emit ? '#000' : '#10141f';
    g.fillRect(0, 0, w, w);
    lit.forEach((c, i) => {
      g.fillStyle = emit ? c ?? '#000' : '#1c2740';
      g.fillRect((i % 8) * 32 + 6, Math.floor(i / 8) * 32 + 6, 20, 20);
    });
  };
  return { map: makeCanvas(256, 256, draw(false)), emissive: makeCanvas(256, 256, draw(true)) };
}

const hex = (h) => new THREE.Color(h);

const DRAW_DISTANCE = 2200; // m: props farther than this are skipped

export function buildMapScene(prepared) {
  const { config, track, world, obstacles } = prepared;
  const theme = config.theme;
  const group = new THREE.Group();
  const { points: pts, width, spacing } = track;
  const n = pts.length;
  const hw = width / 2;
  const hwAt = pts.map((p) => p.width / 2); // roads can change width
  const night = !!theme.night;
  const tanB = pts.map((p) => Math.tan(p.bank));
  const at = (i, o, h = 0) => {
    const p = pts[i];
    return [p.x + p.nx * o, p.y - o * tanB[i] + h, p.z + p.nz * o];
  };
  const wrap = (i) => (i + 1) % n;
  const add = (mesh, shadow = false) => {
    mesh.receiveShadow = shadow;
    group.add(mesh);
    return mesh;
  };
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(night), roughness: 0.9, side: THREE.DoubleSide });

  // ---- Road ----
  const road = new Mesher();
  for (let i = 0; i < n; i++) {
    const j = wrap(i);
    const va = pts[i].s / TILE;
    const vb = (pts[i].s + spacing) / TILE;
    road.quad(at(i, hwAt[i]), at(i, -hwAt[i]), at(j, -hwAt[j]), at(j, hwAt[j]), [[0, va], [1, va], [1, vb], [0, vb]]);
  }
  add(new THREE.Mesh(road.geometry(), roadMat), true);

  // Start line.
  const start = new Mesher();
  const along = (o, k) => {
    const p = pts[0];
    return [p.x + p.nx * o + p.tx * k, p.y - o * tanB[0] + p.grade * k + 0.03, p.z + p.nz * o + p.tz * k];
  };
  start.quad(along(hwAt[0], -2), along(-hwAt[0], -2), along(-hwAt[0], 2), along(hwAt[0], 2), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const startTex = checkerTexture();
  startTex.repeat.set(Math.max(1, Math.round((2 * hwAt[0]) / 3.5)), 1);
  add(new THREE.Mesh(start.geometry(), new THREE.MeshBasicMaterial({ map: startTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));

  // ---- Walls (with gaps where the map has them) ----
  const wallColors = (theme.kind === 'city' ? [[0.1, 0.9, 1], [1, 0.2, 0.8]] : theme.kind === 'oval' ? [[0.95, 0.95, 0.95], [0.15, 0.3, 0.8]] : theme.kind === 'alpine' || theme.kind === 'coast' ? [[0.62, 0.6, 0.56], [0.52, 0.5, 0.47]] : theme.kind === 'harbor' ? [[0.74, 0.74, 0.77], [0.58, 0.58, 0.62]] : theme.kind === 'fjell' ? [[0.8, 0.82, 0.85], [0.6, 0.62, 0.66]] : theme.kind === 'mesa' ? [[0.7, 0.45, 0.32], [0.6, 0.38, 0.27]] : [[0.85, 0.85, 0.85], [0.75, 0.2, 0.18]]);
  const walls = new Mesher({ colors: true });
  for (let i = 0; i < n; i++) {
    const j = wrap(i);
    const col = wallColors[Math.floor(pts[i].s / 6) % 2];
    for (const side of [1, -1]) {
      if (side > 0 ? pts[i].gr : pts[i].gl) continue;
      if (world.field && pts[i].mode === 'g') continue; // open country: no rails beside ground roads
      const iI = side * (hwAt[i] + WALL_GAP);
      const iJ = side * (hwAt[j] + WALL_GAP);
      const oI = iI + side * 0.5;
      const oJ = iJ + side * 0.5;
      walls.quad(at(i, iI, 0), at(j, iJ, 0), at(j, iJ, WALL_HEIGHT), at(i, iI, WALL_HEIGHT), undefined, col);
      walls.quad(at(i, iI, WALL_HEIGHT), at(j, iJ, WALL_HEIGHT), at(j, oJ, WALL_HEIGHT), at(i, oI, WALL_HEIGHT), undefined, col);
      walls.quad(at(i, oI, WALL_HEIGHT), at(j, oJ, WALL_HEIGHT), at(j, oJ, 0), at(i, oI, 0), undefined, col);
    }
  }
  const wallMat = theme.kind === 'city'
    ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  add(new THREE.Mesh(walls.geometry(), wallMat));

  // ---- Kerbs on the inside of fast corners (circuits only) ----
  if (theme.kind === 'circuit') {
    const kerbs = new Mesher({ colors: true });
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      if (Math.abs(a.curvature) < 0.004 || a.mode !== 'g') continue;
      const side = a.curvature > 0 ? 1 : -1;
      const j = wrap(i);
      const col = Math.floor(a.s / 3) % 2 ? [0.85, 0.12, 0.1] : [0.95, 0.95, 0.95];
      kerbs.quad(at(i, side * (hw - 0.1), 0.03), at(j, side * (hw - 0.1), 0.03), at(j, side * (hw + 1.1), 0.03), at(i, side * (hw + 1.1), 0.03), undefined, col);
    }
    if (!kerbs.empty) add(new THREE.Mesh(kerbs.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
  }

  // ---- Bridges: deck, side faces and pillars ----
  const concrete = new Mesher();
  const stoneMat = new THREE.MeshStandardMaterial({ color: night ? 0x3a3d48 : 0x9a9a96, roughness: 0.95, side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) {
    if (pts[i].mode !== 'b') continue;
    const j = wrap(i);
    for (const side of [1, -1]) concrete.quad(at(i, side * hwAt[i], 0), at(j, side * hwAt[j], 0), at(j, side * hwAt[j], -DECK), at(i, side * hwAt[i], -DECK));
    concrete.quad(at(i, hwAt[i], -DECK), at(i, -hwAt[i], -DECK), at(j, -hwAt[j], -DECK), at(j, hwAt[j], -DECK));
  }
  // Steel truss bridges: top chords, verticals and diagonals standing up from the deck edge.
  const plate = (a, b, c, d) => {
    concrete.quad(a, b, c, d);
    concrete.quad(d, c, b, a);
  };
  for (let i = 0; i < n; i++) {
    if (pts[i].mode !== 'b' || pts[i].style !== 'truss') continue;
    const j = wrap(i);
    for (const side of [1, -1]) {
      const o = side * (hwAt[i] - 0.3);
      const o2 = side * (hwAt[j] - 0.3);
      plate(at(i, o, 6), at(j, o2, 6), at(j, o2, 6.8), at(i, o, 6.8)); // top chord
      plate(at(i, o, 0), at(j, o2, 0), at(j, o2, 0.7), at(i, o, 0.7)); // bottom chord
      if (i % 4 === 0) {
        const k = Math.min(n - 1, i + 3);
        const dir = (i / 4) % 2 === 0 ? 1 : -1;
        const from = dir > 0 ? i : k;
        const to = dir > 0 ? k : i;
        plate(at(from, o, 0.3), at(from, o, 1), at(to, o, 6.8), at(to, o, 6.1)); // diagonal
      }
    }
  }
  const piers = bridgePiers(track, world);
  for (const p of piers) concrete.box(p.x, p.y0, p.z, p.hx * 2, p.y1 - p.y0, p.hz * 2, p.yaw);
  // Stone viaducts: spandrel walls over round arches between the piers.
  for (let k = 0; k < piers.length - 1; k++) {
    const A = piers[k];
    const B = piers[k + 1];
    if (A.style !== 'arch' || B.i - A.i > 14 || B.i < A.i) continue;
    const span = (B.i - A.i) * spacing;
    const R = Math.min(span / 2, Math.max(2, Math.min(A.y1 - A.y0, B.y1 - B.y0) - 4) * 0.75);
    const steps = 10;
    const hwA = hwAt[A.i] - 0.15;
    const yAt = (t) => -DECK - 1 - R * (1 - Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)));
    for (let q = 0; q < steps; q++) {
      const ia = A.i + Math.round(((B.i - A.i) * q) / steps);
      const ib = A.i + Math.round(((B.i - A.i) * (q + 1)) / steps);
      const ya = yAt(q / steps);
      const yb = yAt((q + 1) / steps);
      for (const side of [1, -1]) concrete.quad(at(ia, side * hwA, ya), at(ib, side * hwA, yb), at(ib, side * hwA, -DECK), at(ia, side * hwA, -DECK));
      concrete.quad(at(ia, hwA, ya), at(ia, -hwA, ya), at(ib, -hwA, yb), at(ib, hwA, yb));
    }
  }
  if (!concrete.empty) add(new THREE.Mesh(concrete.geometry(), stoneMat));

  // ---- Tunnels: arched liner, lights and portal frames ----
  const liner = new Mesher();
  const frames = new Mesher();
  const lights = new Mesher();
  const Wmax = Math.max(...hwAt) + WALL_GAP + 0.4;
  const ring = (i, extra = 0) => {
    const W = hwAt[i] + WALL_GAP + 0.4;
    const w = W + extra;
    const wh = TUNNEL_WALL + extra;
    const ah = W * 0.5 + extra * 0.6;
    const out = [at(i, -w, 0), at(i, -w, wh)];
    for (let k = 1; k < 12; k++) {
      const t = (Math.PI * k) / 12;
      out.push(at(i, -w * Math.cos(t), wh + ah * Math.sin(t)));
    }
    out.push(at(i, w, wh), at(i, w, 0));
    return out;
  };
  const strip = (m, ra, rb) => {
    for (let k = 0; k < ra.length - 1; k++) m.quad(ra[k], ra[k + 1], rb[k + 1], rb[k]);
  };
  for (let i = 0; i < n; i++) {
    if (pts[i].mode !== 't') continue;
    const j = wrap(i);
    strip(liner, ring(i), ring(j));
    if (i % 4 === 0) {
      const c = ring(i)[7];
      lights.box(c[0], c[1] - 0.35, c[2], 3, 0.15, 1, Math.atan2(pts[i].tz, pts[i].tx));
    }
    if (pts[(i - 1 + n) % n].mode !== 't') strip(frames, ring(i), ring(i, 3.5));
    if (pts[j].mode !== 't') strip(frames, ring(j), ring(j, 3.5));
  }
  // A rock hull around the liner: where the mountain is cut away at a portal, rock shows instead of sky.
  const hull = new Mesher();
  for (let i = 0; i < n; i++) {
    if (pts[i].mode === 't') strip(hull, ring(i, 0.9), ring(wrap(i), 0.9));
  }
  if (!hull.empty) add(new THREE.Mesh(hull.geometry(), new THREE.MeshStandardMaterial({ color: theme.ground?.rock ?? 0x7b7468, roughness: 1, side: THREE.DoubleSide })));
  if (!liner.empty) {
    add(new THREE.Mesh(liner.geometry(), new THREE.MeshStandardMaterial({ color: 0x6a6e76, roughness: 0.9, side: THREE.DoubleSide })));
    add(new THREE.Mesh(frames.geometry(), new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.95, side: THREE.DoubleSide })));
    add(new THREE.Mesh(lights.geometry(), new THREE.MeshBasicMaterial({ color: 0xfff2c8 })));
  }

  // ---- Terrain and water ----
  const center = config.center ?? { x: 0, z: 0 };
  const inTube = createTunnelCutter(pts, { halfWidth: Wmax, wallH: TUNNEL_WALL });
  if (world.field) group.add(buildFieldTerrain(world, theme, { inTube, tunnelPoints: pts.filter((p) => p.mode === 't'), quality: theme.quality ?? 2 }));
  else add(buildTerrainMesh(world, theme, center, inTube), true);
  if (Number.isFinite(world.waterLevel)) {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(world.field ? 16000 : theme.terrainSize, world.field ? 16000 : theme.terrainSize),
      new THREE.MeshStandardMaterial({ color: theme.water ?? 0x1d5a8c, transparent: true, opacity: 0.88, roughness: 0.15, metalness: 0.2 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(center.x, world.waterLevel, center.z);
    group.add(water);
  }

  for (const b of config.waterBodies ?? []) {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(b.r + 14, 48), new THREE.MeshStandardMaterial({ color: theme.water ?? 0x1d5a8c, transparent: true, opacity: 0.9, roughness: 0.12, metalness: 0.2 }));
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(b.x, b.y, b.z);
    group.add(lake);
  }

  for (const b of config.iceBodies ?? []) {
    const ice = new THREE.Mesh(new THREE.CircleGeometry(b.r, 48), new THREE.MeshStandardMaterial({ color: 0xcfe3f0, roughness: 0.15, metalness: 0.1 }));
    ice.rotation.x = -Math.PI / 2;
    ice.position.set(b.x, b.y, b.z);
    group.add(ice);
  }

  // ---- Houses, churches, trees and rocks from the map (all of them are solid too) ----
  const props = prepared.props ?? {};
  if (props.houses?.length || props.church || props.blocks?.length || props.lots?.length) {
    const hm = new Mesher({ colors: true });
    for (const b of props.blocks ?? []) hm.box(b.cx, b.y0, b.cz, b.w, b.h, b.d, b.yaw ?? 0, b.color);
    for (const h of props.houses ?? []) chalet(hm, h);
    for (const l of props.lots ?? []) block(hm, l);
    if (props.church) church(hm, props.church);
    add(new THREE.Mesh(hm.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })), true);
  }
  // Trees, rocks and lamps are split into 160 m cells, each its own InstancedMesh with its own bounds, so the
  // camera only draws the cells in front of it (one big instanced mesh is always drawn whole).
  const CELL = 160;
  const cells = [];
  const instanced = (list, parts, scaleY) => {
    if (!list?.length) return;
    const buckets = new Map();
    for (const t of list) {
      const key = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(t);
    }
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const rr = rng(77);
    for (const items of buckets.values()) {
      const meshes = parts.map((part) => new THREE.InstancedMesh(part.geometry, part.material, items.length));
      items.forEach((t, k) => {
        e.set(0, rr() * Math.PI * 2, 0);
        m4.compose(v.set(t.x, t.y, t.z), q.setFromEuler(e), sc.set(t.s, t.s * scaleY, t.s));
        const tone = rr();
        meshes.forEach((mesh, i) => {
          mesh.setMatrixAt(k, m4);
          if (parts[i].tint) mesh.setColorAt(k, parts[i].tint(tone));
        });
      });
      let cx = 0;
      let cz = 0;
      for (const t of items) {
        cx += t.x / items.length;
        cz += t.z / items.length;
      }
      meshes.forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere(); // lets the camera skip cells that are out of view
        mesh.frustumCulled = true;
        group.add(mesh);
        cells.push({ mesh, cx, cz });
      });
    }
  };
  const TREES = {
    spruce: [
      { geometry: new THREE.CylinderGeometry(0.3, 0.45, 3, 4).translate(0, 1.5, 0), material: new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 1 }) },
      { geometry: new THREE.ConeGeometry(2.5, 9, 6).translate(0, 7, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.31 + t * 0.05, 0.45, 0.15 + t * 0.1) },
    ],
    olive: [
      { geometry: new THREE.CylinderGeometry(0.25, 0.4, 2.6, 5).translate(0, 1.3, 0), material: new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1 }) },
      { geometry: new THREE.IcosahedronGeometry(2.6, 0).scale(1, 0.75, 1).translate(0, 3.6, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.22 + t * 0.06, 0.28, 0.3 + t * 0.12) },
    ],
    cypress: [
      { geometry: new THREE.CylinderGeometry(0.25, 0.4, 2, 4).translate(0, 1, 0), material: new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 }) },
      { geometry: new THREE.ConeGeometry(1.4, 12, 6).translate(0, 7, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.33, 0.4, 0.12 + t * 0.08) },
    ],
    shrub: [
      { geometry: new THREE.IcosahedronGeometry(1.4, 0).scale(1, 0.6, 1).translate(0, 0.7, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.15 + t * 0.07, 0.3, 0.3 + t * 0.12) },
    ],
    snowy: [
      { geometry: new THREE.CylinderGeometry(0.3, 0.45, 3, 4).translate(0, 1.5, 0), material: new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 }) },
      { geometry: new THREE.ConeGeometry(2.5, 9, 6).translate(0, 7, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.36, 0.2 + t * 0.1, 0.3 + t * 0.4) },
    ],
  };
  instanced(props.trees, TREES[props.treeStyle ?? 'spruce'], 1);
  for (const c of props.cylinders ?? []) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(c.r1, c.r0, c.h, 16).translate(0, c.h / 2, 0), new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.8 }));
    body.position.set(c.x, c.y - 1, c.z);
    group.add(body);
    if (c.band) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(c.r1 * 1.01 + (c.r0 - c.r1) * 0.55, c.r1 * 1.01 + (c.r0 - c.r1) * 0.7, c.h * 0.16, 16), new THREE.MeshStandardMaterial({ color: c.band, roughness: 0.8 }));
      band.position.set(c.x, c.y - 1 + c.h * 0.62, c.z);
      group.add(band);
    }
    const top = new THREE.Mesh(new THREE.ConeGeometry(c.r1 * 1.5, 3.4, 16).translate(0, 1.7, 0), new THREE.MeshStandardMaterial({ color: 0x333840, roughness: 0.7 }));
    top.position.set(c.x, c.y - 1 + c.h, c.z);
    group.add(top);
  }
  instanced(props.lamps, [
    { geometry: new THREE.CylinderGeometry(0.1, 0.16, 8, 6).translate(0, 4, 0), material: new THREE.MeshStandardMaterial({ color: 0x40444c, roughness: 0.8 }) },
    { geometry: new THREE.SphereGeometry(0.42, 8, 6).translate(0, 8.2, 0), material: new THREE.MeshBasicMaterial({ color: 0xffe2a8 }) },
  ], 1);
  instanced(props.rocks, [
    { geometry: new THREE.DodecahedronGeometry(1, 0).translate(0, 0.55, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.08, 0.06, 0.32 + t * 0.2) },
  ], 0.7);

  // ---- Buildings, lamps and towers (city) ----
  if (theme.kind === 'city') {
    const tex = facadeTextures();
    const city = new Mesher();
    for (const b of prepared.buildings) city.building(b.x0, b.x1, b.z0, b.z1, 0, b.top);
    for (const o of obstacles) if (o.top >= 100 && !prepared.buildings.includes(o)) city.building(o.x0, o.x1, o.z0, o.z1, o.bottom ?? 0, o.top);
    add(new THREE.Mesh(city.geometry(), new THREE.MeshStandardMaterial({ map: tex.map, emissive: 0xffffff, emissiveMap: tex.emissive, emissiveIntensity: 1.3, roughness: 0.5, metalness: 0.3 })));
    const lampPositions = [];
    const poles = new Mesher();
    for (let i = 0; i < n; i += 7) {
      if (pts[i].mode === 't') continue;
      const side = (i / 7) % 2 ? 1 : -1;
      const o = side * (hw + 1.6);
      const base = at(i, o, 0);
      poles.box(base[0], base[1], base[2], 0.25, 5.5, 0.25);
      lampPositions.push([base[0], base[1] + 5.6, base[2]]);
    }
    add(new THREE.Mesh(poles.geometry(), new THREE.MeshStandardMaterial({ color: 0x222633 })));
    const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe3a0 }), lampPositions.length);
    const m4 = new THREE.Matrix4();
    lampPositions.forEach((p, k) => lamps.setMatrixAt(k, m4.setPosition(p[0], p[1], p[2])));
    group.add(lamps);
  }

  // ---- Grandstands (circuits and ovals) ----
  if (theme.stands || theme.kind === 'oval') {
    const stands = new Mesher({ colors: true });
    const r = rng(5);
    const step = Math.round(14 / spacing);
    for (let i = 0; i < n; i += step) {
      const p = pts[i];
      const near = theme.kind === 'oval' ? Math.abs(p.curvature) < 1e-4 : p.s > track.length - 320 || p.s < 120;
      if (!near || p.mode !== 'g') continue;
      const yaw = Math.atan2(p.tz, p.tx);
      const base = Math.min(...[at(i, hw + 14)[1], world.terrainHeight(...[at(i, hw + 14)[0], at(i, hw + 14)[2]])]);
      for (let tier = 0; tier < 3; tier++) {
        const o = hw + 14 + tier * 3.5;
        const c = at(i, o);
        const col = [[0.8, 0.15, 0.15], [0.15, 0.3, 0.8], [0.9, 0.9, 0.9]][Math.floor(r() * 3)];
        stands.box(c[0], base, c[2], 13.5, 2.6 * (tier + 1), 3.5, yaw, col);
      }
    }
    if (!stands.empty) add(new THREE.Mesh(stands.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
  }

  // ---- Trees, cacti and rocks ----
  const r = rng(99);
  const spot = (clearance) => {
    for (let tries = 0; tries < 40; tries++) {
      const x = center.x + (r() - 0.5) * theme.terrainSize * 0.92;
      const z = center.z + (r() - 0.5) * theme.terrainSize * 0.92;
      if (world.roadDistance(x, z) < clearance) continue;
      const y = world.terrainHeight(x, z);
      if (y < (Number.isFinite(world.waterLevel) ? world.waterLevel + 3 : -1e9)) continue;
      if (Math.abs(world.terrainHeight(x + 3, z) - y) > 2.5 || Math.abs(world.terrainHeight(x, z + 3) - y) > 2.5) continue;
      return [x, y, z];
    }
    return null;
  };
  // Places count objects; every part (trunk, crown...) shares the same positions.
  const scatter = (count, parts, clearance, scaleRange, accept = () => true) => {
    const meshes = parts.map((part) => new THREE.InstancedMesh(part.geometry, part.material, count));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    let used = 0;
    for (let k = 0; k < count; k++) {
      const p = spot(clearance);
      if (!p || !accept(p)) continue;
      const s = scaleRange[0] + r() * (scaleRange[1] - scaleRange[0]);
      e.set(0, r() * Math.PI * 2, 0);
      m.compose(v.set(p[0], p[1], p[2]), q.setFromEuler(e), sc.set(s, s * (0.8 + r() * 0.5), s));
      const t = r();
      meshes.forEach((mesh, i) => {
        mesh.setMatrixAt(used, m);
        if (parts[i].tint) mesh.setColorAt(used, parts[i].tint(t));
      });
      used++;
    }
    meshes.forEach((mesh) => {
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      group.add(mesh);
    });
  };
  if (theme.trees) {
    const snowLine = theme.ground.snowLine ?? Infinity;
    scatter(
      theme.trees,
      [
        { geometry: new THREE.CylinderGeometry(0.35, 0.5, 3, 5).translate(0, 1.5, 0), material: new THREE.MeshStandardMaterial({ color: 0x4a3322, roughness: 1 }) },
        { geometry: new THREE.ConeGeometry(2.4, 7, 7).translate(0, 6, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.3 + t * 0.06, 0.5, 0.18 + t * 0.12) },
      ],
      22, [0.9, 1.6], (p) => p[1] < snowLine * 0.8
    );
  }
  if (theme.cactus) {
    scatter(theme.cactus, [{ geometry: new THREE.CylinderGeometry(0.4, 0.5, 3.6, 6).translate(0, 1.8, 0), material: new THREE.MeshStandardMaterial({ color: 0x4d7a3a, roughness: 1 }) }], 16, [0.8, 1.5]);
    scatter(260, [{ geometry: new THREE.DodecahedronGeometry(2.2).translate(0, 1, 0), material: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), tint: (t) => new THREE.Color().setHSL(0.04 + t * 0.03, 0.5, 0.3 + t * 0.12) }], 14, [0.7, 2.4]);
  }

  // ---- Sky ----
  const sky = new THREE.SphereGeometry(5000, 24, 14);
  const top = hex(theme.sky[0]);
  const horizon = hex(theme.sky[1]);
  const skyColors = [];
  const c = new THREE.Color();
  const pos = sky.getAttribute('position');
  for (let v = 0; v < pos.count; v++) {
    c.copy(horizon).lerp(top, Math.pow(Math.max(0, pos.getY(v) / 5000), 0.55));
    skyColors.push(c.r, c.g, c.b);
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(skyColors, 3));
  const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);
  const follow = [dome];
  if (night) {
    const sr = rng(3);
    const starPos = [];
    for (let k = 0; k < 1400; k++) {
      const a = sr() * Math.PI * 2;
      const y = 0.05 + sr() * 0.95;
      const rr = Math.sqrt(1 - y * y);
      starPos.push(Math.cos(a) * rr * 4500, y * 4500, Math.sin(a) * rr * 4500);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, fog: false, depthWrite: false }));
    stars.frustumCulled = false;
    group.add(stars);
    follow.push(stars);
  }

  return {
    group,
    lights: {
      hemi: night ? { sky: 0x5a6ab8, ground: 0x15161f, intensity: 0.6 } : { sky: 0xffffff, ground: 0x334455, intensity: 1.0 },
      sun: night ? { color: 0x8fa0ff, intensity: 0.8 } : { color: 0xfff3dc, intensity: 2.0 },
      dir: theme.sunDir ?? [0.5, 0.8, 0.35],
      headlights: night,
    },
    // Keeps the sky centred on the camera.
    update(focus) {
      for (const o of follow) o.position.copy(focus);
      // Cells beyond the fog are not worth a draw call.
      for (const c of cells) c.mesh.visible = (c.cx - focus.x) ** 2 + (c.cz - focus.z) ** 2 < DRAW_DISTANCE ** 2;
    },
    dispose() {
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) {
          m.map?.dispose();
          m.emissiveMap?.dispose();
          m.dispose();
        }
      });
    },
  };
}
