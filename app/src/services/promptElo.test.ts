import { describe, expect, it } from 'vitest';
import { applyEloResult, ELO_START, expectedScore } from './promptElo';

describe('promptElo', () => {
  it('gives even odds to equal ratings', () => {
    expect(expectedScore(1000, 1000)).toBeCloseTo(0.5);
  });

  it('raises the winner and lowers the loser with K=32', () => {
    const next = applyEloResult(ELO_START, ELO_START, 'A');
    expect(next.ratingA).toBeCloseTo(1016);
    expect(next.ratingB).toBeCloseTo(984);
  });

  it('splits points on a tie', () => {
    const next = applyEloResult(1200, 1000, 'tie');
    expect(next.ratingA).toBeLessThan(1200);
    expect(next.ratingB).toBeGreaterThan(1000);
  });
});
