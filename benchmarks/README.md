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

## Measuring in a real browser

```bash
npm run bench:browser -- --out benchmarks/results/browser-after.json
```

Starts the dev server, opens the installed **Google Chrome** (a window opens; keep it in the
foreground and do not touch it for about 90 seconds), builds a few scenes through the public
API of the running app and prints, per scene and per rendering mode (one mesh per particle /
instanced): the median and 95th percentile of `SimulationEngine.update` and `Renderer.render`
in ms and of the frame interval. The frame limit is switched off, so the frame interval is
the real cost of a frame. Pass `--vsync` to keep the 60 Hz limit. At the end it records a CPU
profile of the late state (self time per file and function).

`results/browser-baseline.json` is the reference (Apple M4, Chrome, dev server, before any
optimisation). Numbers from the dev server are slightly slower than a production build, but
comparable between runs.

Scenes: empty (display refresh), 300 / 1000 / 2000 free particles, and two late states with
20 or 60 conglomerates of 50 particles each (+ 100 free particles). In a conglomerate every
particle is still its own mesh.

Run-to-run noise (two runs, same machine): medians of 1 ms and more differ by at most ~3 %;
smaller values are limited by the timer resolution (0.1 ms), so differences below ~10 % are not
meaningful there.

## Reading the browser numbers

`render` is the time `Renderer.render()` takes on the CPU thread. When frames are limited by the
GPU (frame time about 2 ms on the M4 in the late states), most of it is the browser waiting
inside `bufferSubData` until the GPU is ready; the CPU profile shows that. In that case the
frame time is the GPU's, and CPU optimisations do not change it. With the normal 60 Hz limit
(16.7 ms) such frames leave plenty of room.

## Results so far (Apple M4, Chrome, frame limit off, median frame time)

| Scene | before any optimisation | after renderer + physics work |
|---|---|---|
| 300 free particles | 2.1 ms | 1.8 ms |
| 1000 free particles | 10.5 ms (95 fps) | 1.8 ms (556 fps) |
| 2000 free particles | 25.4 ms (39 fps) | 8.7 ms (115 fps) |
| 100 free + 20 conglomerates x 50 | 2.1 ms | 2.3 ms (GPU limit) |
| 100 free + 60 conglomerates x 50 | 7.7 ms (130 fps) | 2.2 ms (455 fps) |

Node benchmarks (`results/baseline.json` against the current code): gravity direct N=1000
26.3 -> 4.7 ms, Barnes-Hut N=2000 29.9 -> 13.8 ms, collision detection N=1000 0.44 -> 0.037 ms
(dense clump 2.15 -> 0.063 ms), `SimulationEngine.update` with 300 particles 2.36 -> 0.43 ms.
