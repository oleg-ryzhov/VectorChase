// Turns a map definition into a track and a world the game can drive on. Pure logic.
import { buildTrack } from '../track/track.js';
import { createWorld } from '../track/world.js';
import { Heightfield } from '../terrain/heightfield.js';
import { planRoad } from '../terrain/planner.js';
import { carveRoad } from '../terrain/carve.js';

// Land-first maps: the config describes land (an analytic height function) and a route; the road is planned on the
// land and the earthworks are cut into it. config.land: { size, cell, base(x, z), thermal? }.
export function buildLand({ size = 3072, cell = 3, base, thermal = 4 }) {
  const n = Math.round(size / cell) + 1;
  const field = new Heightfield({ x0: -size / 2, z0: -size / 2, cell, n, fallback: base });
  field.fill(base);
  if (thermal) field.thermal(thermal);
  return field;
}

function prepareLandMap(config) {
  const field = buildLand(config.land);
  const plan = planRoad(field, config.route);
  const track = buildTrack(plan.control, { spacing: 3, width: config.route.width ?? 12, checkpointEvery: config.checkpointEvery ?? 250 });
  // Bridge and tunnel looks per track point (the plan's spans are in plan samples; the track is resampled).
  const pn = track.points.length;
  for (const sp of plan.report.spans) {
    const a = Math.floor((sp.i0 * pn) / plan.report.count);
    const b = Math.ceil(((sp.i0 + sp.len) * pn) / plan.report.count);
    for (let k = a; k <= b; k++) track.points[k % pn].style = sp.style;
  }
  const earthworks = carveRoad(field, track, config.carve);
  const common = { field, bounds: { x0: field.x0, x1: field.x1, z0: field.z0, z1: field.z1 }, waterLevel: config.waterLevel, waterBodies: config.waterBodies, killY: config.killY, surfaceAt: config.surfaceAt };
  track.shortcuts = (config.shortcuts ?? []).map((s) => shortcutOf(track, config.control ?? plan.control, s));
  const bare = createWorld(track, null, common);
  const extra = config.populate ? config.populate({ track, world: bare, field, plan, config }) : {};
  const obstacles = [...(extra.obstacles ?? [])];
  const world = createWorld(track, null, { ...common, obstacles });
  return { config, track, world, field, plan, earthworks, buildings: extra.buildings ?? [], props: extra, obstacles };
}

function shortcutOf(track, control, s) {
  const near = (at) => {
    let best = 0;
    track.points.forEach((p, i) => {
      if (Math.hypot(p.x - at[0], p.z - at[1]) < Math.hypot(track.points[best].x - at[0], track.points[best].z - at[1])) best = i;
    });
    return best;
  };
  const from = track.points[near(s.fromAt)];
  const toIndex = near(s.toAt);
  return {
    fromS: from.s,
    toIndex,
    toS: track.points[toIndex].s,
    armBefore: s.armBefore ?? 60,
    armAfter: s.armAfter ?? 120,
    reach: from.width / 2 + 3,
    window: 12,
    bot: s.bot ?? null,
  };
}

function nearestControl(control, [x, z]) {
  let best = 0;
  control.forEach((c, i) => {
    if (Math.hypot(c.x - x, c.z - z) < Math.hypot(control[best].x - x, control[best].z - z)) best = i;
  });
  return best;
}

// shortcuts: [{ fromAt: [x, z], toAt: [x, z] }]: a car that leaves the road near fromAt and lands near toAt
// gets the progress of toAt.
export function prepareMap(config) {
  if (config.land) return prepareLandMap(config);
  const track = buildTrack(config.control, config.options);
  const halfWidth = track.width / 2;
  track.shortcuts = (config.shortcuts ?? []).map((s) => {
    const from = track.points[track.controlIndex[nearestControl(config.control, s.fromAt)]];
    const toIndex = track.controlIndex[nearestControl(config.control, s.toAt)];
    return {
      fromS: from.s,
      toIndex,
      toS: track.points[toIndex].s,
      armBefore: s.armBefore ?? 60,
      armAfter: s.armAfter ?? 120,
      reach: halfWidth + 3, // must be back on the road itself
      window: 12,
      bot: s.bot ?? null, // { aim: [x, z], speed } for bots that try the jump
    };
  });
  const features = config.features ?? [];
  const bare = createWorld(track, config.base, { features, waterLevel: config.waterLevel, terrainGrip: config.terrainGrip });
  const extra = config.populate ? config.populate(track, bare) : {};
  const obstacles = [...(config.obstacles ?? []), ...(extra.obstacles ?? [])];
  const world = createWorld(track, config.base, {
    features,
    obstacles,
    waterLevel: config.waterLevel,
    killY: config.killY,
    terrainGrip: config.terrainGrip,
  });
  return { config, track, world, buildings: extra.buildings ?? [], obstacles };
}
