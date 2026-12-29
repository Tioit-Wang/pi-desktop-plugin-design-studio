# DS-49: reading a motion benchmark

Run on an idle desktop, with one worker, a fixed display mode and no tracing or concurrent builds. Record the OS display setting separately; JavaScript does not expose physical monitor Hz reliably. Keep the window visible and focused. Repeat on a display and execution environment with idle cadence above the target before attributing a miss to the board.

```sh
node --import tsx --test tests/bench.test.ts tests/bench-motion.test.ts
npm run e2e -- e2e/system/performance.spec.ts --workers=1 --trace=off --reporter=line --repeat-each=3
# Bundled host, after the build and host setup in README.md:
node --import tsx scripts/electron/performance.mjs 10 50 100 300
```

Reports go under `$PI_SCRATCH_DIR/studio-bench` (otherwise `test-results/studio-bench`). Browser filenames include the repeat index. Use a separate scratch directory per Electron invocation to preserve repeats. Compare like builds: browser cold/warm times are navigations, Electron times are first import confirmation and reopening a saved project. Shell startup is reported separately, not substituted for project opening.

`complete: true` means the functional path finished, including edits and reopen checks. **It is not a performance pass.** Check `performance.status` and `comparison.misses` for every size. `capability-limited` indicates that idle rAF or delivered input ran below the required rate for at least one gesture; it does not establish why, or erase any miss. Otherwise the status is `miss` or `pass`. Prefix either benchmark command with `DS49_STRICT=1` to fail on any non-pass after functional checks. Targets remain 60 transforms/s for 10/50 boards and 45 for 100/300, cold/warm ≤3000/2000 ms and selection/property p95 ≤50/100 ms.

## Measuring pan and Ctrl-wheel zoom

- `idleRaf`: 30 intervals on the same stationary board immediately before each gesture. This is an effective scheduling baseline, not a hardware refresh measurement.
- `dispatch`: 90 real CDP wheel requests each way, nominal 10 ms spacing, at most 12 outstanding. Each direction travels 810 CSS px or 180 Ctrl-wheel units. `sentMs` uses the driver's relative clock; do not subtract it from renderer timestamps.
- `input`: trusted wheel events observed at the stage during capture, not acknowledgements. Chromium can coalesce requests. Inspect count, Hz, interval p95 and raw signed deltas. The test checks both input directions, movement out and back and that only Ctrl-wheel changes zoom.
- `raf` and `rendered` share one renderer-clock window: from the tick preceding first delivery through the first tick covering both last delivery and last observed transform. Two drain ticks follow acknowledgements. FPS counts observed transform changes divided by this window, including stalls at either edge. `rendered.intervalMs` describes spacing between changes. This is not compositor presentation telemetry.
- `unchangedRaf` counts actual ticks without a new transform. `estimatedSkippedRaf` sums missing tick slots inferred by rounding each loaded interval to multiples of the median idle interval. Neither is proof of GPU drops. Compare delivery, idle and loaded intervals before interpreting these counts; slow delivery can itself reflect renderer contention.
