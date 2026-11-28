/**
 * Octree data structure for Barnes-Hut algorithm
 * Divides 3D space into 8 octants recursively
 *
 * The tree is stored in typed arrays (one entry per node in each array) instead of node
 * objects, and the force traversal uses an explicit stack. Building and traversing the tree
 * therefore allocates nothing per node, which dominated the cost of the object based version.
 */
import { Vector3D } from './Vector3D';
import { Entity } from './PhysicsEngine';
import { Particle } from './Particle';
import { gravityScale } from './GravityKernel';

/**
 * Axis-aligned bounding box in 3D space
 */
export interface AABB {
  min: Vector3D;
  max: Vector3D;
}

const NONE = -1;

// Layout of a node in Octree.nodeData (F doubles) and Octree.nodeInt (I ints)
const F = 11;
const COM_X = 0, COM_Y = 1, COM_Z = 2, MASS = 3;
const MIN_X = 4, MIN_Y = 5, MIN_Z = 6, MAX_X = 7, MAX_Y = 8, MAX_Z = 9, WIDTH_SQ = 10;
const I = 10;
const FIRST_BODY = 8; // children are 0..7
const LEAF = 9;

/**
 * Octree for spatial partitioning in 3D
 * Used by Barnes-Hut algorithm for O(n log n) gravity computation
 *
 * A node is either a leaf holding one body (or several bodies when it sits at the maximum
 * depth and cannot be split further) or an internal node with up to 8 children. Every node
 * keeps the total mass and center of mass of everything below it.
 */
export class Octree {
  private maxDepth: number;
  private theta: number; // Barnes-Hut opening angle parameter

  // Bodies, in insertion order
  private bodyCount = 0;
  private bodyX = new Float64Array(64);
  private bodyY = new Float64Array(64);
  private bodyZ = new Float64Array(64);
  private bodyMass = new Float64Array(64);
  private bodyEntity: Entity[] = [];
  private bodyNext = new Int32Array(64); // next body in the same maximum-depth leaf
  private indexOfEntity = new Map<Entity, number>();

  // Nodes, interleaved: all numbers of one node are next to each other in memory, so
  // visiting a node touches one or two cache lines instead of ten
  //   nodeData[node * F + ...]: center of mass (x, y, z), mass, bounds min (x, y, z) and
  //                             max (x, y, z), squared width (x extent) of the node
  //   nodeInt[node * I + ...]:  8 children, first body of a leaf, leaf flag
  private nodeCount = 0;
  private nodeData = new Float64Array(F * 64);
  private nodeInt = new Int32Array(I * 64).fill(NONE);

  private stack: Int32Array;

  /**
   * Create a new octree
   * @param bounds - Bounding box of the entire space
   * @param maxDepth - Maximum tree depth (default: 20)
   * @param theta - Opening angle parameter for Barnes-Hut (default: 0.5)
   */
  constructor(bounds: AABB, maxDepth: number = 20, theta: number = 0.5) {
    this.maxDepth = maxDepth;
    this.theta = theta;
    // Depth first traversal pushes at most 8 children per level
    this.stack = new Int32Array(8 * (maxDepth + 2) + 8);
    this.newNode(
      bounds.min.x, bounds.min.y, bounds.min.z,
      bounds.max.x, bounds.max.y, bounds.max.z
    );
  }

  /**
   * Insert an entity into the octree
   * @returns Index of the entity (insertion order), for calculateForceOnIndex
   */
  insert(entity: Entity): number {
    const index = this.bodyCount;
    this.ensureBodyCapacity(index + 1);
    const position = entity instanceof Particle ? entity.position : (entity as any).centerOfMass;
    this.bodyX[index] = position.x;
    this.bodyY[index] = position.y;
    this.bodyZ[index] = position.z;
    this.bodyMass[index] = entity instanceof Particle ? entity.mass : (entity as any).totalMass;
    this.bodyNext[index] = NONE;
    this.bodyEntity[index] = entity;
    this.indexOfEntity.set(entity, index);
    this.bodyCount++;
    this.insertBody(0, index, 0);
    return index;
  }

