#!/usr/bin/env node
/**
 * Compare two benchmark result files written by `npm run bench:save -- <file>`.
 *
 *   node scripts/bench-compare.mjs <before.json> <after.json> [--threshold 15]
 *
 * Prints the median time of every benchmark in both runs and the ratio after/before.
 * A change is only marked when it exceeds the threshold (default 15 %) AND the combined
 * relative margin of error of both runs, so run-to-run noise is not reported as a change.
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const thresholdIndex = args.indexOf('--threshold');
const threshold = thresholdIndex >= 0 ? Number(args.splice(thresholdIndex, 2)[1]) / 100 : 0.15;
const [beforePath, afterPath] = args;
if (!beforePath || !afterPath) {
  console.error('usage: node scripts/bench-compare.mjs <before.json> <after.json> [--threshold percent]');
  process.exit(2);
}

function load(path) {
  const map = new Map();
  for (const file of JSON.parse(readFileSync(path, 'utf8')).files) {
    for (const group of file.groups) {
      for (const bench of group.benchmarks) {
        map.set(`${group.fullName} :: ${bench.name}`, bench);
      }
    }
  }
  return map;
}

const before = load(beforePath);
const after = load(afterPath);
const fmt = ms => (ms >= 10 ? ms.toFixed(1) : ms >= 1 ? ms.toFixed(2) : ms.toFixed(3)).padStart(9);
let faster = 0;
let slower = 0;

console.log(`${'median ms before'.padStart(17)}${'after'.padStart(10)}${'after/before'.padStart(14)}  benchmark`);
for (const [name, b] of before) {
  const a = after.get(name);
  if (!a) {
    console.log(`${' '.repeat(17)}${'-'.padStart(10)}${'missing'.padStart(14)}  ${name}`);
    continue;
  }
  const ratio = a.median / b.median;
  const noise = (a.rme + b.rme) / 100;
  let mark = '';
  if (ratio < 1 - Math.max(threshold, noise)) {
    mark = ' faster';
    faster++;
  } else if (ratio > 1 + Math.max(threshold, noise)) {
    mark = ' SLOWER';
    slower++;
  }
  console.log(`${fmt(b.median).padStart(17)}${fmt(a.median).padStart(10)}${(ratio.toFixed(2) + 'x').padStart(14)}  ${name}${mark}`);
}
for (const name of after.keys()) {
  if (!before.has(name)) console.log(`${'new'.padStart(17)}${fmt(after.get(name).median).padStart(10)}${''.padStart(14)}  ${name}`);
}
console.log(`\n${faster} faster, ${slower} slower (threshold ${(threshold * 100).toFixed(0)} % and run-to-run noise)`);
process.exit(slower > 0 ? 1 : 0);
