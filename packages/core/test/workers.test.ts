import { describe, expect, it } from 'vitest';
import { cpuQuota, workerCount } from '../src/workers.js';

const files = (m: Record<string, string>) => (p: string) => m[p];

describe('cpuQuota', () => {
  it('reads cgroup v2 cpu.max', () => {
    expect(cpuQuota(files({ '/sys/fs/cgroup/cpu.max': '200000 100000\n' }))).toBe(2);
    expect(cpuQuota(files({ '/sys/fs/cgroup/cpu.max': '50000 100000' }))).toBe(0.5);
  });
  it('reads cgroup v1', () => {
    expect(cpuQuota(files({ '/sys/fs/cgroup/cpu/cpu.cfs_quota_us': '100000', '/sys/fs/cgroup/cpu/cpu.cfs_period_us': '100000' }))).toBe(1);
  });
  it('has no limit when there is no quota or the files are not there', () => {
    expect(cpuQuota(files({ '/sys/fs/cgroup/cpu.max': 'max 100000' }))).toBe(Infinity);
    expect(cpuQuota(files({ '/sys/fs/cgroup/cpu/cpu.cfs_quota_us': '-1', '/sys/fs/cgroup/cpu/cpu.cfs_period_us': '100000' }))).toBe(Infinity);
    expect(cpuQuota(() => undefined)).toBe(Infinity);
  });
});

describe('workerCount', () => {
  it("is o1js' own choice (cores minus one) when nothing limits it", () => {
    expect(workerCount({ cpus: 10, quota: Infinity, env: '' })).toBe(9);
  });
  it('never starts more workers than the quota allows, and never fewer than one', () => {
    expect(workerCount({ cpus: 36, quota: 1, env: '' })).toBe(1);
    expect(workerCount({ cpus: 36, quota: 2.5, env: '' })).toBe(2);
    expect(workerCount({ cpus: 36, quota: 0.5, env: '' })).toBe(1);
    expect(workerCount({ cpus: 1, quota: Infinity, env: '' })).toBe(1);
  });
  it('can be set by hand', () => {
    expect(workerCount({ cpus: 36, quota: 1, env: '4' })).toBe(4);
    expect(workerCount({ cpus: 36, quota: 1, env: 'abc' })).toBe(1);
  });
});
