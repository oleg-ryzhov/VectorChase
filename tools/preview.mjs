// Dumps a prepared land map for tools/preview.py: node tools/preview.mjs <mapId> <outDir>
import fs from 'node:fs';
import { MAPS } from '../src/maps/index.js';
import { prepareMap } from '../src/maps/prepare.js';

const [id, out = '/tmp/preview'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const t0 = Date.now();
const m = prepareMap(MAPS.find((x) => x.id === id).build());
const { field, track, plan } = m;
console.log(`prepared ${id} in ${Date.now() - t0} ms; length ${track.length.toFixed(0)} m`);
console.log(JSON.stringify({ ...plan.report, spans: plan.report.spans.map((s) => `${s.mode}:${s.style} ${s.s0.toFixed(0)}-${s.s1.toFixed(0)}`) }), JSON.stringify(m.earthworks));
fs.writeFileSync(`${out}/field.f32`, Buffer.from(field.data.buffer));
fs.writeFileSync(`${out}/meta.json`, JSON.stringify({ n: field.n, x0: field.x0, z0: field.z0, cell: field.cell, water: m.config.waterLevel ?? null,
  pts: track.points.filter((_, i) => i % 2 === 0).map((p) => [p.x, p.z, p.y, p.mode, p.width]),
  props: (m.props.buildings ?? []).map((b) => [b.cx ?? (b.x0 + b.x1) / 2, b.cz ?? (b.z0 + b.z1) / 2, b.w ?? 10, b.d ?? 10]) }));
