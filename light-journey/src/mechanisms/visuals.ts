import * as THREE from 'three';
import type { Level, MovingPlatform, Position } from '../levels/types.ts';
import type { Mark } from '../scenes/picking.ts';
import { box, material, mesh, ring, road } from '../scenes/geometry.ts';
import type { Palette } from '../scenes/geometry.ts';
import { mechanismDuration, MECHANISM_SECONDS } from './rules.ts';
import type { MechanismTransition } from './rules.ts';

interface MechanismFrame {
  readonly states: readonly number[];
  readonly rotating: Readonly<MechanismTransition> | null;
  readonly collected: ReadonlySet<string>;
}

function interpolate(index: number, values: number[], frame: MechanismFrame): number {
  const rotation = frame.rotating;
  if (rotation?.i !== index) return values[frame.states[index]];
  const t = Math.min(rotation.elapsed / MECHANISM_SECONDS, 1);
  return THREE.MathUtils.lerp(values[rotation.from], values[rotation.next], t * t * (3 - 2 * t));
}

function dockPosition(device: MovingPlatform, level: Level, stop: number): Position {
  const [x, y, z] = level.nodes[device.states[stop].dock];
  return [x, y, z + 1.65];
}

function platformPosition(device: MovingPlatform, level: Level, index: number, frame: MechanismFrame): Position {
  const phase = frame.rotating;
  if (phase?.i !== index) return dockPosition(device, level, frame.states[index]);
  const from = dockPosition(device, level, phase.from);
  const to = dockPosition(device, level, phase.next);
  const t = THREE.MathUtils.smoothstep(phase.elapsed, 0, mechanismDuration(device));
  return [
    THREE.MathUtils.lerp(from[0], to[0], t), THREE.MathUtils.lerp(from[1], to[1], t),
    THREE.MathUtils.lerp(from[2], to[2], t),
  ];
}

export function nodePosition(level: Level, node: string, frame: MechanismFrame): Position {
  const p: Position = [...level.nodes[node]];
  const ferryIndex = level.mechanisms.findIndex(mechanism => mechanism.type === 'platform' && mechanism.node === node);
  if (ferryIndex !== -1) {
    const ferry = level.mechanisms[ferryIndex] as MovingPlatform;
    const [x, y, z] = platformPosition(ferry, level, ferryIndex, frame);
    return [x, y + .04, z];
  }
  level.mechanisms.forEach((mechanism, i) => {
    if (mechanism.type === 'lift' && mechanism.node === node) {
      p[1] += interpolate(i, mechanism.states.map(state => state.height), frame);
    }
  });
  p[1] += .04;
  return p;
}

