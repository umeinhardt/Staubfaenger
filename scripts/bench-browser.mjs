#!/usr/bin/env node
/**
 * Measures the running simulation in a real Chrome (real GPU, real WebGL).
 *
 *   node scripts/bench-browser.mjs [--out benchmarks/results/browser-after.json] [--seconds 6] [--vsync]
 *
 * Starts the Vite dev server, opens the app in the installed Google Chrome (a window opens
 * and must stay in the foreground), builds a few scenes and records, per scene:
 *   - time per call of SimulationEngine.update (physics + collisions) and Renderer.render
 *     (CPU time to build and submit the frame; GPU time shows up as a longer frame interval)
 *   - the interval between animation frames (16.7 ms = 60 Hz)
 * and, for the last scene, a CPU profile (self time per function).
 *
 * By default Chrome runs without the 60 Hz frame limit, so the frame interval is the real
 * cost of a frame (CPU + GPU) and the headroom is visible. --vsync keeps the limit.
 *
 * The scenes use only the public API of the running app (window.simulationEngine).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const outPath = option('--out', null);
const vsync = args.includes('--vsync');
const seconds = Number(option('--seconds', 6));
const PORT = 5199;

// ---------------------------------------------------------------- dev server
function startServer() {
  return new Promise((resolve, reject) => {
    const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], {
      env: { ...process.env, PATH: `/opt/homebrew/bin:${process.env.PATH}` },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const timer = setTimeout(() => reject(new Error('dev server did not start')), 60000);
    server.stdout.on('data', chunk => {
      if (String(chunk).includes('Local:')) {
        clearTimeout(timer);
        resolve(server);
      }
    });
    server.stderr.on('data', chunk => process.stderr.write(chunk));
    server.on('exit', code => reject(new Error(`dev server exited with ${code}`)));
  });
}

// ------------------------------------------------- code that runs in the page
/** Install timers around update/render and a frame interval recorder (once) */
const installProbes = () => {
  if (window.__probes) return;
  const probes = (window.__probes = { update: [], render: [], frames: [], on: false });
  const engine = window.simulationEngine;
  const renderer = engine.getRenderer();
  const update = engine.update.bind(engine);
  engine.update = async dt => {
    const t = performance.now();
    await update(dt);
    if (probes.on) probes.update.push(performance.now() - t);
  };
  const render = renderer.render.bind(renderer);
  renderer.render = entities => {
    const t = performance.now();
    render(entities);
    if (probes.on) probes.render.push(performance.now() - t);
  };
  let last = performance.now();
  const tick = now => {
    if (probes.on) probes.frames.push(now - last);
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

/** Build a scene: `free` free particles and `blobs` conglomerates of `size` particles each */
const buildScene = ({ free, blobs, size, instanced }) => {
  const engine = window.simulationEngine;
  const manager = engine.getParticleManager();
  const renderer = engine.getRenderer();
  manager.clear();
  manager.disableInjection();
  renderer.setInstancedRendering(instanced);

  // Deterministic placement
  let seed = 12345;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const b = manager.bounds;
  const span = ['x', 'y', 'z'].map(a => (b.max[a] - b.min[a]) * 0.8);
  const mid = ['x', 'y', 'z'].map(a => (b.max[a] + b.min[a]) / 2);
  const at = (c, spread) => ({
    x: c[0] + (rnd() - 0.5) * spread,
    y: c[1] + (rnd() - 0.5) * spread,
    z: c[2] + (rnd() - 0.5) * spread
  });
  const place = (p, c, spread, speed) => {
    const pos = at(c, spread);
    p.position = new p.position.constructor(pos.x, pos.y, pos.z);
    p.velocity = new p.velocity.constructor((rnd() - 0.5) * speed, (rnd() - 0.5) * speed, (rnd() - 0.5) * speed);
  };

  for (let i = 0; i < free; i++) {
    const p = manager.spawnParticle();
    place(p, mid, span[0], 10);
  }
  for (let k = 0; k < blobs; k++) {
    const centre = [mid[0] + (rnd() - 0.5) * span[0], mid[1] + (rnd() - 0.5) * span[1], mid[2] + (rnd() - 0.5) * span[2]];
    const radius = Math.cbrt(size) * 4;
    let blob = null;
    for (let i = 0; i < size; i++) {
      const p = manager.spawnParticle();
      place(p, centre, radius, 1);
      if (i === 1) {
        blob = manager.createConglomerate(manager.particles[manager.particles.length - 2], p);
      } else if (i > 1) {
        blob = manager.mergeParticleWithConglomerate(p, blob);
      }
    }
  }
  return { particles: manager.getParticleCount(), conglomerates: manager.getConglomerateCount() };
};

const stats = a => {
  const s = [...a].sort((x, y) => x - y);
  const q = f => (s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : NaN);
  return { n: s.length, median: q(0.5), p95: q(0.95), mean: s.reduce((x, y) => x + y, 0) / (s.length || 1) };
};

const measure = async ms => {
  const probes = window.__probes;
  probes.update.length = probes.render.length = probes.frames.length = 0;
  probes.on = true;
  await new Promise(r => setTimeout(r, ms));
  probes.on = false;
  return { update: probes.update.slice(), render: probes.render.slice(), frames: probes.frames.slice() };
};

// -------------------------------------------------------------- profile summary
function summariseProfile(profile) {
  const byId = new Map(profile.nodes.map(n => [n.id, n]));
  const self = new Map();
  profile.samples.forEach((id, i) => {
    self.set(id, (self.get(id) || 0) + (profile.timeDeltas[i] || 0));
  });
  const functions = new Map();
  const files = new Map();
  let total = 0;
  for (const [id, us] of self) {
    const { callFrame } = byId.get(id);
    total += us;
    const file = (callFrame.url || '(native)').replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '');
    const name = `${callFrame.functionName || '(anonymous)'}  ${file}:${callFrame.lineNumber + 1}`;
    functions.set(name, (functions.get(name) || 0) + us);
    const group = file.includes('node_modules') ? file.replace(/.*node_modules\//, 'node_modules/').split('/').slice(0, 2).join('/') : file;
    files.set(group, (files.get(group) || 0) + us);
  }
  const top = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([name, us]) => ({ name, ms: us / 1000, percent: (100 * us) / total }));
  return { totalMs: total / 1000, functions: top(functions), files: top(files) };
}

// ------------------------------------------------------------------------ main
const fmt = n => (Number.isFinite(n) ? n.toFixed(n >= 10 ? 1 : 2) : '-');
const server = await startServer();
let browser;
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: [
      '--window-size=1400,900',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      ...(vsync ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'])
    ]
  });
  const page = await browser.newPage({ viewport: { width: 1400, height: 850 } });
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.simulationEngine && window.simulationEngine.getRenderer, null, { timeout: 60000 });
  await page.bringToFront();
  await page.evaluate(installProbes);

  const info = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return { gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown', dpr: window.devicePixelRatio, ua: navigator.userAgent };
  });
  console.log(`GPU: ${info.gpu}   devicePixelRatio: ${info.dpr}   frame limit: ${vsync ? 'on (vsync)' : 'off'}\n`);

  const scenes = [
    { name: 'empty (display refresh)', free: 0, blobs: 0, size: 0 },
    { name: '300 free particles', free: 300, blobs: 0, size: 0 },
    { name: '1000 free particles', free: 1000, blobs: 0, size: 0 },
    { name: '2000 free particles', free: 2000, blobs: 0, size: 0 },
    { name: 'late state: 100 free + 20 conglomerates x 50', free: 100, blobs: 20, size: 50 },
    { name: 'large late state: 100 free + 60 conglomerates x 50', free: 100, blobs: 60, size: 50 }
  ];
  const results = [];
  for (const scene of scenes) {
    for (const instanced of scene.free + scene.blobs === 0 ? [false] : [false, true]) {
      const built = await page.evaluate(buildScene, { ...scene, instanced });
      await page.waitForTimeout(2000); // warm up
      const m = await page.evaluate(measure, seconds * 1000);
      const row = {
        scene: scene.name,
        rendering: instanced ? 'instanced' : 'one mesh per particle',
        ...built,
        update: stats(m.update),
        render: stats(m.render),
        frame: stats(m.frames)
      };
      results.push(row);
      console.log(
        `${scene.name.padEnd(46)} ${row.rendering.padEnd(21)} update ${fmt(row.update.median).padStart(6)} ms (p95 ${fmt(row.update.p95).padStart(6)})` +
          `  render ${fmt(row.render.median).padStart(6)} ms (p95 ${fmt(row.render.p95).padStart(6)})` +
          `  frame ${fmt(row.frame.median).padStart(6)} ms (p95 ${fmt(row.frame.p95).padStart(6)}) = ${(1000 / row.frame.median).toFixed(0).padStart(4)} fps  [${built.particles} particles, ${built.conglomerates} conglomerates]`
      );
    }
  }

  // CPU profile of the late state, one mesh per particle (the app's default)
  await page.evaluate(buildScene, { free: 100, blobs: 60, size: 50, instanced: false });
  await page.waitForTimeout(2000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  await cdp.send('Profiler.start');
  await page.waitForTimeout(seconds * 1000);
  const { profile } = await cdp.send('Profiler.stop');
  const summary = summariseProfile(profile);
  console.log(`\nCPU profile, late state, one mesh per particle (${(summary.totalMs / 1000).toFixed(1)} s of samples)`);
  console.log('\nBy file:');
  for (const f of summary.files) console.log(`  ${f.percent.toFixed(1).padStart(5)} %  ${f.ms.toFixed(0).padStart(6)} ms  ${f.name}`);
  console.log('\nBy function (self time):');
  for (const f of summary.functions) console.log(`  ${f.percent.toFixed(1).padStart(5)} %  ${f.ms.toFixed(0).padStart(6)} ms  ${f.name}`);

  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify({ info, seconds, results, profile: summary }, null, 2));
    console.log(`\nwritten ${outPath}`);
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
process.exit(0);
