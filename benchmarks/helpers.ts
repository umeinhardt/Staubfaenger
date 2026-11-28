/**
 * Shared scene builders for the benchmarks. Everything is seeded, so every run (and
 * every version of the code) measures exactly the same scene.
 */
import { Vector3D } from '../src/core/Vector3D';
import { Particle } from '../src/core/Particle';
import { Conglomerate } from '../src/core/Conglomerate';

/** Deterministic pseudo random numbers in [0, 1) (LCG) */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** Run `fn` with Math.random replaced by a seeded generator (for code that calls it) */
export function withSeededRandom<T>(seed: number, fn: () => T): T {
  const original = Math.random;
  Math.random = seeded(seed);
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

/** n particles of mass 1..10, uniformly distributed in a cube of the given side, at rest */
export function scatter(n: number, side: number, seed = 1): Particle[] {
  const rnd = seeded(seed);
  return withSeededRandom(seed, () =>
    Array.from({ length: n }, () =>
      new Particle(
        new Vector3D((rnd() - 0.5) * side, (rnd() - 0.5) * side, (rnd() - 0.5) * side),
        Vector3D.zero(),
        1 + rnd() * 9
      )
    )
  );
}

/** A conglomerate of k particles packed in a ball, built without position adjustment */
export function ball(k: number, center: Vector3D, seed = 3): Conglomerate {
  const rnd = seeded(seed);
  const radius = Math.cbrt(k) * 2.2;
  const particles = Array.from({ length: k }, () => {
    let x, y, z;
    do {
      x = (rnd() * 2 - 1) * radius;
      y = (rnd() * 2 - 1) * radius;
      z = (rnd() * 2 - 1) * radius;
    } while (x * x + y * y + z * z > radius * radius);
    return new Particle(new Vector3D(center.x + x, center.y + y, center.z + z), Vector3D.zero(), 1 + rnd() * 3);
  });
  return new Conglomerate(particles, false);
}

/** Particle counts used by the scaling benchmarks */
export const SIZES = [100, 200, 500, 1000, 2000];