export function buildMechanisms(world: THREE.Group, level: Level, palette: Palette, mark: Mark) {
  const { blue, cream, gold, purple } = palette;
  const updates: ((frame: MechanismFrame, dt: number, time: number) => void)[] = [];

  level.mechanisms.forEach((mechanism, i) => {
    if (mechanism.type === 'light') {
      const edge = mechanism.states[1].edges[0];
      const same = (other: string[]) => other.includes(edge[0]) && other.includes(edge[1]);
      const hasRoad = level.edges.some(same) || level.mechanisms.some(other =>
        other.type !== 'light' && other.states.some(state => state.edges.some(same)));
      if (!hasRoad) mark(road(world, level.nodes[edge[0]], level.nodes[edge[1]], cream), { node: edge[1] });

      const group = new THREE.Group();
      group.position.set(...level.nodes[mechanism.plate]);
      world.add(group);
      const tint = ['#a9bce0', '#c5a6d8', '#a9d0b6', '#d7ba8e', '#dfb1c0'][i % 5];
      const plate = mark(mesh(new THREE.CylinderGeometry(.59, .59, .055, 6),
        material(tint, tint), group, 0, .045, 0), { node: mechanism.plate, plate: i });
      plate.userData.ownMaterial = true;
      ring(group, .43, .082, gold);
      const crystal = mesh(new THREE.OctahedronGeometry(.17), gold, group, 0, .26, 0);

      const [a, b] = edge.map(node => level.nodes[node]);
      const mid = new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(.5);
      const gate = new THREE.Group();
      gate.position.copy(mid);
      gate.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
      world.add(gate);
      const glass = new THREE.MeshStandardMaterial({
        color: tint, emissive: tint, emissiveIntensity: .4, transparent: true, opacity: .55,
      });
      for (const x of [-.45, 0, .45]) {
        box(gate, x, .5, 0, .065, 1.1, .09, glass).userData.ownMaterial = x === 0;
      }
      const target = mark(box(gate, 0, .55, 0, 1.3, 1.1, .06,
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })), { node: edge[1] });
      target.userData.ownMaterial = true;
      ring(group, .67, .04, purple);

      let height = mechanism.initial;
      updates.push((frame, dt, time) => {
        height = THREE.MathUtils.damp(height, frame.states[i], 12, dt);
        gate.position.y = mid.y - height * 1.6;
        plate.material.emissiveIntensity = frame.states[i] ? 1.5 : .15;
        crystal.visible = !frame.collected.has(mechanism.plate);
        crystal.position.y = .32 + Math.sin(time * 2) * .06;
        crystal.rotation.y = time * .3;
      });
      return;
    }

    if (mechanism.type === 'mirror' || mechanism.type === 'prism' || mechanism.type === 'filter') return;
    if (mechanism.type === 'platform') {
      const platform = new THREE.Group();
      world.add(platform);
      mark(mesh(new THREE.CylinderGeometry(.76, .62, .33, 6), blue, platform, 0, -.15, 0), { mechanism: i });
      mark(mesh(new THREE.CylinderGeometry(.64, .64, .08, 6), gold, platform, 0, .025, 0), { mechanism: i });
      ring(platform, .46, .093, purple);
      mechanism.states.forEach(({ dock }, index) => {
        const [x, y, z] = level.nodes[dock];
        const beacon = mesh(new THREE.OctahedronGeometry(.12), gold, world, x + .62, y + .20, z + .55);
        beacon.rotation.y = index;
        if (index === 0) return;
        const from = dockPosition(mechanism, level, index - 1);
        const to = dockPosition(mechanism, level, index);
        const rail = road(world, from, to, purple);
        rail.scale.set(.065, .10, 1);
        rail.position.y -= .17;
        rail.castShadow = false;
      });
      updates.push(frame => platform.position.set(...platformPosition(mechanism, level, i, frame)));
      return;
    }

    const base = new THREE.Group();
    base.position.set(...level.nodes[mechanism.node]);
    world.add(base);
    if (mechanism.type === 'bridge') {
      mesh(new THREE.CylinderGeometry(.79, .66, .45, 32), purple, base, 0, -.27, 0);
      const rotor = new THREE.Group();
      base.add(rotor);
      const both = mechanism.states.some(state => state.edges.filter(edge => edge.includes(mechanism.node)).length === 2);
      mark(box(rotor, both ? 0 : .7, -.12, 0, both ? 3.9 : 2.7, .28, 1.04, blue), { mechanism: i });
      for (let k = 0; k < (both ? 5 : 3); k++) box(rotor, (both ? -1.5 : .15) + k * .7, .025, 0, .055, .025, .84, cream);
      mark(mesh(new THREE.CylinderGeometry(.66, .66, .08, 40), cream, base, 0, .06, 0), { mechanism: i });
      ring(base, .49, .11, gold, .3, Math.PI * 1.5);
      ring(base, .34, .11, gold, 2, Math.PI * 1.5);
      for (const edge of level.edges.filter(edge => edge.includes(mechanism.node))) {
        const other = level.nodes[edge[0] === mechanism.node ? edge[1] : edge[0]];
        road(base, [0, 0, 0], [other[0] - base.position.x, 0, other[2] - base.position.z], blue);
      }
      const angles = mechanism.states.map(state => state.angle);
      updates.push(frame => { rotor.rotation.y = interpolate(i, angles, frame); });
      return;
    }

    if (mechanism.type !== 'lift') return;
    for (const state of mechanism.states) {
      for (const edge of state.edges) {
        const other = edge[0] === mechanism.node ? edge[1] : edge[0];
        const landing = level.nodes[other];
        const hub = level.nodes[mechanism.node];
        const dx = landing[0] - hub[0];
        const dz = landing[2] - hub[2];
        const length = Math.hypot(dx, dz);
        const tip: Position = [hub[0] + dx / length * .9, landing[1], hub[2] + dz / length * .9];
        mark(road(world, landing, tip, blue), { node: other });
      }
    }
    box(base, 0, .7, .64, .16, 3.3, .16, purple);
    ring(base, .65, -.34, purple);
    const platform = new THREE.Group();
    base.add(platform);
    mark(box(platform, 0, -.12, 0, 1.94, .27, 1.94, blue), { mechanism: i });
    mark(mesh(new THREE.CylinderGeometry(.42, .42, .07, 6), gold, platform, 0, .05, 0), { mechanism: i });
    for (const x of [-.48, .48]) ring(platform, .1, .04, gold);
    const heights = mechanism.states.map(state => state.height);
    updates.push(frame => { platform.position.y = interpolate(i, heights, frame); });
  });

  return (frame: MechanismFrame, dt: number, time: number) => {
    for (const update of updates) update(frame, dt, time);
  };
}
