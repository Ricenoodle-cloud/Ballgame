import * as THREE from 'three';
import { mesh, ring } from '../scenes/geometry.ts';
import type { Position } from '../levels/types.ts';

type Spark = 'win' | 'collect' | 'mechanism';
interface Burst {
  object: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  age: number;
  life: number;
  motion?: { velocity: THREE.Vector3; spin: number };
}

const colors = ['#ffbc83', '#f48cb7', '#b497ff', '#79c9f1', '#83e3c1', '#fff2a5'];

export function buildEffects(world: THREE.Group, gold: THREE.Material) {
  const ambient = Array.from({ length: 36 }, () => ({
    object: mesh(new THREE.SphereGeometry(.018, 4, 4), gold, world,
      (Math.random() - .5) * 16, Math.random() * 4 - 1, (Math.random() - .5) * 9),
    seed: Math.random() * 6,
  }));
  const bursts: Burst[] = [];

  function sparkle(position: Position, kind: Spark) {
    const count = kind === 'win' ? 100 : kind === 'collect' ? 52 : 28;
    for (let i = 0; i < count; i++) {
      const surface = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1, depthWrite: false });
      const object = mesh(new THREE.OctahedronGeometry(kind === 'win' ? .075 : .045, 0), surface, world, ...position);
      object.castShadow = false;
      object.userData.ownMaterial = true;
      const angle = Math.random() * Math.PI * 2;
      const speed = .5 + Math.random() * (kind === 'win' ? 2.6 : 1.5);
      const velocity = new THREE.Vector3(Math.cos(angle) * speed, .7 + Math.random() * 2.3, Math.sin(angle) * speed);
      bursts.push({ object, age: 0, life: kind === 'win' ? 2 : 1.25, motion: { velocity, spin: (Math.random() - .5) * 5 } });
    }
    for (let i = 0; i < 3; i++) {
      const surface = new THREE.MeshBasicMaterial({
        color: colors[(i * 2 + 2) % 6], transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide,
      });
      const object = ring(world, .35, .05, surface);
      object.position.set(position[0], position[1] + .08 + i * .03, position[2]);
      object.userData.ownMaterial = true;
      bursts.push({ object, age: -i * .1, life: kind === 'win' ? 1.65 : 1 });
    }
  }

  function update(dt: number, time: number, complete: boolean) {
    for (const { object, seed } of ambient) {
      object.position.y += dt * (complete ? .65 : .06);
      if (object.position.y > 4) object.position.y = -1;
      object.scale.setScalar(.75 + Math.sin(time + seed) * .2);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const { object, motion } = bursts[i];
      const age = bursts[i].age += dt;
      object.visible = age >= 0;
      if (age < 0) continue;
      const ratio = age / bursts[i].life;
      if (ratio >= 1) {
        world.remove(object);
        object.geometry.dispose();
        object.material.dispose();
        bursts.splice(i, 1);
        continue;
      }
      object.material.opacity = (1 - ratio) * (motion ? 1 : .8);
      if (motion) {
        motion.velocity.y -= dt * 1.6;
        object.position.addScaledVector(motion.velocity, dt);
        object.rotation.y += dt * motion.spin;
        object.rotation.x += dt * 2;
        object.scale.setScalar(Math.max(.1, 1 - ratio * .75));
      } else {
        object.scale.setScalar(1 + age * 5);
      }
    }
  }

  return { sparkle, update };
}
