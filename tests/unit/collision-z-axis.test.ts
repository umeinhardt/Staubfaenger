import { describe, it, expect } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Conglomerate } from '../../src/core/Conglomerate';
import { CollisionDetector } from '../../src/core/CollisionDetector';
import { SpatialHash } from '../../src/core/SpatialHash';

function conglomerateAt(z: number): Conglomerate {
  // Two touching unit-mass particles (radius 1) centred on (0, 0, z)
  return new Conglomerate(
    [
      new Particle(new Vector3D(-1, 0, z), Vector3D.zero(), 1),
      new Particle(new Vector3D(1, 0, z), Vector3D.zero(), 1)
    ],
    false
  );
}

describe('Conglomerate collisions use the z coordinate', () => {
  it('does not collide conglomerates that only overlap in the xy projection', async () => {
    const detector = new CollisionDetector(5);
    const a = conglomerateAt(0);
    const b = conglomerateAt(100);
    expect(detector.checkCollision(a, b)).toBe(false);
    expect(await detector.detectCollisions([a, b])).toHaveLength(0);
  });

  it('collides conglomerates that overlap in 3D', async () => {
    const detector = new CollisionDetector(5);
    const a = conglomerateAt(0);
    const b = conglomerateAt(1);
    expect(detector.checkCollision(a, b)).toBe(true);
    expect(await detector.detectCollisions([a, b])).toHaveLength(1);
  });

  it('does not collide a particle with a conglomerate at a different z', async () => {
    const detector = new CollisionDetector(5);
    const c = conglomerateAt(0);
    const p = new Particle(new Vector3D(0, 0, 50), Vector3D.zero(), 1);
    expect(detector.checkCollision(c, p)).toBe(false);
    expect(await detector.detectCollisions([c, p])).toHaveLength(0);
  });

  it('spatial hash places a conglomerate in cells at its real z', () => {
    const hash = new SpatialHash(5);
    const near = conglomerateAt(100);
    const far = new Particle(new Vector3D(0, 0, 0), Vector3D.zero(), 1);
    hash.insert(near);
    expect(hash.getNearby(far)).not.toContain(near);
    expect(hash.getNearby(conglomerateAt(100))).toContain(near);
  });
});
