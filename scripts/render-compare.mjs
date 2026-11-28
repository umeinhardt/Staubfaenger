#!/usr/bin/env node
/**
 * Visual regression check of the renderer in a real browser.
 *
 *   node scripts/render-compare.mjs --out DIR            save screenshots of fixed scenes
 *   node scripts/render-compare.mjs --out DIR --ref REF  ... and compare them with the PNGs in REF
 *
 * Every scene is rendered once with the simulation paused, in both rendering modes
 * (one mesh per particle / instanced), each in a freshly loaded page, so the mode shows up in the file name:
 * `<scene>-individual.png`, `<scene>-instanced.png`. The two modes must look the same;
 * with --ref each image is also compared with the reference image of the same name.
 *
 * Exit code 1 if an image differs by more than the tolerance (mean abs difference per
 * channel > 0.5 of 255 or more than 0.2 % of the pixels differing by > 24).
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { startServer, openApp, buildScene } from './lib/browser.mjs';

const args = process.argv.slice(2);
const option = name => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const outDir = option('--out');
const refDir = option('--ref');
if (!outDir) {
  console.error('usage: node scripts/render-compare.mjs --out DIR [--ref DIR]');
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });

const scenes = [
  { name: 'free-mass', colorMode: 'mass', free: 300, blobs: 0, size: 0 },
  { name: 'free-velocity', colorMode: 'velocity', free: 300, blobs: 0, size: 0 },
  { name: 'free-energy', colorMode: 'energy', free: 300, blobs: 0, size: 0 },
  { name: 'free-age', colorMode: 'age', free: 300, blobs: 0, size: 0 },
  { name: 'late-mass', colorMode: 'mass', free: 60, blobs: 8, size: 40 },
  { name: 'late-velocity', colorMode: 'velocity', free: 60, blobs: 8, size: 40 }
];

/** In the page: pixel difference between two PNGs given as base64 */
const diffImages = async ({ a, b }) => {
  const load = async data => {
    const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  };
  const [x, y] = await Promise.all([load(a), load(b)]);
  if (x.width !== y.width || x.height !== y.height) return { error: `size ${x.width}x${x.height} vs ${y.width}x${y.height}` };
  let sum = 0;
  let over = 0;
  let max = 0;
  const pixels = x.width * x.height;
  for (let i = 0; i < x.data.length; i += 4) {
    let worst = 0;
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(x.data[i + c] - y.data[i + c]);
      sum += d;
      if (d > worst) worst = d;
    }
    if (worst > 24) over++;
    if (worst > max) max = worst;
  }
  return { mean: sum / (pixels * 3), overPercent: (100 * over) / pixels, max };
};

const server = await startServer();
let browser;
let failed = false;
try {
  const opened = await openApp({ vsync: true });
  browser = opened.browser;
  const page = opened.page;
  const canvas = page.locator('canvas');
  await page.evaluate(() => window.simulationEngine.pause());
  await page.waitForTimeout(300);

  const report = async (label, a, b) => {
    const d = await page.evaluate(diffImages, { a: a.toString('base64'), b: b.toString('base64') });
    if (d.error) {
      failed = true;
      console.log(`  ${label.padEnd(34)} ${d.error}`);
      return;
    }
    const bad = d.mean > 0.5 || d.overPercent > 0.2;
    if (bad) failed = true;
    console.log(`  ${label.padEnd(34)} mean ${d.mean.toFixed(3)}  >24: ${d.overPercent.toFixed(3)} %  max ${d.max}${bad ? '   DIFFERENT' : ''}`);
  };

  const shots = {};
  for (const scene of scenes) {
    console.log(scene.name);
    for (const instanced of [false, true]) {
      const mode = instanced ? 'instanced' : 'individual';
      // Fresh page for every image: nothing may carry over from the previous scene or mode
      await page.reload();
      await page.waitForFunction(() => window.simulationEngine && window.simulationEngine.getRenderer, null, { timeout: 60000 });
      // The control panel hides itself a moment after the start, which resizes the canvas
      await page.waitForFunction(() => document.querySelector('canvas').height === window.innerHeight, null, { timeout: 30000 });
      await page.evaluate(() => window.simulationEngine.pause());
      await page.waitForTimeout(300);
      await page.evaluate(
        ({ scene, instanced }) => {
          const engine = window.simulationEngine;
          engine.getRenderer().setColorMode(scene.colorMode);
        },
        { scene, instanced }
      );
      await page.evaluate(buildScene, { ...scene, instanced });
      await page.evaluate(() => {
        const engine = window.simulationEngine;
        engine.render();
        engine.render();
      });
      await page.waitForTimeout(150);
      const png = await canvas.screenshot();
      writeFileSync(join(outDir, `${scene.name}-${mode}.png`), png);
      shots[mode] = png;
      if (refDir) {
        const ref = join(refDir, `${scene.name}-${mode}.png`);
        if (existsSync(ref)) await report(`${mode} vs reference`, png, readFileSync(ref));
        else console.log(`  ${mode}: no reference image`);
      }
    }
    await report('instanced vs individual (same run)', shots.instanced, shots.individual);
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failed ? '\nIMAGES DIFFER' : '\nall images match');
process.exit(failed ? 1 : 0);