  /**
   * Add a body to a node and everything below it
   */
  private insertBody(node: number, body: number, depth: number): void {
    const x = this.bodyX[body];
    const y = this.bodyY[body];
    const z = this.bodyZ[body];
    const m = this.bodyMass[body];
    const d = this.nodeData;
    const n = node * F;

    // Update center of mass and total mass
    if (d[n + MASS] === 0) {
      d[n + COM_X] = x;
      d[n + COM_Y] = y;
      d[n + COM_Z] = z;
      d[n + MASS] = m;
    } else {
      // Weighted average: COM = (m1*p1 + m2*p2) / (m1 + m2)
      const total = d[n + MASS] + m;
      d[n + COM_X] = (d[n + COM_X] * d[n + MASS] + x * m) / total;
      d[n + COM_Y] = (d[n + COM_Y] * d[n + MASS] + y * m) / total;
      d[n + COM_Z] = (d[n + COM_Z] * d[n + MASS] + z * m) / total;
      d[n + MASS] = total;
    }

    const ni = this.nodeInt;
    const k = node * I;
    if (ni[k + LEAF]) {
      // Empty leaf: store the body here
      const existing = ni[k + FIRST_BODY];
      if (existing === NONE) {
        ni[k + FIRST_BODY] = body;
        return;
      }
      // At maximum depth the leaf cannot be split: keep every body in the leaf so that
      // it still interacts with the others (and not with itself)
      if (depth >= this.maxDepth) {
        let last = existing;
        while (this.bodyNext[last] !== NONE) last = this.bodyNext[last];
        this.bodyNext[last] = body;
        return;
      }
      // Leaf already holds a body: split it and put both bodies into the octants
      ni[k + FIRST_BODY] = NONE;
      ni[k + LEAF] = 0;
      this.insertBody(this.childFor(node, this.octant(node, this.bodyX[existing], this.bodyY[existing], this.bodyZ[existing])), existing, depth + 1);
      this.insertBody(this.childFor(node, this.octant(node, x, y, z)), body, depth + 1);
    } else {
      this.insertBody(this.childFor(node, this.octant(node, x, y, z)), body, depth + 1);
    }
  }

  /**
   * Octant index (0-7) of a point within a node:
   * bit 0 = +x half, bit 1 = +y half, bit 2 = +z half
   */
  private octant(node: number, x: number, y: number, z: number): number {
    const d = this.nodeData;
    const n = node * F;
    let octant = 0;
    if (x >= (d[n + MIN_X] + d[n + MAX_X]) / 2) octant |= 1;
    if (y >= (d[n + MIN_Y] + d[n + MAX_Y]) / 2) octant |= 2;
    if (z >= (d[n + MIN_Z] + d[n + MAX_Z]) / 2) octant |= 4;
    return octant;
  }

  /**
   * Child of a node in the given octant, created if it does not exist yet
   */
  private childFor(node: number, octant: number): number {
    const existing = this.nodeInt[node * I + octant];
    if (existing !== NONE) return existing;

    // Read the parent's bounds before newNode may reallocate the arrays
    const n = node * F;
    const minX = this.nodeData[n + MIN_X], minY = this.nodeData[n + MIN_Y], minZ = this.nodeData[n + MIN_Z];
    const maxX = this.nodeData[n + MAX_X], maxY = this.nodeData[n + MAX_Y], maxZ = this.nodeData[n + MAX_Z];
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const child = this.newNode(
      (octant & 1) ? cx : minX,
      (octant & 2) ? cy : minY,
      (octant & 4) ? cz : minZ,
      (octant & 1) ? maxX : cx,
      (octant & 2) ? maxY : cy,
      (octant & 4) ? maxZ : cz
    );
    this.nodeInt[node * I + octant] = child;
    return child;
  }

  private newNode(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): number {
    const node = this.nodeCount;
    this.ensureNodeCapacity(node + 1);
    this.nodeCount++;
    const d = this.nodeData;
    const n = node * F;
    d[n + COM_X] = 0;
    d[n + COM_Y] = 0;
    d[n + COM_Z] = 0;
    d[n + MASS] = 0;
    d[n + MIN_X] = minX;
    d[n + MIN_Y] = minY;
    d[n + MIN_Z] = minZ;
    d[n + MAX_X] = maxX;
    d[n + MAX_Y] = maxY;
    d[n + MAX_Z] = maxZ;
    d[n + WIDTH_SQ] = (maxX - minX) * (maxX - minX);
    const ni = this.nodeInt;
    const k = node * I;
    ni.fill(NONE, k, k + 8);
    ni[k + FIRST_BODY] = NONE;
    ni[k + LEAF] = 1;
    return node;
  }

  private ensureBodyCapacity(needed: number): void {
    if (needed <= this.bodyX.length) return;
    const capacity = Math.max(needed, this.bodyX.length * 2);
    const grow = (a: Float64Array) => { const b = new Float64Array(capacity); b.set(a); return b; };
    this.bodyX = grow(this.bodyX);
    this.bodyY = grow(this.bodyY);
    this.bodyZ = grow(this.bodyZ);
    this.bodyMass = grow(this.bodyMass);
    const next = new Int32Array(capacity);
    next.set(this.bodyNext);
    this.bodyNext = next;
  }

