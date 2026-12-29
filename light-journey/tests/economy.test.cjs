const assert = require('node:assert/strict');
const { test } = require('node:test');
const { LEVEL_IDS, ORIGINAL_LEVEL_IDS } = require('../src/levels/index.ts');
const { achievements, unlockAchievements } = require('../src/progression/achievements.ts');
const { RULES } = require('../src/progression/ratings.ts');
const { recordRun } = require('../src/progression/records.ts');
const { ACHIEVEMENT_RARITY, REWARDS } = require('../src/economy/config.ts');
const { addEntry, emptyWallet } = require('../src/economy/ledger.ts');
const { settleRewards } = require('../src/economy/rewards.ts');
const { catalog } = require('../src/shop/catalog.ts');
const { buyProduct, collectionStats, ownedProducts, ownsProduct, purchaseHistory } = require('../src/shop/index.ts');
const { decodeProfile, encodeProfile, newProfile } = require('../src/storage/profile.ts');
const { createSaveStore, importProfile, PROFILE_KEY } = require('../src/storage/index.ts');

const at = '2026-02-02T10:32:00.000Z';
const makeRun = (number, levelId, steps, timeMs = 24_000) => ({
  id: number.toString(16).padStart(32, '0'), levelId, steps, timeMs, finishedAt: at,
});
const memory = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } };
};

function score(profile, run) {
  assert.ok(recordRun(profile, run));
  profile.progress.totalPlayMs += run.timeMs;
  unlockAchievements(profile, at);
  profile.currency = settleRewards(profile, at);
}

test('first clear, individual star milestones and achievements each pay once', () => {
  const profile = newProfile();
  score(profile, makeRun(1, 'first-light', 8));
  assert.equal(profile.currency.balance, 60);
  assert.deepEqual(profile.currency.ledger.map(entry => entry.amount), [30, 10, 20]);
  score(profile, makeRun(2, 'first-light', 8));
  assert.equal(profile.currency.balance, 60);
  score(profile, makeRun(3, 'first-light', 4));
  assert.equal(profile.currency.balance, 100);
  assert.deepEqual(profile.currency.ledger.filter(entry => entry.source.kind === 'star')
    .map(entry => entry.source.star), [1, 2, 3]);
  assert.strictEqual(settleRewards(profile, at), profile.currency);
  assert.equal(new Set(profile.currency.ledger.map(entry => entry.id)).size, 6);
});

test('base reward distribution and legacy catalog prices match the design', () => {
  for (const award of achievements) assert.ok(ACHIEVEMENT_RARITY[award.id]);
  const legacyPrices = { 'mist-weaver': 75, 'dawn-keeper': 220, 'bud-brooch': 55, 'moon-needle': 140,
    'firefly-stream': 80, 'violet-comet': 190, 'ripple-ring': 95, 'dawn-orbit': 210,
    'glacier-dream': 260, 'amber-sanctuary': 330 };
  for (const [id, price] of Object.entries(legacyPrices)) assert.equal(catalog.find(product => product.id === id)?.price, price);
  assert.equal(catalog.length, new Set(catalog.map(product => product.id)).size);
  assert.equal(Object.values(ACHIEVEMENT_RARITY).reduce((sum, rarity) => sum + REWARDS.achievement[rarity], 0), 1090);
  const profile = newProfile();
  for (const kind of ['bridge', 'lift', 'light']) profile.progress.mechanisms[kind] = at;
  ORIGINAL_LEVEL_IDS.forEach((id, i) => score(profile, makeRun(i + 1, id, RULES[id].optimal, 14_000)));
  assert.equal(profile.currency.balance, 1340);
});

