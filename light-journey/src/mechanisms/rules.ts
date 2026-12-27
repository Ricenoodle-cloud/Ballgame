import type { Edge, Level, Mechanism } from '../levels/types.ts';

export const MECHANISM_SECONDS = 0.5;
export interface MechanismTransition {
  i: number;
  elapsed: number;
  from: number;
  next: number;
}
export type MechanismRejection = 'plate' | 'occupied';

export function mechanismRejection(mechanism: Mechanism | undefined, player: string): MechanismRejection | undefined {
  if (!mechanism || mechanism.type === 'light') return 'plate';
  if (mechanism.type === 'bridge' && mechanism.node === player) return 'occupied';
}

function sameEdge([a, b]: Edge, [c, d]: Edge): boolean {
  return (a === c && b === d) || (a === d && b === c);
}

export function connectedEdges(level: Level, states: readonly number[]): Edge[] {
  const mechanisms = level.mechanisms;
  const mechanical = mechanisms.filter(mechanism => mechanism.type !== 'light');
  const edges = [
    ...level.edges,
    ...mechanical.flatMap(mechanism => mechanism.states[states[mechanisms.indexOf(mechanism)]].edges),
  ];
  for (const mechanism of mechanisms) {
    if (mechanism.type !== 'light') continue;
    const edge = mechanism.states[1].edges[0];
    // Preserve the original candidate order and repeated edges when two gates supply a connection.
    if (!mechanical.some(device => device.states.some(state => state.edges.some(other => sameEdge(edge, other))))) {
      edges.push(edge);
    }
  }
  return edges.filter(edge => mechanisms.every((mechanism, i) =>
    mechanism.type !== 'light' || !sameEdge(edge, mechanism.states[1].edges[0]) || states[i] === 1));
}

export function togglePlates(level: Level, node: string, states: number[]): number[] {
  const changed: number[] = [];
  level.mechanisms.forEach((mechanism, index) => {
    if (mechanism.type === 'light' && mechanism.plate === node) {
      states[index] = 1 - states[index];
      changed.push(index);
    }
  });
  return changed;
}
