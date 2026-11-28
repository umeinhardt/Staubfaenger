/**
 * The physics worker must compute the same forces as the reference implementation,
 * in both the postMessage and the SharedArrayBuffer mode.
 */
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { PhysicsEngine } from '../../src/core/PhysicsEngine';
import { NewtonianGravity } from '../../src/core/GravityFormula';

const G = 1.3;
const EPS = 0.01;
const engine = new PhysicsEngine(new NewtonianGravity(G, EPS), 0);
const posted: any[] = [];
let onmessage: (e: { data: unknown }) => void;

beforeAll(async () => {
  (globalThis as any).self = globalThis;
  (globalThis as any).postMessage = (m: unknown) => posted.push(m);
  await import('../../src/workers/physics.worker');
  onmessage = (globalThis as any).onmessage;
});

// distances below, at and above epsilon
const particles = [
  new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 3),
  new Particle(new Vector3D(0.004, 0.003, 0), Vector3D.zero(), 7),
  new Particle(new Vector3D(0.5, -0.2, 0.1), Vector3D.zero(), 2),
  new Particle(new Vector3D(20, 10, -5), Vector3D.zero(), 5)
];

function reference(i: number): Vector3D {
  return particles.reduce(
    (f, p, j) => (j === i ? f : f.add(engine.calculateGravitationalForce(particles[i], p))),
    Vector3D.zero()
  );
}

describe('physics worker', () => {
  it('postMessage mode matches NewtonianGravity', () => {
    posted.length = 0;
    onmessage({
      data: {
        type: 'computeGravity',
        G,
        epsilon: EPS,
        deltaTime: 0.016,
        entities: particles.map(p => ({
          id: p.id, type: 'particle', mass: p.mass,
          position: { x: p.position.x, y: p.position.y, z: p.position.z },
          velocity: { x: 0, y: 0, z: 0 }
        }))
      }
    });
    const results = posted[0].results as Array<{ id: string; force: { x: number; y: number; z: number } }>;
    particles.forEach((p, i) => {
      const f = results.find(r => r.id === p.id)!.force;
      const ref = reference(i);
      expect(Math.hypot(f.x - ref.x, f.y - ref.y, f.z - ref.z) / ref.magnitude()).toBeLessThan(1e-9);
    });
  });

  it('SharedArrayBuffer mode matches NewtonianGravity', () => {
    const n = particles.length;
    const positions = new SharedArrayBuffer(n * 3 * 8);
    const masses = new SharedArrayBuffer(n * 8);
    const forces = new SharedArrayBuffer(n * 3 * 8);
    const pos = new Float64Array(positions);
    const m = new Float64Array(masses);
    particles.forEach((p, i) => {
      pos.set([p.position.x, p.position.y, p.position.z], i * 3);
      m[i] = p.mass;
    });
    onmessage({ data: { type: 'initSharedBuffers', positions, masses, forces, maxEntities: n } });
    onmessage({ data: { type: 'computeGravityShared', start: 0, end: n, numEntities: n, G, epsilon: EPS } });
    const out = new Float64Array(forces);
    particles.forEach((_, i) => {
      const ref = reference(i);
      const d = Math.hypot(out[i * 3] - ref.x, out[i * 3 + 1] - ref.y, out[i * 3 + 2] - ref.z);
      expect(d / ref.magnitude()).toBeLessThan(1e-9);
    });
  });
});
