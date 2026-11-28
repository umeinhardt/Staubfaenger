/**
 * PhysicsEngine.applyGravity has an array based fast path for NewtonianGravity. It must
 * give the same velocities as the generic pairwise loop that every other formula uses.
 */
import { describe, it, expect } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Conglomerate } from '../../src/core/Conglomerate';
import { PhysicsEngine, Entity } from '../../src/core/PhysicsEngine';
import { NewtonianGravity, GravityFormula } from '../../src/core/GravityFormula';

const newtonian = new NewtonianGravity(1.7, 0.01);
// Same law, but not an instance of NewtonianGravity: takes the generic loop
const generic: GravityFormula = { name: 'wrapped', calculate: (a, b, d) => newtonian.calculate(a, b, d) };

function scene(seed: number): Entity[] {
  let s = seed;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const p = (spread: number) =>
    new Particle(new Vector3D(rnd() * spread, rnd() * spread, rnd() * spread), new Vector3D(rnd(), rnd(), rnd()), 1 + rnd() * 9);
  const entities: Entity[] = Array.from({ length: 60 }, () => p(200));
  // pairs closer than epsilon and exactly coincident
  entities.push(new Particle(new Vector3D(50, 50, 50), Vector3D.zero(), 2));
  entities.push(new Particle(new Vector3D(50.004, 50, 50), Vector3D.zero(), 3));
  entities.push(new Particle(new Vector3D(70, 70, 70), Vector3D.zero(), 2));
  entities.push(new Particle(new Vector3D(70, 70, 70), Vector3D.zero(), 5));
  const blob = [p(8), p(8), p(8)].map(q => new Particle(new Vector3D(q.position.x + 100, q.position.y + 100, q.position.z + 100), Vector3D.zero(), q.mass));
  entities.push(new Conglomerate(blob, false));
  return entities;
}

function velocities(entities: Entity[]): Vector3D[] {
  return entities.map(e => e.velocity);
}

describe('PhysicsEngine.applyGravity fast path', () => {
  it.each([1, 2, 3])('gives the same velocities as the generic loop (scene %i)', seed => {
    const a = scene(seed);
    const b = scene(seed);
    new PhysicsEngine(newtonian, 0).applyGravity(a, 0.05);
    new PhysicsEngine(generic, 0).applyGravity(b, 0.05);
    const va = velocities(a);
    const vb = velocities(b);
    va.forEach((v, i) => {
      const scale = Math.max(vb[i].magnitude(), 1e-9);
      expect(v.subtract(vb[i]).magnitude() / scale).toBeLessThan(1e-9);
    });
  });

  it('conserves total momentum', () => {
    const entities = scene(4);
    const momentum = (list: Entity[]) =>
      list.reduce((sum, e) => sum.add(e.velocity.multiply(e instanceof Conglomerate ? e.totalMass : e.mass)), Vector3D.zero());
    const before = momentum(entities);
    new PhysicsEngine(newtonian, 0).applyGravity(entities, 0.05);
    expect(momentum(entities).subtract(before).magnitude()).toBeLessThan(1e-9);
  });

  it('handles zero, one and two entities', () => {
    const engine = new PhysicsEngine(newtonian, 0);
    expect(() => engine.applyGravity([], 0.1)).not.toThrow();
    const lone = new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 1);
    engine.applyGravity([lone], 0.1);
    expect(lone.velocity.magnitude()).toBe(0);
    const other = new Particle(new Vector3D(10, 0, 0), Vector3D.zero(), 1);
    engine.applyGravity([lone, other], 0.1);
    expect(lone.velocity.x).toBeGreaterThan(0);
    expect(other.velocity.x).toBeLessThan(0);
  });

  it('can be called repeatedly with a growing and shrinking number of entities', () => {
    const engine = new PhysicsEngine(newtonian, 0);
    for (const n of [5, 80, 3, 200, 10]) {
      const entities = Array.from({ length: n }, (_, i) => new Particle(new Vector3D(i * 7, (i % 5) * 3, 0), Vector3D.zero(), 1 + (i % 4)));
      engine.applyGravity(entities, 0.01);
      expect(entities.every(e => Number.isFinite(e.velocity.x))).toBe(true);
    }
  });
});
