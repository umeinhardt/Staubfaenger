/**
 * Shared helpers for the scripts that drive the running app in Chrome.
 *
 * `installProbes` and `buildScene` run inside the page (Playwright serialises them), so they
 * must not refer to anything outside their own body.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

export const PORT = 5199;

export function startServer() {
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

/** Open the app in the installed Chrome and wait until the simulation exists */
export async function openApp({ vsync = false, width = 1400, height = 850 } = {}) {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: [
      `--window-size=${width},${height + 50}`,
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      ...(vsync ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'])
    ]
  });
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.simulationEngine && window.simulationEngine.getRenderer, null, { timeout: 60000 });
  await page.bringToFront();
  return { browser, page };
}

/** In the page: timers around SimulationEngine.update / Renderer.render and a frame recorder */
export const installProbes = () => {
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

/**
 * In the page: build a scene of `free` free particles and `blobs` conglomerates of `size`
 * particles. Fully deterministic (Math.random is replaced while building).
 */
export const buildScene = ({ free, blobs, size, instanced, seed = 12345 }) => {
  const engine = window.simulationEngine;
  const manager = engine.getParticleManager();
  const renderer = engine.getRenderer();
  manager.clear();
  manager.disableInjection();
  renderer.setInstancedRendering(instanced);

  let s = seed;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const originalRandom = Math.random;
  Math.random = rnd;
  try {
    const b = manager.bounds;
    const span = ['x', 'y', 'z'].map(a => (b.max[a] - b.min[a]) * 0.8);
    const mid = ['x', 'y', 'z'].map(a => (b.max[a] + b.min[a]) / 2);
    const place = (p, c, spread, speed) => {
      const V = p.position.constructor;
      p.position = new V(c[0] + (rnd() - 0.5) * spread, c[1] + (rnd() - 0.5) * spread, c[2] + (rnd() - 0.5) * spread);
      p.velocity = new V((rnd() - 0.5) * speed, (rnd() - 0.5) * speed, (rnd() - 0.5) * speed);
    };
    for (let i = 0; i < free; i++) {
      place(manager.spawnParticle(), mid, span[0], 10);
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
  } finally {
    Math.random = originalRandom;
  }
  return { particles: manager.getParticleCount(), conglomerates: manager.getConglomerateCount() };
};
