import * as THREE from 'three';
import type { Product } from '../shop/catalog.ts';

export const TRAIL_CAPACITY = 56;

export function createTrail(parent: THREE.Group) {
  const positions = new Float32Array(TRAIL_CAPACITY * 3);
  const colors = new Float32Array(TRAIL_CAPACITY * 3);
  const opacity = new Float32Array(TRAIL_CAPACITY);
  const lives = new Float32Array(TRAIL_CAPACITY);
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, size] of [['position', positions, 3], ['tint', colors, 3], ['fade', opacity, 1]] as const) {
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage));
  }
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { style: { value: 0 } },
    vertexShader: `
      attribute float fade;
      attribute vec3 tint;
      varying vec4 light;
      uniform float style;
      void main() {
        light = vec4(tint, fade);
        vec4 view = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = (style == 3. ? 3.5 : 7.) * (.45 + fade);
      }`,
    fragmentShader: `
      varying vec4 light;
      uniform float style;
      void main() {
        vec2 p = abs(gl_PointCoord - .5) * 2.;
        float radius = style == 0. ? p.x + p.y : length(p);
        float alpha = (1. - smoothstep(.15, 1., radius)) * light.a;
        gl_FragColor = vec4(light.rgb, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  parent.add(cloud);
  const tint = new THREE.Color();
  const highlight = new THREE.Color();
  const color = new THREE.Color();
  let cursor = 0;
  let interval = 0;
  let live = 0;
  let mode = 0;
  let product: Product | undefined;

  function clear() {
    lives.fill(0);
    opacity.fill(0);
    geometry.attributes.fade.needsUpdate = true;
    live = 0;
    interval = 0;
    cloud.visible = false;
  }

  function configure(next: Product | undefined) {
    product = next;
    clear();
    if (next?.appearance.slot !== 'trail') return;
    tint.set(next.preview.tint);
    highlight.set(next.preview.highlight);
    mode = ['spark', 'comet', 'rainbow', 'dust'].indexOf(next.appearance.shape);
    material.uniforms.style.value = mode;
  }

  function update(position: THREE.Vector3, moving: boolean, dt: number) {
    if (!product || (!moving && !live)) return;
    interval = Math.max(0, interval - dt);
    if (moving && interval === 0) {
      interval = mode === 3 ? .025 : .045;
      for (let i = 0; i < 2; i++) {
        const index = cursor++ % TRAIL_CAPACITY;
        const offset = cursor * 2.39996;
        positions.set([position.x + Math.cos(offset) * .17, position.y + .32 + i * .19,
          position.z + Math.sin(offset) * .17], index * 3);
        if (mode === 2) color.setHSL((cursor * .079) % 1, .62, .73);
        else color.copy(tint).lerp(highlight, i ? .82 : .35);
        color.toArray(colors, index * 3);
        lives[index] = .62 + i * .18;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.tint.needsUpdate = true;
    }
    live = 0;
    for (let i = 0; i < TRAIL_CAPACITY; i++) {
      lives[i] = Math.max(0, lives[i] - dt);
      opacity[i] = lives[i] * lives[i];
      if (lives[i] > 0) live++;
    }
    geometry.attributes.fade.needsUpdate = true;
    cloud.visible = live > 0;
  }

  return { cloud, configure, clear, update, get live() { return live; }, dispose() {
    cloud.removeFromParent();
    geometry.dispose();
    material.dispose();
  } };
}
