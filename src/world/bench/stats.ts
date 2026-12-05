/** Nearest-rank percentiles. Do not average FPS samples or clamp long frames. */
export function frameStats(samples: readonly number[], budgetMs = 19) {
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) throw new Error('invalid budget');
  if (samples.length === 0 || samples.some((ms) => !Number.isFinite(ms) || ms <= 0))
    return null;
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
