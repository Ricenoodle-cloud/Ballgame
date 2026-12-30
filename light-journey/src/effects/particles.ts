import * as THREE from 'three';
import { ring } from '../scenes/geometry.ts';
import type { Position } from '../levels/types.ts';

type Spark = 'win' | 'collect' | 'mechanism';
const hues = ['#ffd699', '#ffe9c2', '#bfa8fa', '#9cddff', '#f9f4ff', '#e5cafd'].map(value => new THREE.Color(value));

export function buildEffects(world: THREE.Group, gold: THREE.Material, performance: boolean) {
  const layer = new THREE.Group();
  world.add(layer);
  const skyGeometry = new THREE.SphereGeometry(.018, 4, 4);
  const ambient = new THREE.InstancedMesh(skyGeometry, gold, 36);
  ambient.frustumCulled = false;
  layer.add(ambient);
  const stars = Array.from({ length: 36 }, () => ({
    x: (Math.random() - .5) * 16, y: Math.random() * 4 - 1, z: (Math.random() - .5) * 9, seed: Math.random() * 6,
  }));
  const ambientTransform = new THREE.Object3D();
  ambient.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const capacity = 144;
  const locations = new Float32Array(capacity * 3);
  const tints = new Float32Array(capacity * 3);
  const strengths = new Float32Array(capacity);
  const sizes = new Float32Array(capacity);
  const cloudGeometry = new THREE.BufferGeometry();
  for (const [key, buffer, width] of [
    ['position', locations, 3], ['tint', tints, 3], ['strength', strengths, 1], ['size', sizes, 1],
  ] as const) cloudGeometry.setAttribute(key, new THREE.BufferAttribute(buffer, width).setUsage(THREE.DynamicDrawUsage));

  const sparkMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { scalePx: { value: 1 } },
    vertexShader: `
      attribute vec3 tint;
      attribute float strength;
      attribute float size;
      uniform float scalePx;
      varying vec4 spark;
      void main() {
        spark = vec4(tint, strength);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(scalePx * size, 1.0, 12.0);
      }`,
    fragmentShader: `
      varying vec4 spark;
      void main() {
        vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
        float diamond = 1.0 - smoothstep(0.28, 1.12, p.x + p.y);
        gl_FragColor = vec4(spark.rgb, spark.a * diamond);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const cloud = new THREE.Points(cloudGeometry, sparkMaterial);
  cloud.frustumCulled = false;
  cloud.visible = false;
  layer.add(cloud);
  const motes = Array.from({ length: capacity }, () => ({ x: 0, y: 0, z: 0, age: 0, life: 0, vx: 0, vy: 0, vz: 0, size: 0 }));
  const ringSurface = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const ripples = Array.from({ length: 6 }, (_, i) => {
    const surface = ringSurface.clone();
    surface.color.copy(hues[i % hues.length]);
    const object = ring(layer, .35, 0, surface);
    object.visible = false;
    object.castShadow = false;
    return { object, age: 0, life: 0 };
  });
  ringSurface.dispose();
  let cursor = 0;
  let wave = 0;
  let active = false;

  function configure(value: boolean, pixelRatio = 1) {
    performance = value;
    sparkMaterial.uniforms.scalePx.value = pixelRatio;
    ambient.count = value ? 24 : 36;
  }
  configure(performance);

  function sparkle(position: Position, kind: Spark) {
    const count = kind === 'win' ? 100 : kind === 'collect' ? 52 : 28;
    const life = kind === 'win' ? 2.15 : 1.25;
    const max = performance ? Math.ceil(count * .6) : count;
    for (let i = 0; i < max; i++) {
      const index = cursor++ % capacity;
      const particle = motes[index];
      const angle = Math.random() * Math.PI * 2;
      const speed = .5 + Math.random() * (kind === 'win' ? 2.6 : 1.5);
      [particle.x, particle.y, particle.z] = position;
      particle.age = 0;
      particle.life = life;
      particle.vx = Math.cos(angle) * speed;
      particle.vy = .7 + Math.random() * 2.3;
      particle.vz = Math.sin(angle) * speed;
      particle.size = (kind === 'win' ? 5.5 : 3.1) + Math.random() * 2;
      hues[i % hues.length].toArray(tints, index * 3);
    }
    cloudGeometry.attributes.tint.needsUpdate = true;
    active = true;
    for (let i = 0; i < (performance ? 2 : 3); i++) {
      const ripple = ripples[wave++ % ripples.length];
      ripple.object.position.set(position[0], position[1] + .08 + i * .03, position[2]);
      ripple.object.visible = false;
      ripple.age = -i * .12;
      ripple.life = kind === 'win' ? 1.65 : 1;
    }
  }

  function update(dt: number, time: number, complete: boolean) {
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      star.y += dt * (complete ? .65 : .06);
      if (star.y > 4) star.y = -1;
      if (i >= ambient.count) continue;
      ambientTransform.position.set(star.x, star.y, star.z);
      ambientTransform.scale.setScalar(.75 + Math.sin(time + star.seed) * .2);
      ambientTransform.updateMatrix();
      ambient.setMatrixAt(i, ambientTransform.matrix);
    }
    ambient.instanceMatrix.needsUpdate = true;
    if (active) {
      let live = false;
      for (const [i, p] of motes.entries()) {
        p.age += dt;
        const ratio = p.age / p.life;
        if (!(ratio < 1)) { strengths[i] = 0; continue; }
        live = true;
        p.vy -= dt * 1.6;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        locations[i * 3] = p.x;
        locations[i * 3 + 1] = p.y;
        locations[i * 3 + 2] = p.z;
        sizes[i] = p.size * (1 - .7 * ratio);
        strengths[i] = Math.pow(1 - ratio, 1.3);
      }
      active = live;
      cloud.visible = live;
      for (const key of ['position', 'strength', 'size']) cloudGeometry.attributes[key].needsUpdate = true;
    }
    for (const ripple of ripples) {
      if (!ripple.life) continue;
      ripple.age += dt;
      if (ripple.age < 0) continue;
      const phase = ripple.age / ripple.life;
      ripple.object.visible = phase < 1;
      if (phase >= 1) ripple.life = 0;
      else {
        ripple.object.scale.setScalar(1 + ripple.age * 5);
        ripple.object.material.opacity = .8 * (1 - phase);
      }
    }
  }

  return { sparkle, update, configure, dispose() {
    layer.removeFromParent();
    ambient.dispose();
    skyGeometry.dispose();
    cloudGeometry.dispose();
    sparkMaterial.dispose();
    for (const { object } of ripples) {
      object.geometry.dispose();
      object.material.dispose();
    }
  } };
}
