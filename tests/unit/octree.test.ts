import { describe, it, expect } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Octree } from '../../src/core/Octree';
import { PhysicsEngine } from '../../src/core/PhysicsEngine';
import { NewtonianGravity } from '../../src/core/GravityFormula';
import { gravityScale } from '../../src/core/GravityKernel';

const G = 1;
const EPS = 0.01;
const bounds = { min: new Vector3D(-100, -100, -100), max: new Vector3D(100, 100, 100) };

const engine = new PhysicsEngine(new NewtonianGravity(G, EPS), 0);

/** Exact pairwise force from the reference implementation (NewtonianGravity via PhysicsEngine) */
function directForce(target: Particle, others: Particle[]): Vector3D {
  let f = Vector3D.zero();
  for (const o of others) {
    if (o === target) continue;
    f = f.add(engine.calculateGravitationalForce(target, o));
  }
  return f;
}

function build(particles: Particle[], maxDepth: number, theta: number): Octree {
  const tree = new Octree(bounds, maxDepth, theta);
  for (const p of particles) tree.insert(p);
  return tree;
}

function expectClose(actual: Vector3D, expected: Vector3D, relTol = 1e-9) {
  const scale = Math.max(expected.magnitude(), 1e-12);
  expect(actual.subtract(expected).magnitude() / scale).toBeLessThan(relTol);
}

function pseudoRandomParticles(n: number): Particle[] {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  return Array.from({ length: n }, () =>
    new Particle(
      new Vector3D(rnd() * 160 - 80, rnd() * 160 - 80, rnd() * 160 - 80),
      Vector3D.zero(),
      1 + rnd() * 9
    )
  );
}

describe('Octree (Barnes-Hut) forces', () => {
  it('equals the exact pairwise force for a tiny opening angle', () => {
    const ps = pseudoRandomParticles(40);
    const tree = build(ps, 20, 1e-6);
    for (const p of ps) {
      expectClose(tree.calculateForce(p, G, EPS), directForce(p, ps));
    }
  });

  it('never approximates a node that contains the entity itself', () => {
    // With a large theta the root would otherwise be treated as one body that
    // includes the entity's own mass. Two bodies must interact exactly.
    const a = new Particle(new Vector3D(-30, 0, 0), Vector3D.zero(), 4);
    const b = new Particle(new Vector3D(50, 10, -5), Vector3D.zero(), 9);
    const tree = build([a, b], 20, 5);
    expectClose(tree.calculateForce(a, G, EPS), directForce(a, [a, b]));
    expectClose(tree.calculateForce(b, G, EPS), directForce(b, [a, b]));
  });

  it('forces are equal and opposite for any theta (momentum conservation)', () => {
    const a = new Particle(new Vector3D(-30, 0, 0), Vector3D.zero(), 4);
    const b = new Particle(new Vector3D(50, 10, -5), Vector3D.zero(), 9);
    const tree = build([a, b], 20, 5);
    const sum = tree.calculateForce(a, G, EPS).add(tree.calculateForce(b, G, EPS));
    expect(sum.magnitude()).toBeLessThan(1e-9);
  });

  it('keeps every body when several end up in a leaf at maximum depth', () => {
    // maxDepth 1: all three bodies share one leaf of the +x/+y/+z octant
    const ps = [
      new Particle(new Vector3D(10, 10, 10), Vector3D.zero(), 2),
      new Particle(new Vector3D(20, 15, 12), Vector3D.zero(), 3),
      new Particle(new Vector3D(12, 30, 40), Vector3D.zero(), 5)
    ];
    const tree = build(ps, 1, 0.5);
    for (const p of ps) {
      expectClose(tree.calculateForce(p, G, EPS), directForce(p, ps));
    }
  });
});

describe('One gravity law everywhere', () => {
  // Distances below, at and above epsilon (0.01)
  const distances = [0.002, 0.005, 0.01, 0.0100001, 0.05, 1, 25];

  it.each(distances)('kernel, octree and PhysicsEngine agree at r = %f', (r) => {
    const a = new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 3);
    const b = new Particle(new Vector3D(r * 0.6, r * 0.0, r * 0.8), Vector3D.zero(), 7);
    const reference = engine.calculateGravitationalForce(a, b);

    const tree = build([a, b], 20, 0.5);
    expectClose(tree.calculateForce(a, G, EPS), reference);

    const d = b.position.subtract(a.position);
    const k = gravityScale(G, a.mass, b.mass, d.dot(d), EPS);
    expectClose(d.multiply(k), reference);

    // |F| = G m1 m2 / max(r, eps)^2
    expect(reference.magnitude()).toBeCloseTo((G * 3 * 7) / Math.max(r, EPS) ** 2, 6);
  });

  it('potential energy matches the force law: -dU/dr = |F|', () => {
    for (const r of [0.002, 0.005, 0.0099, 0.0101, 0.05, 1, 25]) {
      const h = Math.min(r, 0.01) * 1e-4;
      const at = (x: number) =>
        engine.calculatePotentialEnergy([
          new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 3),
          new Particle(new Vector3D(x, 0, 0), Vector3D.zero(), 7)
        ]);
      const attraction = (at(r + h) - at(r - h)) / (2 * h);
      const force = (G * 3 * 7) / Math.max(r, EPS) ** 2;
      expect(Math.abs(attraction - force) / force).toBeLessThan(1e-3);
    }
  });
});

describe('BarnesHutPhysicsEngine threshold', () => {
  it('uses the exact sum below the threshold and the tree from it on', async () => {
    const { BarnesHutPhysicsEngine } = await import('../../src/core/BarnesHutPhysicsEngine');
    const engine = new BarnesHutPhysicsEngine(new NewtonianGravity(G, EPS), 0);
    expect(engine.getBarnesHutThreshold()).toBe(250);
    const stats = (n: number) => engine.getBarnesHutStats(pseudoRandomParticles(n)).usingBarnesHut;
    expect(stats(249)).toBe(false);
    expect(stats(250)).toBe(true);
  });
});
