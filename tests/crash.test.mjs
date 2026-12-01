// How hard a wall hit has to be before it kills: head-on at high speed yes, scrapes and glancing blows no.
import test from 'node:test';
import assert from 'node:assert/strict';
import { collideWall } from '../src/physics/collisions.js';
import { readCarSpec } from '../src/physics/spec.js';
import { resetAll } from '../src/config/registry.js';

const DEATH_IMPACT_SPEED = 32; // keep in step with main.js
const WALL = 6.05;
const world = { wallOffset: WALL, lateral: (x, z) => ({ offset: z, nx: 0, nz: 1, wall: true, wallOffset: WALL }), solid: () => null };

// A car 2 m from the wall at the given speed; graze is the angle (rad) to the wall: 0 along it, PI / 2 straight at it.
function hit(speed, graze) {
  resetAll();
  const yaw = graze;
  const car = { x: 0, y: 0, z: WALL - 2.2, yaw, u: speed, v: 0, r: 0 };
  const spec = readCarSpec();
  let worst = 0;
  for (let k = 0; k < 40; k++) {
    car.prev = { x: car.x, z: car.z, yaw: car.yaw };
    car.x += Math.cos(car.yaw) * car.u / 120;
    car.z += Math.sin(car.yaw) * car.u / 120;
    car.impact = 0;
    collideWall(car, world, spec);
    worst = Math.max(worst, car.impact);
  }
  return { worst, z: car.z };
}

test('a very fast head-on crash is deadly', () => {
  assert.ok(hit(60, Math.PI / 2).worst > DEATH_IMPACT_SPEED);
});

test('normal-speed and glancing hits are not deadly', () => {
  assert.ok(hit(25, Math.PI / 2).worst < DEATH_IMPACT_SPEED, 'head-on at 90 km/h');
  assert.ok(hit(60, 0.35).worst < DEATH_IMPACT_SPEED, 'scrape at 20 degrees' + hit(60, 0.35).worst);
  assert.ok(hit(100, 0.15).worst < DEATH_IMPACT_SPEED, 'shallow scrape at speed');
});

test('even a very fast car never ends up on the far side of the wall', () => {
  for (const speed of [30, 60, 90, 130]) assert.ok(hit(speed, Math.PI / 2).z < WALL, `speed ${speed}`);
});
