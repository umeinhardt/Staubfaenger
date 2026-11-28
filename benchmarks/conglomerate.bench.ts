import { bench, describe } from 'vitest';
import { Vector3D } from '../src/core/Vector3D';
import { Conglomerate } from '../src/core/Conglomerate';
import { ball } from './helpers';

for (const k of [50, 200, 500]) {
  describe(`conglomerate with ${k} particles`, () => {
    const body = ball(k, Vector3D.zero());
    body.angularVelocity = new Vector3D(0.3, 0.2, 0.1);

    bench('update (rotate all particles)', () => {
      body.update(1e-4);
    });
    bench('inertia tensor', () => {
      body.calculateMomentOfInertiaTensor();
    });
  });
}

for (const k of [20, 100, 300]) {
  describe(`merging two conglomerates of ${k} particles`, () => {
    // mergeBodies moves the shared particles, so every run starts from fresh bodies
    bench('mergeBodies', () => {
      const a = ball(k, new Vector3D(-10, 0, 0), 5);
      const b = ball(k, new Vector3D(10, 0, 0), 6);
      Conglomerate.mergeBodies([a, b], 3);
    });
    bench('(reference) building the two bodies only', () => {
      ball(k, new Vector3D(-10, 0, 0), 5);
      ball(k, new Vector3D(10, 0, 0), 6);
    });
  });
}
