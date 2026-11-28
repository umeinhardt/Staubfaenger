import { Vector3D } from './Vector3D';

/**
 * Boundary class for 3D cubic space with wrap-around behavior
 * Defines a cubic volume where particles wrap around when they exit any face
 */
export class Boundary {
  /**
   * Create a new boundary
   * @param min - Minimum corner of the cubic boundary
   * @param max - Maximum corner of the cubic boundary
   * @throws Error if min >= max in any dimension
   */
  constructor(
    public readonly min: Vector3D,
    public readonly max: Vector3D
  ) {
    if (min.x >= max.x || min.y >= max.y || min.z >= max.z) {
      throw new Error('Invalid boundary: min must be less than max in all dimensions');
    }
  }

  /**
   * Wrap a position around the boundary if it's outside
   * Implements periodic boundary conditions for all 6 faces
   * @param position - Position to wrap
   * @returns Wrapped position inside the boundary
   */
  wrapPosition(position: Vector3D): Vector3D {
    let { x, y, z } = position;

    const width = this.max.x - this.min.x;
    const height = this.max.y - this.min.y;
    const depth = this.max.z - this.min.z;

    // Wrap x dimension
    if (x < this.min.x) {
      x = this.max.x - (this.min.x - x) % width;
    } else if (x > this.max.x) {
      x = this.min.x + (x - this.max.x) % width;
    }

    // Wrap y dimension
    if (y < this.min.y) {
      y = this.max.y - (this.min.y - y) % height;
    } else if (y > this.max.y) {
      y = this.min.y + (y - this.max.y) % height;
    }

    // Wrap z dimension
    if (z < this.min.z) {
      z = this.max.z - (this.min.z - z) % depth;
    } else if (z > this.max.z) {
      z = this.min.z + (z - this.max.z) % depth;
    }

    return new Vector3D(x, y, z);
  }

  /**
   * Check if a position is outside the boundary
   * @param position - Position to check
   * @returns True if position is outside the boundary
   */
  isOutside(position: Vector3D): boolean {
    return (
      position.x < this.min.x ||
      position.x > this.max.x ||
      position.y < this.min.y ||
      position.y > this.max.y ||
      position.z < this.min.z ||
      position.z > this.max.z
    );
  }

  /**
   * Get a random spawn position on one of the 6 boundary faces
   * @returns Position on a randomly selected boundary face
   */
  getRandomSpawnPosition(): Vector3D {
    const face = Math.floor(Math.random() * 6);
    const width = this.max.x - this.min.x;
    const height = this.max.y - this.min.y;
    const depth = this.max.z - this.min.z;

    switch (face) {
      case 0: // -X face (min x)
        return new Vector3D(
          this.min.x,
          this.min.y + Math.random() * height,
          this.min.z + Math.random() * depth
        );
      case 1: // +X face (max x)
        return new Vector3D(
          this.max.x,
          this.min.y + Math.random() * height,
          this.min.z + Math.random() * depth
        );
      case 2: // -Y face (min y)
        return new Vector3D(
          this.min.x + Math.random() * width,
          this.min.y,
          this.min.z + Math.random() * depth
        );
      case 3: // +Y face (max y)
        return new Vector3D(
          this.min.x + Math.random() * width,
          this.max.y,
          this.min.z + Math.random() * depth
        );
      case 4: // -Z face (min z)
        return new Vector3D(
          this.min.x + Math.random() * width,
          this.min.y + Math.random() * height,
          this.min.z
        );
      case 5: // +Z face (max z)
        return new Vector3D(
          this.min.x + Math.random() * width,
          this.min.y + Math.random() * height,
          this.max.z
        );
      default:
        // Should never reach here
        return new Vector3D(this.min.x, this.min.y, this.min.z);
    }
  }