test('purchase cannot spend below zero, fail halfway, or grant a product twice', () => {
  const profile = newProfile();
  assert.equal(buyProduct(profile, 'bud-brooch', at, assert.fail).status, 'insufficient');
  assert.equal(buyProduct(profile, 'missing', at, assert.fail).status, 'unavailable');
  score(profile, makeRun(1, 'first-light', 4));
  const before = profile.currency;
  assert.equal(buyProduct(profile, 'bud-brooch', at, () => false).status, 'save-failed');
  assert.strictEqual(profile.currency, before);
  assert.ok(!ownsProduct(profile, 'bud-brooch'));

  const store = createSaveStore(memory());
  assert.ok(store.save(profile));
  const bought = buyProduct(profile, 'bud-brooch', at, store.save);
  assert.equal(bought.status, 'success');
  assert.equal(bought.profile.currency.balance, before.balance - 55);
  const loaded = store.load();
  assert.ok(ownsProduct(loaded, 'bud-brooch'));
  assert.deepEqual(ownedProducts(loaded, true).map(x => x.id), ['bud-brooch']);
  assert.equal(ownedProducts(loaded, false).length, catalog.length - 1);
  assert.equal(collectionStats(loaded).find(category => category.id === 'accessory').owned, 1);
  assert.equal(purchaseHistory(loaded).length, 1);
  assert.equal(buyProduct(loaded, 'bud-brooch', at, assert.fail).status, 'owned');
  assert.deepEqual(importProfile(encodeProfile(loaded)).profile, loaded);
  assert.equal(addEntry(emptyWallet(), { kind: 'purchase', productId: 'bud-brooch' }, -55, at), null);
});

test('a stale window cannot overwrite an already saved purchase', () => {
  const storage = memory();
  const store = createSaveStore(storage);
  const profile = store.load();
  score(profile, makeRun(1, 'first-light', 4));
  assert.ok(store.save(profile));
  const other = createSaveStore(storage);
  const stale = other.load();
  assert.equal(buyProduct(profile, 'bud-brooch', at, store.save).status, 'success');
  assert.equal(buyProduct(stale, 'mist-weaver', at, other.save).status, 'save-failed');
  assert.equal(other.save(stale), false);
  const updated = other.load();
  assert.ok(ownsProduct(updated, 'bud-brooch'));
  assert.ok(!ownsProduct(updated, 'mist-weaver'));
});

test('migration credits verified old records once without activating old placeholders', () => {
  const profile = newProfile();
  score(profile, makeRun(1, 'first-light', 4));
  const old = JSON.parse(encodeProfile(profile));
  old.version = 2;
  old.currency = { balance: 17 };
  old.cosmetics.owned = ['mist-weaver'];
  const migrated = decodeProfile(JSON.stringify(old)).profile;
  assert.equal(migrated.currency.balance, 100);
  assert.equal(migrated.currency.ledger[0].id, 'clear:first-light');
  assert.ok(!ownsProduct(migrated, 'mist-weaver'));
  assert.deepEqual(migrated.cosmetics.owned, []);
  const reloaded = decodeProfile(encodeProfile(migrated)).profile;
  assert.deepEqual(reloaded.currency, migrated.currency);
  assert.strictEqual(settleRewards(reloaded, at), reloaded.currency);
});

test('import rejects repeated, unsupported, incorrect or unfunded ledger items', () => {
  const profile = newProfile();
  score(profile, makeRun(1, 'first-light', 4));
  const { profile: bought } = buyProduct(profile, 'bud-brooch', at, () => true);
  const serialized = encodeProfile(bought);
  const mutations = [
    entries => entries.push(entries.at(-1)),
    entries => { entries[0].amount += 1; },
    entries => { entries[0].rules = 2; },
    entries => entries.unshift(entries.pop()),
    entries => entries.push({ id: 'clear:ascent', rules: 1, at, amount: 30, source: { kind: 'clear', levelId: 'ascent' } }),
    entries => entries.push({ id: 'legacy:balance', rules: 1, at, amount: 2000, source: { kind: 'legacy' } }),
    entries => entries.push({ id: 'purchase:missing', rules: 1, at, amount: -1, source: { kind: 'purchase', productId: 'missing' } }),
  ];
  for (const mutate of mutations) {
    const invalid = JSON.parse(serialized);
    mutate(invalid.currency.ledger);
    assert.ok(importProfile(JSON.stringify(invalid)).error);
  }
  const storage = memory();
  storage.setItem(PROFILE_KEY, serialized);
  assert.equal(createSaveStore(storage).load().currency.balance, bought.currency.balance);
});
