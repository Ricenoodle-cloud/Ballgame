import { LEVELS, LEVEL_IDS } from '../levels/index.ts';
import { CHAPTERS } from '../levels/chapters.ts';
import { RULES } from '../progression/ratings.ts';
import { createJournal, formatDuration, journalTitles, starText } from './journal.ts';
import type { JournalPage } from './journal.ts';
import type { GameSettings } from '../settings/index.ts';
import { chapterStatus } from '../storage/profile.ts';
import type { Profile } from '../storage/profile.ts';
import { describeLevel, guide } from './content.ts';
import { createCustomization } from './customization.ts';
import type { Slot } from '../character-customization/loadout.ts';
import { createShop } from './shop.ts';
import type { PurchaseResult } from '../shop/index.ts';
import { glyph } from './icons.ts';

type Screen = 'home' | 'game' | 'map' | 'journal' | 'shop' | 'appearance';
type Panel = 'pause-menu' | 'settings-menu' | 'help-menu' | 'about-menu' | 'restart-menu' | 'tutorial-menu' | 'import-menu' | 'shop-confirm' | 'results';
type VolumeName = 'masterVolume' | 'musicVolume' | 'sfxVolume';

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export interface LevelResult {
  timeMs: number;
  steps: number;
  stars: number;
  records: string[];
  awards: string[];
  lumen: number;
}

interface UiActions {
  select(index: number, fresh?: boolean): boolean;
  next(): boolean;
  pause(paused: boolean): void;
  canNavigate(): boolean;
  settings(update: Partial<GameSettings>): void;
  toggleMusic(): void;
  toggleSound(): void;
  finishTutorial(): void;
  profile(): Readonly<Profile>;
  result(): LevelResult | null;
  rename(value: string): boolean;
  exportJson(): void;
  replace(profile: Profile): boolean;
  changeAppearance(action: { equip: string } | { remove: Slot } | 'default'): boolean;
  buy(id: string): Promise<PurchaseResult>;
}

const states = { completed: '已通关', available: '可进入', locked: '待解锁' };
const number = (index: number) => String(index + 1).padStart(2, '0');
const uiVolumes: [VolumeName, string][] = [['masterVolume', 'volume'], ['musicVolume', 'music-volume'], ['sfxVolume', 'sfx-volume']];

