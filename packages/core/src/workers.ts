import { setNumberOfWorkers } from 'o1js';

// getBuiltinModule: a bundler that sees fs/os calls with fixed paths would try to pull those paths into the output.
const builtin = (name: string): any => (process as any).getBuiltinModule(name);

/**
 * How many CPUs this process may really use. A container can show the host's many cores while its quota allows one or
 * two (cgroup v2 `cpu.max`, v1 `cpu.cfs_quota_us`). Infinity when there is no quota.
 */
export function cpuQuota(read: (path: string) => string | undefined = (p) => {
  try {
    return builtin('node:fs').readFileSync(p, 'utf8');
  } catch {
    return undefined;
  }
}): number {
  const v2 = read('/sys/fs/cgroup/cpu.max')?.trim().split(/\s+/);
  if (v2 && v2[0] !== 'max' && Number(v2[0]) > 0 && Number(v2[1]) > 0) return Number(v2[0]) / Number(v2[1]);
  const quota = Number(read('/sys/fs/cgroup/cpu/cpu.cfs_quota_us'));
  const period = Number(read('/sys/fs/cgroup/cpu/cpu.cfs_period_us'));
  if (quota > 0 && period > 0) return quota / period;
  return Infinity;
}

/**
 * o1js starts one worker thread per core it sees, minus one. With more threads than the quota allows they fight for
 * the same CPU time, and the first proof check took 37 s instead of 2 s on a 1 vCPU function. So: no more workers
 * than the quota, never fewer than one. `PREMORTEM_WORKERS` sets it by hand.
 */
export function workerCount(opts: { cpus?: number; quota?: number; env?: string | undefined } = {}): number {
  const cpus = opts.cpus ?? builtin('node:os').availableParallelism?.() ?? 1;
  const forced = Number(opts.env ?? process.env.PREMORTEM_WORKERS);
  if (Number.isInteger(forced) && forced >= 1) return forced;
  const quota = opts.quota ?? cpuQuota();
  return Math.max(1, Math.min(cpus - 1, Math.floor(quota)));
}

let applied: number | undefined;
/** Set o1js' worker count once, before its thread pool starts. Returns what it set and what it saw. */
export function tuneWorkers(): { workers: number; cpus: number; quota: number } {
  const cpus = builtin('node:os').availableParallelism?.() ?? 1;
  const quota = cpuQuota();
  applied ??= workerCount({ cpus, quota });
  setNumberOfWorkers(applied);
  return { workers: applied, cpus, quota };
}
