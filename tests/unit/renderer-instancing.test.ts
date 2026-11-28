/**
 * Instanced rendering of all particles (free and in conglomerates). The real-GPU image
 * check is scripts/render-compare.mjs; these tests pin the data that is sent to the GPU.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { Conglomerate } from '../../src/core/Conglomerate';
import { Renderer, ColorMode } from '../../src/core/Renderer';
import { installWebGLMock } from '../helpers/webgl-mock';

let renderer: Renderer;
let internals: any;

function makeRenderer(mode: ColorMode = 'mass'): Renderer {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 300;
  installWebGLMock(canvas);
  return new Renderer(canvas, { colorMode: mode, showVelocityVectors: false });
}

const particle = (x: number, mass: number, speed = 0) =>
  new Particle(new Vector3D(x, x * 0.5, -x), new Vector3D(speed, 0, 0), mass);

function sceneWithConglomerate() {
  const free = [particle(1, 5, 3), particle(2, 1, 1), particle(3, 9, 2)];
  const members = [particle(10, 4), particle(11, 2), particle(12, 7)];
  const blob = new Conglomerate(members, false);
  return { free, members, blob, entities: [free[0], blob, free[1], free[2]] as (Particle | Conglomerate)[] };
}

beforeEach(() => {
  renderer = makeRenderer();
  internals = renderer as any;
});

describe('one instanced mesh for every particle', () => {
  it('is the default', () => {
    expect(renderer.isUsingInstancedRendering()).toBe(true);
  });

  it('draws free particles and conglomerate members as instances (matrix = radius, position)', () => {
    const { entities } = sceneWithConglomerate();
    renderer.render(entities);
    const mesh: THREE.InstancedMesh = internals.particleInstancedMesh;
    expect(mesh.count).toBe(6);

    // render order: free[0], the three members, free[1], free[2]
    const order: Particle[] = [];
    for (const e of entities) {
      if (e instanceof Particle) order.push(e);
      else order.push(...e.particles);
    }
    const m = new THREE.Matrix4();
    order.forEach((p, i) => {
      mesh.getMatrixAt(i, m);
      const position = new THREE.Vector3();
      const scale = new THREE.Vector3();
      m.decompose(position, new THREE.Quaternion(), scale);
      expect(position.x).toBeCloseTo(p.position.x, 4);
      expect(position.y).toBeCloseTo(p.position.y, 4);
      expect(position.z).toBeCloseTo(p.position.z, 4);
      expect(scale.x).toBeCloseTo(p.radius, 5);
      expect(scale.y).toBeCloseTo(p.radius, 5);
      expect(scale.z).toBeCloseTo(p.radius, 5);
    });
  });

  it('creates no per-particle meshes and reports a single draw call', () => {
    renderer.render(sceneWithConglomerate().entities);
    expect(internals.particleMeshes.size).toBe(0);
    expect(renderer.getRenderingStats()).toMatchObject({ mode: 'instanced', drawCalls: 1, instanceCount: 6 });
  });

  it('uploads only the part of the buffers that is in use', () => {
    renderer.render(sceneWithConglomerate().entities);
    const mesh: THREE.InstancedMesh = internals.particleInstancedMesh;
    expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 6 * 16 }]);
    expect(mesh.instanceColor!.updateRanges).toEqual([{ start: 0, count: 6 * 3 }]);
  });

  it('is never frustum culled by a stale bounding sphere', () => {
    expect(internals.particleInstancedMesh.frustumCulled).toBe(false);
  });

  it('grows when there are more particles than the capacity', () => {
    const many = Array.from({ length: 30 }, (_, i) => particle(i + 1, 1 + (i % 5)));
    internals.instancedRenderingConfig.maxInstances = 10;
    internals.particleInstancedMesh = internals.createInstancedMesh(10);
    renderer.render(many);
    expect(internals.particleInstancedMesh.count).toBe(30);
    expect(internals.particleInstancedMesh.instanceMatrix.count).toBeGreaterThanOrEqual(30);
  });
});

describe('same picture as the one-mesh-per-particle path', () => {
  function colorsOf(mode: ColorMode) {
    const instancedRenderer = makeRenderer(mode);
    const perMeshRenderer = makeRenderer(mode);
    perMeshRenderer.setInstancedRendering(false);

    const a = sceneWithConglomerate();
    const b = sceneWithConglomerate();
    // identical particles in both scenes (ids differ, values do not)
    instancedRenderer.render(a.entities);
    perMeshRenderer.render(b.entities);

    const mesh: THREE.InstancedMesh = (instancedRenderer as any).particleInstancedMesh;
    const perMesh: Map<string, THREE.Mesh> = (perMeshRenderer as any).particleMeshes;
    const order = (s: ReturnType<typeof sceneWithConglomerate>) =>
      s.entities.flatMap(e => (e instanceof Particle ? [e] : e.particles));
    const instanceColor = new THREE.Color();
    const orderA = order(a);
    const orderB = order(b);
    return orderA.map((_, i) => {
      mesh.getColorAt(i, instanceColor);
      const material = perMesh.get(orderB[i].id)!.material as THREE.MeshPhongMaterial;
      return { instance: instanceColor.clone(), mesh: material.color.clone() };
    });
  }

  it.each(['mass', 'velocity', 'energy', 'age'] as ColorMode[])('colors match in %s mode', mode => {
    for (const { instance, mesh } of colorsOf(mode)) {
      expect(instance.r).toBeCloseTo(mesh.r, 5);
      expect(instance.g).toBeCloseTo(mesh.g, 5);
      expect(instance.b).toBeCloseTo(mesh.b, 5);
    }
  });

  it('gives every particle the 15 % emissive glow in the shader', () => {
    const material = internals.particleInstancedMesh.material as THREE.MeshPhongMaterial;
    const shader = { fragmentShader: 'a\n#include <emissivemap_fragment>\nb' } as any;
    material.onBeforeCompile(shader, null as any);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += diffuseColor.rgb * 0.15;');
  });
});

describe('conglomerate colors', () => {
  it('are frozen when a particle joins and survive a color mode change', () => {
    const { entities, members } = sceneWithConglomerate();
    renderer.render(entities);
    const frozen = members.map(p => p.frozenColor);
    expect(frozen.every(c => c !== null)).toBe(true);

    const mesh: THREE.InstancedMesh = internals.particleInstancedMesh;
    const before = new THREE.Color();
    mesh.getColorAt(1, before); // first member

    renderer.setColorMode('velocity');
    renderer.render(entities);
    const after = new THREE.Color();
    mesh.getColorAt(1, after);
    expect(members.map(p => p.frozenColor)).toEqual(frozen);
    expect(after.getHex()).toBe(new THREE.Color(frozen[0]!).getHex());
    // the frozen color is stored with 8 bits per channel, so it is close to, not equal to, the first frame
    expect(Math.abs(after.r - before.r)).toBeLessThan(0.01);
    expect(Math.abs(after.g - before.g)).toBeLessThan(0.01);
    expect(Math.abs(after.b - before.b)).toBeLessThan(0.01);
  });
});

describe('ranks', () => {
  /** Reference: stable ranking by key, like Array.prototype.sort with a comparator */
  function expectedRanks(keys: number[]): number[] {
    const order = keys.map((_, i) => i).sort((a, b) => keys[a] - keys[b]);
    const ranks = new Array(keys.length);
    order.forEach((index, rank) => (ranks[index] = rank));
    return ranks;
  }

  it('rank particles by the active mode, ties in render order', () => {
    const ps = [particle(1, 3), particle(2, 1), particle(3, 3), particle(4, 2), particle(5, 1)];
    renderer.render(ps);
    expect(Array.from(internals.rankSlots.slice(0, 5))).toEqual(expectedRanks([3, 1, 3, 2, 1]));
  });

  it('are recomputed when the particles change', () => {
    const ps = [particle(1, 3), particle(2, 1), particle(3, 2)];
    renderer.render(ps);
    expect(Array.from(internals.rankSlots.slice(0, 3))).toEqual([2, 0, 1]);

    // a particle merges away and a heavier one appears: same count, different masses
    ps[1] = particle(2, 10);
    renderer.render(ps);
    expect(Array.from(internals.rankSlots.slice(0, 3))).toEqual(expectedRanks([3, 10, 2]));

    // a different order of the same masses
    renderer.render([ps[2], ps[0], ps[1]]);
    expect(Array.from(internals.rankSlots.slice(0, 3))).toEqual(expectedRanks([2, 3, 10]));
  });

  it('follow the values in velocity mode, frame by frame', () => {
    renderer.setColorMode('velocity');
    const ps = [particle(1, 1, 5), particle(2, 1, 1), particle(3, 1, 3)];
    renderer.render(ps);
    expect(Array.from(internals.rankSlots.slice(0, 3))).toEqual([2, 0, 1]);
    ps[1].velocity = new Vector3D(9, 0, 0);
    renderer.render(ps);
    expect(Array.from(internals.rankSlots.slice(0, 3))).toEqual([1, 2, 0]);
  });

  it('switching the color mode ranks by the new mode', () => {
    const ps = [particle(1, 3, 1), particle(2, 1, 9), particle(3, 2, 5)];
    renderer.render(ps);
    expect(Array.from(internals.rankSlots.slice(0, 3))).toEqual([2, 0, 1]); // by mass
    renderer.setColorMode('velocity');
    renderer.render(ps);
    expect(Array.from(internals.rankSlots.slice(0, 3))).toEqual([0, 2, 1]); // by speed
  });
});

describe('switching the rendering mode', () => {
  it('removes the other mode from the scene', () => {
    const { entities } = sceneWithConglomerate();
    renderer.render(entities);
    const mesh: THREE.InstancedMesh = internals.particleInstancedMesh;
    expect(mesh.visible).toBe(true);

    renderer.setInstancedRendering(false);
    renderer.render(entities);
    expect(mesh.visible).toBe(false);
    expect(internals.particleMeshes.size).toBe(6);

    renderer.setInstancedRendering(true);
    renderer.render(entities);
    expect(mesh.visible).toBe(true);
    expect(internals.particleMeshes.size).toBe(0);
    expect(mesh.count).toBe(6);
  });
});
