import type { Level, LightColor, Mechanism, OpticalDevice, Optics } from '../levels/types.ts';

export function optical(device: Mechanism): device is OpticalDevice {
  return device.type === 'mirror' || device.type === 'prism' || device.type === 'filter';
}

export interface Beam {
  from: string;
  to: string;
  color: LightColor;
}

export function traceLight(level: Level, states: readonly number[]) {
  const lit = new Set<string>();
  const beams: Beam[] = [];
  const circuit = level.optics;
  if (!circuit) return { lit, beams };

  const visited = new Set<string>();
  const queue: Beam[] = circuit.sources.map(source => ({ from: source.id, to: source.to, color: source.color }));
  const optics = new Map(level.mechanisms.flatMap((device, index) =>
    optical(device) ? [[device.id, device.states[states[index]]] as const] : []));
  const receivers = new Map(circuit.receivers.map(receiver => [receiver.id, receiver.color]));
  for (const beam of queue) {
    const key = beam.from + '|' + beam.to + '|' + beam.color;
    if (visited.has(key)) continue;
    visited.add(key);
    beams.push(beam);
    if (receivers.get(beam.to) === beam.color) lit.add(beam.to);
    const device = optics.get(beam.to);
    if (!device) continue;
    for (const ray of device.rays) {
      if (ray.from && ray.from !== beam.from) continue;
      if (ray.accepts && ray.accepts !== beam.color) continue;
      queue.push({ from: beam.to, to: ray.to, color: ray.color ?? beam.color });
    }
  }
  return { lit, beams };
}

export function gatePowered(level: Level, gate: Optics['gates'][number], lit: ReadonlySet<string>,
  states: readonly number[], traveling?: number): boolean {
  if (!gate.all.every(id => lit.has(id))) return false;
  if (!gate.atDock) return true;
  const index = level.mechanisms.findIndex(device => device.id === gate.atDock!.platform);
  const device = level.mechanisms[index];
  return device?.type === 'platform' && index !== traveling && device.states[states[index]].dock === gate.atDock.dock;
}
