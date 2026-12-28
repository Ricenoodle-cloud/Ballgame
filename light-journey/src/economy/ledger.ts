import type { LevelId } from '../levels/index.ts';

export type Source =
  | { kind: 'clear'; levelId: LevelId }
  | { kind: 'star'; levelId: LevelId; star: 1 | 2 | 3 }
  | { kind: 'achievement'; achievementId: string }
  | { kind: 'purchase'; productId: string };

export interface LedgerEntry {
  id: string;
  rules: 1;
  at: string;
  amount: number;
  source: Source;
}

export interface Wallet {
  readonly balance: number;
  readonly ledger: readonly LedgerEntry[];
}

export const emptyWallet = (): Wallet => ({ balance: 0, ledger: [] });

export function sourceId(source: Source): string {
  switch (source.kind) {
    case 'clear': return `clear:${source.levelId}`;
    case 'star': return `star:${source.levelId}:${source.star}`;
    case 'achievement': return `achievement:${source.achievementId}`;
    case 'purchase': return `purchase:${source.productId}`;
  }
}

export function addEntry(wallet: Wallet, source: Source, amount: number, at: string): Wallet | null {
  const id = sourceId(source);
  const balance = wallet.balance + amount;
  if (!Number.isSafeInteger(amount) || amount === 0 || !Number.isSafeInteger(balance) || balance < 0 ||
      (source.kind === 'purchase' ? amount > 0 : amount < 0) ||
      wallet.ledger.some(entry => entry.id === id)) return null;
  return { balance, ledger: [...wallet.ledger, { id, rules: 1, at, amount, source }] };
}
