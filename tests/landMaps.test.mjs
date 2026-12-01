// Land-first maps: terrain, road engineering, solid things and physics checks. Run headless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../src/maps/index.js';
import { prepareMap } from '../src/maps/prepare.js';
import { createWorld } from '../src/track/world.js';
import { buildTrack } from '../src/track/track.js';
import { Vehicle } from '../src/physics/vehicle.js';
import { readCarSpec } from '../src/physics/spec.js';
import { resolveCollisions } from '../src/physics/collisions.js';
import { resetAll } from '../src/config/registry.js';
import { Heightfield } from '../src/terrain/heightfield.js';
import { rng, erodedFbm } from '../src/terrain/noise.js';

const DT = 1 / 120;
const land = MAPS.filter((m) => m.build().land);
const prepared = Object.fromEntries(land.map((m) => [m.id, prepareMap(m.build())]));

test('noise is deterministic and the heightfield agrees with its own mesh triangles', () => {
  assert.equal(erodedFbm(12.3, 45.6, 8, 7), erodedFbm(12.3, 45.6, 8, 7));
  const f = new Heightfield({ x0: 0, z0: 0, cell: 3, n: 20 }).fill((x, z) => Math.sin(x * 0.2) * 5 + z * 0.1);
  const r = rng(5);
  for (let k = 0; k < 200; k++) {
    const x = r() * 50;
    const z = r() * 50;
    const i = Math.floor(x / 3);
    const j = Math.floor(z / 3);
    const fx = x / 3 - i;
    const fz = z / 3 - j;
    const a = f.at(i, j);
    const b = f.at(i + 1, j);
    const c = f.at(i, j + 1);
    const d = f.at(i + 1, j + 1);
    const expect = fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    assert.ok(Math.abs(f.height(x, z) - expect) < 1e-5);
  }
});

test('solid shapes: oriented boxes and cylinders push a car circle out exactly', () => {
  const pts = [[0, 0], [200, 0], [200, 200], [0, 200]].map(([x, z]) => ({ x: x + 500, z, y: 0 }));
  const track = buildTrack(pts, { width: 10, spacing: 3 });
  const box = { cx: 0, cz: 0, hx: 4, hz: 1.5, yaw: 0.6, top: 20 };
  const cyl = { cx: 30, cz: 0, r: 2, top: 20 };
  const world = createWorld(track, () => 0, { obstacles: [box, cyl] });
  const r = rng(9);
  for (let k = 0; k < 4000; k++) {
    const x = (r() - 0.5) * 16;
    const z = (r() - 0.5) * 16;
    const c = Math.cos(0.6);
    const s = Math.sin(0.6);
    const u = (x - 0) * c + (z - 0) * s;
    const v = -(x - 0) * s + (z - 0) * c;
    const dist = Math.hypot(Math.max(0, Math.abs(u) - 4), Math.max(0, Math.abs(v) - 1.5));
    const hit = world.solid(x, z, 0, 0.95);
    const inside = Math.abs(u) < 4 && Math.abs(v) < 1.5;
    if (!inside) assert.equal(!!hit, dist < 0.95, `${x} ${z}`);
    if (hit) {
      const x2 = x - hit.nx * (hit.depth + 1e-6);
      const z2 = z - hit.nz * (hit.depth + 1e-6);
      const u2 = x2 * c + z2 * s;
      const v2 = -x2 * s + z2 * c;
      assert.ok(Math.hypot(Math.max(0, Math.abs(u2) - 4), Math.max(0, Math.abs(v2) - 1.5)) >= 0.95 - 1e-4 || (Math.abs(u2) < 4 && Math.abs(v2) < 1.5) === false);
    }
  }
  assert.ok(world.solid(30.5, 0, 0, 0.95) && !world.solid(34, 0, 0, 0.95));
  assert.equal(world.solid(0, 0, 25, 0.95), null, 'a car above the top is not blocked');
});

