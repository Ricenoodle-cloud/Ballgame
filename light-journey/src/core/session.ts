import { LEVELS } from '../levels/index.ts';
import { GameState } from './game-state.ts';

interface SessionEvents {
  veil(visible: boolean): void;
  finish(seconds: number): void;
}

export class Session {
  readonly game: GameState;
  #paused = false;
  #results = false;
  #transition: number | null = null;
  #elapsed = 0;
  readonly #events: SessionEvents;

  constructor(index: number, events: SessionEvents) {
    this.game = new GameState(index);
    this.#events = events;
  }

  get paused() { return this.#paused; }
  get transitioning() { return this.#transition !== null; }
  get elapsed() { return this.#elapsed; }

  setPaused(paused: boolean): void {
    this.#paused = paused;
  }

  select(index: number): boolean {
    if (this.transitioning) return false;
    this.#paused = false;
    this.#results = false;
    this.#elapsed = 0;
    this.game.load(index);
    return true;
  }

  next(): boolean {
    if (!this.#results || this.transitioning || this.game.finished) return false;
    this.#paused = false;
    this.#transition = .42;
    this.#events.veil(true);
    return true;
  }

  tick(dt: number, elapsedSeconds: number): void {
    if (this.#paused) return;
    if (!this.game.complete) this.#elapsed += elapsedSeconds;
    this.game.tick(dt);
  }

  finishFrame(dt: number): void {
    if (this.#paused) return;
    if (this.#transition !== null) {
      this.#transition -= dt;
      if (this.#transition > 0) return;
      this.#transition = null;
      this.#results = false;
      this.#elapsed = 0;
      this.game.advance();
      this.#events.veil(false);
      return;
    }
    if (this.#results || !this.game.complete || this.game.clock < (this.game.level.finale ? 3.5 : 1.9)) return;
    this.#results = true;
    if (this.game.index === LEVELS.length - 1) this.game.advance();
    this.#paused = true;
    this.#events.finish(this.#elapsed);
  }
}
