import { describe, it, expect } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Octree } from '../../src/core/Octree';

const G = 1;
const EPS = 0.01;
const bounds = { min: new Vector3D(-100, -100, -100), max: new Vector3D(100, 100, 100) };

/** Exact pairwise force with the same softening as the octree */
function directForce(target: Particle, others: Particle[]): Vector3D {
  let f = Vector3D.zero();
  for (const o of others) {
    if (o === target) continue;
    const d = o.position.subtract(target.position);
    const distSq = d.dot(d) + EPS * EPS;
    const dist = Math.sqrt(distSq);
    f = f.add(d.multiply((G * target.mass * o.mass) / distSq / dist));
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