for (const [id, p] of Object.entries(prepared)) {
  const { track, world, plan } = p;

  test(`${id}: road engineering (grade, bends, width)`, () => {
    assert.ok(plan.report.maxGrade < 0.125, `grade ${plan.report.maxGrade}`);
    assert.ok(plan.report.minRadius > 15, `radius ${plan.report.minRadius}`);
    assert.ok(Math.min(...track.points.map((q) => q.width)) >= 8.4, 'narrowest road');
    assert.ok(plan.report.maxCut < 25 && plan.report.maxFill < 20, `cut ${plan.report.maxCut} fill ${plan.report.maxFill}`);
  });

  test(`${id}: the road surface is level with the ground it was cut into, and nothing solid stands on it`, () => {
    for (let i = 0; i < track.points.length; i += 3) {
      const q = track.points[i];
      if (q.mode === 'g') assert.ok(Math.abs(world.terrainHeight(q.x, q.z) - (q.y - 0.3 - 0)) < 0.4 + Math.abs(q.bank) * 3, `terrain under the road at ${i}`);
      if (q.mode === 't') continue;
      for (const o of [-q.width / 2 + 1.2, 0, q.width / 2 - 1.2]) {
        const hit = world.solid(q.x + q.nx * o, q.z + q.nz * o, q.y, 0.95);
        assert.equal(hit, null, `something solid on the road at s=${q.s.toFixed(0)} offset ${o.toFixed(1)}`);
      }
    }
  });

  test(`${id}: the edge of the map is closed`, () => {
    const f = world.field;
    assert.ok(world.solid(f.x0 + 10, 0, 100, 0.95));
    assert.ok(world.solid(0, f.z1 - 10, 100, 0.95));
  });

  test(`${id}: random driving for 90 s with collisions stays sane`, () => {
    resetAll();
    for (const seed of [1, 2, 3]) {
      const r = rng(seed);
      const s = track.points[Math.floor(r() * track.points.length)];
      const car = new Vehicle({ x: s.x, z: s.z, yaw: Math.atan2(s.tz, s.tx), y: s.y, ground: world });
      const spec = readCarSpec();
      let throttle = 1;
      let steer = 0;
      let px = car.x;
      let pz = car.z;
      for (let k = 0; k < 90 * 120; k++) {
        if (k % 90 === 0) {
          throttle = r();
          steer = (r() - 0.5) * 2;
        }
        car.step(DT, { analog: true, throttle, brake: throttle < 0.15 ? 1 : 0, steer });
        resolveCollisions([car], world, spec);
        const speed = Math.hypot(car.u, car.v);
        assert.ok(Number.isFinite(car.x + car.y + car.z + speed), `finite (seed ${seed}, step ${k})`);
        assert.ok(speed < 90, `speed ${speed}`);
        assert.ok(Math.hypot(car.x - px, car.z - pz) < 1.2, `jumped ${Math.hypot(car.x - px, car.z - pz)} m in one step (seed ${seed}, step ${k}, at ${car.x.toFixed(0)} ${car.z.toFixed(0)} y ${car.y.toFixed(1)})`);
        px = car.x;
        pz = car.z;
        if (world.hazard(car.x, car.z, car.y)) break;
        if (!car.airborne) assert.ok(Math.abs(car.y - world.groundHeight(car.x, car.z, car.y + 0.5)) < 1.5, `height ${car.y} vs ground`);
      }
    }
  });

  test(`${id}: driving into the road wall at any angle never gets through`, () => {
    resetAll();
    const spec = readCarSpec();
    // A long straight, level stretch of plain road (a crest at 50 m/s would launch the car off the road).
    const flat = (i) => {
      for (let k = 0; k < 30; k++) {
        const q = track.points[(i + k) % track.points.length];
        if (q.mode !== 'g' || Math.abs(q.curvature) > 2e-4 || q.gl || q.gr || Math.abs(q.grade) > 0.04) return false;
      }
      return true;
    };
    const idx = track.points.findIndex((q, i) => i > 50 && flat(i));
    assert.ok(idx > 0, 'a straight level stretch exists');
    const q = track.points[idx];
    for (const deg of [10, 30, 60, 90]) {
      for (const speed of [20, 50]) {
        const yaw = Math.atan2(q.tz, q.tx) + (deg * Math.PI) / 180;
        const car = new Vehicle({ x: q.x, z: q.z, yaw, y: q.y, ground: world });
        car.u = speed;
        let worst = 0;
        for (let k = 0; k < 360; k++) {
          car.step(DT, { analog: true, throttle: 0, brake: 0, steer: 0 });
          resolveCollisions([car], world, spec);
          const lat = world.lateral(car.x, car.z, car.y);
          worst = Math.max(worst, Math.abs(lat?.offset ?? 99) - lat.wallOffset);
        }
        assert.ok(worst < 0.5, `${deg} deg at ${speed} m/s went ${worst} m past the wall`);
      }
    }
  });

  test(`${id}: same land twice (deterministic)`, () => {
    const again = prepareMap(MAPS.find((m) => m.id === id).build());
    assert.equal(again.track.length, track.length);
    let a = 0;
    let b = 0;
    for (let k = 0; k < p.field.data.length; k += 97) {
      a += p.field.data[k];
      b += again.field.data[k];
    }
    assert.equal(a, b);
  });
}
