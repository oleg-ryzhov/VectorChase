// Port Meridian: a hilly harbour city at dusk. Steep streets with real tower blocks on both sides, two flyovers
// over a street, a tunnel under the park hill, a river bridge, narrow old-town lanes and a container quay with
// gantry cranes you drive under.
import { erodedFbm, fbm, ridged, smoothstep } from '../terrain/noise.js';
import { soft, rim } from '../terrain/shapes.js';
import { outlineOf } from '../terrain/planner.js';
import { bridgePiers, pierColliders } from '../terrain/bridges.js';
import { scatterTrees, placeLots, placeLamps } from './props.js';

const HALF = 1536;
const HILL = [0, -480]; // the park hill the road tunnels under
const RIVER_X = 380;

function base(x, z) {
  let h = 4 + 78 * smoothstep(650, -350, z);
  h += 26 * (fbm(x / 320 + 2, z / 320, 3) - 0.5) * 2 * smoothstep(650, 300, z);
  h += 92 * soft(Math.hypot(x - HILL[0], z - HILL[1]), 175);
  h += 260 * smoothstep(-650, -1150, z) * (0.5 + 0.8 * ridged(x / 650, z / 650, 5, 41));
  h -= 14 * soft(Math.abs(x - RIVER_X), 22) * smoothstep(720, 600, z);
  h = h * smoothstep(560, 690, z) < 0 ? h : h; // (kept simple: the quay is flattened below)
  const quay = smoothstep(560, 690, z); // 0 up in the city, 1 on the quay
  h = h + (3 - h) * quay;
  if (z > 745) h = 3 - 64 * smoothstep(745, 830, z);
  h += (2 + 10 * smoothstep(650, 200, z)) * erodedFbm(x / 260, z / 260, 6, 43) * 2 * (1 - quay);
  h += 0.8 * erodedFbm(x / 25, z / 25, 3, 45) * (1 - quay);
  return h + rim(x, z, HALF, 300, 380) * (z > 900 ? 0.2 : 1);
}

function route() {
  return [
    { x: -100, z: 560, r: 0, w: 12, mode: 'auto', gl: false, gr: false, grip: 1, lift: 0 },
    { x: -88, z: 560, r: 0, lift: 15 },
    { x: 70, z: 560, r: 0, mode: 'b' },
    { x: 250, z: 560, r: 0, mode: 'auto' },
    { x: 350, z: 560, r: 0, lift: 0 },
    { x: 640, z: 560, r: 18 },
    { x: 640, z: 240, r: 18 },
    { x: 560, z: 240, r: 0, lift: 15 },
    { x: 250, z: 240, r: 0, mode: 'b' },
    { x: 70, z: 240, r: 0, mode: 'auto' },
    { x: -20, z: 240, r: 0, lift: 0 },
    { x: -200, z: 240, r: 18, w: 8.5, grip: 0.85 },
    { x: -200, z: -480, r: 18, w: 12, grip: 1 },
    { x: 160, z: -480, r: 18 },
    { x: 160, z: 700, r: 18 },
    { x: -200, z: 700, r: 18 },
    { x: -200, z: 560, r: 18 },
  ];
}

const ROUTE = { width: 12, maxGrade: 0.12, defaultR: 18, window: 30, bridgeAbove: 11 };
const PALETTE = {
  walls: [[0.7, 0.7, 0.72], [0.82, 0.78, 0.7], [0.6, 0.64, 0.7], [0.76, 0.62, 0.55], [0.55, 0.58, 0.6]],
  glass: [[0.08, 0.12, 0.2], [0.1, 0.16, 0.22], [0.12, 0.14, 0.18]],
};
const BOX_COLORS = [[0.7, 0.15, 0.12], [0.12, 0.3, 0.6], [0.85, 0.6, 0.1], [0.15, 0.5, 0.3], [0.75, 0.75, 0.78], [0.5, 0.2, 0.5]];

