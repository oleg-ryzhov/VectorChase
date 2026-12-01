// Fjellvei: a Nordic fjord in winter at dusk. A shelf road above the water, a village, a spiral tunnel that
// climbs inside the mountain, forest roads, a frozen lake to cross on ice, then hairpins back down to the fjord.
import { erodedFbm, fbm, ridged, smoothstep } from '../terrain/noise.js';
import { soft, distToPoly, rim } from '../terrain/shapes.js';
import { switchbacks, outlineOf } from '../terrain/planner.js';
import { bridgePiers, pierColliders } from '../terrain/bridges.js';
import { scatterTrees, scatterRocks, placeHouses, churchColliders } from './props.js';

const HALF = 1536;
const SPIRAL = { cx: 420, cz: 500, r: 80 };
const LAKE = { x: -300, z: -250, r: 230, y: 158 };
const RIVER = [[-480, -600], [-480, 790]];

function base(x, z) {
  const wall = smoothstep(790, 430, z);
  let h = 160 * wall;
  if (z > 790) h = -70 * smoothstep(790, 900, z) + 320 * smoothstep(1020, 1320, z); // the fjord and its south shore
  h += 330 * smoothstep(-300, -1000, z) * (0.5 + 0.9 * ridged(x / 700, z / 700, 5, 31)); // mountains behind the plateau
  h += 150 * soft(Math.hypot(x - SPIRAL.cx, z - SPIRAL.cz), 230) * (z < 790 ? 1 : 0); // the mountain the spiral climbs in
  h -= 7 * soft(Math.hypot(x - LAKE.x, z - LAKE.z), LAKE.r + 20) * wall; // lake basin
  h -= 16 * soft(distToPoly(x, z, RIVER).d, 18) * (z < 780 ? wall : 0);
  const rough = 6 + 70 * smoothstep(-200, -900, z) + 28 * wall * (1 - wall) * 4;
  h += rough * 2 * erodedFbm(x / 420, z / 420, 8, 33) * (z < 790 ? 1 : 0.3);
  h += 2.2 * erodedFbm(x / 38, z / 38, 4, 35);
  return h + rim(x, z, HALF, 300, 380) * (z > 1000 ? 0.3 : 1);
}

function route() {
  const items = [{ x: -60, z: 750, r: 0, w: 12, mode: 'auto', gl: false, gr: false, grip: 0.9 }];
  items.push({ x: 340, z: 750, r: 60 }, { arc: { cx: SPIRAL.cx, cz: SPIRAL.cz, r: SPIRAL.r, a0: 180, a1: 900 }, mode: 't' });
  items.push({ x: 340, z: 400, r: 0, mode: 'auto' }, { x: 340, z: 60, r: 80, grip: 0.8 }, { x: 120, z: -180, r: 100 }, { x: -60, z: -250, r: 0, grip: 0.3 }, { x: -540, z: -250, r: 0, grip: 0.8 });
  items.push({ x: -800, z: -230, r: 120 }, { x: -720, z: 20, r: 80 }, { x: -720, z: 400, r: 40, w: 10 });
  const down = switchbacks(base, { x: -720, z: 400, toX: -980, rising: false, dirZ: 1, target: 8, limitZ: 735 });
  const end = down[down.length - 2];
  items.push(...down.slice(0, -2), { x: end.x, z: end.z, r: 40, w: 12 });
  items.push({ x: -640, z: 750, r: 60 }, { x: -520, z: 750, r: 0, style: 'arch' }, { x: -430, z: 750, r: 0, style: 'slab', w: 8.5, grip: 0.85 }, { x: -230, z: 750, r: 0, w: 12, grip: 0.9 });
  return items;
}

const ROUTE = { width: 12, maxGrade: 0.1, defaultR: 50, window: 40, bridgeAbove: 15 };
const NORD = { walls: [[0.62, 0.15, 0.12], [0.7, 0.2, 0.15], [0.9, 0.88, 0.8], [0.5, 0.3, 0.2]], roofs: [[0.15, 0.15, 0.17], [0.22, 0.2, 0.2]] };

export default function buildFjell() {
  const items = route();
  return {
    id: 'fjell',
    name: 'Fjellvei',
    kind: 'Winter fjord',
    blurb: 'A shelf road above the fjord, a spiral tunnel inside the mountain, forest, and a frozen lake to cross.',
    land: { size: HALF * 2, cell: 3, base },
    route: { items, ...ROUTE },
    outline: () => outlineOf({ items, defaultR: ROUTE.defaultR }),
    waterLevel: -0.5,
    iceBodies: [{ x: LAKE.x, z: LAKE.z, r: LAKE.r - 10, y: LAKE.y }],
    surfaceAt: (x, z, h) => (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 14 && h < LAKE.y + 3 ? { grip: 0.28, drag: 1.05 } : { grip: 0.62, drag: 1.7 }),
    theme: {
      kind: 'fjell', sky: [0x4a566d, 0xaeb7c6], fog: [0xaab3c2, 220, 2500], terrainSize: HALF * 2,
      ground: { low: 0xdde5ee, high: 0xf4f7fb, rock: 0x6f7178, snow: 0xffffff, snowLine: 40 }, water: 0x24394f,
    },
    populate({ track, world }) {
      const piers = bridgePiers(track, world);
      const village = placeHouses(world, track, { seed: 14, where: (p) => p.width < 9.6 && p.mode === 'g', gap: 4.5, spacing: 14, slope: 6 });
      village.houses.forEach((h) => (h.palette = NORD));
      const churchSpec = { cx: -230, cz: 690, yaw: 0, w: 12, d: 8, base: world.field.height(-230, 690), wallH: 7, roofH: 5, seed: 0 };
      const forest = scatterTrees(world, {
        seed: 15, step: 11, farStep: 30, treeline: 260, maxSlope: 0.75,
        density: (x, z) => (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 8 ? 0 : fbm(x / 200 + 5, z / 200, 3) > 0.38 ? 0.92 : 0.2),
        avoid: (x, z) => village.houses.some((h) => Math.hypot(h.cx - x, h.cz - z) < 9) || Math.hypot(x - churchSpec.cx, z - churchSpec.cz) < 16,
      });
      const rocks = scatterRocks(world, track, { seed: 16, count: 500 });
      return {
        buildings: village.houses, houses: village.houses, church: churchSpec, treeStyle: 'snowy', trees: forest.trees, rocks: rocks.rocks, piers,
        obstacles: [...pierColliders(piers), ...village.obstacles, ...churchColliders(churchSpec, churchSpec.base), ...forest.obstacles, ...rocks.obstacles],
      };
    },
  };
}
