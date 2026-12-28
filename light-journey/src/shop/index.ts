import { withOwnership } from '../character-customization/loadout.ts';
import type { Profile } from '../storage/profile.ts';
import { addEntry } from '../economy/ledger.ts';
import type { LedgerEntry } from '../economy/ledger.ts';
import { catalog, categories, productAt } from './catalog.ts';
import type { Category } from './catalog.ts';

type Collection = Pick<Profile, 'currency'>;
export type PurchaseResult = 'success' | 'owned' | 'insufficient' | 'unavailable' | 'save-failed';

export function purchaseHistory(profile: Collection): readonly LedgerEntry[] {
  return profile.currency.ledger.filter(entry => entry.source.kind === 'purchase');
}

// Equip systems can consume this query without depending on the UI or storage format.
export function ownsProduct(profile: Collection, id: string): boolean {
  return profile.currency.ledger.some(entry =>
    entry.source.kind === 'purchase' && entry.source.productId === id);
}

export function productStatus(profile: Collection, id: string): Exclude<PurchaseResult, 'success' | 'save-failed'> | 'ready' {
  if (ownsProduct(profile, id)) return 'owned';
  const product = productAt(id);
  if (!product?.available) return 'unavailable';
  return profile.currency.balance < product.price ? 'insufficient' : 'ready';
}

export function categoryStats(profile: Collection, category: Category) {
  const products = catalog.filter(product => product.category === category);
  const owned = products.filter(product => ownsProduct(profile, product.id)).length;
  return { owned, total: products.length };
}

export function collectionStats(profile: Collection) {
  return categories.map(({ id, label }) => ({ id, label, ...categoryStats(profile, id) }));
}

export function ownedProducts(profile: Collection, owned: boolean) {
  return catalog.filter(product => ownsProduct(profile, product.id) === owned);
}

export function buyProduct(profile: Profile, id: string, at: string, save: (profile: Profile) => boolean):
  { status: 'success'; profile: Profile } | { status: Exclude<PurchaseResult, 'success'> } {
  const status = productStatus(profile, id);
  if (status !== 'ready') return { status };
  const product = productAt(id)!;
  const currency = addEntry(profile.currency, { kind: 'purchase', productId: id }, -product.price, at);
  if (!currency) return { status: 'unavailable' };
  const candidate = { ...profile, currency, cosmetics: withOwnership(profile.cosmetics, currency) };
  return save(candidate) ? { status: 'success', profile: candidate } : { status: 'save-failed' };
}
