// Kestrel Mesa: red-rock desert at noon. Layered buttes, a deep canyon crossed by a steel truss bridge, a slot
// canyon through a butte, a second canyon crossing and an open-pit mine.
import { erodedFbm, fbm, smoothstep } from '../terrain/noise.js';
import { soft, distToPoly, rim } from '../terrain/shapes.js';
import { outlineOf } from '../terrain/planner.js';
import { bridgePiers, pierColliders } from '../terrain/bridges.js';
import { scatterTrees, scatterRocks } from './props.js';

const HALF = 1536;
const PL = 140; // plateau height
const CANYON = [];
for (let z = -1500; z <= 720; z += 100) CANYON.push([300 + 110 * Math.sin(z / 380), z]);
const BUTTES = [[1000, 100, 270, 112], [-380, 330, 200, 90], [1180, 700, 200, 75], [-950, -420, 240, 105], [650, -1150, 220, 95]];
const PIT = { x: -760, z: 80, r: 230 };

function base(x, z) {
  let h = PL + 12 * (fbm(x / 520, z / 520, 4) - 0.5) * 2;
  const wob = 22 * (fbm(x / 70 + 3, z / 70, 3) - 0.5);
  for (const [bx, bz, r, H] of BUTTES) h += H * (1 - smoothstep(0.62 * r, r, Math.hypot(x - bx, z - bz) + wob));
  const u = (h - PL) / 14;
  const strata = smoothstep(0.4, 1.4, u);
  h = h * (1 - 0.8 * strata) + 0.8 * strata * (PL + 14 * (Math.floor(u) + smoothstep(0.6, 1, u - Math.floor(u))));
  const pit = Math.hypot(x - PIT.x, z - PIT.z);
  h -= 78 * (1 - smoothstep(90, PIT.r, pit));
  if (pit < PIT.r) h = h * 0.4 + 0.6 * (Math.floor(h / 13) * 13); // mine benches
  const q = distToPoly(x, z, CANYON);
  const floor = 24 + 6 * (fbm(x / 90, z / 90, 3) - 0.5);
  h += (floor - h) * (1 - smoothstep(55, 98, q.d)) * (q.s < 2200 ? 1 : 0);
  h += (3 + 24 * smoothstep(PL + 10, PL + 90, h)) * 2 * erodedFbm(x / 300, z / 300, 7, 21);
  h += 1.4 * erodedFbm(x / 30, z / 30, 4, 23);
  return h + rim(x, z, HALF, 300, 380);
}

function route() {
  const items = [{ x: -1000, z: -700, r: 0, w: 13, mode: 'auto', gl: false, gr: false, grip: 1 }];
  items.push(
    { x: -300, z: -700, r: 0, style: 'truss' },
    { x: 560, z: -700, r: 0, style: 'slab' },
    { x: 800, z: -700, r: 120 },
    { x: 1150, z: -620, r: 160 },
    { x: 1330, z: -260, r: 160 },
    { x: 1330, z: 100, r: 120 },
    { x: 1250, z: 100, r: 0, w: 9 }, // narrow, into the butte
    { x: 720, z: 100, r: 0, w: 13 },
    { x: 640, z: 100, r: 90 },
    { x: 620, z: 450, r: 130, style: 'arch' },
    { x: 20, z: 450, r: 0, style: 'slab' },
    { x: -420, z: 420, r: 120 },
    { x: -1150, z: 330, r: 160 },
    { x: -1260, z: -200, r: 160 },
    { x: -1200, z: -640, r: 120 }
  );
  return items;
}

const ROUTE = { width: 13, maxGrade: 0.1, defaultR: 50, window: 40, bridgeAbove: 11, tunnelBelow: 16 };

// A haul truck: tray, cab and four big wheels, all boxes. Returns drawing blocks and one solid box.
function truck(cx, cz, y0, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (lx, lz) => [cx + lx * c - lz * s, cz + lx * s + lz * c];
  const b = (lx, lz, y, w, h, d, color) => ({ cx: at(lx, lz)[0], cz: at(lx, lz)[1], y0: y0 + y, w, h, d, yaw, color });
  const blocks = [b(0, 0, 1.6, 9, 3.4, 5.6, [0.9, 0.7, 0.1]), b(4.4, 0, 2.2, 2.4, 2.4, 4.6, [0.85, 0.6, 0.08]), b(-3, -2.9, 0, 2.2, 3, 0.9, [0.1, 0.1, 0.1]), b(-3, 2.9, 0, 2.2, 3, 0.9, [0.1, 0.1, 0.1]), b(3, -2.9, 0, 2.2, 3, 0.9, [0.1, 0.1, 0.1]), b(3, 2.9, 0, 2.2, 3, 0.9, [0.1, 0.1, 0.1])];
  return { blocks, obstacles: [{ cx, cz, hx: 5.2, hz: 3.4, yaw, top: y0 + 5.2, bottom: y0 - 1 }] };
}

export default function buildMesa() {
  const items = route();
  return {
    id: 'mesa',
    name: 'Kestrel Mesa',
    kind: 'Desert canyon',
    blurb: 'Red buttes, a slot canyon, two bridges over the canyon and an open-pit mine. Sand slows you down.',
    land: { size: HALF * 2, cell: 3, base },
    route: { items, ...ROUTE },
    outline: () => outlineOf({ items, defaultR: ROUTE.defaultR }),
    waterLevel: -50,
    surfaceAt: () => ({ grip: 0.68, drag: 2.1 }),
    theme: {
      kind: 'mesa', sky: [0x5aa6ea, 0xeed9b4], fog: [0xe8cfa6, 700, 4200], terrainSize: HALF * 2,
      ground: { low: 0xb98a58, high: 0xcf9b66, rock: 0xa4482c, dry: 0xd8b17c },
    },
    populate({ track, world }) {
      const piers = bridgePiers(track, world);
      const shrubs = scatterTrees(world, { seed: 12, step: 22, farStep: 55, near: 220, far: 900, maxSlope: 0.5, density: (x, z) => (fbm(x / 140 + 1, z / 140, 3) > 0.5 ? 0.6 : 0.08) });
      const rocks = scatterRocks(world, track, { seed: 13, count: 1100, reach: 90 });
      // Mine: haul trucks and sheds parked on the benches beside the road.
      const blocks = [];
      const obstacles = [];
      const tr = [[-560, 20, 0.4], [-575, 70, 2.2], [-540, -10, -0.8]];
      for (const [x, z, yaw] of tr) {
        if (world.roadDistance(x, z) < 12) continue;
        const t = truck(x, z, world.field.height(x, z), yaw);
        blocks.push(...t.blocks);
        obstacles.push(...t.obstacles);
      }
      return {
        buildings: [], treeStyle: 'shrub', trees: shrubs.trees, rocks: rocks.rocks, piers, blocks,
        obstacles: [...pierColliders(piers), ...shrubs.obstacles, ...rocks.obstacles, ...obstacles],
      };
    },
  };
}
