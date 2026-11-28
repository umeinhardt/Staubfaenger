# Benchmarks

Reproducible timings of the CPU side of the simulation (gravity, collision detection,
conglomerates, one complete `SimulationEngine.update`). All scenes are seeded and
identical in every run. They replace the wall-clock assertions that used to be in the test
suite.

```bash
npm run bench                                        # run and print
npm run bench:save -- benchmarks/results/after.json  # run and save the results
npm run bench:compare -- benchmarks/results/baseline.json benchmarks/results/after.json
```

`bench:compare` prints the median time of every benchmark in both files and marks a change
only if it is larger than 15 % (`--threshold`) and larger than the run-to-run noise. Two
runs of the unchanged code on the same machine differ by at most ~4 %.

## Baseline

`results/baseline.json` was recorded on **Apple M4**, Node v26.13.1, after the bug fixes and
before any optimisation. Compare on the same machine only; absolute times differ between
machines, the ratios are what matters.

## What is not measured here

Rendering. It needs a real GPU and a browser (jsdom only has a mock). Use
`runQuickBenchmark()` in the browser console for that (see `src/core/PerformanceBenchmark.ts`).
At typical particle counts (< 300) the physics above costs only a few milliseconds per frame,
so rendering is probably the larger part of a frame; measure it before optimising.

## Measuring rendering in the browser

```bash
export PATH=/opt/homebrew/bin:$PATH   # if node is not on your PATH
npm run dev                           # prints the local URL, e.g. http://localhost:5173
```

Open the URL in Chrome, wait until the simulation runs, open the developer console and run

```js
await runQuickBenchmark()   // about 2 minutes, keep the tab in the foreground
downloadBenchmarkJSON()     // saves benchmark-results-<date>.json
```

It runs 500 / 1000 / 2000 particles in every physics and rendering mode (`individual` = one
mesh per particle, `instanced` = one draw call) and reports physics ms, render ms and FPS.
Render ms is the CPU time of `renderer.render()` (submitting the draw calls and the per-frame
JavaScript); the GPU time shows up in the FPS. For a closer look record a profile in the
Performance tab of the developer tools while the simulation runs.

Note: the benchmark only creates free particles. The interesting case for rendering is a
late state with many conglomerates (every particle in a conglomerate is still its own mesh);
let the simulation run for a few minutes, then profile that state.
