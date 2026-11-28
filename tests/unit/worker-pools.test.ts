import { describe, it, expect, vi, afterEach } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { NewtonianGravity } from '../../src/core/GravityFormula';
import { CollisionDetector } from '../../src/core/CollisionDetector';
import { CollisionWorkerPool } from '../../src/core/CollisionWorkerPool';
import { PhysicsWorkerPool } from '../../src/core/PhysicsWorkerPool';
import { ParallelPhysicsEngine } from '../../src/core/ParallelPhysicsEngine';
import { BarnesHutPhysicsEngine } from '../../src/core/BarnesHutPhysicsEngine';

let workersCreated = 0;
class CountingWorker {
  constructor() {
    workersCreated++;
  }
  postMessage(): void {}
  addEventListener(): void {}
  removeEventListener(): void {}
  terminate(): void {}
}

afterEach(() => {
  vi.unstubAllGlobals();
  workersCreated = 0;
});

describe('worker pools without SharedArrayBuffer', () => {
  // The postMessage fallback sends every entity to every worker, which then does the
  // whole job: N times the work of the main thread. The pools must refuse instead.
  it('collision pool starts no workers', async () => {
    vi.stubGlobal('Worker', CountingWorker);
    vi.stubGlobal('SharedArrayBuffer', undefined);
    const pool = new CollisionWorkerPool(4);
    await pool.initialize();
    expect(pool.isEnabled()).toBe(false);
    expect(workersCreated).toBe(0);
  });

  it('physics pool starts no workers', async () => {
    vi.stubGlobal('Worker', CountingWorker);
    vi.stubGlobal('SharedArrayBuffer', undefined);
    const pool = new PhysicsWorkerPool(4);
    await pool.initialize();
    expect(pool.isEnabled()).toBe(false);
    expect(workersCreated).toBe(0);
  });
});

describe('gravity workers are opt-in', () => {
  it('ParallelPhysicsEngine starts no workers by default', async () => {
    vi.stubGlobal('Worker', CountingWorker);
    const engine = new ParallelPhysicsEngine(new NewtonianGravity(1, 0.01), 0, false, 4);
    await engine.initialize();
    expect(engine.isUsingWorkers()).toBe(false);
    expect(workersCreated).toBe(0);
  });

  it('the default Barnes-Hut engine starts no workers', async () => {
    vi.stubGlobal('Worker', CountingWorker);
    const engine = new BarnesHutPhysicsEngine(new NewtonianGravity(1, 0.01), 0);
    await engine.initialize();
    expect(engine.isUsingWorkers()).toBe(false);
    expect(workersCreated).toBe(0);
  });

  it('applyGravity runs synchronously for 80 entities (applies forces before returning)', async () => {
    const engine = new ParallelPhysicsEngine(new NewtonianGravity(1, 0.01), 0, false, 4);
    await engine.initialize();
    const ps = Array.from({ length: 80 }, (_, i) =>
      new Particle(new Vector3D(i * 3, (i % 7) * 2, 0), Vector3D.zero(), 1 + (i % 5))
    );
    engine.applyGravity(ps, 0.1);
    expect(ps.some(p => p.velocity.magnitude() > 0)).toBe(true);
  });
});

describe('CollisionDetector with a worker pool', () => {
  const touching = () => [
    new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 4),
    new Particle(new Vector3D(1, 0, 0), Vector3D.zero(), 4)
  ];

  function withPool(result: unknown) {
    const detector = new CollisionDetector(5);
    (detector as any).workerPool = {
      isEnabled: () => true,
      detectCollisionsParallel: async () => result
    };
    (detector as any).useWorkers = true;
    return detector;
  }

  it('falls back to the single-threaded detection when the pool does not handle the call', async () => {
    const found = await withPool(null).detectCollisions(touching());
    expect(found).toHaveLength(1);
  });

  it('trusts the pool when it reports no collisions (no second, single-threaded pass)', async () => {
    const found = await withPool([]).detectCollisions(touching());
    expect(found).toHaveLength(0);
  });
});
