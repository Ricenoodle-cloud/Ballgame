import { LEVEL_IDS } from '../levels/index.ts';
import type { LevelId } from '../levels/index.ts';
import type { Profile } from '../storage/profile.ts';
import { achievements } from '../progression/achievements.ts';
import { productAt } from '../shop/catalog.ts';
import { ACHIEVEMENT_RARITY, REWARDS } from './config.ts';
import { addEntry, emptyWallet, sourceId } from './ledger.ts';
import type { Source, Wallet } from './ledger.ts';

export function settleRewards(profile: Readonly<Profile>, at: string): Wallet {
  let wallet = profile.currency;
  for (const id of LEVEL_IDS) {
    const level = profile.progress.levels[id];
    if (level?.completed) wallet = addEntry(wallet, { kind: 'clear', levelId: id }, REWARDS.firstClear, at) ?? wallet;
    for (const star of [1, 2, 3] as const) {
      if ((level?.stars ?? 0) >= star) wallet = addEntry(wallet, { kind: 'star', levelId: id, star }, REWARDS.star, at) ?? wallet;
    }
  }
  for (const award of achievements) {
    const rarity = ACHIEVEMENT_RARITY[award.id];
    if (rarity && profile.achievements[award.id]) {
      wallet = addEntry(wallet, { kind: 'achievement', achievementId: award.id }, REWARDS.achievement[rarity], at) ?? wallet;
    }
  }
  return wallet;
}

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export function readWallet(profile: Readonly<Profile>, value: unknown, isTimestamp: (stamp: unknown) => stamp is string): Wallet | null {
  const payload = object(value);
  if (!payload || !Array.isArray(payload.ledger)) return null;
  let wallet = emptyWallet();
  for (const entry of payload.ledger) {
    const item = object(entry);
    const input = object(item?.source);
    if (!item || item.rules !== 1 || !input || !isTimestamp(item.at)) return null;
    let source: Source;
    let expected: number;
    if (input.kind === 'clear' || input.kind === 'star') {
      const levelId = LEVEL_IDS.find((id): id is LevelId => id === input.levelId);
      if (!levelId) return null;
      const level = profile.progress.levels[levelId];
      if (input.kind === 'clear') {
        if (!level?.completed) return null;
        source = { kind: 'clear', levelId };
        expected = REWARDS.firstClear;
      } else {
        const star = input.star;
        if ((star !== 1 && star !== 2 && star !== 3) || (level?.stars ?? 0) < star) return null;
        source = { kind: 'star', levelId, star };
        expected = REWARDS.star;
      }
    } else if (input.kind === 'achievement') {
      const achievementId = input.achievementId;
      if (typeof achievementId !== 'string' || !Object.hasOwn(ACHIEVEMENT_RARITY, achievementId) ||
        !Object.hasOwn(profile.achievements, achievementId)) return null;
      const rarity = ACHIEVEMENT_RARITY[achievementId]!;
      source = { kind: 'achievement', achievementId };
      expected = REWARDS.achievement[rarity];
    } else if (input.kind === 'purchase') {
      const product = typeof input.productId === 'string' ? productAt(input.productId) : undefined;
      if (!product) return null;
      source = { kind: 'purchase', productId: product.id };
      expected = -product.price;
    } else {
      return null;
    }
    if (item.id !== sourceId(source) || item.amount !== expected) return null;
    const next = addEntry(wallet, source, expected, item.at);
    if (!next) return null;
    wallet = next;
  }
  return wallet;
}