  private ensureNodeCapacity(needed: number): void {
    const capacity = this.nodeData.length / F;
    if (needed <= capacity) return;
    const grown = Math.max(needed, capacity * 2);
    const data = new Float64Array(grown * F);
    data.set(this.nodeData);
    this.nodeData = data;
    const ints = new Int32Array(grown * I).fill(NONE);
    ints.set(this.nodeInt);
    this.nodeInt = ints;
  }

  /**
   * Calculate gravitational force on an entity using Barnes-Hut approximation
   * @param entity - Entity to calculate force for (inserted into this tree, or not)
   * @param G - Gravitational constant
   * @param epsilon - Softening parameter
   * @returns Force vector
   */
  calculateForce(entity: Entity, G: number, epsilon: number): Vector3D {
    const out = new Float64Array(3);
    const index = this.indexOfEntity.get(entity);
    if (index !== undefined) {
      this.calculateForceOnIndex(index, G, epsilon, out);
    } else {
      // An entity that is not in the tree: it only has to be kept out of its own sum,
      // which is a no-op here
      const position = entity instanceof Particle ? entity.position : (entity as any).centerOfMass;
      const mass = entity instanceof Particle ? entity.mass : (entity as any).totalMass;
      this.traverse(position.x, position.y, position.z, mass, NONE, G, epsilon, out);
    }
    return new Vector3D(out[0], out[1], out[2]);
  }

  /**
   * Force on the body with the given insertion index, written into out[0..2]
   * (allocation free; used by the physics engine for every entity in every frame)
   */
  calculateForceOnIndex(index: number, G: number, epsilon: number, out: Float64Array): void {
    this.traverse(this.bodyX[index], this.bodyY[index], this.bodyZ[index], this.bodyMass[index], index, G, epsilon, out);
  }

  /**
   * Barnes-Hut traversal for a body at (px, py, pz) with the given mass.
   * `self` is the body's own index (NONE if it is not in the tree).
   */
  private traverse(
    px: number, py: number, pz: number, mass: number, self: number,
    G: number, epsilon: number, out: Float64Array
  ): void {
    let fx = 0;
    let fy = 0;
    let fz = 0;
    const stack = this.stack;
    const d = this.nodeData;
    const ni = this.nodeInt;
    const thetaSq = this.theta * this.theta;
    let top = 0;
    stack[top++] = 0;

    while (top > 0) {
      const node = stack[--top];
      const n = node * F;
      const nodeMass = d[n + MASS];
      // Empty node
      if (nodeMass === 0) continue;

      // Distance to the node's center of mass
      const dx = d[n + COM_X] - px;
      const dy = d[n + COM_Y] - py;
      const dz = d[n + COM_Z] - pz;
      const distSq = dx * dx + dy * dy + dz * dz;
      const k = node * I;

      if (ni[k + LEAF]) {
        // One body, or several that share a leaf at maximum depth: sum them individually,
        // skipping the body itself
        const first = ni[k + FIRST_BODY];
        if (this.bodyNext[first] === NONE) {
          if (first !== self) {
            const scale = gravityScale(G, mass, nodeMass, distSq, epsilon);
            fx += dx * scale;
            fy += dy * scale;
            fz += dz * scale;
          }
        } else {
          for (let b = first; b !== NONE; b = this.bodyNext[b]) {
            if (b === self) continue;
            const bx = this.bodyX[b] - px;
            const by = this.bodyY[b] - py;
            const bz = this.bodyZ[b] - pz;
            const scale = gravityScale(G, mass, this.bodyMass[b], bx * bx + by * by + bz * bz, epsilon);
            fx += bx * scale;
            fy += by * scale;
            fz += bz * scale;
          }
        }
        continue;
      }

      // Barnes-Hut criterion: s/d < theta (compared squared, no square root) treats the
      // node as a single body. A node that contains the body is never approximated,
      // because its center of mass includes the body's own mass.
      if (
        distSq > 0 && d[n + WIDTH_SQ] < thetaSq * distSq &&
        !(px >= d[n + MIN_X] && px <= d[n + MAX_X] &&
          py >= d[n + MIN_Y] && py <= d[n + MAX_Y] &&
          pz >= d[n + MIN_Z] && pz <= d[n + MAX_Z])
      ) {
        const scale = gravityScale(G, mass, nodeMass, distSq, epsilon);
        fx += dx * scale;
        fy += dy * scale;
        fz += dz * scale;
      } else {
        // Node is too close - open it (children pushed in reverse so they are visited in order)
        for (let o = 7; o >= 0; o--) {
          const child = ni[k + o];
          if (child !== NONE) stack[top++] = child;
        }
      }
    }
    out[0] = fx;
    out[1] = fy;
    out[2] = fz;
  }

  /**
   * Set the theta parameter (opening angle)
   */
  setTheta(theta: number): void {
    this.theta = theta;
  }

  /**
   * Get the theta parameter
   */
  getTheta(): number {
    return this.theta;
  }
}
