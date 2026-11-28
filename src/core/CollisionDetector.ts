import { SpatialHash, Entity } from './SpatialHash';
import { Particle } from './Particle';
import { Conglomerate } from './Conglomerate';
import { Vector3D } from './Vector3D';
import { CollisionWorkerPool } from './CollisionWorkerPool';

/** Above this many (entity, cell) entries the flat grid is not used (see detectCollisionsSingleThreaded) */
const MAX_GRID_ENTRIES = 4_000_000;

/**
 * Represents a pair of entities that are colliding
 */
export interface CollisionPair {
  entity1: Entity;
  entity2: Entity;
}

/**
 * Detects collisions between particles and conglomerates using 3D spatial hashing
 * Supports parallel collision detection using Web Workers
 */
export class CollisionDetector {
  private spatialHash: SpatialHash;
  private workerPool: CollisionWorkerPool | null = null;
  private useWorkers: boolean = false;
  private cellSize: number;

  // Scratch space of detectCollisionsSingleThreaded, reused from frame to frame
  private cellMin = new Int32Array(0);
  private cellMax = new Int32Array(0);
  private px = new Float64Array(0);
  private radius = new Float64Array(0);
  private stamp = new Int32Array(0);
  private slotHead = new Int32Array(0);
  private slotTail = new Int32Array(0);
  private slotCell = new Int32Array(0);
  private entryEntity = new Int32Array(0);
  private entryNext = new Int32Array(0);

  /**
   * Create a new collision detector
   * @param cellSize - Size of spatial hash cells (should be ~2x max particle radius)
   */
  constructor(cellSize: number) {
    this.spatialHash = new SpatialHash(cellSize);
    this.cellSize = cellSize;
  }

  /**
   * Initialize worker pool for parallel collision detection
   */
  async initializeWorkers(numWorkers?: number): Promise<void> {
    try {
      this.workerPool = new CollisionWorkerPool(numWorkers);
      await this.workerPool.initialize();
      console.log('Collision detection workers initialized');
    } catch (error) {
      console.warn('Failed to initialize collision workers:', error);
      this.workerPool = null;
    }
  }

  /**
   * Enable or disable parallel collision detection
   */
  setUseWorkers(use: boolean): void {
    this.useWorkers = use && this.workerPool !== null && this.workerPool.isEnabled();
    console.log('Parallel collision detection:', this.useWorkers ? 'enabled' : 'disabled');
  }

  /**
   * Check if using parallel collision detection
   */
  isUsingWorkers(): boolean {
    return this.useWorkers && this.workerPool !== null && this.workerPool.isEnabled();
  }

  /**
   * Detect all collisions among the given entities
   * Uses parallel workers if enabled and entity count is above threshold
   * @param entities - Array of particles and conglomerates to check
   * @returns Array of collision pairs
   */
  async detectCollisions(entities: Entity[]): Promise<CollisionPair[]> {
    // Try parallel detection if enabled
    if (this.useWorkers && this.workerPool) {
      try {
        const workerCollisions = await this.workerPool.detectCollisionsParallel(entities, this.cellSize);
        
        // Convert worker results to CollisionPair objects
        // (null means the workers did not handle this call)
        if (workerCollisions !== null) {
          const entityMap = new Map<string, Entity>();
          for (const entity of entities) {
            entityMap.set(entity.id, entity);
          }

          const collisions: CollisionPair[] = [];
          for (const collision of workerCollisions) {
            const entity1 = entityMap.get(collision.id1);
            const entity2 = entityMap.get(collision.id2);
            
            if (entity1 && entity2) {
              collisions.push({ entity1, entity2 });
            }
          }

          return collisions;
        }
      } catch (error) {
        console.warn('Worker collision detection failed, falling back to single-threaded:', error);
      }
    }

    // Fallback to single-threaded detection
    return this.detectCollisionsSingleThreaded(entities);
  }

