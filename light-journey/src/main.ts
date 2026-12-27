import { REVISION } from 'three';
import { createAudio } from './audio/index.ts';
import type { GameState } from './core/game-state.ts';
import { Session } from './core/session.ts';
import { LEVEL_IDS, LEVELS } from './levels/index.ts';
import { browserPlatform } from './platform/index.ts';
import { createGameScene } from './scenes/game-scene.ts';
import { normalizeSettings } from './settings/index.ts';
import type { GameSettings } from './settings/index.ts';
import { createSaveStore } from './storage/index.ts';
import { chapterStatus, preserveChapterAccess, recordCompletion } from './storage/profile.ts';
import { createUi } from './ui/index.ts';
import './ui/original.css';
import './ui/menu.css';

function bootstrap() {
  const platform = browserPlatform();
  const store = createSaveStore(platform.storage);
  const profile = store.load();
  preserveChapterAccess(profile);
  let entered = false;
  const sound = createAudio();
  const { audio, music } = sound;

  const ui = createUi({
    select(index, fresh = true) {
      if (chapterStatus(profile, index) === 'locked' || session.transitioning) return false;
      if ((fresh || !entered || game.complete || index !== game.index) && !session.select(index)) return false;
      entered = true;
      void audio.unlock();
      return true;
    },
    next: () => session.next(),
    pause: paused => session.setPaused(paused),
    canNavigate: () => !session.transitioning,
    profile: () => profile,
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

  const view = createGameScene(hit => {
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
      ok = device.type === 'lift' && game.player !== device.node && game.path(game.player, device.node)
        ? game.move(device.node) : game.rotate(hit.mechanism);
      if (ok) {
        audio.play('turn');
        if (game.rotating && 'node' in device) view.sparkle(view.pos(game, device.node), 'mechanism');
      }
    } else {
      ok = game.move(hit.node);
    }
    if (!ok && game.lastError !== 'busy') rejectPointer();
  });

  function applySettings(update: Partial<GameSettings>) {
    const previous = profile.settings;
    profile.settings = normalizeSettings({ ...previous, ...update });
    const settings = profile.settings;
    ui.showSettings(settings);
    sound.configure(settings);
    if (previous.quality !== settings.quality) view.setQuality(settings.quality);
    store.save(profile);
  }

  function showLevel(index: number) {
    ui.showLevel(index);
    view.load(game);
    profile.progress.lastLevelId = LEVEL_IDS[index];
    store.save(profile);
  }

  game.subscribe(event => {
    if (event.type === 'level-loaded') {
      showLevel(event.index);
      return;
    }
    if (event.type === 'mechanism-settled') {
      const device = game.level.mechanisms[event.index];
      if ('node' in device) view.sparkle(view.pos(game, device.node), 'mechanism');
      audio.play('settle');
    } else if (event.type === 'plates-toggled') {
      audio.play('plate');
      view.sparkle(view.pos(game, event.node), event.firstVisit ? 'collect' : 'mechanism');
    } else if (event.type === 'level-completed') {
      audio.play('win');
      view.winSparkle();
      recordCompletion(profile, event.index);
      store.save(profile);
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
  function frame(now: number) {
    requestAnimationFrame(frame);
    const elapsed = (now - last) / 1000;
    const dt = Math.min(elapsed, .05);
    last = now;
    if (!ui.inGame) {
      view.renderMenu(dt);
      return;
    }
    if (!session.paused) {
      session.tick(dt, elapsed);
      view.tick(game, dt, () => audio.play('step'), () => game.arrive());
      if (game.complete) view.showCompletion(game);
      session.finishFrame(dt);
    }
    view.render();
  }
  requestAnimationFrame(frame);

  // Compatibility surface for the original regression suite and desktop audio diagnostic.
  Object.assign(window, { __LIGHT__: {
    get game(): Readonly<GameState> { return game; },
    LEVELS, audio, music, revision: REVISION,
    get elapsed() { return session.elapsed; },
    project: (id: string) => view.project(game, id),
  } });
}

try {
  bootstrap();
} catch (error) {
  document.getElementById('error')!.style.display = 'block';
  throw error;
}
