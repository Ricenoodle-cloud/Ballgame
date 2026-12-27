import { LEVELS } from '../levels/index.ts';
import type { GameSettings } from '../settings/index.ts';
import { bindStartScene } from '../scenes/start-scene.ts';

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

interface UiActions {
  select(index: number): void;
  restart(): void;
  pause(paused: boolean): boolean;
  settings(update: Partial<GameSettings>): void;
  toggleMusic(): void;
  toggleSound(): void;
}

export function createUi(actions: UiActions) {
  const chapter = element('chapter');
  const narration = element('narration');
  const dots = element('dots');
  const veil = element('veil');
  const sound = element<HTMLButtonElement>('sound');
  const music = element<HTMLButtonElement>('music');
  const pause = element<HTMLDialogElement>('pause-menu');
  const results = element('results');
  const volume = element<HTMLInputElement>('volume');
  const quality = element<HTMLSelectElement>('quality');
  const vibration = element<HTMLInputElement>('vibration');

  function resume() {
    if (!actions.pause(false)) return;
    if (pause.open) pause.close();
    start.close();
  }

  const start = bindStartScene({
    resume,
    restartJourney() {
      resume();
      actions.select(0);
    },
  });

  function startScreen() {
    if (!actions.pause(true)) return;
    if (pause.open) pause.close();
    results.hidden = true;
    start.show();
  }

  function pauseScreen() {
    if (!actions.pause(true)) return;
    if (!pause.open) pause.showModal();
  }

  element('pause').onclick = pauseScreen;
  element('resume').onclick = resume;
  element('open-start').onclick = startScreen;
  element('results-start').onclick = startScreen;
  element('review-chapters').onclick = () => { results.hidden = true; };
  pause.addEventListener('cancel', event => {
    event.preventDefault();
    resume();
  });
  element('restart').onclick = actions.restart;
  sound.onclick = actions.toggleSound;
  music.onclick = actions.toggleMusic;
  volume.oninput = () => actions.settings({ masterVolume: volume.valueAsNumber });
  vibration.onchange = () => actions.settings({ vibration: vibration.checked });
  quality.onchange = () => actions.settings({ quality: quality.value === 'performance' ? 'performance' : 'standard' });

  const buttons = LEVELS.map((level, i) => {
    const button = document.createElement('button');
    button.className = 'dot';
    button.dataset.level = String(i);
    button.setAttribute('aria-label', `第${i + 1}关 ${level.name}`);
    button.textContent = String(i + 1).padStart(2, '0');
    button.onclick = () => actions.select(i);
    return button;
  });
  dots.replaceChildren(...buttons);

  function showLevel(index: number) {
    const level = LEVELS[index];
    results.hidden = true;
    chapter.textContent = `${String(index + 1).padStart(2, '0')} / ${level.name}`;
    buttons.forEach((button, i) => button.classList.toggle('active', i === index));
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
    sound.textContent = settings.soundEnabled ? '♪' : '♩';
    sound.setAttribute('aria-pressed', String(!settings.soundEnabled));
    music.setAttribute('aria-pressed', String(!settings.musicEnabled));
    music.style.opacity = settings.musicEnabled ? '1' : '.4';
    volume.value = String(settings.masterVolume);
    quality.value = settings.quality;
    vibration.checked = settings.vibration;
  }

  return {
    showLevel, showSettings,
    veil: (visible: boolean) => { veil.style.opacity = visible ? '1' : '0'; },
    finish() {
      chapter.textContent = '10 / 光已归来';
      results.hidden = false;
    },
  };
}
