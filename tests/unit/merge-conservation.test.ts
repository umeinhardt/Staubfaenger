/**
 * Linear and angular momentum must be conserved when particles and
 * conglomerates merge, including after forces have changed the velocity of an
 * existing conglomerate (the velocities of the particles inside are then stale).
 */
import { describe, it, expect } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Conglomerate } from '../../src/core/Conglomerate';
import { Boundary } from '../../src/core/Boundary';
import { ParticleManager } from '../../src/core/ParticleManager';

type Body = Particle | Conglomerate;

function mass(b: Body): number {
  return b instanceof Conglomerate ? b.totalMass : b.mass;
}
function position(b: Body): Vector3D {
  return b instanceof Conglomerate ? b.centerOfMass : b.position;
}
function momentum(b: Body): Vector3D {
  return b.velocity.multiply(mass(b));
}
/** Angular momentum about the world origin: spin + R x P */
function angularMomentum(b: Body): Vector3D {
  const orbital = position(b).cross(momentum(b));
  return b instanceof Conglomerate ? b.calculateAngularMomentum().add(orbital) : orbital;
}
function total(bodies: Body[], f: (b: Body) => Vector3D): Vector3D {
  return bodies.reduce((sum, b) => sum.add(f(b)), Vector3D.zero());
}
function expectVectorClose(actual: Vector3D, expected: Vector3D, relTol = 1e-6) {
  const scale = Math.max(1, expected.magnitude());
  expect(actual.subtract(expected).magnitude() / scale).toBeLessThan(relTol);
}

function makeConglomerate(x: number, v: Vector3D, spin: Vector3D): Conglomerate {
  const c = new Conglomerate([
    new Particle(new Vector3D(x, 0, 0), v, 2),
    new Particle(new Vector3D(x + 3, 1, 0.5), v, 3),
    new Particle(new Vector3D(x + 1, -2, 2), v, 1)
  ]);
  c.velocity = v;
  c.angularVelocity = spin;
  return c;
}

describe('Merging conserves momentum', () => {
  it('particle + particle (Conglomerate.mergeBodies)', () => {
    const a = new Particle(new Vector3D(0, 0, 0), new Vector3D(3, 1, 0), 2);
    const b = new Particle(new Vector3D(2.5, 0.5, 0), new Vector3D(-1, 0, 2), 5);
    const bodies = [a, b];
    const p0 = total(bodies, momentum);
    const l0 = total(bodies, angularMomentum);

    const merged = Conglomerate.mergeBodies(bodies, 4);

    expectVectorClose(merged.momentum(), p0);
    expectVectorClose(angularMomentum(merged), l0);
  });

  it('conglomerate + conglomerate after forces changed their velocity', () => {
    const c1 = makeConglomerate(0, new Vector3D(1, 0, 0), new Vector3D(0, 0, 1));
    const c2 = makeConglomerate(20, new Vector3D(-2, 0.5, 0), new Vector3D(0.3, 0, -0.7));
    // Forces only change conglomerate.velocity, not the velocity of its particles
    c1.applyForce(new Vector3D(5, 3, -2), 0.5);
    c2.applyForce(new Vector3D(-1, 4, 2), 0.5);
    const bodies = [c1, c2];
    const p0 = total(bodies, momentum);
    const l0 = total(bodies, angularMomentum);

    const merged = c1.merge(c2);

    expectVectorClose(merged.momentum(), p0);
    expectVectorClose(angularMomentum(merged), l0);
  });

  it('ParticleManager merge functions conserve momentum and angular momentum', () => {
    const manager = new ParticleManager(
      new Boundary(new Vector3D(-500, -500, -500), new Vector3D(500, 500, 500)),
      { spawnRate: 1, massRange: [1, 2], energyRange: [1, 2], maxParticles: 0 }
    );

    // particle + particle
    const p1 = new Particle(new Vector3D(0, 0, 0), new Vector3D(2, 0, 0), 2);
    const p2 = new Particle(new Vector3D(1.5, 1, 0), new Vector3D(-1, 1, 0), 3);
    manager.particles.push(p1, p2);
    let bodies: Body[] = [p1, p2];
    let p0 = total(bodies, momentum);
    let l0 = total(bodies, angularMomentum);
    const c1 = manager.createConglomerate(p1, p2);
    expectVectorClose(c1.momentum(), p0);
    expectVectorClose(angularMomentum(c1), l0);

    // conglomerate + particle
    const p3 = new Particle(new Vector3D(10, 4, 1), new Vector3D(-3, 0, 1), 1.5);
    manager.particles.push(p3);
    c1.applyForce(new Vector3D(2, -1, 3), 0.4);
    bodies = [c1, p3];
    p0 = total(bodies, momentum);
    l0 = total(bodies, angularMomentum);
    const c2 = manager.mergeParticleWithConglomerate(p3, c1);
    expectVectorClose(c2.momentum(), p0);
    expectVectorClose(angularMomentum(c2), l0);

    // conglomerate + conglomerate
    const other = makeConglomerate(30, new Vector3D(0, 1, 0), new Vector3D(0, 0.5, 0));
    manager.conglomerates.push(other);
    bodies = [c2, other];
    p0 = total(bodies, momentum);
    l0 = total(bodies, angularMomentum);
    const c3 = manager.mergeConglomerates(c2, other);
    expectVectorClose(c3.momentum(), p0);
    expectVectorClose(angularMomentum(c3), l0);
  });
});
