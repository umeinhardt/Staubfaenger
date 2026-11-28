/**
 * Integration tests for GUI interactions in 3D simulation
 * Tests the GUI controller's interaction with simulation components
 * 
 * Validates: Requirement 9.7
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ParticleManager, ParticleSpawnConfig } from '../../src/core/ParticleManager';
import { CollisionDetector } from '../../src/core/CollisionDetector';
import { PhysicsEngine } from '../../src/core/PhysicsEngine';
import { NewtonianGravity } from '../../src/core/GravityFormula';
import { SimulationEngine, SimulationConfig } from '../../src/core/SimulationEngine';
import { Renderer, RenderConfig } from '../../src/core/Renderer';
import { GUIController } from '../../src/core/GUIController';
import { Boundary } from '../../src/core/Boundary';
import { Vector3D } from '../../src/core/Vector3D';
import { Camera } from '../../src/core/Camera';
import { installWebGLMock } from '../helpers/webgl-mock';

describe('GUI Interaction Integration Tests', () => {
  let particleManager: ParticleManager;
  let collisionDetector: CollisionDetector;
  let physicsEngine: PhysicsEngine;
  let renderer: Renderer;
  let cameraController: Camera;
  let simulationEngine: SimulationEngine;
  let guiController: GUIController;
  let canvas: HTMLCanvasElement;
  let boundary: Boundary;

  const particleSpawnConfig: ParticleSpawnConfig = {
    spawnRate: 2,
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
    showVelocityVectors: false
  };

  beforeEach(() => {
    // Create DOM elements
    // Use the real control panel so the test DOM cannot drift from index.html
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
    document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script', html.indexOf('<body>')))
      + '<span id="statsParticleCount">0</span><span id="statsConglomerateCount">0</span><span id="statsFPS">0</span>';

    canvas = document.getElementById('canvas') as HTMLCanvasElement;

    // Mock WebGL context for Three.js
    installWebGLMock(canvas);

    // Initialize 3D boundary
    boundary = new Boundary(
      new Vector3D(-100, -100, -100),
      new Vector3D(100, 100, 100)
    );

    // Initialize components
    particleManager = new ParticleManager(boundary, particleSpawnConfig);
    collisionDetector = new CollisionDetector(20);
    const gravityFormula = new NewtonianGravity(1.0, 0.01);
    physicsEngine = new PhysicsEngine(gravityFormula, 0);
    renderer = new Renderer(canvas, renderConfig);
    cameraController = new Camera(canvas, boundary);

    simulationEngine = new SimulationEngine(
      particleManager,
      collisionDetector,
      physicsEngine,
      renderer,
      cameraController,
      simulationConfig
    );

    guiController = new GUIController(
      simulationEngine,
      particleManager,
      physicsEngine,
      renderer
    );

    guiController.initialize();
  });

  it('should initialize GUI controller', () => {
    expect(guiController).toBeDefined();
  });

  it('should start simulation when play button is clicked', () => {
    const playButton = document.getElementById('playButton') as HTMLButtonElement;
    
    expect(simulationEngine.getIsRunning()).toBe(false);
    
    playButton.click();
    
    expect(simulationEngine.getIsRunning()).toBe(true);
  });

  it('should pause simulation when pause button is clicked', () => {
    const playButton = document.getElementById('playButton') as HTMLButtonElement;
    const pauseButton = document.getElementById('pauseButton') as HTMLButtonElement;
    
    playButton.click();
    expect(simulationEngine.getIsRunning()).toBe(true);
    
    pauseButton.click();
    expect(simulationEngine.getIsRunning()).toBe(false);
  });

  it('should reset simulation when reset button is clicked', () => {
    const resetButton = document.getElementById('resetButton') as HTMLButtonElement;
    
    // Add some particles
    particleManager.spawnParticle();
    particleManager.spawnParticle();
    expect(particleManager.getEntityCount()).toBe(2);
    
    resetButton.click();
    
    expect(particleManager.getEntityCount()).toBe(0);
  });

  it('should update spawn rate when slider changes', () => {
    const spawnRateSlider = document.getElementById('spawnRate') as HTMLInputElement;
    const spawnRateValue = document.getElementById('spawnRateValue') as HTMLElement;
    
    spawnRateSlider.value = '5';
    spawnRateSlider.dispatchEvent(new Event('input'));
    
    expect(particleManager.config.spawnRate).toBe(5);
    expect(spawnRateValue.textContent).toBe('5.0');
  });

  it('should update mass range when sliders change', () => {
    const massMinSlider = document.getElementById('massMin') as HTMLInputElement;
    const massMaxSlider = document.getElementById('massMax') as HTMLInputElement;
    
    massMinSlider.value = '2';
    massMinSlider.dispatchEvent(new Event('input'));
    
    massMaxSlider.value = '20';
    massMaxSlider.dispatchEvent(new Event('input'));
    
    expect(particleManager.config.massRange[0]).toBe(2);
    expect(particleManager.config.massRange[1]).toBe(20);
  });

  it('should update energy range when sliders change', () => {
    const energyMinSlider = document.getElementById('energyMin') as HTMLInputElement;
    const energyMaxSlider = document.getElementById('energyMax') as HTMLInputElement;
    
    energyMinSlider.value = '50';
    energyMinSlider.dispatchEvent(new Event('input'));
    
    energyMaxSlider.value = '200';
    energyMaxSlider.dispatchEvent(new Event('input'));
    
    expect(particleManager.config.energyRange[0]).toBe(50);
    expect(particleManager.config.energyRange[1]).toBe(200);
  });

  it('should update elasticity when slider changes', () => {
    const elasticitySlider = document.getElementById('elasticity') as HTMLInputElement;
    const elasticityValue = document.getElementById('elasticityValue') as HTMLElement;
    
    elasticitySlider.value = '0.5';
    elasticitySlider.dispatchEvent(new Event('input'));
    
    expect(physicsEngine.getElasticity()).toBe(0.5);
    expect(elasticityValue.textContent).toBe('0.50');
  });

  it('should update accuracy steps when slider changes', () => {
    const accuracySlider = document.getElementById('accuracy') as HTMLInputElement;
    const accuracyValue = document.getElementById('accuracyValue') as HTMLElement;
    
    accuracySlider.value = '5';
    accuracySlider.dispatchEvent(new Event('input'));
    
    expect(simulationEngine.getConfig().accuracySteps).toBe(5);
    expect(accuracyValue.textContent).toBe('5');
  });

  it('should update time scale when slider changes', () => {
    const timeScaleSlider = document.getElementById('timeScale') as HTMLInputElement;
    const timeScaleValue = document.getElementById('timeScaleValue') as HTMLElement;
    
    timeScaleSlider.value = '2';
    timeScaleSlider.dispatchEvent(new Event('input'));
    
    expect(simulationEngine.getConfig().timeScale).toBe(2);
    expect(timeScaleValue.textContent).toBe('2.0x');
  });

  it('should update color mode when select changes', () => {
    const colorModeSelect = document.getElementById('colorMode') as HTMLSelectElement;
    
    colorModeSelect.value = 'velocity';
    colorModeSelect.dispatchEvent(new Event('change'));
    
    expect(renderer.getConfig().colorMode).toBe('velocity');
  });

  it('should update statistics display', () => {
    const statsParticleCount = document.getElementById('statsParticleCount') as HTMLElement;
    const statsConglomerateCount = document.getElementById('statsConglomerateCount') as HTMLElement;
    
    // Initially should be 0
    expect(statsParticleCount.textContent).toBe('0');
    expect(statsConglomerateCount.textContent).toBe('0');
    
    // Spawn some particles
    particleManager.spawnParticle();
    particleManager.spawnParticle();
    
    // Trigger statistics update (normally done by interval)
    guiController['updateStatistics']();
    
    expect(statsParticleCount.textContent).toBe('2');
    expect(statsConglomerateCount.textContent).toBe('0');
  });

  it('should apply configuration changes immediately to new particles', () => {
    const massMinSlider = document.getElementById('massMin') as HTMLInputElement;
    const massMaxSlider = document.getElementById('massMax') as HTMLInputElement;
    
    // Change mass range
    massMinSlider.value = '5';
    massMinSlider.dispatchEvent(new Event('input'));
    massMaxSlider.value = '15';
    massMaxSlider.dispatchEvent(new Event('input'));
    
    // Spawn new particle
    const particle = particleManager.spawnParticle();
    
    // New particle should have mass in new range
    expect(particle.mass).toBeGreaterThanOrEqual(5);
    expect(particle.mass).toBeLessThanOrEqual(15);
  });

  it('should handle multiple rapid configuration changes', () => {
    const timeScaleSlider = document.getElementById('timeScale') as HTMLInputElement;
    
    // Rapid changes
    for (let i = 1; i <= 5; i++) {
      timeScaleSlider.value = i.toString();
      timeScaleSlider.dispatchEvent(new Event('input'));
    }
    
    expect(simulationEngine.getConfig().timeScale).toBe(5);
  });

  it('should maintain consistency between UI and simulation state', () => {
    const playButton = document.getElementById('playButton') as HTMLButtonElement;
    const pauseButton = document.getElementById('pauseButton') as HTMLButtonElement;
    
    // Initially paused
    expect(simulationEngine.getIsRunning()).toBe(false);
    expect(playButton.disabled).toBe(false);
    expect(pauseButton.disabled).toBe(true);
    
    // Start simulation
    playButton.click();
    expect(simulationEngine.getIsRunning()).toBe(true);
    expect(playButton.disabled).toBe(true);
    expect(pauseButton.disabled).toBe(false);
    
    // Pause simulation
    pauseButton.click();
    expect(simulationEngine.getIsRunning()).toBe(false);
    expect(playButton.disabled).toBe(false);
    expect(pauseButton.disabled).toBe(true);
  });
});
