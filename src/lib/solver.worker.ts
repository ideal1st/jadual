/// <reference lib="webworker" />
import { solve, SolverInput, SolverResult } from './solver';

self.onmessage = (e: MessageEvent<{ input: SolverInput; seeds?: number; repairRounds?: number }>) => {
  const { input, seeds, repairRounds } = e.data;
  try {
    const result: SolverResult = solve(input, seeds ?? 60, repairRounds ?? 400);
    (self as unknown as Worker).postMessage(result);
  } catch (err) {
    (self as unknown as Worker).postMessage({ __error: String(err), __stack: (err as Error)?.stack ?? '' });
  }
};
