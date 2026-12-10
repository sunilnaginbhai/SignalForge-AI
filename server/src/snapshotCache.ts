export function createSnapshotCache<TDataset extends object, TSnapshot>(
  buildSnapshot: (dataset: TDataset) => Promise<TSnapshot>
): (dataset: TDataset) => Promise<TSnapshot> {
  const cache = new WeakMap<TDataset, Promise<TSnapshot>>();

  return (dataset) => {
    const cached = cache.get(dataset);
    if (cached) return cached;

    const pending = Promise.resolve()
      .then(() => buildSnapshot(dataset))
      .catch((error: unknown) => {
        cache.delete(dataset);
        throw error;
      });
    cache.set(dataset, pending);
    return pending;
  };
}
