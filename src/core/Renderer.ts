import * as THREE from 'three';
import { Vector3D } from './Vector3D';
import { Particle } from './Particle';
import { Conglomerate } from './Conglomerate';
import { Boundary } from './Boundary';
import { EnergyDissipation } from './PhysicsEngine';

/**
 * Color mode for rendering particles and conglomerates
 */
export type ColorMode = 'mass' | 'velocity' | 'energy' | 'age';

/**
 * Configuration for the renderer
 */
export interface RenderConfig {
  colorMode: ColorMode;
  showVelocityVectors: boolean;
}

/**
 * Configuration for instanced rendering
 */
export interface InstancedRenderingConfig {
  enabled: boolean;              // Enable instanced rendering
  maxInstances: number;          // Maximum instances per mesh (default: 10000)
  updateBatchSize: number;       // Batch size for matrix updates (default: 100)
}

/**
 * Linear value of an 8 bit sRGB channel. Frozen colors are stored as sRGB hex numbers;
 * `new THREE.Color(hex)` converts them like this, once per channel.
 */
const SRGB_TO_LINEAR: Float64Array = (() => {
  const lut = new Float64Array(256);
  const color = new THREE.Color();
  for (let i = 0; i < 256; i++) {
    color.setHex(i << 16);
    lut[i] = color.r;
  }
  return lut;
})();

/**
 * Material for all particles: Phong with a per-instance color and an emissive glow of
 * 15 % of that color (what the one-mesh-per-particle path sets per material).
 */
function createParticleMaterial(): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ shininess: 100, specular: 0x444444 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * 0.15;'
    );
  };
  material.customProgramCacheKey = () => 'particle-emissive-0.15';
  return material;
}

/**
 * Renderer class for 3D visualization using Three.js
 * Provides hardware-accelerated WebGL rendering of particles and conglomerates
 */
export class Renderer {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private camera: THREE.PerspectiveCamera;
  private particleMeshes: Map<string, THREE.Mesh>;
  private velocityArrows: Map<string, THREE.ArrowHelper>;
  private boundaryWireframe: THREE.LineSegments | null = null;
  private config: RenderConfig;
  private ambientLight!: THREE.AmbientLight;
  private directionalLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private brightness: number = 1.5; // Default brightness multiplier

  // Instanced rendering
  private instancedRenderingConfig: InstancedRenderingConfig;
  private particleInstancedMesh: THREE.InstancedMesh | null = null;
  private conglomerateInstancedMeshes: Map<string, THREE.InstancedMesh> = new Map();
  private instanceMatrices: Float32Array | null = null;
  private instanceColors: Float32Array | null = null;

  // Rank of every particle for the active color mode, in render order (free particles in
  // entity order, members of a conglomerate where the conglomerate is). Ranks spread the
  // colors over the full spectrum whatever the values are.
  private rankSlots: Float64Array = new Float64Array(0);
  private rankCount = 0; // number of valid entries in rankSlots (0 = not computed)
  private maxRank = 1;
  private rankKeys: Float64Array = new Float64Array(0);
  private rankOrder: number[] = [];
  // Fingerprint of the keys the cached ranks were computed from (see computeRanks)
  private rankFingerprint: { mode: string; n: number; sum: number; weighted: number } | null = null;
  // id -> rank, only filled for the one-mesh-per-particle path (getColor looks ids up)
  private rankById: Map<string, number> = new Map();
  private particleScratch: Particle[] = [];
  private readonly colorScratch = new THREE.Color();
  // Energy dissipation sparks
  private sparks: Array<{ mesh: THREE.Mesh; lifetime: number; maxLifetime: number }> = [];

