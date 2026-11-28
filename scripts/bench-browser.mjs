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
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { startServer, openApp, installProbes, buildScene } from './lib/browser.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const outPath = option('--out', null);
const vsync = args.includes('--vsync');
const onlyProfile = args.includes('--only-profile');
const seconds = Number(option('--seconds', 6));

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
  const opened = await openApp({ vsync });
  browser = opened.browser;
  const page = opened.page;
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
      if (onlyProfile) break;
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

  // CPU profiles (instanced rendering, the default): where does a frame go?
  const profiles = [];
  for (const blobs of [20, 60]) {
    await page.evaluate(buildScene, { free: 100, blobs, size: 50, instanced: true });
    await page.waitForTimeout(2000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
    await cdp.send('Profiler.start');
    await page.waitForTimeout(seconds * 1000);
    const { profile } = await cdp.send('Profiler.stop');
    const summary = summariseProfile(profile);
    profiles.push({ blobs, ...summary });
    console.log(`\nCPU profile, 100 free + ${blobs} conglomerates x 50, instanced (${(summary.totalMs / 1000).toFixed(1)} s of samples)`);
    console.log('By file:');
    for (const f of summary.files.slice(0, 8)) console.log(`  ${f.percent.toFixed(1).padStart(5)} %  ${f.ms.toFixed(0).padStart(6)} ms  ${f.name}`);
    console.log('By function (self time):');
    for (const f of summary.functions.slice(0, 12)) console.log(`  ${f.percent.toFixed(1).padStart(5)} %  ${f.ms.toFixed(0).padStart(6)} ms  ${f.name}`);
    await cdp.detach();
  }
  const summary = profiles;

  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify({ info, seconds, results, profiles: summary }, null, 2));
    console.log(`\nwritten ${outPath}`);
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
process.exit(0);
