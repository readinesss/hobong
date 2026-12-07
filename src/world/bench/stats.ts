/** Nearest-rank percentiles. Do not average FPS samples or clamp long frames. */
export function frameStats(samples: readonly number[], budgetMs = 19) {
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) throw new Error('invalid budget');
  if (samples.length === 0 || samples.some((ms) => !Number.isFinite(ms) || ms <= 0)) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1]!;
  const total = sorted.reduce((sum, ms) => sum + ms, 0);
  return {
    frames: sorted.length,
    fps: (1000 * sorted.length) / total,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    budgetMs,
    slowRatio: sorted.filter((ms) => ms > budgetMs).length / sorted.length,
  };
}

/** Existing renderer submits one drawArrays(TRIANGLES) call per nonempty interleaved mesh. */
export function meshCounts(lengths: readonly number[]) {
  if (lengths.some((n) => !Number.isSafeInteger(n) || n < 0 || n % 18 !== 0))
    throw new Error('invalid triangle mesh');
  return {
    drawCalls: lengths.filter((n) => n > 0).length,
    triangles: lengths.reduce((sum, n) => sum + n / 18, 0),
  };
}

export function riverCamera(phase: number) {
  const angle = Math.max(0, Math.min(1, phase)) * Math.PI * 2;
  return { x: 7.5, y: 3.5, z: 0.3, yaw: angle, distance: 8.8, pitch: 0.65 };
}

/** Controlled experiment parameters. Unknown modes fall back to the original baseline. */
export function benchPreset(search: string) {
  const params = new URLSearchParams(search);
  const half = params.get('resolution') === 'half';
  const staticPose = params.get('pose') === 'static';
  return {
    width: half ? 480 : 960,
    height: half ? 270 : 540,
    staticPose,
    name: (half ? 'half' : 'full') + (staticPose ? '-static' : '-dynamic'),
  };
}

/** CPU durations can be zero at the browser's timer resolution; never infer GPU duration. */
export function cpuStats(samples: readonly number[]) {
  if (!samples.length || samples.some((ms) => !Number.isFinite(ms) || ms < 0)) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    count: sorted.length,
    mean: sorted.reduce((sum, ms) => sum + ms, 0) / sorted.length,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1]!,
  };
}

/** Opt-in fixed flight scenes; preserve the original 40m benchmark contract. */
export function benchAltitude(search: string): 0 | 15 | 40 {
  const params = new URLSearchParams(search);
  if (params.get('scene') !== 'flight') return 0;
  return params.get('altitude') === '15' ? 15 : 40;
}
