/**
 * One complete simulation update (gravity + boundary + collisions + camera) as the app
 * runs it, without WebGL rendering (jsdom has no GPU: rendering needs a browser).
 */
import { bench, describe } from 'vitest';
import { Vector3D } from '../src/core/Vector3D';
import { Boundary } from '../src/core/Boundary';
import { ParticleManager } from '../src/core/ParticleManager';
import { CollisionDetector } from '../src/core/CollisionDetector';
import { BarnesHutPhysicsEngine } from '../src/core/BarnesHutPhysicsEngine';
import { NewtonianGravity } from '../src/core/GravityFormula';
import { Renderer } from '../src/core/Renderer';
import { Camera } from '../src/core/Camera';
import { SimulationEngine } from '../src/core/SimulationEngine';
import { installWebGLMock } from '../tests/helpers/webgl-mock';
import { scatter, ball } from './helpers';

const SIDE = 600;

function scene(n: number, conglomerates: number) {
  const bounds = new Boundary(new Vector3D(-SIDE / 2, -SIDE / 2, -SIDE / 2), new Vector3D(SIDE / 2, SIDE / 2, SIDE / 2));
  const manager = new ParticleManager(bounds, { spawnRate: 1, massRange: [1, 10], energyRange: [10, 100], maxParticles: 0 });
  manager.disableInjection();
  manager.particles.push(...scatter(n, SIDE * 0.9));
  for (let i = 0; i < conglomerates; i++) {
    manager.conglomerates.push(ball(30, new Vector3D((i % 5) * 100 - 200, (Math.floor(i / 5) % 5) * 100 - 200, 0), 10 + i));
  }
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  installWebGLMock(canvas);
  const physics = new BarnesHutPhysicsEngine(new NewtonianGravity(1, 0.01), 0);
  const engine = new SimulationEngine(
    manager,
    new CollisionDetector(20),
    physics,
    new Renderer(canvas, { colorMode: 'mass', showVelocityVectors: false, showRotation: false }),
    new Camera(canvas, bounds),
    { targetFPS: 60, timeScale: 1, accuracySteps: 1, adaptiveTimeSteps: false }
  );
  // No merging: the number of entities stays the same for the whole run
  engine.setDisableSticking(true);
  return engine;
}

for (const [n, c] of [[100, 0], [300, 0], [300, 10], [1000, 0]] as const) {
  describe(`simulation update, ${n} particles + ${c} conglomerates of 30`, () => {
    const engine = scene(n, c);
    bench('SimulationEngine.update(dt)', async () => {
      await engine.update(1e-4);
    });
  });
}
