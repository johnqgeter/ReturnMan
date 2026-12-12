import { expect, it } from 'vitest';
import { measureReturns } from '../support/perf';

it('1-on-1 Returns ending in a Tackle step in under 4 ms on average', async () => {
  const times = await measureReturns({ seed: 1, tuning: { kickingTeamSize: 1, blockerCount: 0 } });

  console.log(
    `1-on-1: ${times.steps} steps, average ${times.averageMs.toFixed(3)} ms, max ${times.maxMs.toFixed(3)} ms, ends ${times.endReasons.join(' ')}`,
  );
  expect(times.endReasons).toContain('tackle');
  expect(times.averageMs).toBeLessThan(4);
});

it('Returns against a full Kicking Team of 11 step in under 4 ms on average', async () => {
  const times = await measureReturns({ seed: 1, tuning: { blockerCount: 0 } });

  console.log(
    `11 Defenders: ${times.steps} steps, average ${times.averageMs.toFixed(3)} ms, max ${times.maxMs.toFixed(3)} ms, ends ${times.endReasons.join(' ')}`,
  );
  expect(times.endReasons).toContain('tackle');
  expect(times.averageMs).toBeLessThan(4);
});

it('full 11-on-11 Returns (11 Defenders, the Returner and 10 Blockers) step in under 4 ms on average', async () => {
  const times = await measureReturns({ seed: 1 });

  console.log(
    `11-on-11: ${times.steps} steps, average ${times.averageMs.toFixed(3)} ms, max ${times.maxMs.toFixed(3)} ms, ends ${times.endReasons.join(' ')}`,
  );
  expect(times.endReasons).toContain('tackle');
  expect(times.averageMs).toBeLessThan(4);
});
