import * as THREE from 'three';
import type { Level, LightColor } from '../levels/types.ts';
import { material, mesh, slopedRoad } from '../scenes/geometry.ts';
import type { Mark } from '../scenes/picking.ts';
import { gatePowered, optical, traceLight } from './optics.ts';

const colors: Record<LightColor, string> = {
  white: '#fff8e6', gold: '#fbbc57', blue: '#55bfe9', violet: '#ba78f5',
};

export function buildExpansion(world: THREE.Group, level: Level, mark: Mark, alreadyFound: boolean) {
  const sky = level.chapter === 'stars';
  const circuit = level.optics;
  const ports = new Map<string, THREE.Vector3>();
  const body = material(sky ? '#b291e9' : '#a6e6ff', sky ? '#7950a7' : '#5c9ba9');
  let owned = false;
  const own = <T extends THREE.Mesh>(part: T): T => { part.userData.ownMaterial = true; return part; };
  const ornament = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const part = mesh(geometry, body, world, x, y, z);
    part.castShadow = false;
    if (!owned) { owned = true; own(part); }
    return part;
  };

  const dials: { index: number; object: THREE.Mesh; device: typeof level.mechanisms[number] }[] = [];
  level.mechanisms.forEach((device, index) => {
    if (!optical(device)) return;
    const [x, y, z] = level.nodes[device.node];
    const column = level.mechanisms.slice(0, index).filter(other => optical(other) && other.node === device.node).length;
    const point = new THREE.Vector3(x + .28 - column * .68, y + 1.05 + .19 * column, z - .50 - .23 * column);
    ports.set(device.id, point);
    const base = ornament(new THREE.CylinderGeometry(.21, .28, .48, 6), point.x, y + .3, point.z);
    const surface = new THREE.MeshStandardMaterial({
      color: device.type === 'mirror' ? '#c8eef7' : device.type === 'filter' ? '#aa7de2' : '#67b8dd',
      metalness: .25, roughness: .16, emissive: '#adb8f9', emissiveIntensity: .38,
      transparent: device.type !== 'mirror', opacity: .76,
    });
    const geometry = device.type === 'mirror' ? new THREE.BoxGeometry(.66, .69, .09) :
      device.type === 'prism' ? new THREE.CylinderGeometry(0, .48, .68, 3) : new THREE.BoxGeometry(.47, .70, .12);
    const object = own(mesh(geometry, surface, world, ...point.toArray()));
    object.castShadow = false;
    mark(base, { mechanism: index });
    mark(object, { mechanism: index });
    dials.push({ index, object, device });
  });
  for (const source of circuit?.sources ?? []) {
    const [x, y, z] = level.nodes[source.node];
    const point = new THREE.Vector3(x - .19, y + 1.26, z + .55);
    ports.set(source.id, point);
    ornament(new THREE.OctahedronGeometry(.2), ...point.toArray());
  }

  const receivers = (circuit?.receivers ?? []).map(receiver => {
    const [x, y, z] = level.nodes[receiver.node];
    const point = new THREE.Vector3(x + .62, y + 1.03, z - .39);
    ports.set(receiver.id, point);
    const color = colors[receiver.color];
    const gem = own(mesh(new THREE.IcosahedronGeometry(.22), material(color, color), world, ...point.toArray()));
    gem.castShadow = false;
    return { id: receiver.id, gem };
  });

  const gates = (circuit?.gates ?? []).map(gate => {
    const [a, b] = gate.edge;
    const path = own(slopedRoad(world, level.nodes[a], level.nodes[b], material(sky ? '#e2bea0' : '#a7d9df', '#d9b989')));
    const [x, y, z] = path.position.toArray();
    const sign = ornament(new THREE.TorusGeometry(.29, .025, 5, 20), x, y + .64, z);
    sign.rotation.y = Math.atan2(level.nodes[b][0] - level.nodes[a][0], level.nodes[b][2] - level.nodes[a][2]);
    return { gate, path, sign };
  });

  const rayCount = (circuit?.sources.length ?? 0) +
    dials.reduce((sum, dial) => sum + (optical(dial.device) ? dial.device.states.flatMap(state => state.rays).length : 0), 0);
  const rays = Array.from({ length: rayCount }, () => {
    const part = own(mesh(new THREE.CylinderGeometry(.032, .032, 1, 7),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .84, depthWrite: false }), world));
    part.castShadow = false;
    part.visible = false;
    return part;
  });

  const [sx, sy, sz] = level.nodes[level.start];
  const [gx, gy, gz] = level.nodes[level.goal];
  for (let i = 0; i < 12; i++) {
    const phase = i * Math.PI / 6;
    const x = (sx + gx) / 2 + Math.cos(phase) * (Math.abs(sx - gx) / 2 + 2.4);
    const z = (sz + gz) / 2 + Math.sin(phase) * (Math.abs(sz - gz) / 2 + 4.7);
    const jewel = ornament(sky ? new THREE.OctahedronGeometry(.08 + i % 3 * .04) : new THREE.ConeGeometry(.3, .9, 5),
      x, sy - 2.3 + i % 4 * .38, z);
    jewel.rotation.z = phase;
  }
  const crystal = level.crystal ? (() => {
    const [x, y, z] = level.nodes[level.crystal];
    const part = own(mesh(new THREE.OctahedronGeometry(.24), material('#caa9ff', '#dac1ff'), world, x, y + .65, z));
    return { part, y };
  })() : undefined;

  const towers = level.finale ? Array.from({ length: 7 }, (_, i) => {
    const angle = i * Math.PI * 2 / 7;
    const radius = i % 2 ? 2.25 : 3.15;
    const x = gx + Math.cos(angle) * radius;
    const z = gz + Math.sin(angle) * radius;
    const shaft = own(mesh(new THREE.CylinderGeometry(.23, .48, 2.5 + i * .45, 5),
      material('#ddd5ff', '#ffc677'), world, x, gy + .7 + i * .19, z));
    const crown = ornament(new THREE.OctahedronGeometry(.30), x, gy + 2.1 + i * .41, z);
    return { shaft, crown, height: crown.position.y };
  }) : [];
  const finalRings = level.finale ? Array.from({ length: 3 }, (_, i) => {
    const ring = own(mesh(new THREE.TorusGeometry(2.15 + i * .35, .025, 6, 64),
      new THREE.MeshBasicMaterial({ color: '#ffdf92', transparent: true, opacity: 0, depthWrite: false }),
      world, gx, gy + 3.2 + i * .65, gz));
    return ring;
  }) : [];

  const links = level.finale ? (() => {
    const coordinates = towers.flatMap(({ crown }, index) => {
      const next = towers[(index + 1) % towers.length].crown.position;
      return [...crown.position.toArray(), ...next.toArray()];
    });
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
    const light = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: '#f3cb8b', transparent: true, opacity: 0, depthWrite: false,
    }));
    light.userData.ownMaterial = true;
    world.add(light);
    return light;
  })() : undefined;

  let previous = '';
  let lastTime = 0;
  const angles = new Map<number, number>();
  const up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();
  return (states: readonly number[], time: number, found: boolean, finaleClock: number, traveling?: number) => {
    const dt = Math.min(time - lastTime, .05);
    lastTime = time;
    const signature = states.join(',') + '|' + traveling;
    if (signature !== previous) {
      previous = signature;
      const light = traceLight(level, states);
      receivers.forEach(({ id, gem }) => { gem.material.emissiveIntensity = light.lit.has(id) ? 2.1 : .08; });
      gates.forEach(({ gate, path, sign }) => {
        path.visible = gatePowered(level, gate, light.lit, states, traveling);
        sign.visible = !path.visible;
      });
      rays.forEach((ray, i) => {
        const beam = light.beams[i];
        ray.visible = Boolean(beam);
        if (!beam) return;
        const from = ports.get(beam.from)!;
        const to = ports.get(beam.to)!;
        direction.subVectors(to, from);
        ray.position.copy(from).lerp(to, .5);
        ray.scale.y = direction.length();
        ray.quaternion.setFromUnitVectors(up, direction.normalize());
        ray.material.color.set(colors[beam.color]);
      });
      dials.forEach(({ index, object, device }) => {
        if (!optical(device)) return;
        const out = device.states[states[index]].rays[0];
        const target = out && ports.get(out.to);
        const angle = target ? Math.atan2(target.x - object.position.x, target.z - object.position.z) : -.75;
        if (!angles.has(index)) object.rotation.y = angle;
        angles.set(index, angle);
      });
    }
    for (const { index, object } of dials) object.rotation.y = THREE.MathUtils.damp(object.rotation.y, angles.get(index) ?? 0, 12, dt);
    if (crystal) {
      crystal.part.visible = !alreadyFound && !found;
      crystal.part.rotation.y = time * 1.1;
      crystal.part.position.y = crystal.y + .66 + Math.sin(time * 2.5) * .105;
    }
    towers.forEach(({ shaft, crown, height }, i) => {
      const phase = THREE.MathUtils.smoothstep(finaleClock, i * .19, .57 + i * .19);
      shaft.material.emissiveIntensity = .14 + phase * 1.32;
      crown.position.y = height + phase * .48;
      crown.rotation.y = phase * time;
    });
    if (links) links.material.opacity = THREE.MathUtils.smoothstep(finaleClock, 1.55, 2.75) * .78;
    finalRings.forEach((ring, i) => {
      ring.rotation.set(Math.PI / 2 + i * .18, 0, time * (.5 - i * .13));
      ring.material.opacity = THREE.MathUtils.smoothstep(finaleClock, i * .25, .8 + i * .25) * .76;
    });
  };
}
