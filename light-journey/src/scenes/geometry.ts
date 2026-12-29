import * as THREE from 'three';
import type { Position } from '../levels/types.ts';

export function material(color: THREE.ColorRepresentation, emissive: THREE.ColorRepresentation = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness: .75, emissive, emissiveIntensity: .4 });
}

export function mesh<G extends THREE.BufferGeometry, M extends THREE.Material>(
  geometry: G, surface: M, parent: THREE.Object3D, x = 0, y = 0, z = 0,
): THREE.Mesh<G, M> {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

export function box<M extends THREE.Material>(parent: THREE.Object3D, x: number, y: number, z: number,
  w: number, h: number, d: number, surface: M) {
  return mesh(new THREE.BoxGeometry(w, h, d), surface, parent, x, y, z);
}

export function ring<M extends THREE.Material>(parent: THREE.Object3D, radius: number, y: number,
  surface: M, start = 0, length = Math.PI * 2) {
  const object = mesh(new THREE.TorusGeometry(radius, .02, 6, 56, length), surface, parent, 0, y, 0);
  object.rotation.x = -Math.PI / 2;
  object.rotation.z = start;
  return object;
}

export function road(parent: THREE.Object3D, a: Position, b: Position, surface: THREE.Material) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const mid = start.clone().add(end).multiplyScalar(.5);
  const object = box(parent, mid.x, mid.y - .14, mid.z, 1.05, .25, start.distanceTo(end), surface);
  object.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
  return object;
}

export function createPalette() {
  return {
    cream: material('#f6f0df'),
    blue: material('#bbd5d8'),
    mint: material('#bad6c9'),
    purple: material('#c7bfd8'),
    gold: material('#fff5bd', '#ffe89a'),
    dark: material('#7b989c'),
  };
}
export type Palette = ReturnType<typeof createPalette>;

export function slopedRoad<M extends THREE.Material>(parent: THREE.Object3D, a: Position, b: Position, surface: M) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const direction = end.clone().sub(start);
  const mid = start.clone().lerp(end, .5);
  const deck = box(parent, mid.x, mid.y - .16, mid.z, .98, .24, direction.length(), surface);
  deck.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize());
  return deck;
}
