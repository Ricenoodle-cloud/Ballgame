import * as THREE from 'three';
import { mesh, ring } from './geometry.ts';

export function createTitleScene(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d5e3f7');
  scene.fog = new THREE.FogExp2('#d5e3f7', .016);
  const camera = new THREE.OrthographicCamera();
  const shrine = new THREE.Group();
  scene.add(shrine);
  const hemisphere = new THREE.HemisphereLight('#fff6eb', '#7775aa', 2.2);
  scene.add(hemisphere);
  const key = new THREE.DirectionalLight('#fff0ce', 3.55);
  key.position.set(-4, 9, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#a4caff', 2.2);
  rim.position.set(5, 2, -8);
  scene.add(rim);

  const stone = new THREE.MeshStandardMaterial({ color: '#c9d9ee', roughness: .78 });
  const edge = new THREE.MeshStandardMaterial({ color: '#7f8db7', roughness: .87, flatShading: true });
  const gold = new THREE.MeshBasicMaterial({ color: '#d7a45c' });
  const ornament = new THREE.MeshStandardMaterial({ color: '#fae0a7', emissive: '#a7784a', emissiveIntensity: .65 });
  const crystalMaterial = new THREE.MeshStandardMaterial({
    color: '#b7c9ff', emissive: '#a28bea', emissiveIntensity: .36, flatShading: true, roughness: .16, metalness: .18,
  });

  function island(x: number, z: number, height: number, size: number, central = false) {
    const group = new THREE.Group();
    group.position.set(x, height, z);
    group.rotation.y = .13 * x;
    shrine.add(group);
    mesh(new THREE.CylinderGeometry(size, size * .92, .28, 6), stone, group, 0, 0, 0);
    mesh(new THREE.CylinderGeometry(size * .93, size * .75, .22, 6), edge, group, 0, -.23, 0);
    mesh(new THREE.CylinderGeometry(size * .71, size * .14, size * .82, 6), edge, group, 0, -.48 - size * .33, 0);
    ring(group, size * (central ? .68 : .49), .16, gold);
    return group;
  }

  const base = island(.3, -.1, .25, 2.18, true);
  mesh(new THREE.CylinderGeometry(.7, .96, .22, 8), stone, base, 0, .24, 0);
  ring(base, 1.8, .16, gold);
  const crystal = mesh(new THREE.OctahedronGeometry(1.19), crystalMaterial, base, 0, 1.7, 0);
  crystal.scale.set(.79, 1.4, .79);
  const facets = new THREE.MeshStandardMaterial({
    color: '#e1d8ff', emissive: '#ac91da', emissiveIntensity: .26,
    roughness: .18, metalness: .22, flatShading: true,
  });
  for (const [x, z, height] of [[-.65, .9, .67], [.7, .74, .51], [.55, -.73, .8]]) {
    const shard = mesh(new THREE.ConeGeometry(.2, height, 5), facets, base, x, .28 + height / 2, z);
    shard.rotation.z = x * -.25;
  }
  const inner = new THREE.Group();
  base.add(inner);
  const upright = mesh(new THREE.TorusGeometry(1.68, .027, 6, 96), ornament, inner, 0, 1.48, 0);
  upright.rotation.set(.12, .34, 0);
  for (const [x, z, height, size] of [[-4.2, 2.9, -.8, .94], [-2.65, 2.25, -.49, .62], [-1.3, 1.95, -.24, .46],
    [2.6, -.65, -.1, .54], [3.75, -1.25, .22, .86], [4.4, -2.85, .46, 1.08], [-2.86, -2.65, .8, .78]]) {
    const tile = island(x, z, height, size);
    if (size > .77) mesh(new THREE.OctahedronGeometry(.22 * size), crystalMaterial, tile, 0, .45, 0);
  }

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 96;
  const ctx = glowCanvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  gradient.addColorStop(0, 'rgba(255,213,130,.45)');
  gradient.addColorStop(.42, 'rgba(229,171,81,.19)');
  gradient.addColorStop(1, 'rgba(198,149,71,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 96, 96);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glowCanvas), depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.position.set(.32, 1.82, -.42);
  halo.scale.set(8.7, 8.7, 1);
  shrine.add(halo);

  let seed = 337;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const stars = new Float32Array(630);
  for (let i = 0; i < stars.length; i += 3) {
    stars[i] = (random() - .5) * 43;
    stars[i + 1] = random() * 18 - 6;
    stars[i + 2] = (random() - .5) * 24 - 7;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  const constellations = new THREE.Points(starGeometry,
    new THREE.PointsMaterial({ color: '#706199', size: .045, transparent: true, opacity: .72 }));
  scene.add(constellations);

  let time = 0;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  return (dt: number) => {
    if (!motion.matches) time += dt;
    const aspect = innerWidth / innerHeight;
    const portrait = aspect < .84;
    const v = portrait ? 6.3 / Math.max(aspect, .45) * .67 : 6.25;
    const shift = portrait ? .02 : .465;
    const lift = portrait ? v * .29 : 0;
    camera.left = -v * aspect * (1 + shift);
    camera.right = v * aspect * (1 - shift);
    camera.top = v - lift;
    camera.bottom = -v - lift;
    camera.near = .1;
    camera.far = 85;
    camera.position.set(10.6, 8.7, 15.8);
    camera.lookAt(0, .75, 0);
    camera.updateProjectionMatrix();
    shrine.rotation.y = .17 + Math.sin(time * .17) * .14;
    shrine.position.y = Math.sin(time * .68) * .105;
    crystal.rotation.y = time * .38;
    crystal.position.y = 1.7 + Math.sin(time * 1.4) * .13;
    inner.rotation.y = time * -.13;
    constellations.rotation.y = time * .017;
    renderer.render(scene, camera);
  };
}
