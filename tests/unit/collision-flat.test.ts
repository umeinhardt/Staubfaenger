/**
 * The array based single-threaded collision detection must report exactly what the
 * SpatialHash based version reported: same pairs, same order, same orientation.
 */
import { describe, it, expect } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Conglomerate } from '../../src/core/Conglomerate';
import { CollisionDetector } from '../../src/core/CollisionDetector';
import { Entity } from '../../src/core/SpatialHash';

function rng(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function scene(seed: number, particles: number, side: number, blobs = 0, offset = 0): Entity[] {
  const rnd = rng(seed);
  const entities: Entity[] = Array.from({ length: particles }, () =>
    new Particle(
      new Vector3D((rnd() - 0.5) * side + offset, (rnd() - 0.5) * side + offset, (rnd() - 0.5) * side + offset),
      Vector3D.zero(),
      0.5 + rnd() * 9
    )
  );
  for (let b = 0; b < blobs; b++) {
    const c = new Vector3D((rnd() - 0.5) * side, (rnd() - 0.5) * side, (rnd() - 0.5) * side);
    const members = Array.from({ length: 8 }, () =>
      new Particle(new Vector3D(c.x + (rnd() - 0.5) * 12, c.y + (rnd() - 0.5) * 12, c.z + (rnd() - 0.5) * 12), Vector3D.zero(), 1 + rnd() * 3)
    );
    entities.push(new Conglomerate(members, false));
  }
  return entities;
}

function pairs(list: Array<{ entity1: Entity; entity2: Entity }>, entities: Entity[]): string[] {
  const index = new Map(entities.map((e, i) => [e, i]));
  return list.map(p => `${index.get(p.entity1)}:${index.get(p.entity2)}`);
}

describe('flat collision detection equals the SpatialHash version', () => {
  it.each([
    ['sparse', scene(1, 200, 600)],
    ['dense clump', scene(2, 400, 60)],
    ['with conglomerates (large radius, many cells)', scene(3, 150, 200, 12)],
    ['far from the origin, negative coordinates', scene(4, 200, 150, 5, -3000)],
    ['around the origin (cells with negative indices)', scene(5, 300, 80, 4)]
  ])('%s', async (_name, entities) => {
    const detector = new CollisionDetector(20);
    const fast = await detector.detectCollisions(entities);
    const reference = (detector as any).detectCollisionsWithSpatialHash(entities);
    expect(fast.length).toBeGreaterThan(0);
    expect(pairs(fast, entities)).toEqual(pairs(reference, entities));
  });

  it('equals a brute force check of every pair (lower index first)', async () => {
    const entities = scene(6, 250, 120, 6);
    const detector = new CollisionDetector(20);
    const found = pairs(await detector.detectCollisions(entities), entities);
    const expected: string[] = [];
    for (let i = 0; i < entities.length; i++) {
      for (let j = i + 1; j < entities.length; j++) {
        if (detector.checkCollision(entities[i], entities[j])) expected.push(`${i}:${j}`);
      }
    }
    expect([...found].sort()).toEqual([...expected].sort());
    expect(new Set(found).size).toBe(found.length); // every pair once
  });

  it('works with cell sizes smaller and larger than the entities', async () => {
    const entities = scene(7, 150, 100, 3);
    for (const cell of [1, 5, 20, 80, 500]) {
      const detector = new CollisionDetector(cell);
      const fast = await detector.detectCollisions(entities);
      const reference = (detector as any).detectCollisionsWithSpatialHash(entities);
      expect(pairs(fast, entities)).toEqual(pairs(reference, entities));
    }
  });

  it('handles empty, single and coincident entities', async () => {
    const detector = new CollisionDetector(20);
    expect(await detector.detectCollisions([])).toEqual([]);
    const a = new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 4);
    expect(await detector.detectCollisions([a])).toEqual([]);
    const b = new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 4);
    const result = await detector.detectCollisions([a, b]);
    expect(result).toHaveLength(1);
    expect(result[0].entity1).toBe(a);
    expect(result[0].entity2).toBe(b);
  });

  it('can be called with a changing number of entities (scratch arrays are reused)', async () => {
    const detector = new CollisionDetector(20);
    for (const n of [10, 400, 5, 1000, 50]) {
      const entities = scene(10 + n, n, 150);
      const fast = await detector.detectCollisions(entities);
      const reference = (detector as any).detectCollisionsWithSpatialHash(entities);
      expect(pairs(fast, entities)).toEqual(pairs(reference, entities));
    }
  });
});
