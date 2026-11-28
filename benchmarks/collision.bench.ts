import { bench, describe } from 'vitest';
import { CollisionDetector } from '../src/core/CollisionDetector';
import { scatter, SIZES } from './helpers';

for (const n of SIZES) {
  describe(`collision detection, N = ${n}`, () => {
    const detector = new CollisionDetector(20);
    // Density grows with N, like in the simulation
    const particles = scatter(n, 600);

    bench('spatial hash, single thread', async () => {
      await detector.detectCollisions(particles);
    });
  });
}

// Dense: many overlapping pairs, as in a clump that is aggregating
describe('collision detection, dense clump, N = 1000', () => {
  const detector = new CollisionDetector(20);
  const particles = scatter(1000, 120);

  bench('spatial hash, single thread', async () => {
    await detector.detectCollisions(particles);
  });
});
