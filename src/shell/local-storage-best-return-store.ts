import type { BestReturnStore } from '../simulation';

const KEY = 'returnman.bestReturnYards';

/** Browser adapter for the best-Return storage port. */
export function createLocalStorageBestReturnStore(): BestReturnStore {
  return {
    load() {
      const raw = localStorage.getItem(KEY);
      const value = raw === null ? NaN : Number(raw);
      return Number.isFinite(value) ? value : null;
    },
    save(returnYards) {
      localStorage.setItem(KEY, String(returnYards));
    },
  };
}
