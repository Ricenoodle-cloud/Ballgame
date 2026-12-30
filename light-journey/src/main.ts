import { REVISION } from 'three';
import { createAudio } from './audio/index.ts';
import type { GameState } from './core/game-state.ts';
import { Session } from './core/session.ts';
import { LEVEL_IDS, LEVELS } from './levels/index.ts';
import { browserPlatform } from './platform/index.ts';
import { createGameScene } from './scenes/game-scene.ts';
import type { Hit } from './scenes/picking.ts';
import { createKeyboardNavigation } from './ui/keyboard.ts';
import { normalizeSettings } from './settings/index.ts';
import type { GameSettings } from './settings/index.ts';
import { createSaveStore } from './storage/index.ts';
import { chapterStatus, encodeProfile, nickname } from './storage/profile.ts';
import { createUi } from './ui/index.ts';
import type { LevelResult } from './ui/index.ts';
import { grade } from './progression/ratings.ts';
import { recordRun } from './progression/records.ts';
import { unlockAchievements } from './progression/achievements.ts';
import type { Mechanism } from './levels/types.ts';
import './ui/original.css';
import './ui/menu.css';
import './ui/journal.css';
import './ui/shop.css';
import './ui/customization.css';
import './ui/expansion.css';
import './ui/finish.css';
import symbols from './assets/icons/symbols.svg?raw';
import journeyIcon from './assets/icons/journey.svg?inline';
import { expansionHud } from './ui/expansion.ts';
import { activeEquipment, changeAppearance } from './character-customization/loadout.ts';
import { settleRewards } from './economy/rewards.ts';
import { buyProduct } from './shop/index.ts';

