import * as THREE from 'three';

export type Hit = { node: string; plate?: number } | { mechanism: number };
export type Mark = <T extends THREE.Object3D>(object: T, hit: Hit) => T;

export function createPicking(canvas: HTMLCanvasElement, camera: THREE.Camera) {
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const hits: THREE.Object3D[] = [];
  const targets = new Map<THREE.Object3D, Hit>();

  const mark: Mark = (object, hit) => {
    targets.set(object, hit);
    hits.push(object);
    return object;
  };

  function pick(event: PointerEvent): Hit | undefined {
    const bounds = canvas.getBoundingClientRect();
    mouse.set(
      (event.clientX - bounds.left) / bounds.width * 2 - 1,
      -(event.clientY - bounds.top) / bounds.height * 2 + 1,
    );
    ray.setFromCamera(mouse, camera);
    const intersection = ray.intersectObjects(hits, false)[0];
    return intersection && targets.get(intersection.object);
  }

  return { mark, pick };
}
