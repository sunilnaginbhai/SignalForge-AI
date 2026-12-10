import { describe, expect, it, vi } from 'vitest';
import { createSnapshotCache } from '../server/src/snapshotCache.js';

describe('dashboard snapshot cache', () => {
  it('shares in-flight and completed snapshots for the same dataset object', async () => {
    const dataset = {};
    const buildSnapshot = vi.fn(async (value: object) => ({ value }));
    const getSnapshot = createSnapshotCache(buildSnapshot);

    const first = getSnapshot(dataset);
    const concurrent = getSnapshot(dataset);
    expect(concurrent).toBe(first);
    expect(await first).toEqual({ value: dataset });
    expect(await getSnapshot(dataset)).toBe(await first);
    expect(buildSnapshot).toHaveBeenCalledOnce();
  });

  it('rebuilds for a replacement dataset and retries after a failed build', async () => {
    const firstDataset = {};
    const replacementDataset = {};
    let shouldFail = true;
    const buildSnapshot = vi.fn(async (value: object) => {
      if (shouldFail) throw new Error('snapshot failed');
      return { value };
    });
    const getSnapshot = createSnapshotCache(buildSnapshot);

    await expect(getSnapshot(firstDataset)).rejects.toThrow('snapshot failed');
    shouldFail = false;
    await expect(getSnapshot(firstDataset)).resolves.toEqual({ value: firstDataset });
    await expect(getSnapshot(replacementDataset)).resolves.toEqual({ value: replacementDataset });
    expect(buildSnapshot).toHaveBeenCalledTimes(3);
  });
});
