import type { Edge, Level, Mechanism } from '../levels/types.ts';
import { gatePowered, optical, traceLight } from './optics.ts';

export const MECHANISM_SECONDS = 0.5;
export interface MechanismTransition {
  i: number;
  elapsed: number;
  from: number;
  next: number;
  automatic?: boolean;
}
export type MechanismRejection = 'plate' | 'occupied' | 'remote' | 'docked';

export function mechanismRejection(mechanism: Mechanism | undefined, player: string): MechanismRejection | undefined {
  if (!mechanism || mechanism.type === 'light') return 'plate';
  if (mechanism.type === 'bridge' && mechanism.node === player) return 'occupied';
  if (optical(mechanism) && mechanism.node !== player) return 'remote';
  if (mechanism.type === 'platform' && mechanism.node !== player && !mechanism.states.some(stop => stop.dock === player)) return 'remote';
}

export function nextMechanismState(mechanism: Mechanism, player: string, value: number): number {
  if (mechanism.type === 'platform' && mechanism.node !== player) {
    return mechanism.states.findIndex(stop => stop.dock === player);
  }
  return (value + 1) % mechanism.states.length;
}

export const mechanismDuration = (mechanism: Mechanism) => mechanism.type === 'platform' ? mechanism.seconds : MECHANISM_SECONDS;

function sameEdge([a, b]: Edge, [c, d]: Edge): boolean {
  return (a === c && b === d) || (a === d && b === c);
}

export function connectedEdges(level: Level, states: readonly number[], traveling?: number): Edge[] {
  const mechanisms = level.mechanisms;
  const mechanical = mechanisms.filter(mechanism => mechanism.type !== 'light');
  const edges = [
    ...level.edges,
    ...mechanical.flatMap(mechanism => {
      const index = mechanisms.indexOf(mechanism);
      return index === traveling ? [] : mechanism.states[states[index]].edges;
    }),
  ];
  for (const mechanism of mechanisms) {
    if (mechanism.type !== 'light') continue;
    const edge = mechanism.states[1].edges[0];
    // Preserve the original candidate order and repeated edges when two gates supply a connection.
    if (!mechanical.some(device => device.states.some(state => state.edges.some(other => sameEdge(edge, other))))) {
      edges.push(edge);
    }
  }
  if (level.optics) {
    const { lit } = traceLight(level, states);
    for (const gate of level.optics.gates) {
      const enabled = gatePowered(level, gate, lit, states, traveling);
      const index = edges.findIndex(edge => sameEdge(edge, gate.edge));
      if (enabled && index === -1) edges.push(gate.edge);
      if (!enabled) {
        for (let i = edges.length - 1; i >= 0; i--) {
          if (sameEdge(edges[i], gate.edge)) edges.splice(i, 1);
        }
      }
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