export function createUi(actions: UiActions) {
  let screen: Screen = 'home';
  let mapFrom: Screen = 'home';
  let mapFromResult = false;
  let panels: Panel[] = [];
  let returnFocus: HTMLElement | null = null;
  let mapIndex = 0;
  let tutorialIndex = 0;
  let gameIndex = 0;

  const chapter = element('chapter');
  const narration = element('narration');
  const veil = element('veil');
  const sound = element<HTMLButtonElement>('sound');
  const music = element<HTMLButtonElement>('music');
  const next = element<HTMLButtonElement>('next-level');
  const mapPlay = element<HTMLButtonElement>('map-play');

  function focusLater(target: HTMLElement) {
    requestAnimationFrame(() => { if (target.getClientRects().length) target.focus({ preventScroll: true }); });
  }

  function hideDialog() {
    const active = panels.at(-1);
    if (active) element<HTMLDialogElement>(active).close();
  }

  function clearDialogs() {
    hideDialog();
    panels = [];
    returnFocus = null;
  }

  function showPanel(panel: Panel) {
    if (panels.at(-1) === panel) return;
    if (!panels.length) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    hideDialog();
    panels.push(panel);
    if (screen === 'game') actions.pause(true);
    element<HTMLDialogElement>(panel).showModal();
  }

  function backPanel() {
    const current = panels.at(-1);
    if (!current || current === 'results') return;
    if (current === 'shop-confirm') {
      if (shop.buying) return;
      shop.cancel();
    }
    if (current === 'tutorial-menu') {
      actions.finishTutorial();
    }
    hideDialog();
    panels.pop();
    if (panels.length) element<HTMLDialogElement>(panels.at(-1)!).showModal();
    else {
      if (screen === 'game') actions.pause(false);
      if (returnFocus) focusLater(returnFocus);
      returnFocus = null;
    }
  }

  function switchScreen(value: Screen) {
    if (screen === 'journal' && value !== 'journal') journal.leave();
    if (screen === 'appearance' && value !== 'appearance') customization.leave();
    clearDialogs();
    screen = value;
    document.body.dataset.screen = value;
    element('home').hidden = value !== 'home';
    element('map').hidden = value !== 'map';
    element('journal').hidden = value !== 'journal';
    element('appearance').hidden = value !== 'appearance';
    element('shop').hidden = value !== 'shop';
    element('game-hud').hidden = value !== 'game';
    actions.pause(value !== 'game');
    if (value === 'home') {
      element('home-lumen').textContent = actions.profile().currency.balance.toLocaleString('zh-CN') + ' 光尘';
      element('continue-label').textContent = `${number(gameIndex)} / ${LEVELS[gameIndex].name}`;
      focusLater(element('continue-game'));
    }
  }

  function enter(index: number, fresh = true) {
    if (!actions.select(index, fresh)) return;
    switchScreen('game');
    if (!actions.profile().tutorialSeen) {
      tutorialIndex = 0;
      renderTutorial();
      showPanel('tutorial-menu');
    }
  }

  function openMap() {
    if (!actions.canNavigate()) return;
    mapFrom = screen;
    mapFromResult = panels.at(-1) === 'results';
    switchScreen('map');
    mapIndex = gameIndex;
    updateMap();
    focusLater(mapButtons[mapIndex]);
  }

  function closeMap() {
    switchScreen(mapFrom);
    if (mapFromResult) showPanel('results');
    else if (mapFrom === 'game') focusLater(element('game-map'));
  }

  const mapButtons: HTMLButtonElement[] = [];
  for (const section of CHAPTERS) {
    const group = document.createElement('section');
    group.className = 'chapter-group';
    const label = document.createElement('h2');
    label.textContent = section.title;
    const trail = document.createElement('div');
    trail.className = 'map-trail';
    for (const [localIndex, id] of section.levelIds.entries()) {
      const index = LEVEL_IDS.indexOf(id);
      const mark = document.createElement('button');
      mark.className = 'map-node';
      mark.dataset.level = String(index);
      mark.style.setProperty('--return-column', String(5 - localIndex % 5));
      const gem = document.createElement('span');
      gem.className = 'node-gem';
      gem.setAttribute('aria-hidden', 'true');
      const digit = document.createElement('i');
      digit.textContent = number(index);
      gem.append(digit);
      const name = document.createElement('span');
      name.className = 'node-name';
      name.textContent = LEVELS[index].name;
      const state = document.createElement('span');
      state.className = 'node-state';
      mark.append(gem, name, state);
      mark.onclick = () => { mapIndex = index; updateMap(); };
      trail.append(mark);
      mapButtons[index] = mark;
    }
    group.append(label, trail);
    element('map-chapters').append(group);
  }

  function updateMap() {
    const profile = actions.profile();
    for (const [index, node] of mapButtons.entries()) {
      const status = chapterStatus(profile, index);
      node.dataset.status = status;
      node.dataset.current = String(index === gameIndex);
      node.setAttribute('aria-pressed', String(index === mapIndex));
      const score = profile.progress.levels[LEVEL_IDS[index]]?.stars;
      node.querySelector('.node-state')!.textContent = score != null ? starText(score) : states[status];
    }
    const status = chapterStatus(profile, mapIndex);
    const level = LEVELS[mapIndex];
    element('map-detail-status').textContent = `${number(mapIndex)} · ${states[status]}`;
    element('map-detail-title').textContent = level.name;
    element('map-detail-poem').textContent = level.poem;
    const id = LEVEL_IDS[mapIndex];
    element('map-detail-description').textContent = `${describeLevel(id)} 三星目标：${RULES[id].three} 步。`;
    mapPlay.disabled = status === 'locked';
    mapPlay.firstChild!.textContent = status === 'locked' ? '通关上一关后解锁' : '进入关卡';
  }

  function renderTutorial() {
    const step = guide[tutorialIndex];
    element('tutorial-index').textContent = `${tutorialIndex + 1} / ${guide.length}`;
    element('tutorial-title').textContent = step.title;
    element('tutorial-text').textContent = step.text;
    element('tutorial-symbol').textContent = step.symbol;
    element<HTMLButtonElement>('tutorial-prev').disabled = tutorialIndex === 0;
    element('tutorial-next').textContent = tutorialIndex === guide.length - 1 ? '开始探索' : '下一步';
  }

  for (const step of guide) {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = step.title;
    item.append(title, step.text);
    element('help-steps').append(item);
  }

  const customization = createCustomization({ profile: actions.profile, change: actions.changeAppearance });
  element('open-appearance').onclick = () => {
    switchScreen('appearance');
    customization.open();
    focusLater(element('appearance-back'));
  };
  element('appearance-back').onclick = () => switchScreen('home');

  const shop = createShop({
    profile: actions.profile,
    confirm: () => { if (screen === 'shop') showPanel('shop-confirm'); },
    close: backPanel,
    buy: actions.buy,
  });
  element('open-shop').onclick = () => {
    switchScreen('shop');
    shop.open();
    focusLater(element('shop-back'));
  };
  element('shop-back').onclick = () => switchScreen('home');

  const journal = createJournal({
    profile: actions.profile,
    rename: actions.rename,
    exportJson: actions.exportJson,
    replace: actions.replace,
    confirmImport: () => { if (screen === 'journal') showPanel('import-menu'); },
    closeImport: backPanel,
  });

  const toast = element('achievement-toast');
  let pendingAwards: { icon: string; name: string }[] = [];
  let toastTimer: number | undefined;
  function showNextAward() {
    toastTimer = undefined;
    const award = pendingAwards.shift();
    toast.replaceChildren();
    if (!award) {
      toast.classList.remove('playing');
      return;
    }
    const icon = document.createElement('span');
    icon.className = 'award-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = award.icon;
    const line = document.createElement('strong');
    line.textContent = `成就解锁 · ${award.name}`;
    toast.classList.remove('playing');
    void toast.offsetWidth;
    toast.append(icon, line);
    toast.classList.add('playing');
    toastTimer = window.setTimeout(showNextAward, 2600);
  }

  element('journal-back').onclick = () => switchScreen('home');
  document.querySelectorAll<HTMLButtonElement>('[data-journal]').forEach(button => {
    button.onclick = () => {
      const tab = button.dataset.journal as JournalPage;
      if (!Object.hasOwn(journalTitles, tab)) return;
      if (screen !== 'journal') {
        switchScreen('journal');
        focusLater(element('journal-back'));
      }
      journal.open(tab);
    };
  });

  element('continue-game').onclick = () => enter(gameIndex, false);
  element('start-new').onclick = () => enter(0);
  element('open-map').onclick = openMap;
  element('game-map').onclick = openMap;
  element('map-back').onclick = closeMap;
  element('open-about').onclick = () => showPanel('about-menu');
  mapPlay.onclick = () => enter(mapIndex);
  element('pause').onclick = () => { if (actions.canNavigate()) showPanel('pause-menu'); };
  element('restart').onclick = () => { if (actions.canNavigate()) showPanel('restart-menu'); };
  element('resume').onclick = backPanel;
  element('confirm-restart').onclick = () => enter(gameIndex);
  element('replay-level').onclick = () => enter(gameIndex);
  element('tutorial-skip').onclick = backPanel;
  element('tutorial-prev').onclick = () => { if (tutorialIndex > 0) tutorialIndex--; renderTutorial(); };
  element('tutorial-next').onclick = () => {
    if (tutorialIndex === guide.length - 1) backPanel();
    else { tutorialIndex++; renderTutorial(); }
  };
  next.onclick = () => { if (actions.next()) clearDialogs(); };
  sound.onclick = actions.toggleSound;
  music.onclick = actions.toggleMusic;
  element('restart').replaceChildren(glyph('replay'));
  element('pause').replaceChildren(glyph('pause'));
  element('game-map').querySelector('.emblem')?.replaceWith(glyph('map'));

  const fullscreen = element<HTMLButtonElement>('fullscreen');
  fullscreen.disabled = !document.fullscreenEnabled;
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
  });
  fullscreen.onclick = async () => {
    const message = element('fullscreen-notice');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      message.hidden = true;
    } catch {
      message.textContent = '当前窗口暂时无法进入全屏。';
      message.hidden = false;
    }
  };

  for (const [key, id] of uiVolumes) {
    element<HTMLInputElement>(id).oninput = event => actions.settings({ [key]: (event.target as HTMLInputElement).valueAsNumber });
  }
  element<HTMLInputElement>('cosmetic-effects').onchange = event => actions.settings({ cosmeticEffects: (event.target as HTMLInputElement).checked });
  element<HTMLInputElement>('vibration').onchange = event => actions.settings({ vibration: (event.target as HTMLInputElement).checked });
  for (const radio of document.querySelectorAll<HTMLInputElement>('[name="quality"]')) {
    radio.onchange = () => actions.settings({ quality: radio.value === 'performance' ? 'performance' : 'standard' });
  }

  document.addEventListener('click', event => {
    const target = (event.target as Element).closest<HTMLButtonElement>('[data-command]');
    switch (target?.dataset.command) {
      case 'settings': showPanel('settings-menu'); break;
      case 'help': showPanel('help-menu'); break;
      case 'restart': showPanel('restart-menu'); break;
      case 'map': openMap(); break;
      case 'home': switchScreen('home'); break;
      case 'back': backPanel(); break;
    }
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('cancel', event => { event.preventDefault(); backPanel(); });
  }
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panels.length) return;
    if (screen === 'map') {
      event.preventDefault();
      closeMap();
    } else if (screen === 'journal' || screen === 'shop' || screen === 'appearance') {
      event.preventDefault();
      switchScreen('home');
    } else if (screen === 'game' && actions.canNavigate()) {
      event.preventDefault();
      showPanel('pause-menu');
    }
  });

  function showLevel(index: number) {
    gameIndex = index;
    const level = LEVELS[index];
    chapter.textContent = `${number(index)} / ${level.name}`;
    element('chapter-progress').textContent = `${index + 1} / ${LEVELS.length}`;
    narration.classList.remove('enter');
    narration.setAttribute('aria-label', level.poem);
    narration.replaceChildren(...Array.from(level.poem, (char, i) => {
      const span = document.createElement('span');
      span.className = 'letter';
      span.textContent = char;
      span.setAttribute('aria-hidden', 'true');
      span.style.setProperty('--delay', (1.15 + i * .085) + 's');
      span.style.setProperty('--duration', (3.8 + (i % 5) * .19) + 's');
      return span;
    }));
    void narration.offsetWidth;
    narration.classList.add('enter');
  }

  function showSettings(settings: GameSettings) {
    sound.setAttribute('aria-pressed', String(!settings.soundEnabled));
    sound.replaceChildren(glyph(settings.soundEnabled ? 'sound' : 'off'));
    music.setAttribute('aria-pressed', String(!settings.musicEnabled));
    music.replaceChildren(glyph(settings.musicEnabled ? 'music' : 'off'));
    for (const [key, id] of uiVolumes) {
      const input = element<HTMLInputElement>(id);
      const value = Math.round(settings[key] * 100) + '%';
      input.value = String(settings[key]);
      input.style.setProperty('--fill', value);
      element(id + '-value').textContent = value;
    }
    element<HTMLInputElement>('cosmetic-effects').checked = settings.cosmeticEffects;
    element<HTMLInputElement>('vibration').checked = settings.vibration;
    const quality = document.querySelector<HTMLInputElement>(`[name="quality"][value="${settings.quality}"]`)!;
    quality.checked = true;
  }

  return {
    showLevel, showSettings, showHome: () => switchScreen('home'),
    notifyAwards(awards: readonly { icon: string; name: string }[]) {
      pendingAwards.push(...awards);
      if (toastTimer === undefined && pendingAwards.length) showNextAward();
    },
    clearAwards() {
      window.clearTimeout(toastTimer);
      pendingAwards = [];
      showNextAward();
    },
    get inGame() { return screen === 'game'; },
    get inAppearance() { return screen === 'appearance'; },
    tickAppearance: customization.tick,
    veil(visible: boolean) { veil.classList.toggle('active', visible); },
    finish(seconds: number) {
      const last = gameIndex === LEVELS.length - 1;
      if (last) chapter.textContent = `${LEVELS.length} / 光已归来`;
      if (gameIndex === 9) chapter.textContent = '10 / 光已归来';
      const level = LEVELS[gameIndex];
      element('results-title').textContent = last || gameIndex === 9 ? '光已归来' : `${level.name} · 已通关`;
      element('results-poem').textContent = level.poem;
      const result = actions.result();
      const stars = element('results-stars');
      stars.textContent = result ? starText(result.stars) : '尚未评分';
      stars.setAttribute('aria-label', result ? `获得 ${result.stars} 颗星` : '尚未评分');
      element('results-time').textContent = formatDuration(result?.timeMs ?? Math.floor(seconds * 1000));
      element('results-lumen').textContent = '+' + (result?.lumen ?? 0) + ' 光尘';
      element('results-steps').textContent = result ? String(result.steps) : '—';
      const note = element('results-record');
      note.textContent = result?.records.length ? `新纪录 · ${result.records.join('、')}` : '';
      note.hidden = !note.textContent;
      const awards = element('results-awards');
      awards.textContent = result?.awards.length ? `成就解锁 · ${result.awards.join('、')}` : '';
      awards.hidden = !awards.textContent;
      element('results-progress').textContent = `${LEVEL_IDS.filter(id => actions.profile().progress.levels[id]?.completed).length} / ${LEVELS.length}`;
      element('results').dataset.finale = String(last);
      next.hidden = last;
      showPanel('results');
    },
  };
}
