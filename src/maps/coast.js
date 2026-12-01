// Costa Dorada: a Mediterranean coast at golden hour. Sea to the west, 70 m cliffs, headlands the road tunnels
// through, inlets it bridges, a harbour town on the way down, then terraced vineyards and olive hills inland.
import { erodedFbm, fbm, smoothstep } from '../terrain/noise.js';
import { soft, distToPoly } from '../terrain/shapes.js';
import { switchbacks, outlineOf } from '../terrain/planner.js';
import { bridgePiers, pierColliders } from '../terrain/bridges.js';
import { scatterTrees, scatterRocks, placeHouses } from './props.js';

const HALF = 1536;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const BAY_Z = 540;
const HEADLANDS = [[[-760, -560], [-330, -560]], [[-760, -100], [-330, -100]]];
const INLETS = [[[-800, -330], [-300, -330]], [[-800, 60], [-300, 60]]];
const RIDGE = [[300, -450], [900, -450]]; // the inland ridge the road tunnels through

const coastBase = (z) => -640 + 260 * (fbm(z / 600 + 3, 1.7, 3) - 0.5);
const coastX = (z) => coastBase(z);

const roadX = (z) => coastBase(z) + 125;

function base(x, z) {
  const h = base0(x, z);
  const town = smoothstep(240, 310, z) * (1 - smoothstep(650, 720, z));
  if (town <= 0) return h;
  // The hillside town sits on a wide bench cut into the cliff top, so houses can stand level.
  const d = x - coastX(z);
  const m = town * soft(Math.abs(x - roadX(z)), 95) * smoothstep(-5, 25, d);
  if (m <= 0) return h;
  let lvl = 0;
  for (let k = -2; k <= 2; k++) lvl += base0(roadX(z + k * 40), z + k * 40) / 5;
  return h + (lvl - h) * Math.min(1, 1.4 * m);
}

function base0(x, z) {
  const d = x - coastX(z);
  const k = 1;
  let h = d < -28 ? -35 * smoothstep(-28, -300, d) : 72 * k * smoothstep(-28, 14, d) + 0.06 * Math.max(0, d - 14) * (1 + 0.3 * k);
  const rough = 0.55 + 0.9 * fbm(x / 110 + 7, z / 110, 3);
  for (const line of HEADLANDS) h += 75 * soft(distToPoly(x, z, line).d, 115) * rough;
  h += 70 * soft(distToPoly(x, z, RIDGE).d, 130) * rough;
  for (const line of INLETS) {
    const q = distToPoly(x, z, line);
    const floor = -4 + 64 * smoothstep(80, 420, q.s);
    if (floor < h) h += (floor - h) * soft(q.d, 62);
  }
  const vin = 0.85 * smoothstep(-260, -120, x) * smoothstep(30, 60, h) * (1 - smoothstep(190, 250, h));
  const t = h / 5;
  h = h * (1 - vin) + vin * 5 * (Math.floor(t) + smoothstep(0.55, 1, t - Math.floor(t)));
  const inland = smoothstep(150, 500, d);
  h += (6 + 34 * smoothstep(100, 300, h) + 60 * inland) * 2 * erodedFbm(x / 420, z / 420, 8, 11) * (d > -28 ? 1 : 0.2);
  h += 22 * inland * Math.sin(x / 190) * Math.sin(z / 230 + 1.3);
  h += 1.2 * erodedFbm(x / 35, z / 35, 4, 13);
  const edge = Math.min(HALF - x, z + HALF, HALF - z);
  return h + 380 * Math.pow(1 - smoothstep(0, 300, edge), 2);
}

function route() {
  const items = [{ x: roadX(-700), z: -700, r: 0, w: 12, mode: 'auto', gl: false, gr: false, grip: 1 }];
  for (let z = -620; z <= 650; z += 90) {
    const it = { x: roadX(z), z, r: 90 };
    if (z === 280) Object.assign(it, { w: 8.5, grip: 0.9 }); // the hillside town: narrow, cobbled
    if (z === 640) Object.assign(it, { w: 12, grip: 1 });
    if (z === -440 || z === -80) it.style = 'arch'; // the two inlet bridges are stone arches
    if (z === -170 || z === 190) it.style = 'slab';
    items.push(it);
  }
  items.push(
    { x: roadX(720) + 20, z: 740, r: 80 },
    { x: 20, z: 800, r: 120 },
    { x: 240, z: 690, r: 140 },
    { x: 470, z: 780, r: 140 },
    { x: 600, z: 560, r: 130 },
    { x: 470, z: 250, r: 140 },
    { x: 610, z: -60, r: 140 },
    { x: 480, z: -330, r: 140 },
    { x: 560, z: -600, r: 140, style: 'arch' },
    { x: 330, z: -770, r: 130 },
    { x: roadX(-800), z: -790, r: 90 }
  );
  return items;
}

const ROUTE = { width: 12, maxGrade: 0.1, defaultR: 40, window: 40, bridgeAbove: 11 };
const MED = { walls: [[0.93, 0.9, 0.82], [0.9, 0.78, 0.55], [0.85, 0.62, 0.45], [0.95, 0.95, 0.92]], roofs: [[0.65, 0.3, 0.2], [0.7, 0.35, 0.22]] };

export default function buildCoast() {
  const items = route();
  return {
    id: 'coast',
    name: 'Costa Dorada',
    kind: 'Coast road',
    blurb: 'Cliff road over the sea, tunnels through headlands, bridges over inlets and a tight harbour town.',
    land: { size: HALF * 2, cell: 3, base },
    route: { items, ...ROUTE },
    outline: () => outlineOf({ items }),
    waterLevel: 0,
    surfaceAt: (x, z, h) => (h < 3.5 ? { grip: 0.8, drag: 1.7 } : { grip: 0.72, drag: 1.5 }),
    theme: {
      kind: 'coast', sky: [0x4d8fd6, 0xf3d9b0], fog: [0xe9dcc4, 600, 3600], terrainSize: HALF * 2,
      ground: { low: 0x77833f, high: 0xb0a068, rock: 0xbfa985, dry: 0xc2b07a }, water: 0x1f7aa6,
    },
    populate({ track, world }) {
      const piers = bridgePiers(track, world);
      const town = placeHouses(world, track, { seed: 7, where: (p) => p.width < 9.5 && p.mode === 'g', gap: 4.5, spacing: 13, slope: 9 });
      town.houses.forEach((h) => (h.palette = MED));
      const trees = scatterTrees(world, {
        seed: 8,
        step: 14,
        treeline: 230,
        maxSlope: 0.6,
        density: (x, z) => (fbm(x / 160 + 9, z / 160, 3) > 0.5 ? 0.85 : 0.1),
        avoid: (x, z) => town.houses.some((h) => Math.hypot(h.cx - x, h.cz - z) < 9),
      });
      const rocks = scatterRocks(world, track, { seed: 9, count: 500 });
      const lh = { x: -700, z: -560, y: world.field.height(-700, -560), r0: 4.5, r1: 3, h: 26 };
      return {
        buildings: town.houses, houses: town.houses, treeStyle: 'olive', trees: trees.trees, rocks: rocks.rocks, piers,
        cylinders: [{ ...lh, color: 0xf2efe6, band: 0xc0392b }],
        obstacles: [...pierColliders(piers), ...town.obstacles, ...trees.obstacles, ...rocks.obstacles, { cx: lh.x, cz: lh.z, r: lh.r0, top: lh.y + lh.h + 4 }],
      };
    },
  };
}
