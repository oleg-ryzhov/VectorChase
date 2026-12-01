import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS } from '../src/ui/tutorialSteps.js';

test('every tutorial hint is short plain text with no emoji', () => {
  assert.ok(Object.keys(STEPS).length >= 5);
  for (const [screen, steps] of Object.entries(STEPS)) {
    assert.ok(steps.length > 0, screen);
    for (const step of steps) {
      assert.ok(step.text.length > 0 && step.text.length <= 140, `${screen}: ${step.text}`);
      assert.ok(!/\p{Extended_Pictographic}/u.test(step.text), `${screen}: emoji`);
      if (step.target !== undefined) assert.equal(typeof step.target, 'string');
    }
  }
});

test('hints that slow the game are only on the race screen', () => {
  for (const [screen, steps] of Object.entries(STEPS)) {
    if (screen !== 'race') assert.ok(steps.every((s) => !s.slow), screen);
  }
});
