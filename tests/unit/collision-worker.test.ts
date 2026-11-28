/**
 * Collision worker in SharedArrayBuffer mode: several workers, each with a range of
 * entities, must together report every colliding pair exactly once.
 * The workers are simulated by calling the worker's message handler in turn.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { CollisionDetector } from '../../src/core/CollisionDetector';

const MAX_ENTITIES = 500;
const MAX_COLLISIONS = 50;
let onmessage: (e: { data: unknown }) => void;

beforeAll(async () => {
  (globalThis as any).self = globalThis;
  (globalThis as any).postMessage = () => {};
  await import('../../src/workers/collision.worker');
  onmessage = (globalThis as any).onmessage;
});

function crowd(n: number, size: number): Particle[] {
  let seed = 99;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  return Array.from({ length: n }, () =>
    new Particle(new Vector3D(rnd() * size, rnd() * size, rnd() * size), Vector3D.zero(), 1 + rnd() * 3)
  );
}

/** Run `workers` simulated workers and return the reported index pairs plus the raw count */
function runWorkers(particles: Particle[], workers: number, cellSize: number, maxCollisions = MAX_COLLISIONS) {
  const n = particles.length;
  const positions = new SharedArrayBuffer(MAX_ENTITIES * 3 * 8);
  const radii = new SharedArrayBuffer(MAX_ENTITIES * 8);
  const collisions = new SharedArrayBuffer((1 + maxCollisions * 2) * 4);
  const pos = new Float64Array(positions);
  const rad = new Float64Array(radii);
  particles.forEach((p, i) => {
    pos.set([p.position.x, p.position.y, p.position.z], i * 3);
    rad[i] = p.radius;
  });
  onmessage({ data: { type: 'initSharedBuffers', positions, radii, collisions, maxEntities: MAX_ENTITIES, maxCollisions } });

  const shared = new Int32Array(collisions);
  Atomics.store(shared, 0, 0);
  const chunk = Math.ceil(n / workers);
  for (let w = 0; w < workers; w++) {
    const start = w * chunk;
    if (start >= n) break;
    onmessage({ data: { type: 'detectCollisionsShared', start, end: Math.min(start + chunk, n), numEntities: n, cellSize } });
  }
  const count = Atomics.load(shared, 0);
  const pairs: string[] = [];
  for (let k = 0; k < Math.min(count, maxCollisions); k++) {
    const a = shared[1 + k * 2];
    const b = shared[1 + k * 2 + 1];
    pairs.push(a < b ? `${a}:${b}` : `${b}:${a}`);
  }
  return { pairs, count };
}

describe('collision worker (SharedArrayBuffer mode)', () => {
  it('reports every pair exactly once, whatever the number of workers', async () => {
    const particles = crowd(120, 40);
    const detector = new CollisionDetector(5);
    const index = new Map(particles.map((p, i) => [p.id, i]));
    const expected = (await detector.detectCollisions(particles))
      .map(c => {
        const a = index.get(c.entity1.id)!;
        const b = index.get(c.entity2.id)!;
        return a < b ? `${a}:${b}` : `${b}:${a}`;
      })
      .sort();
    expect(expected.length).toBeGreaterThan(5);

    for (const workers of [1, 2, 3, 7]) {
      const { pairs } = runWorkers(particles, workers, 5, 1000);
      expect(pairs.sort()).toEqual(expected);
    }
  });

  it('counts past the capacity so the caller can detect an overflow', () => {
    const particles = crowd(120, 25); // dense: many more than MAX_COLLISIONS pairs
    const { pairs, count } = runWorkers(particles, 3, 5, MAX_COLLISIONS);
    expect(count).toBeGreaterThan(MAX_COLLISIONS);
    expect(pairs).toHaveLength(MAX_COLLISIONS);
  });
});
