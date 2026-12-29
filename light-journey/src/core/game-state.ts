import { levelAt, LEVELS } from '../levels/index.ts';
import type { Level } from '../levels/types.ts';
import { connectedEdges, mechanismDuration, mechanismRejection, nextMechanismState, togglePlates } from '../mechanisms/rules.ts';
import type { MechanismTransition, MechanismRejection } from '../mechanisms/rules.ts';
import { findPath, neighbour } from '../characters/path.ts';

type Action = { kind: 'move'; to: string } | { kind: 'mechanism'; i: number };
type Candidate = { p: string; s: number[] };
type Rejection = MechanismRejection | 'busy' | 'void' | 'blocked' | 'stranded';
export type GameEvent =
  | { type: 'level-loaded'; index: number }
  | { type: 'node-arrived'; node: string }
  | { type: 'mechanism-settled'; index: number; automatic?: boolean }
  | { type: 'crystal-found' }
  | { type: 'plates-toggled'; node: string; firstVisit: boolean }
  | { type: 'level-completed'; index: number };

export class GameState {
  index = 0;
  level: Level = levelAt(0);
  player = '';
  states: number[] = [];
  rotating: MechanismTransition | null = null;
  route: string[] = [];
  moving = false;
  complete = false;
  finished = false;
  clock = 0;
  docking = 0;
  foundCrystal = false;
  visited = new Set<string>();
  collected = new Set<string>();
  destination: string | null = null;
  lastError: Rejection | '' = '';
  #listeners = new Set<(event: GameEvent) => void>();

  constructor(index = 0) {
    this.load(index);
  }

  subscribe(listener: (event: GameEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emit(event: GameEvent): void {
    for (const listener of this.#listeners) listener(event);
  }

  load(index: number): void {
    this.level = levelAt(index);
    this.index = index;
    this.player = this.level.start;
    this.states = this.level.mechanisms.map(mechanism => mechanism.initial);
    this.rotating = null;
    this.route = [];
    this.moving = false;
    this.complete = false;
    this.finished = false;
    this.clock = 0;
    this.docking = 0;
    this.foundCrystal = false;
    this.visited = new Set([this.player]);
    this.collected = new Set();
    this.destination = null;
    this.lastError = '';
    this.#emit({ type: 'level-loaded', index });
  }

  edges(states = this.states) {
    const i = this.rotating?.i;
    const traveling = states === this.states && i !== undefined && this.level.mechanisms[i].type === 'platform' ? i : undefined;
    return connectedEdges(this.level, states, traveling);
  }

  path(from: string, to: string, states = this.states): string[] | null {
    return findPath(from, to, this.edges(states));
  }

  #reject(reason: Rejection): false {
    this.lastError = reason;
    return false;
  }

  move(to: string): boolean {
    if (this.rotating || this.complete || this.moving) return this.#reject('busy');
    if (!this.level.nodes[to]) return this.#reject('void');
    const path = this.path(this.player, to);
    if (!path) return this.#reject('blocked');
    if (this.level.chapter) this.lastError = '';
    this.destination = to;
    this.route = path.slice(1);
    this.moving = this.route.length > 0;
    return true;
  }

  #rawActions(player: string, previous: number[]): (Candidate & { action: Action })[] {
    const out: (Candidate & { action: Action })[] = [];
    for (const edge of this.edges(previous)) {
      const to = neighbour(player, edge);
      if (!to) continue;
      const states = [...previous];
      togglePlates(this.level, to, states);
      out.push({ action: { kind: 'move', to }, p: to, s: states });
    }
    this.level.mechanisms.forEach((mechanism, i) => {
      if (mechanismRejection(mechanism, player)) return;
      const states = [...previous];
      const next = nextMechanismState(mechanism, player, states[i]);
      if (next === states[i]) return;
      states[i] = next;
      out.push({ action: { kind: 'mechanism', i }, p: player, s: states });
    });
    return out;
  }

  solution(player = this.player, states = this.states): Action[] | null {
    const queue: (Candidate & { actions: Action[] })[] = [{ p: player, s: [...states], actions: [] }];
    const keyOf = (p: string, s: readonly number[]) => p + '|' + s.join(',');
    const seen = new Set([keyOf(player, states)]);
    for (const entry of queue) {
      if (entry.p === this.level.goal) return entry.actions;
      for (const { p, s, action } of this.#rawActions(entry.p, entry.s)) {
        const key = keyOf(p, s);
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({ p, s, actions: [...entry.actions, action] });
      }
    }
    return null;
  }

  rotate(i: number): boolean {
    if (this.rotating || this.complete || this.moving) return this.#reject('busy');
    const mechanism = this.level.mechanisms[i];
    const rejection = mechanismRejection(mechanism, this.player);
    if (rejection) return this.#reject(rejection);
    const next = [...this.states];
    next[i] = nextMechanismState(mechanism, this.player, next[i]);
    if (next[i] === this.states[i]) return this.#reject('docked');
    if (!this.solution(this.player, next)) return this.#reject('stranded');
    this.lastError = '';
    this.rotating = { i, elapsed: 0, from: this.states[i], next: next[i] };
    return true;
  }

  tick(dt: number): void {
    const rotating = this.rotating;
    if (rotating) {
      rotating.elapsed += dt;
      const device = this.level.mechanisms[rotating.i];
      if (rotating.elapsed >= mechanismDuration(device) - 1e-9) {
        this.states[rotating.i] = rotating.next;
        this.rotating = null;
        if (device.type === 'platform') this.docking = rotating.next === device.initial ? 0 : device.returnAfter ?? 0;
        this.#emit({ type: 'mechanism-settled', index: rotating.i, automatic: rotating.automatic });
      }
    }
    if (!rotating && this.docking > 0 && !this.moving && !this.complete) {
      const i = this.level.mechanisms.findIndex(device => device.type === 'platform' && device.returnAfter !== undefined);
      const device = this.level.mechanisms[i];
      if (device?.type === 'platform' && device.node !== this.player) {
        this.docking = Math.max(0, this.docking - dt);
        if (this.docking === 0) this.rotating = { i, elapsed: 0, from: this.states[i], next: device.initial, automatic: true };
      }
    }
    if (this.complete) this.clock += dt;
  }

  arrive(): number[] {
    if (!this.moving) return [];
    const node = this.route.shift()!;
    this.player = node;
    this.visited.add(node);
    this.#emit({ type: 'node-arrived', node });
    if (!this.foundCrystal && node === this.level.crystal) {
      this.foundCrystal = true;
      this.#emit({ type: 'crystal-found' });
    }
    const changed = togglePlates(this.level, node, this.states);
    if (changed.length) {
      const firstVisit = !this.collected.has(node);
      this.collected.add(node);
      this.route = (this.path(node, this.destination!) ?? [node]).slice(1);
      this.#emit({ type: 'plates-toggled', node, firstVisit });
    }
    if (!this.route.length) {
      this.moving = false;
      if (node === this.level.goal) {
        this.complete = true;
        this.clock = 0;
        this.#emit({ type: 'level-completed', index: this.index });
      }
    }
    return changed;
  }

  advance(): boolean {
    if (!this.complete || this.clock < 1.7 || this.finished) return false;
    if (this.index + 1 < LEVELS.length) this.load(this.index + 1);
    else this.finished = true;
    return true;
  }

  reset(): void {
    this.load(this.index);
  }
}