  /**
   * Create a new 3D renderer
   * @param canvas - HTML canvas element to render to
   * @param config - Rendering configuration
   * @param camera - Optional external camera (if not provided, creates its own)
   */
  constructor(canvas: HTMLCanvasElement, config: RenderConfig, camera?: THREE.PerspectiveCamera) {
    this.config = config;
    this.particleMeshes = new Map();
    this.velocityArrows = new Map();

    // Instanced rendering is the default: one draw call for all particles, free or in a
    // conglomerate. The one-mesh-per-particle path remains available.
    this.instancedRenderingConfig = {
      enabled: true,
      maxInstances: 10000,
      updateBatchSize: 100
    };

    // Initialize Three.js scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    // Create WebGL renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true
    });
    this.renderer.setSize(canvas.width, canvas.height);
    this.renderer.setPixelRatio(window.devicePixelRatio);

    // Use provided camera or create a new one
    if (camera) {
      this.camera = camera;
    } else {
      // Create perspective camera
      this.camera = new THREE.PerspectiveCamera(
        75,  // FOV
        canvas.width / canvas.height,  // Aspect ratio
        0.1,  // Near plane
        1000  // Far plane
      );

      // Position camera to view the simulation
      this.camera.position.set(50, 50, 50);
      this.camera.lookAt(0, 0, 0);
    }

    // Set up lighting
    this.setupLighting();
    this.initializeInstancedRendering(this.instancedRenderingConfig);
  }

  /**
   * Set up lighting for depth perception
   */
  private setupLighting(): void {
    // Ambient light for base visibility
    this.ambientLight = new THREE.AmbientLight(0x404040, 0.5 * this.brightness);
    this.scene.add(this.ambientLight);

    // Directional light for depth perception
    this.directionalLight = new THREE.DirectionalLight(0xffffff, 0.8 * this.brightness);
    this.directionalLight.position.set(10, 10, 10);
    this.scene.add(this.directionalLight);

    // Additional fill light
    this.fillLight = new THREE.DirectionalLight(0xffffff, 0.3 * this.brightness);
    this.fillLight.position.set(-10, -10, -10);
    this.scene.add(this.fillLight);
  }

  /**
   * Initialize instanced rendering
   * Validates: Requirements 3.1, 3.4
   * @param config - Instanced rendering configuration
   */
  initializeInstancedRendering(config: InstancedRenderingConfig): void {
    this.instancedRenderingConfig = config;
    if (!config.enabled) {
      return;
    }
    this.particleInstancedMesh = this.createInstancedMesh(config.maxInstances);
    this.scene.add(this.particleInstancedMesh);
    this.instanceMatrices = null;
    this.instanceColors = null;
    console.log(`Instanced rendering initialized: ${config.maxInstances} max instances`);
  }

  /**
   * Create the one mesh that draws every particle (free and in conglomerates)
   */
  private createInstancedMesh(capacity: number): THREE.InstancedMesh {
    const geometry = new THREE.SphereGeometry(1, 16, 16); // Unit sphere, scaled per instance
    const mesh = new THREE.InstancedMesh(geometry, createParticleMaterial(), capacity);
    mesh.setColorAt(0, this.colorScratch.setRGB(1, 1, 1)); // creates the instance color attribute
    // The mesh covers the whole simulation. Three.js would cache a bounding sphere from the
    // first frame and cull the mesh when particles later move outside of it.
    mesh.frustumCulled = false;
    return mesh;
  }
  /**
   * Get the Three.js camera instance
   * @returns Camera object
   */
  getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  /**
   * Get the Three.js WebGL renderer instance
   * @returns WebGL renderer
   */
  getRenderer(): THREE.WebGLRenderer {
    return this.renderer;
  }

  /**
   * Create boundary wireframe visualization
   * @param boundary - Boundary to visualize
   */
  createBoundaryWireframe(boundary: Boundary): void {
    // Remove existing wireframe if any
    if (this.boundaryWireframe) {
      this.scene.remove(this.boundaryWireframe);
    }

    const width = boundary.max.x - boundary.min.x;
    const height = boundary.max.y - boundary.min.y;
    const depth = boundary.max.z - boundary.min.z;

    const geometry = new THREE.BoxGeometry(width, height, depth);
    const edges = new THREE.EdgesGeometry(geometry);
    const material = new THREE.LineBasicMaterial({ color: 0x444444 });

    this.boundaryWireframe = new THREE.LineSegments(edges, material);

    // Position at center of boundary
    const centerX = (boundary.min.x + boundary.max.x) / 2;
    const centerY = (boundary.min.y + boundary.max.y) / 2;
    const centerZ = (boundary.min.z + boundary.max.z) / 2;
    this.boundaryWireframe.position.set(centerX, centerY, centerZ);

    this.scene.add(this.boundaryWireframe);
  }

  /**
   * Render all entities (particles and conglomerates)
   * @param entities - Array of particles and conglomerates to render
   */
  render(entities: (Particle | Conglomerate)[]): void {
    const instanced = this.instancedRenderingConfig.enabled && this.particleInstancedMesh !== null;

    // Collect all particles (including those in conglomerates) for ranking
    const allParticles = this.particleScratch;
    allParticles.length = 0;
    for (const entity of entities) {
      if (entity instanceof Particle) {
        allParticles.push(entity);
      } else if (entity instanceof Conglomerate) {
        for (const particle of entity.particles) {
          allParticles.push(particle);
        }
      }
    }
    this.computeRanks(allParticles, !instanced);

    if (instanced) {
      this.updateInstancedMeshes(entities);
      this.removeParticleMeshes(null);
    } else {
      if (this.particleInstancedMesh) {
        this.particleInstancedMesh.visible = false;
      }
      const activeIds = new Set<string>();
      for (const entity of entities) {
        if (entity instanceof Particle) {
          this.updateParticle(entity);
          activeIds.add(entity.id);
        } else if (entity instanceof Conglomerate) {
          this.updateConglomerate(entity);
          activeIds.add(entity.id);
          // Also mark constituent particles as active
          for (const particle of entity.particles) {
            activeIds.add(particle.id);
          }
        }
      }
      // Remove meshes for entities that no longer exist
      this.removeParticleMeshes(activeIds);
    }

    // Velocity arrows (one per entity)
    if (this.config.showVelocityVectors) {
      const arrowIds = new Set<string>();
      for (const entity of entities) {
        this.updateVelocityArrow(entity);
        arrowIds.add(entity.id);
      }
      this.removeVelocityArrows(arrowIds);
    } else if (this.velocityArrows.size > 0) {
      this.removeVelocityArrows(null);
    }

    // Update sparks (energy dissipation visualization)
    this.updateSparks(0.016); // Assume ~60 FPS

    // Render the scene
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Remove the meshes of particles that are not in `activeIds` (all of them if null)
   */
  private removeParticleMeshes(activeIds: Set<string> | null): void {
    if (this.particleMeshes.size === 0) return;
    for (const [id, mesh] of Array.from(this.particleMeshes.entries())) {
      if (activeIds === null || !activeIds.has(id)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        this.particleMeshes.delete(id);
      }
    }
  }

  /**
   * Remove velocity arrows of entities that are not in `activeIds` (all of them if null)
   */
  private removeVelocityArrows(activeIds: Set<string> | null): void {
    for (const [id, arrow] of Array.from(this.velocityArrows.entries())) {
      if (activeIds === null || !activeIds.has(id)) {
        this.scene.remove(arrow);
        arrow.dispose();
        this.velocityArrows.delete(id);
      }
    }
  }

  /**
   * Rank all particles by the value of the active color mode (0 = lowest).
   * Only the active mode is ranked, with one sort over precomputed keys.
   * @param particles - All particles in render order
   * @param fillMap - Also fill rankById (needed by getColor on the per-mesh path)
   */
  private computeRanks(particles: Particle[], fillMap: boolean): void {
    const n = particles.length;
    this.rankCount = 0;
    if (fillMap) this.rankById.clear();
    if (n === 0) return;

    if (this.rankSlots.length < n) {
      const capacity = Math.ceil(n * 1.25);
      this.rankSlots = new Float64Array(capacity);
      this.rankKeys = new Float64Array(capacity);
    }
    const keys = this.rankKeys;
    const ranks = this.rankSlots;
    const mode = this.config.colorMode;
    let sum = 0;
    let weighted = 0;
    for (let i = 0; i < n; i++) {
      const p = particles[i];
      const key =
        mode === 'mass' ? p.mass :
        mode === 'velocity' ? p.velocity.magnitude() :
        mode === 'energy' ? p.kineticEnergy() :
        mode === 'age' ? p.age : 0;
      keys[i] = key;
      sum += key;
      weighted += key * (i + 1);
    }
    // Sorting is the expensive part and the ranks only change when the keys change: masses
    // never do, and members of a conglomerate keep their values. The sum and the index-weighted
    // sum identify the key sequence (same keys in the same order), so the ranks of the previous
    // frame are reused when both are unchanged.
    const previous = this.rankFingerprint;
    const unchanged =
      previous !== null && previous.mode === mode && previous.n === n &&
      previous.sum === sum && previous.weighted === weighted;
    this.rankFingerprint = { mode, n, sum, weighted };
    if (unchanged) {
      this.rankCount = n;
      this.maxRank = Math.max(n - 1, 1);
      if (fillMap) {
        for (let i = 0; i < n; i++) this.rankById.set(particles[i].id, ranks[i]);
      }
      return;
    }
    if (mode === 'mass' || mode === 'velocity' || mode === 'energy' || mode === 'age') {
      const order = this.rankOrder;
      order.length = n;
      for (let i = 0; i < n; i++) order[i] = i;
      order.sort((a, b) => keys[a] - keys[b]); // stable: equal keys keep their order
      for (let rank = 0; rank < n; rank++) ranks[order[rank]] = rank;
    } else {
      ranks.fill(0, 0, n);
    }
    this.rankCount = n;
    this.maxRank = Math.max(n - 1, 1);
    if (fillMap) {
      for (let i = 0; i < n; i++) this.rankById.set(particles[i].id, ranks[i]);
    }
  }
  /**
   * Update or create mesh for a particle
   * @param particle - Particle to render
   */
  private updateParticle(particle: Particle): void {
    let mesh = this.particleMeshes.get(particle.id);

    if (!mesh) {
      // Create new mesh for particle with vibrant material
      const geometry = new THREE.SphereGeometry(particle.radius, 16, 16);
      const material = new THREE.MeshPhongMaterial({
        color: this.getColor(particle),
        shininess: 100,
        specular: 0x444444,
        emissive: 0x000000,
        emissiveIntensity: 0.1
      });
      mesh = new THREE.Mesh(geometry, material);
      this.scene.add(mesh);
      this.particleMeshes.set(particle.id, mesh);
    }

    // Update position
    mesh.position.set(particle.position.x, particle.position.y, particle.position.z);

    // Update color
    const color = this.getColor(particle);
    const material = mesh.material as THREE.MeshPhongMaterial;
    material.color.set(color);
    // Add slight emissive glow based on color for more vibrancy
    material.emissive.set(color);
    material.emissiveIntensity = 0.15;
  }

  /**
   * Update or create velocity arrow for an entity
   * @param entity - Particle or Conglomerate to show velocity for
   */
  private updateVelocityArrow(entity: Particle | Conglomerate): void {
    const id = entity.id;
    const velocity = entity.velocity;
    const speed = velocity.magnitude();
    
    // Don't show arrow if velocity is very small
    if (speed < 0.1) {
      const existingArrow = this.velocityArrows.get(id);
      if (existingArrow) {
        this.scene.remove(existingArrow);
        existingArrow.dispose();
        this.velocityArrows.delete(id);
      }
      return;
    }

    // Get position
    const position = entity instanceof Particle 
      ? entity.position 
      : entity.centerOfMass;

    // Normalize velocity direction
    const direction = new THREE.Vector3(
      velocity.x / speed,
      velocity.y / speed,
      velocity.z / speed
    );

    // Arrow length proportional to speed (scaled for visibility)
    const arrowLength = Math.min(speed * 0.5, 20);
    
    // Get or create arrow
    let arrow = this.velocityArrows.get(id);
    
    if (!arrow) {
      // Create new arrow (yellow color for visibility)
      arrow = new THREE.ArrowHelper(
        direction,
        new THREE.Vector3(position.x, position.y, position.z),
        arrowLength,
        0xffff00, // Yellow
        arrowLength * 0.2, // Head length
        arrowLength * 0.1  // Head width
      );
      this.scene.add(arrow);
      this.velocityArrows.set(id, arrow);
    } else {
      // Update existing arrow
      arrow.position.set(position.x, position.y, position.z);
      arrow.setDirection(direction);
      arrow.setLength(arrowLength, arrowLength * 0.2, arrowLength * 0.1);
    }
  }

  /**
   * Update or create meshes for a conglomerate
   * Renders all constituent particles with their individual frozen colors
   * @param conglomerate - Conglomerate to render
   */
  private updateConglomerate(conglomerate: Conglomerate): void {
    // Render all constituent particles with their individual frozen colors
    for (const particle of conglomerate.particles) {
      let mesh = this.particleMeshes.get(particle.id);

      // Determine color: use frozen color if available, otherwise calculate
      let particleColor: THREE.Color;
      if (particle.frozenColor !== null) {
        particleColor = new THREE.Color(particle.frozenColor);
      } else {
        // Freeze the color when particle joins conglomerate
        particleColor = this.getColor(particle);
        particle.frozenColor = particleColor.getHex();
      }

      if (!mesh) {
        // Create new mesh for particle with vibrant material
        const geometry = new THREE.SphereGeometry(particle.radius, 16, 16);
        const material = new THREE.MeshPhongMaterial({
          color: particleColor,
          shininess: 100,
          specular: 0x444444,
          emissive: particleColor,
          emissiveIntensity: 0.15
        });
        mesh = new THREE.Mesh(geometry, material);
        this.scene.add(mesh);
        this.particleMeshes.set(particle.id, mesh);
      }

      // Update position
      mesh.position.set(particle.position.x, particle.position.y, particle.position.z);

      // Update color with particle's frozen color
      const material = mesh.material as THREE.MeshPhongMaterial;
      material.color.set(particleColor);
      material.emissive.set(particleColor);
      material.emissiveIntensity = 0.15;
    }
  }

  /**
   * Update the instanced mesh for all entities: one instance per particle, whether it
   * is free or part of a conglomerate.
   * Validates: Requirements 3.2, 3.3, 3.4
   * @param entities - Array of particles and conglomerates to render
   */
  private updateInstancedMeshes(entities: (Particle | Conglomerate)[]): void {
    let mesh = this.particleInstancedMesh;
    if (!mesh) {
      return;
    }
    let total = 0;
    for (const entity of entities) {
      total += entity instanceof Particle ? 1 : entity.particles.length;
    }
    // Check if we need to resize
    if (total > this.instancedRenderingConfig.maxInstances) {
      this.resizeInstancedMesh(Math.ceil(total * 1.2));
      mesh = this.particleInstancedMesh!;
    }
    mesh.visible = true;

    // Write matrices (uniform scale = radius, translation = position) and colors
    // straight into the attribute arrays
    const matrices = mesh.instanceMatrix.array as Float32Array;
    const colors = mesh.instanceColor!.array as Float32Array;
    const ranksValid = this.rankCount === total;
    const maxRank = this.maxRank;
    const color = this.colorScratch;
    let slot = 0;
    for (const entity of entities) {
      if (entity instanceof Particle) {
        const rank = ranksValid ? this.rankSlots[slot] : 0;
        this.valueToColorInto(Math.max(0, Math.min(1, rank / maxRank)), color);
        this.writeInstance(matrices, colors, slot, entity, color.r, color.g, color.b);
        slot++;
      } else {
        for (const particle of entity.particles) {
          const hex = particle.frozenColor;
          if (hex !== null) {
            this.writeInstance(
              matrices, colors, slot, particle,
              SRGB_TO_LINEAR[(hex >> 16) & 255], SRGB_TO_LINEAR[(hex >> 8) & 255], SRGB_TO_LINEAR[hex & 255]
            );
          } else {
            // Freeze the color when the particle joins a conglomerate
            const rank = ranksValid ? this.rankSlots[slot] : 0;
            this.valueToColorInto(Math.max(0, Math.min(1, rank / maxRank)), color);
            particle.frozenColor = color.getHex();
            this.writeInstance(matrices, colors, slot, particle, color.r, color.g, color.b);
          }
          slot++;
        }
      }
    }

    // Upload only the part that is in use. Without a range three.js uploads the whole
    // buffer (capacity, not count), which stalls the GPU for nothing.
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, total * 16);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.clearUpdateRanges();
    mesh.instanceColor!.addUpdateRange(0, total * 3);
    mesh.instanceColor!.needsUpdate = true;
    mesh.count = total;
  }

  /** Write the matrix (scale r, translate to position) and color of one instance */
  private writeInstance(
    matrices: Float32Array,
    colors: Float32Array,
    slot: number,
    particle: Particle,
    r: number,
    g: number,
    b: number
  ): void {
    const m = slot * 16;
    const radius = particle.radius;
    matrices[m] = radius;
    matrices[m + 1] = 0;
    matrices[m + 2] = 0;
    matrices[m + 3] = 0;
    matrices[m + 4] = 0;
    matrices[m + 5] = radius;
    matrices[m + 6] = 0;
    matrices[m + 7] = 0;
    matrices[m + 8] = 0;
    matrices[m + 9] = 0;
    matrices[m + 10] = radius;
    matrices[m + 11] = 0;
    matrices[m + 12] = particle.position.x;
    matrices[m + 13] = particle.position.y;
    matrices[m + 14] = particle.position.z;
    matrices[m + 15] = 1;
    const c = slot * 3;
    colors[c] = r;
    colors[c + 1] = g;
    colors[c + 2] = b;
  }
  /**
   * Resize instanced mesh to accommodate more particles
   * Validates: Requirement 3.5
   * @param newCapacity - New capacity for instanced mesh
   */
  private resizeInstancedMesh(newCapacity: number): void {
    if (!this.particleInstancedMesh) return;
    console.log(`Resizing instanced mesh: ${this.instancedRenderingConfig.maxInstances} -> ${newCapacity}`);

    // Remove old mesh (its geometry and material are replaced by new ones)
    this.scene.remove(this.particleInstancedMesh);
    this.particleInstancedMesh.geometry.dispose();
    (this.particleInstancedMesh.material as THREE.Material).dispose();
    this.particleInstancedMesh.dispose();

    this.particleInstancedMesh = this.createInstancedMesh(newCapacity);
    this.scene.add(this.particleInstancedMesh);
    this.instancedRenderingConfig.maxInstances = newCapacity;
  }
  /**
   * Get the color for an entity based on the current color mode
   * Uses rank-based distribution for all modes to ensure full spectrum usage.
   * Ranks come from the last render() on the one-mesh-per-particle path.
   * @param entity - Particle or Conglomerate
   * @returns THREE.Color object
   */
  private getColor(entity: Particle | Conglomerate): THREE.Color {
    const rank = this.rankById.get(entity.id) ?? 0;
    const normalized = Math.max(0, Math.min(1, rank / this.maxRank));
    // Map to color gradient: blue (cold) -> green -> yellow -> red (hot)
    return this.valueToColor(normalized);
  }
  /**
   * Convert a normalized value [0, 1] to a color
   * Uses a vibrant rainbow gradient: purple -> blue -> cyan -> green -> yellow -> orange -> red
   * @param value - Normalized value between 0 and 1
   * @returns THREE.Color object
   */
  private valueToColor(value: number): THREE.Color {
    return this.valueToColorInto(value, new THREE.Color());
  }

  /**
   * Same as valueToColor, writing into an existing color (no allocation)
   */
  private valueToColorInto(value: number, out: THREE.Color): THREE.Color {
    // Clamp value to [0, 1]
    value = Math.max(0, Math.min(1, value));
    let r: number, g: number, b: number;
    if (value < 0.16) {
      // Purple to Blue
      const t = value / 0.16;
      r = 0.5 - t * 0.5;
      g = 0;
      b = 1;
    } else if (value < 0.33) {
      // Blue to Cyan
      const t = (value - 0.16) / 0.17;
      r = 0;
      g = t;
      b = 1;
    } else if (value < 0.5) {
      // Cyan to Green
      const t = (value - 0.33) / 0.17;
      r = 0;
      g = 1;
      b = 1 - t;
    } else if (value < 0.66) {
      // Green to Yellow
      const t = (value - 0.5) / 0.16;
      r = t;
      g = 1;
      b = 0;
    } else if (value < 0.83) {
      // Yellow to Orange
      const t = (value - 0.66) / 0.17;
      r = 1;
      g = 1 - t * 0.5;
      b = 0;
    } else {
      // Orange to Red
      const t = (value - 0.83) / 0.17;
      r = 1;
      g = 0.5 - t * 0.5;
      b = 0;
    }
    return out.setRGB(r, g, b);
  }
  /**
   * Set the color mode for rendering
   * @param mode - Color mode to use
   */
  setColorMode(mode: ColorMode): void {
    this.config.colorMode = mode;
  }

  /**
   * Set whether to show velocity vectors
   * @param show - True to show velocity vectors
   */
  setShowVelocityVectors(show: boolean): void {
    this.config.showVelocityVectors = show;
  }

  /**
   * Set the brightness multiplier for lighting
   * @param brightness - Brightness multiplier (0.5 to 3.0)
   */
  setBrightness(brightness: number): void {
    this.brightness = Math.max(0.5, Math.min(3.0, brightness));
    
    // Update all light intensities
    this.ambientLight.intensity = 0.5 * this.brightness;
    this.directionalLight.intensity = 0.8 * this.brightness;
    this.fillLight.intensity = 0.3 * this.brightness;
  }

  /**
   * Get the current render configuration
   * @returns Current render configuration
   */
  getConfig(): RenderConfig {
    return { ...this.config };
  }

  /**
   * Handle window resize
   * @param width - New canvas width
   * @param height - New canvas height
   */
  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /**
   * Set whether to use instanced rendering
   * Validates: Requirement 3.8
   * @param enabled - True to enable instanced rendering
   */
  setInstancedRendering(enabled: boolean): void {
    this.instancedRenderingConfig.enabled = enabled;
    if (enabled && !this.particleInstancedMesh) {
      // Initialize instanced rendering if not already done
      this.initializeInstancedRendering(this.instancedRenderingConfig);
    }
    if (this.particleInstancedMesh) {
      this.particleInstancedMesh.visible = enabled;
    }
  }

  /**
   * Check if using instanced rendering
   * Validates: Requirement 3.8
   * @returns True if instanced rendering is enabled
   */
  isUsingInstancedRendering(): boolean {
    return this.instancedRenderingConfig.enabled && this.particleInstancedMesh !== null;
  }

  /**
   * Get rendering statistics
   * Validates: Requirement 3.8
   * @returns Rendering statistics
   */
  getRenderingStats(): {
    mode: 'instanced' | 'individual';
    drawCalls: number;
    instanceCount: number;
  } {
    if (this.isUsingInstancedRendering()) {
      return {
        mode: 'instanced',
        drawCalls: 1, // Single draw call for all particles
        instanceCount: this.particleInstancedMesh?.count || 0
      };
    } else {
      return {
        mode: 'individual',
        drawCalls: this.particleMeshes.size,
        instanceCount: 0
      };
    }
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    // Dispose all meshes
    for (const [, mesh] of Array.from(this.particleMeshes)) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.particleMeshes.clear();

    // Dispose instanced meshes
    if (this.particleInstancedMesh) {
      this.scene.remove(this.particleInstancedMesh);
      this.particleInstancedMesh.dispose();
      this.particleInstancedMesh = null;
    }
    
    for (const [, mesh] of Array.from(this.conglomerateInstancedMeshes)) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.conglomerateInstancedMeshes.clear();

    // Dispose all velocity arrows
    for (const [, arrow] of Array.from(this.velocityArrows)) {
      this.scene.remove(arrow);
      arrow.dispose();
    }
    this.velocityArrows.clear();

    // Dispose all sparks
    for (const spark of this.sparks) {
      this.scene.remove(spark.mesh);
      spark.mesh.geometry.dispose();
      (spark.mesh.material as THREE.Material).dispose();
    }
    this.sparks = [];

    // Dispose boundary wireframe
    if (this.boundaryWireframe) {
      this.scene.remove(this.boundaryWireframe);
      this.boundaryWireframe.geometry.dispose();
      (this.boundaryWireframe.material as THREE.Material).dispose();
    }

    // Dispose renderer
    this.renderer.dispose();
  }

  /**
   * Add an energy dissipation spark at a collision point
   * @param dissipation - Energy dissipation information
   */
  addEnergyDissipation(dissipation: EnergyDissipation): void {
    const { position, energyLost } = dissipation;
    
    // Create spark size based on energy lost (larger and more visible)
    const sparkSize = Math.min(Math.log(energyLost + 1) * 1.0 + 0.5, 3);
    
    // Create spark geometry (small sphere)
    const geometry = new THREE.SphereGeometry(sparkSize, 8, 8);
    
    // Create very bright emissive material (yellow-white spark)
    const material = new THREE.MeshBasicMaterial({
      color: 0xffff00,
      transparent: true,
      opacity: 1.0
    });
    
    const sparkMesh = new THREE.Mesh(geometry, material);
    sparkMesh.position.set(position.x, position.y, position.z);
    
    // Add strong glow effect with point light
    const light = new THREE.PointLight(0xffff00, Math.max(energyLost * 2, 5), sparkSize * 10);
    light.position.set(position.x, position.y, position.z);
    sparkMesh.add(light);
    
    this.scene.add(sparkMesh);
    
    // Spark lifetime: 0.2 to 0.5 seconds based on energy
    const lifetime = 0.2 + Math.min(energyLost * 0.02, 0.3);
    
    this.sparks.push({
      mesh: sparkMesh,
      lifetime: 0,
      maxLifetime: lifetime
    });
  }

  /**
   * Update sparks (fade out and remove expired ones)
   * Should be called each frame
   * @param deltaTime - Time elapsed since last frame
   */
  private updateSparks(deltaTime: number): void {
    // Update existing sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.lifetime += deltaTime;
      
      // Calculate fade (1.0 at start, 0.0 at end)
      const fade = 1.0 - (spark.lifetime / spark.maxLifetime);
      
      if (fade <= 0) {
        // Remove expired spark
        this.scene.remove(spark.mesh);
        spark.mesh.geometry.dispose();
        (spark.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      } else {
        // Update opacity for fade effect
        const material = spark.mesh.material as THREE.MeshBasicMaterial;
        material.opacity = fade;
        
        // Update light intensity
        const light = spark.mesh.children[0] as THREE.PointLight;
        if (light) {
          light.intensity *= fade;
        }
        
        // Slight expansion
        const scale = 1.0 + (1.0 - fade) * 0.5;
        spark.mesh.scale.set(scale, scale, scale);
      }
    }
  }
}
