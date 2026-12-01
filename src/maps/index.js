// The list of maps. Each entry builds its definition on demand.
import { buildOval, buildBowl } from './oval.js';
import { buildSuzuka, buildMonza } from './real.js';
import buildAlpine from './alpine.js';
import buildCoast from './coast.js';
import buildMesa from './mesa.js';
import buildFjell from './fjell.js';
import buildHarbor from './harbor.js';

export const MAPS = [
  { id: 'oval', name: 'Thunder Speedway', kind: 'Oval', blurb: 'NASCAR-style banked oval. Flat out, but the wall is right there.', build: buildOval },
  { id: 'bowl', name: 'Thunder Bowl', kind: 'Short track', blurb: 'Half-mile short track with 36 degree banking, like Bristol. Tight, steep and fast.', build: buildBowl },
  { id: 'suzuka', name: 'Suzuka Circuit', kind: 'Real F1', blurb: 'Japanese Grand Prix, 5.8 km. The back straight crosses over the Degner curves.', build: buildSuzuka },
  { id: 'monza', name: 'Monza', kind: 'Real circuit', blurb: 'The Temple of Speed, 5.8 km. Long straights and heavy braking.', build: buildMonza },
  { id: 'alpine', name: 'Passo delle Aquile', kind: 'Alpine pass', blurb: 'Ten hairpins up a headwall, a lake plateau, a tunnel and a stone viaduct.', build: buildAlpine },
  { id: 'coast', name: 'Costa Dorada', kind: 'Coast road', blurb: 'Cliff road over the sea, headland tunnels, inlet bridges and a tight harbour town.', build: buildCoast },
  { id: 'mesa', name: 'Kestrel Mesa', kind: 'Desert canyon', blurb: 'Red buttes, a slot canyon, two canyon bridges and a mine.', build: buildMesa },
  { id: 'fjell', name: 'Fjellvei', kind: 'Winter fjord', blurb: 'Shelf road above the fjord, a spiral tunnel, forest and a frozen lake to cross.', build: buildFjell },
  { id: 'harbor', name: 'Port Meridian', kind: 'Harbour city', blurb: 'Steep streets between real towers, two flyovers, a park tunnel and a crane quay.', build: buildHarbor },
];
