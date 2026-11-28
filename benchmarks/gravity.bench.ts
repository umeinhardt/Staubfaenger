import { bench, describe } from 'vitest';
import { PhysicsEngine } from '../src/core/PhysicsEngine';
import { BarnesHutPhysicsEngine } from '../src/core/BarnesHutPhysicsEngine';
import { NewtonianGravity } from '../src/core/GravityFormula';
import { scatter, SIZES } from './helpers';

// Time step is tiny so the velocities (which the benchmark keeps accumulating) stay small
const DT = 1e-6;
const gravity = new NewtonianGravity(1, 0.01);

for (const n of SIZES) {
  describe(`gravity, N = ${n}`, () => {
    const direct = new PhysicsEngine(gravity, 0);
    const barnesHut = new BarnesHutPhysicsEngine(gravity, 0);
    barnesHut.setBarnesHutThreshold(0); // always use the tree, whatever N
    const particles = scatter(n, 600);

    bench('direct O(N^2)', () => {
      direct.applyGravity(particles, DT);
    });
    bench('barnes-hut (theta 0.5)', () => {
      barnesHut.applyGravity(particles, DT);
    });
  });
}
