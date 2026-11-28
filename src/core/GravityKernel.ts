/**
 * Pairwise Newtonian gravity kernel shared by every code path that computes
 * forces without going through `GravityFormula.calculate` (Barnes-Hut octree,
 * physics workers). The GPU shaders repeat the same formula in WGSL/GLSL.
 *
 * It must stay identical to `NewtonianGravity.calculate`:
 *   |F| = G * m1 * m2 / max(r, epsilon)^2,  direction = (dx, dy, dz) / r
 * and no force below MIN_DISTANCE_SQ (coincident bodies).
 */

export const MIN_DISTANCE_SQ = 1e-10;

/**
 * Factor k such that the force on body 1 is k * (dx, dy, dz), where (dx, dy, dz)
 * points from body 1 to body 2 and distSq is its squared length (no softening added).
 */
export function gravityScale(G: number, m1: number, m2: number, distSq: number, epsilon: number): number {
  if (distSq < MIN_DISTANCE_SQ) {
    return 0;
  }
  const distance = Math.sqrt(distSq);
  const effective = distance > epsilon ? distance : epsilon;
  return (G * m1 * m2) / (effective * effective * distance);
}
