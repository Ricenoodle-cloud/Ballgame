const assert = require('node:assert/strict');
const { test } = require('node:test');
const { changeAppearance, activeEquipment } = require('../src/character-customization/loadout.ts');
const { buyProduct } = require('../src/shop/index.ts');
const { newProfile, encodeProfile, decodeProfile } = require('../src/storage/profile.ts');
const { settleRewards } = require('../src/economy/rewards.ts');
const { ORIGINAL_LEVEL_IDS } = require('../src/levels/index.ts');

const at = '2026-12-29T12:00:00.000Z';

function credited() {
  const profile = newProfile();
  profile.progress.legacyClears = ORIGINAL_LEVEL_IDS.slice();
  const snapshot = JSON.parse(encodeProfile(profile));
  snapshot.version = 2;
  const migrated = decodeProfile(JSON.stringify(snapshot)).profile;
  migrated.currency = settleRewards(migrated, at);
  return migrated;
}

function buy(profile, id) {
  const result = buyProduct(profile, id, at, () => true);
  assert.equal(result.status, 'success');
  return result.profile;
}

test('loadout rejects unowned goods and equips one product per slot independently', () => {
  let profile = credited();
  assert.equal(changeAppearance(profile.cosmetics, profile.currency, { equip: 'mist-weaver' }), null);
  for (const id of ['mist-weaver', 'forest-mantle', 'little-star', 'bud-brooch']) profile = buy(profile, id);
  const history = profile.currency.ledger.slice();
  for (const equip of ['mist-weaver', 'forest-mantle', 'little-star', 'bud-brooch']) {
    profile.cosmetics = changeAppearance(profile.cosmetics, profile.currency, { equip });
  }
  assert.deepEqual(activeEquipment(profile.cosmetics), {
    skin: 'forest-mantle', head: 'little-star', body: 'bud-brooch',
  });
  profile.cosmetics = changeAppearance(profile.cosmetics, profile.currency, { remove: 'head' });
  assert.deepEqual(activeEquipment(profile.cosmetics), { skin: 'forest-mantle', body: 'bud-brooch' });
  profile.cosmetics = changeAppearance(profile.cosmetics, profile.currency, 'default');
  assert.deepEqual(activeEquipment(profile.cosmetics), {});
  assert.equal(profile.cosmetics.useDefault, true);
  assert.equal(profile.cosmetics.owned.length, 4);
  assert.deepEqual(profile.currency.ledger, history);
});

test('v3 migration projects verified ownership and v4 rejects inconsistent outfit JSON', () => {
  const profile = buy(credited(), 'mist-weaver');
  const archive = JSON.parse(encodeProfile(profile));
  archive.version = 3;
  archive.cosmetics = { owned: ['bud-brooch'], equipped: 'bud-brooch' };
  delete archive.settings.cosmeticEffects;
  const migrated = decodeProfile(JSON.stringify(archive)).profile;
  assert.deepEqual(migrated.currency, profile.currency);
  assert.deepEqual(migrated.cosmetics, { owned: ['mist-weaver'], equipped: {}, useDefault: true });
  assert.equal(migrated.settings.cosmeticEffects, true);
  migrated.cosmetics = changeAppearance(migrated.cosmetics, migrated.currency, { equip: 'mist-weaver' });
  migrated.settings.cosmeticEffects = false;
  const saved = encodeProfile(migrated);
  assert.deepEqual(decodeProfile(saved).profile, migrated);
  for (const tamper of [
    state => { state.cosmetics.owned.push('bud-brooch'); },
    state => { state.cosmetics.equipped.head = 'mist-weaver'; },
    state => { state.cosmetics.equipped.head = 'little-star'; },
  ]) {
    const invalid = JSON.parse(saved);
    tamper(invalid);
    assert.equal(decodeProfile(JSON.stringify(invalid)), null);
  }
});

test('every catalog product applies and resets on the shared Three.js character model', () => {
  const { Group } = require('three');
  const { buildPlayer } = require('../src/characters/player.ts');
  const { createPalette } = require('../src/scenes/geometry.ts');
  const { catalog } = require('../src/shop/catalog.ts');
  const parent = new Group();
  const palette = createPalette();
  const avatar = buildPlayer(parent, palette, [0, 0, 0]);
  const original = avatar.appearance.inspect();
  const meshCount = () => {
    let count = 0;
    avatar.actor.traverse(node => { if (node.isMesh) count++; });
    return count;
  };
  const baseMeshes = meshCount();
  for (const product of catalog) {
    const slot = product.appearance.slot;
    avatar.appearance.apply({ [slot]: product.id }, true);
    avatar.appearance.tick(.041, true);
    const look = avatar.appearance.inspect();
    assert.equal(look.equipped[slot], product.id);
    if (slot === 'trail') {
      assert.ok(look.particles > 0);
      for (let frame = 0; frame < 100; frame++) avatar.appearance.tick(.04, true);
      assert.ok(avatar.appearance.inspect().particles <= 56);
      for (let frame = 0; frame < 24; frame++) avatar.appearance.tick(.04, false);
      assert.equal(avatar.appearance.inspect().particles, 0);
    } else if (slot === 'skin' || slot === 'theme') {
      assert.equal(look.robe, product.preview.tint.slice(1));
    } else {
      assert.ok(look[slot]?.length === 3);
    }
    if (slot !== 'skin' && slot !== 'trail') assert.ok(meshCount() > baseMeshes);
    avatar.appearance.apply({}, true);
    assert.equal(meshCount(), baseMeshes);
    assert.deepEqual(avatar.appearance.inspect(), original);
  }
  assert.equal(parent.children.filter(node => node.isPoints).length, 1, 'trails reuse the same buffer');
  avatar.appearance.dispose();
  assert.equal(parent.children.filter(node => node.isPoints).length, 0);
});
