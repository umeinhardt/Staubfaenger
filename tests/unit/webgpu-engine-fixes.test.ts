/**
 * OptimizedWebGPUPhysicsEngine against a fake GPU device (no real WebGPU in jsdom).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Vector3D } from '../../src/core/Vector3D';
import { Particle } from '../../src/core/Particle';
import { NewtonianGravity } from '../../src/core/GravityFormula';
import { OptimizedWebGPUPhysicsEngine } from '../../src/core/OptimizedWebGPUPhysicsEngine';

interface FakeGpu {
  device: any;
  writes: Array<{ buffer: any; data: ArrayBuffer | ArrayBufferView }>;
  /** What the "GPU" returns: force x = value for particle i */
  setResult(values: number[]): void;
}

function fakeGpu(): FakeGpu {
  let result: number[] = [];
  const writes: FakeGpu['writes'] = [];
  const buffer = (label: string) => ({
    label,
    destroy() {},
    mapAsync: async () => {},
    unmap() {},
    getMappedRange: () => {
      const out = new Float32Array(result.length * 4);
      result.forEach((v, i) => (out[i * 4] = v));
      return out.buffer;
    }
  });
  const device = {
    createBuffer: (d: any) => buffer(d.usage & 0x100 ? 'uniform' : 'buf'),
    createBindGroup: () => ({ fake: 'bindGroup' }),
    createCommandEncoder: () => ({
      beginComputePass: () => ({ setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} }),
      copyBufferToBuffer() {},
      finish: () => ({})
    }),
    queue: {
      writeBuffer: (b: any, _o: number, data: ArrayBuffer | ArrayBufferView) => writes.push({ buffer: b, data }),
      submit() {}
    }
  };
  return { device, writes, setResult: v => (result = v) };
}

function makeEngine(gpu: FakeGpu): any {
  const engine: any = new OptimizedWebGPUPhysicsEngine(new NewtonianGravity(2, 0.05), 0, false);
  engine.device = gpu.device;
  engine.computePipeline = {};
  engine.bindGroupLayout = {};
  engine.useGPU = true;
  engine.gpuThreshold = 1;
  return engine;
}

const particle = (x: number) => new Particle(new Vector3D(x, 0, 0), Vector3D.zero(), 2);

beforeEach(() => {
  vi.stubGlobal('GPUBufferUsage', { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, UNIFORM: 0x100, MAP_READ: 8 });
  vi.stubGlobal('GPUMapMode', { READ: 1 });
});
afterEach(() => vi.unstubAllGlobals());

describe('OptimizedWebGPUPhysicsEngine', () => {
  it('computes on a fresh engine (bind group is created with the buffer pool)', async () => {
    const gpu = fakeGpu();
    const engine = makeEngine(gpu);
    gpu.setResult([1, 2, 3]);
    const forces = await engine.computeGravityGPU([particle(0), particle(1), particle(2)]);
    expect(Array.from(forces).filter((_, i) => i % 4 === 0)).toEqual([1, 2, 3]);
  });

  it('writes numParticles to the uniform buffer as an unsigned integer', async () => {
    const gpu = fakeGpu();
    const engine = makeEngine(gpu);
    gpu.setResult([0, 0, 0, 0, 0]);
    await engine.computeGravityGPU([0, 1, 2, 3, 4].map(particle));
    const params = gpu.writes.find(w => (w.buffer as any).label === 'uniform')!.data as ArrayBuffer;
    expect(new Float32Array(params, 0, 2)[0]).toBeCloseTo(2);
    expect(new Float32Array(params, 0, 2)[1]).toBeCloseTo(0.05);
    expect(new Uint32Array(params, 8, 1)[0]).toBe(5);
  });

  it('applies computed forces to the right particles after the particle list changed', async () => {
    const gpu = fakeGpu();
    const engine = makeEngine(gpu);
    const a = particle(0);
    const b = particle(1);
    const c = particle(2);

    // Frame 1 starts a computation for [a, b, c]; force.x = 10 * (index + 1)
    gpu.setResult([10, 20, 30]);
    engine.applyGravity([a, b, c], 1);
    await new Promise(r => setTimeout(r, 0));

    // Frame 2: b merged away, a new particle d appeared and the order changed
    const d = particle(3);
    engine.applyGravity([d, c, a], 1);

    // particle mass 2 -> dv = F / m * dt
    expect(a.velocity.x).toBeCloseTo(10 / 2);
    expect(c.velocity.x).toBeCloseTo(30 / 2);
    expect(b.velocity.x).toBe(0);
    expect(d.velocity.x).toBe(0); // new particle: no force known yet
  });
});
