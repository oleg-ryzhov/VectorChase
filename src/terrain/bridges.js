// Where bridge piers stand. Pure logic: used by the scene (to draw them) and the maps (to make them solid).
export const BRIDGE_DEPTH = 1.3; // m of deck under the road surface

// Returns [{ x, z, y0 (ground), y1 (underside of the deck), yaw, hx, hz, style }].
export function bridgePiers(track, world) {
  const out = [];
  const pts = track.points;
  let lastS = -1e9;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.mode !== 'b') {
      lastS = -1e9;
      continue;
    }
    const arch = p.style === 'arch';
    const every = arch ? 30 : 24;
    if (lastS === -1e9) lastS = p.s - every / 2;
    if (p.s - lastS < every) continue;
    lastS = p.s;
    const top = p.y - BRIDGE_DEPTH;
    const ground = world.terrainHeight(p.x, p.z);
    if (top - ground < 1.5 || world.roadBelow(p.x, p.z, top, 5)) continue;
    out.push({ i, x: p.x, z: p.z, y0: ground - 2, y1: top, yaw: Math.atan2(p.tz, p.tx), hx: arch ? 1.5 : 1.1, hz: Math.min(p.width * 0.35, 3.5), style: p.style });
  }
  return out;
}

// Solid shapes for the piers (the deck is above a car; the piers are not).
export const pierColliders = (piers) => piers.map((p) => ({ cx: p.x, cz: p.z, hx: p.hx, hz: p.hz, yaw: p.yaw, top: p.y1 }));
