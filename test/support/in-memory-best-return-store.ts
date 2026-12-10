import type { BestReturnStore } from '../../src/simulation';

export interface InMemoryBestReturnStore extends BestReturnStore {
  /** Every value passed to save(), oldest first. */
  readonly saves: readonly number[];
}

export function createInMemoryBestReturnStore(initial: number | null = null): InMemoryBestReturnStore {
  let best = initial;
  const saves: number[] = [];
  return {
    load: () => best,
    save: (returnYards) => {
      best = returnYards;
      saves.push(returnYards);
    },
    saves,
  };
}
