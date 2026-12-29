import type { LevelId } from '../levels/index.ts';

interface RatingRule {
  optimal: number;
  three: number;
  two: number;
  speedMs?: number;
}

export const RULES: Record<LevelId, RatingRule> = {
  'first-light': { optimal: 4, three: 4, two: 6, speedMs: 15_000 },
  'broken-bridge': { optimal: 5, three: 5, two: 8 },
  turn: { optimal: 5, three: 6, two: 9 },
  ascent: { optimal: 5, three: 6, two: 9, speedMs: 32_000 },
  afterglow: { optimal: 6, three: 7, two: 10 },
  twins: { optimal: 8, three: 9, two: 13 },
  echo: { optimal: 9, three: 10, two: 14 },
  'star-trail': { optimal: 13, three: 15, two: 19 },
  'weaving-light': { optimal: 18, three: 20, two: 26, speedMs: 85_000 },
  'return-of-light': { optimal: 20, three: 22, two: 29 },
  'mirror-face': { optimal: 3, three: 4, two: 7 },
  'second-ray': { optimal: 5, three: 6, two: 9 },
  'split-bough': { optimal: 5, three: 6, two: 10 },
  'color-score': { optimal: 7, three: 8, two: 12 },
  'prism-heart': { optimal: 10, three: 11, two: 16 },
  'wandering-isle': { optimal: 6, three: 8, two: 11 },
  'star-gate': { optimal: 6, three: 8, two: 12 },
  'twin-stars': { optimal: 6, three: 7, two: 12 },
  'crossing-stars': { optimal: 11, three: 13, two: 19 },
  'final-radiance': { optimal: 18, three: 20, two: 29 },
};

export function grade(level: LevelId, steps: number): 1 | 2 | 3 {
  const rule = RULES[level];
  if (steps <= rule.three) return 3;
  return steps <= rule.two ? 2 : 1;
}