  /**
   * Get an inward-pointing velocity for a particle spawned at the given position
   * The velocity points in a random direction into the boundary (hemisphere)
   * @param position - Spawn position on a boundary face
   * @param speed - Magnitude of the velocity
   * @returns Velocity vector pointing inward from the spawn position
   */
  getSpawnVelocity(position: Vector3D, speed: number): Vector3D {
    // Determine which face the particle is spawned on: the nearest one. Matching the
    // first face within an epsilon picked the wrong face for positions near an edge.
    const faces: Array<{ distance: number; normal: Vector3D }> = [
      { distance: Math.abs(position.x - this.min.x), normal: new Vector3D(1, 0, 0) },
      { distance: Math.abs(position.x - this.max.x), normal: new Vector3D(-1, 0, 0) },
      { distance: Math.abs(position.y - this.min.y), normal: new Vector3D(0, 1, 0) },
      { distance: Math.abs(position.y - this.max.y), normal: new Vector3D(0, -1, 0) },
      { distance: Math.abs(position.z - this.min.z), normal: new Vector3D(0, 0, 1) },
      { distance: Math.abs(position.z - this.max.z), normal: new Vector3D(0, 0, -1) }
    ];
    const inwardNormal = faces.reduce((best, face) => (face.distance < best.distance ? face : best)).normal;

    // Perpendicular vectors to the inward normal
    const tangent1 = (Math.abs(inwardNormal.x) > 0.5
      ? new Vector3D(0, 1, 0)
      : new Vector3D(1, 0, 0)
    ).cross(inwardNormal).normalize();
    const tangent2 = inwardNormal.cross(tangent1).normalize();

    // Requirement 6.8 / Property 27: the velocity must point toward the interior,
    // i.e. have a positive component toward the center of the boundary. A direction
    // from the inward hemisphere can still point away from the center when it is
    // mostly tangential, so such directions are rejected.
    const center = new Vector3D(
      (this.min.x + this.max.x) / 2,
      (this.min.y + this.max.y) / 2,
      (this.min.z + this.max.z) / 2
    );
    const toCenter = center.subtract(position);

    let direction = toCenter.normalize();
    for (let attempt = 0; attempt < 32; attempt++) {
      // Random direction within the hemisphere pointing inward (spherical coordinates)
      const theta = Math.random() * 2 * Math.PI; // 0 to 2π
      const phi = Math.random() * Math.PI / 2; // 0 to π/2
      const candidate = inwardNormal.multiply(Math.cos(phi))
        .add(tangent1.multiply(Math.sin(phi) * Math.cos(theta)))
        .add(tangent2.multiply(Math.sin(phi) * Math.sin(theta)))
        .normalize();
      if (candidate.dot(toCenter) > 0) {
        direction = candidate;
        break;
      }
    }

    // Scale to desired speed
    return direction.multiply(speed);
  }

  /**
   * Bounce a position and velocity off the boundary walls
   * Applies elasticity to reduce energy at each bounce
   * @param position - Current position (may be outside boundary)
   * @param velocity - Current velocity
   * @param elasticity - Coefficient of restitution (0 = no bounce, 1 = perfect bounce)
   * @returns Object with bounced position and velocity
   */
  bounceOffBoundary(position: Vector3D, velocity: Vector3D, elasticity: number): { position: Vector3D; velocity: Vector3D } {
    let { x, y, z } = position;
    let { x: vx, y: vy, z: vz } = velocity;

    // Track which walls were hit to avoid double-applying friction
    let hitWall = false;

    // Bounce off X boundaries
    if (x < this.min.x) {
      x = this.min.x;
      vx = Math.abs(vx) * elasticity; // Reverse and apply elasticity
      hitWall = true;
    } else if (x > this.max.x) {
      x = this.max.x;
      vx = -Math.abs(vx) * elasticity; // Reverse and apply elasticity
      hitWall = true;
    }

    // Bounce off Y boundaries
    if (y < this.min.y) {
      y = this.min.y;
      vy = Math.abs(vy) * elasticity; // Reverse and apply elasticity
      hitWall = true;
    } else if (y > this.max.y) {
      y = this.max.y;
      vy = -Math.abs(vy) * elasticity; // Reverse and apply elasticity
      hitWall = true;
    }

    // Bounce off Z boundaries
    if (z < this.min.z) {
      z = this.min.z;
      vz = Math.abs(vz) * elasticity; // Reverse and apply elasticity
      hitWall = true;
    } else if (z > this.max.z) {
      z = this.max.z;
      vz = -Math.abs(vz) * elasticity; // Reverse and apply elasticity
      hitWall = true;
    }

    // Apply friction to all components once if any wall was hit
    // This simulates energy loss without double-applying
    if (hitWall) {
      const friction = 0.95; // Slight friction at walls
      vx *= friction;
      vy *= friction;
      vz *= friction;
    }

    return {
      position: new Vector3D(x, y, z),
      velocity: new Vector3D(vx, vy, vz)
    };
  }
}
