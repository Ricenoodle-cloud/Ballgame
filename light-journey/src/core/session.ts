import { LEVELS } from '../levels/index.ts';
import { GameState } from './game-state.ts';

interface SessionEvents {
  veil(visible: boolean): void;
  finish(): void;
}

export class Session {
  readonly game: GameState;
  #paused = false;
  #transition = false;

  constructor(index: number, private readonly events: SessionEvents) {
    this.game = new GameState(index);
  }

  get paused() { return this.#paused; }
  get transitioning() { return this.#transition; }

  setPaused(paused: boolean): void {
    if (!this.#transition) this.#paused = paused;
  }

  select(index: number): boolean {
    if (this.#transition) return false;
    this.#paused = false;
    this.game.load(index);
    return true;
  }

  finishFrame(): void {
    const game = this.game;
    if (this.#paused || this.#transition || !game.complete || game.clock < 1.9 || game.finished) return;
    if (game.index === LEVELS.length - 1) {
      game.advance();
      this.events.finish();
      return;
    }
    this.#transition = true;
    this.events.veil(true);
    setTimeout(() => {
      game.advance();
      this.events.veil(false);
      this.#transition = false;
    }, 420);
  }
}
