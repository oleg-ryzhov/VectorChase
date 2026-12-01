// Passo delle Aquile: an alpine pass. Land first (valley, headwall, plateau lake, rock spur, gorge, high peaks),
// then the road: village, ten hairpins up the headwall, lake shore, a tunnel through the spur, a viaduct over the
// gorge, and a long descent down the east wall back to the valley.
import { erodedFbm, ridged, smoothstep } from '../terrain/noise.js';
import { soft, distToPoly, rim } from '../terrain/shapes.js';
import { switchbacks, outlineOf } from '../terrain/planner.js';
import { fbm } from '../terrain/noise.js';
import { bridgePiers, pierColliders } from '../terrain/bridges.js';
import { scatterTrees, scatterRocks, placeHouses, churchColliders } from './props.js';

const HALF = 1536;
const PH = 170; // plateau height above the valley
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const wallT = (z) => {
  const t = clamp01((760 - z) / 420);
  return 0.6 * t + 0.4 * t * t * (3 - 2 * t);
};
const SPUR = [[700, -480], [700, 40]];
const GORGE = [[1080, -700], [1080, 30]];
const LAKE = { x: 300, z: -90, r: 190 };

function base(x, z) {
  const wall = wallT(z);
  let h = PH * wall + 3 + (x + HALF) * 0.0014;
  h -= 10 * soft(Math.abs(z - 980), 36); // river channel
  h += 300 * smoothstep(1260, 1520, z) * (0.55 + 0.8 * ridged(x / 650, z / 650, 5, 3)); // south wall (out of reach)
  h += 330 * smoothstep(-330, -1100, z) * (0.5 + 0.9 * ridged(x / 700, z / 700, 5, 5)); // peaks behind the plateau
  h -= 34 * soft(Math.hypot(x - LAKE.x, z - LAKE.z), 235) * wall; // lake basin
  h += 135 * soft(distToPoly(x, z, SPUR).d, 175) * wall; // the rock spur the tunnel goes through
  h -= 78 * soft(distToPoly(x, z, GORGE).d, 80) * wall; // the gorge
  const rough = 9 + 150 * smoothstep(-300, -800, z) + 120 * smoothstep(1300, 1500, z);
  h += rough * 2 * erodedFbm(x / 450, z / 450, 8, 7);
  h += 2.5 * erodedFbm(x / 40, z / 40, 4, 9);
  return h + rim(x, z, HALF, 300, 380);
}

function route() {
  const items = [{ x: -600, z: 850, r: 0, w: 12, mode: 'auto', gl: false, gr: false, grip: 1 }];
  const xw = -150;
  const xe = -2;
  items.push({ x: xw, z: 850, r: 40 }, { x: xw, z: 760, r: 40 });
  // Ten-odd hairpins up the headwall, each leg ending where the land meets the road.
  const up = switchbacks(base, { x: xw, z: 760, toX: xe, rising: true, dirZ: -1, target: PH + 4 });
  const topEnd = up[up.length - 2];
  items.push(...up.slice(0, -2), { x: topEnd.x, z: topEnd.z, r: 45 });
  items.push(
    { x: topEnd.x, z: -300, r: 60 },
    { x: 100, z: -345, r: 120 },
    { x: 460, z: -345, r: 120 },
    { x: 620, z: -250, r: 120 },
    { x: 950, z: -250, r: 0, style: 'arch' },
    { x: 1230, z: -250, r: 60, style: 'slab' },
    { x: 1230, z: 330, r: 30, w: 10 }
  );
  const down = switchbacks(base, { x: 1230, z: 330, toX: 850, rising: false, dirZ: 1, target: 12, limitZ: 790 });
  const botEnd = down[down.length - 2];
  items.push(...down.slice(0, -2), { x: botEnd.x, z: botEnd.z, r: 60, w: 12 });
  items.push(
    { x: botEnd.x, z: 945, r: 0, mode: 'b', style: 'slab' },
    { x: botEnd.x, z: 1035, r: 60, mode: 'auto' },
    { x: -480, z: 1100, r: 0, w: 8.5 },
    { x: -760, z: 1100, r: 40 },
    { x: -760, z: 850, r: 40 }
  );
  return items;
}

const ROUTE = { width: 12, maxGrade: 0.1, defaultR: 40, window: 40, bridgeAbove: 11 };

export default function buildAlpine() {
  const items = route();
  return {
    id: 'alpine',
    name: 'Passo delle Aquile',
    kind: 'Alpine pass',
    blurb: 'Ten hairpins up a headwall, a lake plateau, a tunnel through the spur and a stone viaduct. Then the long way down.',
    land: { size: HALF * 2, cell: 3, base },
    route: { items, ...ROUTE },
    outline: () => outlineOf({ items }),
    waterLevel: -2,
    waterBodies: [{ x: LAKE.x, z: LAKE.z, r: LAKE.r - 12, y: PH + 2.5 }],
    theme: {
      kind: 'alpine', sky: [0x3f7fd0, 0xe6d9c2], fog: [0xdfe3e6, 500, 3400], terrainSize: HALF * 2,
      ground: { low: 0x3d6a2e, high: 0x7a8a52, rock: 0x7b756e, snow: 0xf4f7fa, snowLine: 330 }, water: 0x2b6a8f, trees: 0,
    },
    populate({ track, world }) {
      const piers = bridgePiers(track, world);
      const village = placeHouses(world, track, { seed: 4, where: (p) => p.x < -470 && p.z > 800 && p.mode === 'g', gap: 5 });
      const churchSpec = { cx: -640, cz: 985, yaw: 0, w: 14, d: 9, base: world.field.height(-640, 985), wallH: 7, roofH: 4.5, seed: 0 };
      const forest = scatterTrees(world, {
        seed: 5,
        treeline: 215,
        density: (x, z) => (fbm(x / 230 + 3, z / 230, 3) > 0.42 ? 0.9 : 0.12),
        avoid: (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 10 || village.houses.some((h) => Math.hypot(h.cx - x, h.cz - z) < 10) || Math.hypot(x + 640, z - 985) < 14,
      });
      const rocks = scatterRocks(world, track, { seed: 6, count: 700 });
      return {
        buildings: village.houses.map((h) => ({ ...h, cx: h.cx, cz: h.cz })),
        houses: village.houses,
        church: churchSpec,
        trees: forest.trees,
        rocks: rocks.rocks,
        piers,
        obstacles: [...pierColliders(piers), ...village.obstacles, ...churchColliders(churchSpec, churchSpec.base), ...forest.obstacles, ...rocks.obstacles],
      };
    },
  };
}