  /**
   * Single-threaded collision detection on flat arrays
   *
   * Every entity is entered into all grid cells its bounding box overlaps (cells are looked up
   * in an open addressing hash table of integer cell coordinates, each cell holds a list of
   * entity indices). Every entity is then checked against the entities in the cells it overlaps.
   * Gives exactly the pairs, the pair order and the pair orientation of
   * detectCollisionsWithSpatialHash: lower index first, ordered by that index.
   *
   * @param entities - Array of particles and conglomerates to check
   * @returns Array of collision pairs
   */
  private detectCollisionsSingleThreaded(entities: Entity[]): CollisionPair[] {
    const n = entities.length;
    const collisions: CollisionPair[] = [];
    if (n < 2) return collisions;

    const cell = this.cellSize;
    if (this.cellMin.length < 3 * n) {
      const capacity = Math.ceil(n * 1.25);
      this.cellMin = new Int32Array(3 * capacity);
      this.cellMax = new Int32Array(3 * capacity);
      this.px = new Float64Array(3 * capacity);
      this.radius = new Float64Array(capacity);
      this.stamp = new Int32Array(capacity);
    }
    const { cellMin, cellMax, px, radius, stamp } = this;

    // Bounding box in cells of every entity, and how many (entity, cell) entries there are
    let entries = 0;
    for (let i = 0; i < n; i++) {
      const position = this.getPosition(entities[i]);
      const r = this.getRadius(entities[i]);
      px[3 * i] = position.x;
      px[3 * i + 1] = position.y;
      px[3 * i + 2] = position.z;
      radius[i] = r;
      const x0 = Math.floor((position.x - r) / cell), x1 = Math.floor((position.x + r) / cell);
      const y0 = Math.floor((position.y - r) / cell), y1 = Math.floor((position.y + r) / cell);
      const z0 = Math.floor((position.z - r) / cell), z1 = Math.floor((position.z + r) / cell);
      cellMin[3 * i] = x0; cellMin[3 * i + 1] = y0; cellMin[3 * i + 2] = z0;
      cellMax[3 * i] = x1; cellMax[3 * i + 1] = y1; cellMax[3 * i + 2] = z1;
      entries += (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
      if (!(entries <= MAX_GRID_ENTRIES)) {
        // Entities this large (or NaN/Infinity coordinates) are not worth a flat grid
        return this.detectCollisionsWithSpatialHash(entities);
      }
    }

    // Hash table of cells: slot -> cell coordinates and the (first, last) entry of its list
    let tableSize = 64;
    while (tableSize < 2 * entries) tableSize *= 2;
    if (this.slotHead.length < tableSize) {
      this.slotHead = new Int32Array(tableSize);
      this.slotTail = new Int32Array(tableSize);
      this.slotCell = new Int32Array(3 * tableSize);
    }
    if (this.entryEntity.length < entries) {
      const capacity = Math.ceil(entries * 1.25);
      this.entryEntity = new Int32Array(capacity);
      this.entryNext = new Int32Array(capacity);
    }
    const { slotHead, slotTail, slotCell, entryEntity, entryNext } = this;
    const mask = tableSize - 1;
    slotHead.fill(-1, 0, tableSize);

    let entryCount = 0;
    for (let i = 0; i < n; i++) {
      for (let x = cellMin[3 * i]; x <= cellMax[3 * i]; x++) {
        for (let y = cellMin[3 * i + 1]; y <= cellMax[3 * i + 1]; y++) {
          for (let z = cellMin[3 * i + 2]; z <= cellMax[3 * i + 2]; z++) {
            let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
            while (slotHead[slot] !== -1 && !(slotCell[3 * slot] === x && slotCell[3 * slot + 1] === y && slotCell[3 * slot + 2] === z)) {
              slot = (slot + 1) & mask;
            }
            const entry = entryCount++;
            entryEntity[entry] = i;
            entryNext[entry] = -1;
            if (slotHead[slot] === -1) {
              slotHead[slot] = entry;
              slotCell[3 * slot] = x;
              slotCell[3 * slot + 1] = y;
              slotCell[3 * slot + 2] = z;
            } else {
              entryNext[slotTail[slot]] = entry;
            }
            slotTail[slot] = entry;
          }
        }
      }
    }

    // Check every entity against the entities in its cells; a pair is reported from its
    // lower index. stamp[j] = i + 1 marks "j already looked at for i" (an entity can share
    // several cells with i).
    stamp.fill(0, 0, n);
    for (let i = 0; i < n; i++) {
      const xi = px[3 * i], yi = px[3 * i + 1], zi = px[3 * i + 2], ri = radius[i];
      for (let x = cellMin[3 * i]; x <= cellMax[3 * i]; x++) {
        for (let y = cellMin[3 * i + 1]; y <= cellMax[3 * i + 1]; y++) {
          for (let z = cellMin[3 * i + 2]; z <= cellMax[3 * i + 2]; z++) {
            let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
            while (slotHead[slot] !== -1 && !(slotCell[3 * slot] === x && slotCell[3 * slot + 1] === y && slotCell[3 * slot + 2] === z)) {
              slot = (slot + 1) & mask;
            }
            for (let entry = slotHead[slot]; entry !== -1; entry = entryNext[entry]) {
              const j = entryEntity[entry];
              if (j <= i || stamp[j] === i + 1) continue;
              stamp[j] = i + 1;
              // distance <= sum of radii (same arithmetic as checkCollision)
              const dx = xi - px[3 * j], dy = yi - px[3 * j + 1], dz = zi - px[3 * j + 2];
              if (Math.sqrt(dx * dx + dy * dy + dz * dz) <= ri + radius[j]) {
                collisions.push({ entity1: entities[i], entity2: entities[j] });
              }
            }
          }
        }
      }
    }
    return collisions;
  }

  /**
   * Collision detection with the SpatialHash class (string keys, Map and Set).
   * Slower than detectCollisionsSingleThreaded; used when an entity would cover an
   * unreasonable number of cells, and as the reference in the tests.
   * @param entities - Array of particles and conglomerates to check
   * @returns Array of collision pairs
   */
  private detectCollisionsWithSpatialHash(entities: Entity[]): CollisionPair[] {
    // Clear and rebuild spatial hash
    this.spatialHash.clear();
    for (const entity of entities) {
      this.spatialHash.insert(entity);
    }

    const collisions: CollisionPair[] = [];
    const checked = new Set<string>();

    // Check each entity against its neighbors
    for (const entity of entities) {
      const nearby = this.spatialHash.getNearby(entity);
      
      for (const other of nearby) {
        // Skip self-collision
        if (entity.id === other.id) {
          continue;
        }

        // Create unique pair key to avoid duplicate checks
        const pairKey = this.createPairKey(entity.id, other.id);
        if (checked.has(pairKey)) {
          continue;
        }
        checked.add(pairKey);

        // Check if entities are actually colliding
        if (this.checkCollision(entity, other)) {
          collisions.push({ entity1: entity, entity2: other });
        }
      }
    }

    return collisions;
  }

  /**
   * Check if two entities are colliding in 3D space
   * @param e1 - First entity
   * @param e2 - Second entity
   * @returns True if entities are colliding (touching or overlapping)
   */
  checkCollision(e1: Entity, e2: Entity): boolean {
    const pos1 = this.getPosition(e1);
    const pos2 = this.getPosition(e2);
    const radius1 = this.getRadius(e1);
    const radius2 = this.getRadius(e2);

    const distance = pos1.distanceTo(pos2);
    const minDistance = radius1 + radius2;

    // Collision occurs when distance <= sum of radii
    return distance <= minDistance;
  }

  /**
   * Get the position of an entity
   * @param entity - Particle or Conglomerate
   * @returns Position vector (3D)
   */
  private getPosition(entity: Entity): Vector3D {
    if (entity instanceof Particle) {
      return entity.position;
    } else {
      return entity.centerOfMass;
    }
  }

  /**
   * Get the radius of an entity
   * @param entity - Particle or Conglomerate
   * @returns Radius value
   */
  private getRadius(entity: Entity): number {
    return entity.radius;
  }

  /**
   * Create a unique key for a pair of entities
   * Ensures consistent ordering to avoid duplicates
   * @param id1 - First entity ID
   * @param id2 - Second entity ID
   * @returns Unique pair key
   */
  private createPairKey(id1: string, id2: string): string {
    // Sort IDs to ensure consistent ordering
    return id1 < id2 ? `${id1}:${id2}` : `${id2}:${id1}`;
  }

  /**
   * Terminate worker pool
   */
  terminate(): void {
    if (this.workerPool) {
      this.workerPool.terminate();
      this.workerPool = null;
      this.useWorkers = false;
    }
  }
}
