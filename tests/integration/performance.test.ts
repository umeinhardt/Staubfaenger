/**
 * Load integration tests
 * Run the simulation with many particles and check that it stays consistent.
 * Wall-clock time is not asserted here (flaky under load): see benchmarks/ and `npm run bench`.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ParticleManager, ParticleSpawnConfig } from '../../src/core/ParticleManager';
import { Boundary } from '../../src/core/Boundary';
import { Vector3D } from '../../src/core/Vector3D';
import { Camera } from '../../src/core/Camera';
import { CollisionDetector } from '../../src/core/CollisionDetector';
import { PhysicsEngine } from '../../src/core/PhysicsEngine';
import { NewtonianGravity } from '../../src/core/GravityFormula';
import { SimulationEngine, SimulationConfig } from '../../src/core/SimulationEngine';
import { Renderer, RenderConfig } from '../../src/core/Renderer';
import { installWebGLMock } from '../helpers/webgl-mock';

describe('Performance Integration Tests', () => {
  let particleManager: ParticleManager;
  let collisionDetector: CollisionDetector;
  let physicsEngine: PhysicsEngine;
  let renderer: Renderer;
  let simulationEngine: SimulationEngine;
  let canvas: HTMLCanvasElement;

  const bounds = new Boundary(
    new Vector3D(-400, -300, -300),
    new Vector3D(400, 300, 300)
  );

  const particleSpawnConfig: ParticleSpawnConfig = {
    spawnRate: 10,
    massRange: [1, 10],
    energyRange: [10, 100],
    maxParticles: 0
  };

  const simulationConfig: SimulationConfig = {
    targetFPS: 60,
    timeScale: 1.0,
    accuracySteps: 1
  };

  const renderConfig: RenderConfig = {
    colorMode: 'mass',
    showVelocityVectors: false,
    showRotation: true
  };

  beforeEach(() => {
    canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;

    installWebGLMock(canvas);

    particleManager = new ParticleManager(bounds, particleSpawnConfig);
    collisionDetector = new CollisionDetector(20);
    const gravityFormula = new NewtonianGravity(1.0, 0.01);
    physicsEngine = new PhysicsEngine(gravityFormula, 0);
    renderer = new Renderer(canvas, renderConfig);

    simulationEngine = new SimulationEngine(
      particleManager,
      collisionDetector,
      physicsEngine,
      renderer,
      new Camera(canvas, bounds),
      simulationConfig
    );
  });

  afterEach(() => {
    // Whatever a test did, the state must stay finite
    for (const entity of particleManager.getAllEntities()) {
      const p = 'position' in entity ? entity.position : entity.centerOfMass;
      expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    }
  });
  it('should run 10 simulation steps with 50 particles', async () => {
    // Spawn 50 particles
    for (let i = 0; i < 50; i++) {
      particleManager.spawnParticle();
    }

    expect(particleManager.getEntityCount()).toBe(50);


    // Run 10 simulation steps
    const entities = particleManager.getAllEntities();
    for (let i = 0; i < 10; i++) {
      physicsEngine.applyGravity(entities, 0.016);
      particleManager.update(0.016);
      await collisionDetector.detectCollisions(entities);
    }


  });

  it('should handle 100 particles', async () => {
    // Spawn 100 particles
    for (let i = 0; i < 100; i++) {
      particleManager.spawnParticle();
    }

    expect(particleManager.getEntityCount()).toBe(100);


    // Run 5 simulation steps
    const entities = particleManager.getAllEntities();
    for (let i = 0; i < 5; i++) {
      physicsEngine.applyGravity(entities, 0.016);
      particleManager.update(0.016);
      await collisionDetector.detectCollisions(entities);
    }


  });

  it('should detect collisions with spatial hashing', async () => {
    // Spawn many particles
    for (let i = 0; i < 100; i++) {
      particleManager.spawnParticle();
    }

    const entities = particleManager.getAllEntities();


    // Detect collisions
    const collisions = await collisionDetector.detectCollisions(entities);


    expect(collisions).toBeDefined();
  });

  it('should render many particles', () => {
    // Spawn many particles
    for (let i = 0; i < 50; i++) {
      particleManager.spawnParticle();
    }

    const entities = particleManager.getAllEntities();


    // Render 10 frames
    for (let i = 0; i < 10; i++) {
      renderer.render(entities);
    }


  });

  it('should run simulation steps with conglomerates', async () => {
    // Create particles and form conglomerates
    for (let i = 0; i < 20; i++) {
      const p1 = particleManager.spawnParticle();
      const p2 = particleManager.spawnParticle();
      particleManager.createConglomerate(p1, p2);
    }

    expect(particleManager.conglomerates.length).toBe(20);


    // Run simulation steps
    const entities = particleManager.getAllEntities();
    for (let i = 0; i < 10; i++) {
      physicsEngine.applyGravity(entities, 0.016);
      particleManager.update(0.016);
      await collisionDetector.detectCollisions(entities);
    }


  });

  it('should change accuracy steps at runtime', () => {
    // Spawn particles
    for (let i = 0; i < 30; i++) {
      particleManager.spawnParticle();
    }

    // Test with 1 accuracy step
    simulationEngine.setAccuracySteps(1);
    
    const entities = particleManager.getAllEntities();
    for (let i = 0; i < 5; i++) {
      physicsEngine.applyGravity(entities, 0.016);
      particleManager.update(0.016);
    }
    

    // Test with 5 accuracy steps
    simulationEngine.setAccuracySteps(5);
    
    for (let i = 0; i < 5; i++) {
      physicsEngine.applyGravity(entities, 0.016);
      particleManager.update(0.016);
    }
    

    
    // Verify accuracy steps were set correctly
    expect(simulationEngine.getConfig().accuracySteps).toBe(5);
  });

  it('should spawn many particles rapidly', () => {

    // Rapidly spawn 100 particles
    for (let i = 0; i < 100; i++) {
      particleManager.spawnParticle();
    }


    expect(particleManager.getEntityCount()).toBe(100);
  });

  it('should wrap many particles around the boundary', () => {
    // Spawn particles
    for (let i = 0; i < 50; i++) {
      particleManager.spawnParticle();
    }


    // Update with wrap-around
    for (let i = 0; i < 10; i++) {
      particleManager.update(0.016);
    }


  });

  it('should run a complete frame with moderate load', async () => {
    // Spawn moderate number of particles
    for (let i = 0; i < 30; i++) {
      particleManager.spawnParticle();
    }

    const entities = particleManager.getAllEntities();


    // Simulate one frame
    physicsEngine.applyGravity(entities, 0.016);
    particleManager.update(0.016);
    await collisionDetector.detectCollisions(entities);
    renderer.render(entities);


  });

  it('should release all entities on reset', () => {
    for (let i = 0; i < 100; i++) {
      particleManager.spawnParticle();
    }
    expect(particleManager.getEntityCount()).toBe(100);
    simulationEngine.reset();
    expect(particleManager.getEntityCount()).toBe(0);
  });
});
