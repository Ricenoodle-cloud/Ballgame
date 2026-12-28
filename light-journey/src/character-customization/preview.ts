import * as THREE from 'three';
import { buildPlayer } from '../characters/player.ts';
import type { Position } from '../levels/types.ts';
import { createPalette } from '../scenes/geometry.ts';
import type { Equipment } from './loadout.ts';

export function createAvatarPreview(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.className = 'avatar-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new THREE.Scene();
  const world = new THREE.Group();
  scene.add(world, new THREE.HemisphereLight('#fff5ed', '#9589b7', 2.8));
  const key = new THREE.DirectionalLight('#fff0d7', 3);
  key.position.set(2, 4, 3);
  const rim = new THREE.DirectionalLight('#adcfff', 2);
  rim.position.set(-3, 2, -3);
  scene.add(key, rim);

  const stone = new THREE.MeshStandardMaterial({ color: '#b5acd0', metalness: .1, roughness: .6 });
  const gilding = new THREE.MeshBasicMaterial({ color: '#e4c595', transparent: true, opacity: .72 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.13, .96, .14, 8), stone);
  base.position.y = -.085;
  world.add(base);
  for (const radius of [1.19, 1.31]) {
    const border = new THREE.Mesh(new THREE.TorusGeometry(radius, .008, 5, 64), gilding);
    border.rotation.x = -Math.PI / 2;
    border.position.y = -.04;
    world.add(border);
  }
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.035 + .01 * (i % 3)), gilding);
    crystal.position.set(Math.cos(angle) * 1.3, .16 + (i % 2) * .18, Math.sin(angle) * 1.3);
    world.add(crystal);
  }
  const palette = createPalette();
  const player = buildPlayer(world, palette, [0, 0, 0]);
  const camera = new THREE.OrthographicCamera();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const route: Position[] = Array.from({ length: 10 }, (_, i) => [
    Math.sin(i * Math.PI / 5) * .61, 0, Math.cos(i * Math.PI / 5) * .61,
  ]);
  let stop = 0;
  let angle = .22;
  let clock = 0;
  let walking = false;
  let hasTrail = false;
  let drag: { id: number; x: number } | undefined;

  function resize() {
    const width = Math.max(host.clientWidth, 1);
    const height = Math.max(host.clientHeight, 1);
    const vertical = Math.max(1.35, 1.47 * height / width);
    camera.left = -vertical * width / height;
    camera.right = -camera.left;
    camera.top = vertical;
    camera.bottom = -vertical;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const signal = new AbortController();
  host.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target !== canvas) return;
    drag = { id: event.pointerId, x: event.clientX };
    host.setPointerCapture(event.pointerId);
  }, { signal: signal.signal });
  host.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    angle -= (event.clientX - drag.x) * .012;
    drag.x = event.clientX;
  }, { signal: signal.signal });
  host.addEventListener('lostpointercapture', () => { drag = undefined; }, { signal: signal.signal });
  return {
    apply(equipment: Equipment, enabled: boolean) {
      player.appearance.apply(equipment, enabled, !motion.matches);
      hasTrail = !!equipment.trail && enabled;
    },
    rotate(direction: number) { angle += direction * Math.PI / 5; },
    walk(enabled: boolean) {
      walking = enabled;
      stop = 0;
      player.reset(world, [0, 0, 0]);
    },
    tick(dt: number) {
      clock += dt;
      if (!motion.matches && !drag && !walking) angle += dt * .27;
      if (walking) {
        player.walk({ player: '', route: ['next'], moving: true }, () => route[stop], dt * .54,
          () => {}, () => { stop = (stop + 1) % route.length; });
      }
      player.animate(walking, motion.matches && !walking ? 0 : clock);
      player.appearance.tick(dt, walking && hasTrail);
      camera.position.set(Math.sin(angle) * 4, 2.15, Math.cos(angle) * 4);
      camera.lookAt(0, .47, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      signal.abort();
      observer.disconnect();
      player.appearance.dispose();
      world.traverse(node => { if (node instanceof THREE.Mesh) node.geometry.dispose(); });
      for (const material of [...Object.values(palette), stone, gilding]) material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
