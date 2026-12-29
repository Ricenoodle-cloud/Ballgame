export const rarityNames = { common: '普通', rare: '稀有', special: '特殊' } as const;
export type Rarity = keyof typeof rarityNames;

export const REWARDS = {
  firstClear: 30,
  star: 10,
  achievement: { common: 20, rare: 50, special: 100 },
} as const;

// This table and the prices in catalog.ts are the rules for ledger version 1.
export const ACHIEVEMENT_RARITY: Readonly<Partial<Record<string, Rarity>>> = {
  'first-journey': 'common', 'half-journey': 'rare', 'all-journey': 'special',
  'quick-first': 'common', 'quick-ascent': 'rare', 'quick-weaving': 'rare',
  'optimal-bridge': 'common', 'optimal-trail': 'rare', 'optimal-return': 'rare',
  'touch-bridge': 'common', 'touch-lift': 'common', 'touch-light': 'common',
  'prism-passage': 'rare', 'light-engineer': 'special', 'twenty-lights': 'special', 'crystal-archive': 'special',
  'mechanism-master': 'special', 'first-perfect': 'common', 'five-perfect': 'rare', 'all-perfect': 'special',
};
