import { describe, it, expect } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Conglomerate } from '../../src/core/Conglomerate';
import { PhysicsEngine } from '../../src/core/PhysicsEngine';
import { NewtonianGravity } from '../../src/core/GravityFormula';

function rod(): Conglomerate {
  // Two unit masses on the x axis: inertia tensor diag(0, 2, 2)
  return new Conglomerate(
    [
      new Particle(new Vector3D(-1, 0, 0), Vector3D.zero(), 1),
      new Particle(new Vector3D(1, 0, 0), Vector3D.zero(), 1)
    ],
    false
  );
}

function tripod(): Conglomerate {
  // Asymmetric, non-planar body with a full-rank inertia tensor
  return new Conglomerate(
    [
      new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 2),
      new Particle(new Vector3D(3, 0, 0), Vector3D.zero(), 1),
      new Particle(new Vector3D(0, 2, 0), Vector3D.zero(), 3),
      new Particle(new Vector3D(1, 1, 4), Vector3D.zero(), 1.5)
    ],
    false
  );
}

describe('Angular dynamics use the full inertia tensor', () => {
  it('applyTorque: Δω = I⁻¹ τ Δt, not τ Δt / (trace/3)', () => {
    const c = rod();
    c.applyTorque(new Vector3D(0, 0, 2), 1);
    // I_zz = 2 -> ω_z = 1. The scalar approximation (trace/3 = 4/3) would give 1.5.
    expect(c.angularVelocity.z).toBeCloseTo(1, 9);
    expect(c.angularVelocity.x).toBeCloseTo(0, 9);
    expect(c.angularVelocity.y).toBeCloseTo(0, 9);
  });

  it('applyTorque changes angular momentum by exactly τ Δt', () => {
    const c = tripod();
    const torque = new Vector3D(1, -2, 0.5);
    c.applyTorque(torque, 0.25);
    const L = c.calculateAngularMomentum();
    expect(L.x).toBeCloseTo(0.25, 9);
    expect(L.y).toBeCloseTo(-0.5, 9);
    expect(L.z).toBeCloseTo(0.125, 9);
  });

  it('collision impulse changes angular momentum by r × J', () => {
    const engine = new PhysicsEngine(new NewtonianGravity(1, 0.01), 0);
    const c = tripod();
    const point = c.centerOfMass.add(new Vector3D(2, 1, -1));
    const impulse = new Vector3D(0.5, -1, 2);
    const expected = point.subtract(c.centerOfMass).cross(impulse);

    (engine as any).applyImpulse(c, impulse, point);

    const L = c.calculateAngularMomentum();
    expect(L.x).toBeCloseTo(expected.x, 9);
    expect(L.y).toBeCloseTo(expected.y, 9);
    expect(L.z).toBeCloseTo(expected.z, 9);
  });
});

describe('Rotation is neither damped nor capped', () => {
  it('keeps angular speed constant over many steps', () => {
    const c = rod();
    c.angularVelocity = new Vector3D(0, 0, 3);
    for (let i = 0; i < 600; i++) c.update(1 / 60);
    expect(c.angularVelocity.magnitude()).toBeCloseTo(3, 12);
  });

  it('turns by ω Δt even for large angular speed', () => {
    const c = rod();
    c.angularVelocity = new Vector3D(0, 0, 20);
    c.update(0.01); // 0.2 rad
    const rel = c.particles[1].position.subtract(c.centerOfMass);
    expect(Math.atan2(rel.y, rel.x)).toBeCloseTo(0.2, 9);
  });
});
