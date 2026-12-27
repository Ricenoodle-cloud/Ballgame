import * as THREE from 'three';
import { mesh, ring } from '../scenes/geometry.ts';
import type { Palette } from '../scenes/geometry.ts';
import type { Position } from '../levels/types.ts';

interface Travel {
  readonly player: string;
  readonly route: readonly string[];
  readonly moving: boolean;
}

export function buildPlayer(world: THREE.Group, palette: Palette, start: Position) {
  const { cream, dark, gold } = palette;
  const actor = new THREE.Group();
  const body = new THREE.Group();
  world.add(actor);
  actor.add(body);
  mesh(new THREE.ConeGeometry(.22, .42, 7), cream, body, 0, .48, 0);
  mesh(new THREE.IcosahedronGeometry(.15, 1), gold, body, 0, .82, 0);
  mesh(new THREE.ConeGeometry(.19, .23, 7), cream, body, 0, 1, 0);
  const limbs: THREE.Group[] = [];
  const joints: [number, number, boolean][] = [[-.11, .3, true], [.11, .3, true], [-.23, .63, false], [.23, .63, false]];
  for (const [x, y, leg] of joints) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    body.add(pivot);
    mesh(new THREE.CylinderGeometry(leg ? .055 : .04, leg ? .045 : .03, leg ? .25 : .24, 6),
      leg ? dark : cream, pivot, 0, -.1, 0);
    limbs.push(pivot);
  }
  ring(actor, .25, .025, gold);
  actor.position.set(...start);
  let walkTime = 0;
  let stepClock = 0;

  function walk(travel: Travel, pos: (node: string) => Position, dt: number,
    onStep: () => void, onArrival: () => void) {
    if (travel.moving) {
      const target = new THREE.Vector3(...pos(travel.route[0]));
      const delta = target.clone().sub(actor.position);
      const distance = delta.length();
      body.rotation.y = Math.atan2(delta.x, delta.z);
      walkTime += dt * 12;
      stepClock += dt;
      if (stepClock > .24) {
        onStep();
        stepClock = 0;
      }
      if (distance <= dt * 3) {
        actor.position.copy(target);
        onArrival();
      } else {
        actor.position.addScaledVector(delta, dt * 3 / distance);
      }
    } else {
      actor.position.set(...pos(travel.player));
      walkTime = 0;
      stepClock = 0;
    }
  }

  function animate(moving: boolean, time: number) {
    limbs.forEach((pivot, i) => {
      pivot.rotation.x = moving ? Math.sin(walkTime + (i % 2 ? Math.PI : 0)) * (i < 2 ? .6 : .4) : 0;
    });
    body.position.y = moving ? Math.abs(Math.sin(walkTime)) * .055 : Math.sin(time * 2.5) * .018;
    body.rotation.z = moving ? Math.sin(walkTime) * .035 : 0;
  }

  return {
    walk,
    animate,
    rise: (y: number) => { actor.position.y = y; },
    position: (): Position => [actor.position.x, actor.position.y, actor.position.z],
  };
}