export default function buildHarbor() {
  const items = route();
  return {
    id: 'harbor',
    name: 'Port Meridian',
    kind: 'Harbour city',
    blurb: 'Steep streets between real towers, two flyovers, a tunnel under the park and a crane quay.',
    land: { size: HALF * 2, cell: 3, base },
    route: { items, ...ROUTE },
    outline: () => outlineOf({ items, defaultR: ROUTE.defaultR }),
    waterLevel: -0.5,
    surfaceAt: () => ({ grip: 0.85, drag: 1.2 }),
    theme: {
      kind: 'harbor', night: true, sky: [0x151a3a, 0xd9825a], fog: [0x2c2d4a, 180, 2400], terrainSize: HALF * 2,
      ground: { low: 0x4a4f55, high: 0x5c6258, rock: 0x585a60, dry: 0x50545a }, water: 0x10233d,
    },
    populate({ track, world }) {
      const piers = bridgePiers(track, world);
      const exclude = (x, z) => z > 655 || Math.abs(x - RIVER_X) < 40 || Math.hypot(x - HILL[0], z - HILL[1]) < 150 || Math.abs(x) > 900;
      const city = placeLots(world, track, { seed: 22, size: 34, centre: [60, 100], reach: 190, exclude, palette: PALETTE });
      const lamps = placeLamps(world, track, { every: 42 });
      const park = scatterTrees(world, {
        seed: 23, step: 12, farStep: 40, near: 200, far: 500, maxSlope: 0.6,
        density: (x, z) => (Math.hypot(x - HILL[0], z - HILL[1]) < 150 ? 0.8 : 0),
      });
      // The quay: container stacks both sides, gantry cranes straddling the road.
      const blocks = [];
      const obstacles = [];
      const quay = track.points.filter((p) => p.z > 690 && p.x < 150 && p.x > -190 && p.mode === 'g');
      const q0 = quay[0];
      if (q0) {
        const y = world.field.height(0, 705);
        let seed = 7;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (const row of [662, 675, 724]) {
          for (let x = -185; x < 140; x += 14) {
            if (rnd() < 0.18) continue;
            const stack = 1 + Math.floor(rnd() * 3);
            const col = BOX_COLORS[Math.floor(rnd() * BOX_COLORS.length)];
            for (let k = 0; k < stack; k++) blocks.push({ cx: x, cz: row, y0: y + k * 2.6, w: 12, h: 2.5, d: 2.6, yaw: 0, color: col });
            obstacles.push({ cx: x, cz: row, hx: 6, hz: 1.3, yaw: 0, top: y + stack * 2.6, bottom: y - 1 });
          }
        }
        for (const cx of [-30, -120]) {
          const rz = 700;
          const roadY = track.points.reduce((b, p) => (Math.hypot(p.x - cx, p.z - rz) < Math.hypot(b.x - cx, b.z - rz) ? p : b)).y;
          for (const dz of [-11, 11]) for (const dx of [-5, 5]) {
            blocks.push({ cx: cx + dx, cz: rz + dz, y0: roadY - 0.3, w: 1.6, h: 17, d: 1.6, yaw: 0, color: [0.9, 0.55, 0.1] });
            obstacles.push({ cx: cx + dx, cz: rz + dz, hx: 0.8, hz: 0.8, yaw: 0, top: roadY + 17, bottom: roadY - 1 });
          }
          blocks.push({ cx, cz: rz, y0: roadY + 13.2, w: 12, h: 2.6, d: 40, yaw: 0, color: [0.9, 0.55, 0.1] }); // girder: drive under
          obstacles.push({ cx, cz: rz, hx: 6, hz: 20, yaw: 0, top: roadY + 15.8, bottom: roadY + 12.5 });
          blocks.push({ cx, cz: rz + 40, y0: roadY + 13.4, w: 4, h: 2, d: 44, yaw: 0, color: [0.8, 0.5, 0.1] }); // boom over the water
        }
      }
      return {
        buildings: [], lots: city.lots, treeStyle: 'olive', trees: park.trees, piers, blocks, lamps: lamps.lamps.map((l) => ({ ...l, s: 1 })),
        obstacles: [...pierColliders(piers), ...city.obstacles, ...lamps.obstacles, ...park.obstacles, ...obstacles],
      };
    },
  };
}
