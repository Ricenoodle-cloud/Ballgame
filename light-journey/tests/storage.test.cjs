const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createSaveStore, PROFILE_KEY, BACKUP_KEY, LEGACY_KEY } = require('../src/storage/index.ts');
const { decodeProfile, newProfile, recordCompletion } = require('../src/storage/profile.ts');

function memory(entries = []) {
  const fields = new Map(entries);
  return {
    fields,
    getItem: key => fields.get(key) ?? null,
    setItem: (key, value) => { fields.set(key, value); },
  };
}

test('legacy chapter index migrates without assuming the chapter was completed', () => {
  const backend = memory([[LEGACY_KEY, '7']]);
  const store = createSaveStore(backend);
  const profile = store.load();
  assert.equal(profile.progress.lastLevelId, 'star-trail');
  assert.equal(profile.progress.levels['star-trail'], undefined);
  assert.equal(store.save(profile), true);
  assert.equal(JSON.parse(backend.fields.get(PROFILE_KEY)).version, 1);
  assert.equal(backend.fields.get(LEGACY_KEY), '7');
});

test('stored profile loads from a good backup if the current version is damaged', () => {
  const backend = memory();
  const store = createSaveStore(backend);
  assert.equal(store.save(newProfile('echo')), true);
  assert.equal(store.save(newProfile('star-trail')), true);
  backend.fields.set(PROFILE_KEY, '{');
  assert.equal(store.load().progress.lastLevelId, 'echo');
  assert.equal(store.save(store.load()), true);
  assert.equal(store.load().progress.lastLevelId, 'echo');
});

test('future data remains on disk and the current session can use defaults', () => {
  const future = '{"version":500,"progress":{"somethingNew":true}}';
  const backend = memory([[PROFILE_KEY, future], [LEGACY_KEY, '5']]);
  const store = createSaveStore(backend);
  assert.deepEqual(store.load(), newProfile());
  assert.equal(store.save(newProfile()), false);
  assert.equal(backend.fields.get(PROFILE_KEY), future);
});

test('invalid profile fields are normalized and a completed chapter keeps its reserved results', () => {
  const source = {
    version: 1,
    progress: { lastLevelId: 'unknown', levels: { 'first-light': { stars: 2, bestTimeMs: 9, completed: true } } },
    settings: { masterVolume: 9, vibration: false, musicEnabled: 'invalid' },
    achievements: ['finish', 'finish', {}, ''],
    currency: { balance: -8 },
    cosmetics: { owned: ['base'], equipped: 'missing' },
  };
  const { profile } = decodeProfile(JSON.stringify(source));
  assert.equal(profile.progress.lastLevelId, 'first-light');
  assert.deepEqual(profile.settings, { quality: 'standard', masterVolume: 1, musicVolume: 1, sfxVolume: 1, musicEnabled: true, soundEnabled: true, vibration: false });
  assert.deepEqual(profile.achievements, ['finish']);
  assert.equal(profile.currency.balance, 0);
  assert.deepEqual(profile.cosmetics, { owned: ['base'], equipped: null });
  recordCompletion(profile, 0);
  recordCompletion(profile, 0);
  assert.deepEqual(profile.progress.levels['first-light'], {
    completed: true, unlocked: true, stars: 2, bestTimeMs: 9,
  });
  assert.deepEqual(profile.progress.levels['broken-bridge'], {
    completed: false, unlocked: true, stars: null, bestTimeMs: null,
  });
  assert.equal(profile.currency.balance, 0);
});

test('storage denial leaves progress usable in memory', () => {
  const denied = () => { throw new Error('Quota or security error'); };
  const store = createSaveStore({ getItem: denied, setItem: denied });
  const profile = store.load();
  assert.deepEqual(profile, newProfile());
  recordCompletion(profile, 0);
  assert.equal(store.save(profile), false);
  assert.equal(profile.progress.levels['first-light'].completed, true);
});


test('old chapter access is retained when the player revisits an earlier chapter', () => {
  const { chapterStatus, preserveChapterAccess } = require('../src/storage/profile.ts');
  const profile = newProfile('star-trail');
  preserveChapterAccess(profile);
  profile.progress.lastLevelId = 'first-light';
  assert.equal(chapterStatus(profile, 7), 'available');
  assert.equal(chapterStatus(profile, 8), 'locked');
  assert.equal(profile.progress.levels['star-trail'].completed, false);
});

test('phase-three settings load with the original mix and persist independent gains and onboarding', () => {
  const profile = newProfile();
  const old = { ...profile, settings: { ...profile.settings } };
  delete old.settings.musicVolume;
  delete old.settings.sfxVolume;
  delete old.tutorialSeen;
  const { profile: migrated } = decodeProfile(JSON.stringify(old));
  assert.equal(migrated.settings.musicVolume, 1);
  assert.equal(migrated.settings.sfxVolume, 1);
  assert.equal(migrated.tutorialSeen, false);
  const store = createSaveStore(memory());
  migrated.settings.musicVolume = .35;
  migrated.settings.sfxVolume = .65;
  migrated.tutorialSeen = true;
  assert.equal(store.save(migrated), true);
  assert.deepEqual(store.load(), migrated);
});
