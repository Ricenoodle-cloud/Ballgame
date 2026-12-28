import { productAt } from '../shop/catalog.ts';
import type { Appearance } from '../shop/catalog.ts';
import type { Wallet } from '../economy/ledger.ts';

export const slots = [
  { id: 'skin', label: '角色皮肤' }, { id: 'head', label: '头部配饰' },
  { id: 'body', label: '身体装饰' }, { id: 'trail', label: '移动拖尾' },
  { id: 'halo', label: '环绕光环' }, { id: 'theme', label: '主题外观' },
] as const;

export type Slot = Appearance['slot'];
export type Equipment = Readonly<Partial<Record<Slot, string>>>;
export interface Cosmetics {
  readonly owned: readonly string[];
  readonly equipped: Equipment;
  readonly useDefault: boolean;
}

export const defaultCosmetics = (): Cosmetics => ({ owned: [], equipped: {}, useDefault: true });

export function purchaseIds(wallet: Wallet): string[] {
  return wallet.ledger.flatMap(entry => entry.source.kind === 'purchase' ? [entry.source.productId] : []);
}

export function withOwnership(cosmetics: Cosmetics, wallet: Wallet): Cosmetics {
  return { ...cosmetics, owned: purchaseIds(wallet) };
}

export function parseCosmetics(input: unknown, wallet: Wallet): Cosmetics | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return null;
  const { owned, equipped, useDefault } = input as Record<string, unknown>;
  const purchases = purchaseIds(wallet);
  if (!Array.isArray(owned) || new Set(owned).size !== purchases.length || owned.length !== purchases.length ||
    !purchases.every(id => owned.includes(id)) || typeof useDefault !== 'boolean' ||
    typeof equipped !== 'object' || equipped === null || Array.isArray(equipped)) return null;
  const selection: Partial<Record<Slot, string>> = {};
  for (const [key, value] of Object.entries(equipped)) {
    const product = typeof value === 'string' ? productAt(value) : undefined;
    if (!product || key !== product.appearance.slot || !purchases.includes(product.id)) return null;
    selection[product.appearance.slot] = product.id;
  }
  return { owned: purchases, equipped: selection, useDefault };
}

export function activeEquipment(cosmetics: Cosmetics): Equipment {
  return cosmetics.useDefault ? {} : cosmetics.equipped;
}

export function changeAppearance(cosmetics: Cosmetics, wallet: Wallet,
  action: { equip: string } | { remove: Slot } | 'default'): Cosmetics | null {
  if (action === 'default') return { ...cosmetics, equipped: {}, useDefault: true };
  const equipped = { ...cosmetics.equipped };
  if ('remove' in action) {
    delete equipped[action.remove];
  } else {
    const product = productAt(action.equip);
    if (!product || !purchaseIds(wallet).includes(product.id)) return null;
    equipped[product.appearance.slot] = product.id;
  }
  return { ...cosmetics, equipped, useDefault: Object.keys(equipped).length === 0 };
}