function bootstrap() {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', href: journeyIcon }));
  document.body.insertAdjacentHTML('afterbegin', symbols);
  const platform = browserPlatform();
  const store = createSaveStore(platform.storage);
  let profile = store.load();
  profile.currency = settleRewards(profile, new Date().toISOString());
  let playableRemainder = 0;
  let checkpointMs = 0;
  let steps = 0;
  let attemptLumen = 0;
  let attemptId = '';
  let result: LevelResult | null = null;
  const attemptAwards = new Set<string>();
  let entered = false;
  const sound = createAudio();
  const { audio, music } = sound;

  const ui = createUi({
    select(index, fresh = true) {
      if (chapterStatus(profile, index) === 'locked' || session.transitioning) return false;
      if ((fresh || !entered || game.complete || index !== game.index) && !session.select(index)) return false;
      entered = true;
      profile.progress.lastPlayedAt = new Date().toISOString();
      store.save(profile);
      void audio.unlock();
      return true;
    },
    next: () => session.next(),
    pause(paused) {
      session.setPaused(paused);
      if (paused && checkpointMs) flushClock();
    },
    canNavigate: () => !session.transitioning,
    profile: () => profile,
    result: () => result,
    changeAppearance(action) {
      const cosmetics = changeAppearance(profile.cosmetics, profile.currency, action);
      if (!cosmetics) return false;
      const candidate = { ...profile, cosmetics };
      if (!store.save(candidate)) return false;
      profile = candidate;
      view.setAppearance(activeEquipment(cosmetics), profile.settings.cosmeticEffects);
      return true;
    },
    async buy(id) {
      const buy = () => {
        const purchase = buyProduct(profile, id, new Date().toISOString(), store.save);
        if (purchase.status === 'success') profile = purchase.profile;
        return purchase.status;
      };
      return navigator.locks ? navigator.locks.request('light-journey-purchase', buy) : buy();
    },
    rename(value) {
      profile.player.displayName = nickname(value);
      return store.save(profile);
    },
    exportJson() {
      const file = new Blob([encodeProfile(profile)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'light-journey-profile.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    },
    replace(replacement) {
      replacement.currency = settleRewards(replacement, new Date().toISOString());
      if (session.transitioning || !store.save(replacement)) return false;
      profile = replacement;
      entered = false;
      checkpointMs = 0;
      playableRemainder = 0;
      ui.clearAwards();
      session.select(LEVEL_IDS.indexOf(profile.progress.lastLevelId));
      session.setPaused(true);
      view.setQuality(profile.settings.quality);
      applySettings({});
      return true;
    },
    finishTutorial() {
      profile.tutorialSeen = true;
      store.save(profile);
    },
    settings: applySettings,
    toggleMusic() {
      void audio.unlock();
      applySettings({ musicEnabled: !profile.settings.musicEnabled });
    },
    toggleSound() {
      applySettings({ soundEnabled: !profile.settings.soundEnabled });
      if (profile.settings.soundEnabled) void audio.unlock();
    },
  });
  const session = new Session(LEVEL_IDS.indexOf(profile.progress.lastLevelId), ui);
  const game = session.game;

  function rejectPointer() {
    view.shake();
    audio.play('error');
    if (profile.settings.vibration) platform.vibrate();
  }

  function handleHit(hit: Hit | undefined) {
    if (!ui.inGame || session.paused || session.transitioning) return;
    void audio.unlock();
    if (!hit) {
      rejectPointer();
      return;
    }
    const isDevice = 'mechanism' in hit;
    if (isDevice || hit.plate !== undefined) audio.play('click');
    let ok: boolean;
    if (isDevice) {
      const device = game.level.mechanisms[hit.mechanism];
      ok = (device.type === 'lift' || device.type === 'platform') && game.player !== device.node && game.path(game.player, device.node)
        ? game.move(device.node) : game.rotate(hit.mechanism);
      if (ok) {
        audio.play('turn');
        if (game.rotating && 'node' in device) view.sparkle(view.pos(game, device.node), 'mechanism');
      }
    } else {
      ok = game.move(hit.node);
    }
    if (!ok && game.lastError !== 'busy') rejectPointer();
  }

  const view = createGameScene(handleHit);
  const keyboard = createKeyboardNavigation({
    game,
    enabled: () => ui.inGame && !session.paused && !session.transitioning && !game.complete,
    project: node => view.project(game, node),
    activate: handleHit,
  });

  const refreshPuzzle = expansionHud(index => {
    if (!ui.inGame || session.paused || session.transitioning) return;
    if (game.rotate(index)) audio.play('turn');
    else if (game.lastError !== 'busy') rejectPointer();
  });

  function applySettings(update: Partial<GameSettings>) {
    const previous = profile.settings;
    profile.settings = normalizeSettings({ ...previous, ...update });
    const settings = profile.settings;
    ui.showSettings(settings);
    sound.configure(settings);
    if (previous.quality !== settings.quality) view.setQuality(settings.quality);
    if (previous.cosmeticEffects !== settings.cosmeticEffects) view.setAppearance(activeEquipment(profile.cosmetics), settings.cosmeticEffects);
    store.save(profile);
  }

  function flushClock() {
    if (checkpointMs) profile.progress.lastPlayedAt = new Date().toISOString();
    checkpointMs = 0;
    store.save(profile);
  }

  function countPlay(elapsed: number) {
    playableRemainder += elapsed * 1000;
    const whole = Math.floor(playableRemainder);
    playableRemainder -= whole;
    profile.progress.totalPlayMs = Math.min(Number.MAX_SAFE_INTEGER, profile.progress.totalPlayMs + whole);
    checkpointMs += whole;
    if (checkpointMs >= 5000) flushClock();
  }

  function grant(stamp: string) {
    const awards = unlockAchievements(profile, stamp);
    const previousBalance = profile.currency.balance;
    profile.currency = settleRewards(profile, stamp);
    attemptLumen += profile.currency.balance - previousBalance;
    for (const award of awards) attemptAwards.add(award.name);
    ui.notifyAwards(awards);
  }

  function usedMechanism(kind: Mechanism['type']) {
    if (profile.progress.mechanisms[kind]) return;
    const stamp = new Date().toISOString();
    profile.progress.mechanisms[kind] = stamp;
    grant(stamp);
    store.save(profile);
  }

  function completeAttempt(index: number) {
    const levelId = LEVEL_IDS[index];
    const timeMs = Math.max(1, Math.floor(session.elapsed * 1000));
    const old = { ...profile.progress.levels[levelId] };
    const finishedAt = new Date().toISOString();
    if (!recordRun(profile, { id: attemptId, levelId, timeMs, steps, finishedAt })) return;
    profile.progress.lastPlayedAt = finishedAt;
    grant(finishedAt);
    const stars = grade(levelId, steps);
    const improvements: string[] = [];
    if (old.stars == null || stars > old.stars) improvements.push('星级');
    if (old.bestTimeMs == null || timeMs < old.bestTimeMs) improvements.push('用时');
    if (old.bestSteps == null || steps < old.bestSteps) improvements.push('步数');
    result = { timeMs, steps, stars, records: improvements, awards: [...attemptAwards], lumen: attemptLumen };
    flushClock();
  }

  function showLevel(index: number) {
    steps = 0;
    attemptLumen = 0;
    result = null;
    attemptAwards.clear();
    attemptId = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    ui.showLevel(index);
    document.body.dataset.expansion = game.level.chapter ?? '';
    view.load(game, Boolean(profile.progress.crystals[LEVEL_IDS[index]]));
    refreshPuzzle(game, Boolean(profile.progress.crystals[LEVEL_IDS[index]]));
    view.setAppearance(activeEquipment(profile.cosmetics), profile.settings.cosmeticEffects);
    profile.progress.lastLevelId = LEVEL_IDS[index];
    store.save(profile);
  }

  game.subscribe(event => {
    if (event.type === 'level-loaded') {
      showLevel(event.index);
      return;
    }
    if (event.type === 'node-arrived') {
      steps++;
    } else if (event.type === 'mechanism-settled') {
      if (!event.automatic) steps++;
      const device = game.level.mechanisms[event.index];
      if ('node' in device) view.sparkle(view.pos(game, device.node), 'mechanism');
      audio.play('settle');
      if (!event.automatic) usedMechanism(device.type);
    } else if (event.type === 'crystal-found') {
      const id = LEVEL_IDS[game.index];
      if (!profile.progress.crystals[id]) {
        const stamp = new Date().toISOString();
        profile.progress.crystals[id] = stamp;
        audio.play('plate');
        view.sparkle(view.pos(game, game.player), 'collect');
        grant(stamp);
        store.save(profile);
      }
    } else if (event.type === 'plates-toggled') {
      audio.play('plate');
      usedMechanism('light');
      view.sparkle(view.pos(game, event.node), event.firstVisit ? 'collect' : 'mechanism');
    } else if (event.type === 'level-completed') {
      audio.play('win');
      view.winSparkle();
      completeAttempt(event.index);
    }
  });

  view.setQuality(profile.settings.quality);
  showLevel(game.index);
  applySettings({});
  ui.showHome();
  document.addEventListener('pointerdown', () => {
    if (audio.enabled) void audio.unlock();
  }, { capture: true });
  if (platform.autoPlayAudio) void audio.unlock();

  let last = performance.now();
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    if (document.hidden && checkpointMs) flushClock();
  });
  window.addEventListener('pagehide', () => { if (checkpointMs) flushClock(); });
  function frame(now: number) {
    requestAnimationFrame(frame);
    const elapsed = Math.max(0, (now - last) / 1000);
    const dt = Math.min(elapsed, .05);
    last = now;
    keyboard.refresh();
    if (document.hidden) return;
    if (ui.inAppearance) {
      ui.tickAppearance(dt);
      return;
    }
    if (!ui.inGame) {
      view.renderMenu(dt);
      return;
    }
    const active = !session.paused;
    if (active) {
      if (!game.complete) countPlay(elapsed);
      session.tick(dt, elapsed);
      view.tick(game, dt, () => audio.play('step'), () => game.arrive());
      if (game.complete) view.showCompletion(game);
      session.finishFrame(dt);
    }
    refreshPuzzle(game, Boolean(profile.progress.crystals[LEVEL_IDS[game.index]]));
    view.render(active);
  }
  requestAnimationFrame(frame);

  // Compatibility surface for the original regression suite and desktop audio diagnostic.
  Object.assign(window, { __LIGHT__: {
    get game(): Readonly<GameState> { return game; },
    LEVELS, audio, music, revision: REVISION,
    get elapsed() { return session.elapsed; },
    appearance: view.inspectAppearance,
    renderStats: view.inspectRenderer,
    project: (id: string) => view.project(game, id),
  } });
}

try {
  bootstrap();
} catch (error) {
  document.getElementById('error')!.style.display = 'block';
  throw error;
}
