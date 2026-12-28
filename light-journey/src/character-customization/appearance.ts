import * as THREE from 'three';
import { productAt } from '../shop/catalog.ts';
import type { Product } from '../shop/catalog.ts';
import { createTrail } from './trail.ts';
import type { Equipment } from './loadout.ts';

type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

function disposeAdornment(group: THREE.Group) {
  const materials = new Set<THREE.Material>();
  group.traverse(node => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      materials.add(node.material);
    }
  });
  for (const material of materials) material.dispose();
  group.removeFromParent();
}

function decorate(product: Product) {
  const { appearance, preview } = product;
  const group = new THREE.Group();
  const surface = new THREE.MeshStandardMaterial({
    color: preview.highlight, emissive: preview.tint, emissiveIntensity: .45,
    metalness: .15, roughness: .34,
  });
  const add = (geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0) => {
    const part = new THREE.Mesh(geometry, surface);
    part.position.set(x, y, z);
    group.add(part);
    return part;
  };
  const gem = (size: number, x = 0, y = 0, z = 0) => add(new THREE.OctahedronGeometry(size), x, y, z);
  const petals = (count: number, radius: number, size: number) => {
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      gem(size, Math.cos(angle) * radius, Math.sin(angle) * radius).rotation.z = angle;
    }
  };
  const arc = (radius: number, width: number, angle = Math.PI * 2) =>
    add(new THREE.TorusGeometry(radius, width, 5, 36, angle));
  if (appearance.slot === 'head' || appearance.slot === 'body') {
    switch (appearance.shape) {
      case 'star': petals(5, .058, .048); gem(.06); break;
      case 'flower': petals(5, .069, .043); gem(.036, 0, 0, .034); break;
      case 'moon': arc(.095, .022, Math.PI * 1.42).rotation.z = -.7; gem(.028, .045, .042); break;
      case 'wings':
        for (const side of [-1, 1]) {
          for (const layer of [0, 1]) {
            const plume = gem(.093, side * (.18 + layer * .047), layer * -.058, -.09);
            plume.scale.set(1.55, .48, .45);
            plume.rotation.z = side * (.52 - layer * .25);
          }
        }
        break;
      case 'bud': gem(.079).scale.set(.72, 1, .5); gem(.038, .052, .036); break;
      case 'crest': arc(.069, .013).rotation.z = Math.PI / 4; gem(.062).scale.z = .42; break;
      case 'constellation': gem(.047); gem(.031, -.075, .064); gem(.025, .074, -.027); break;
    }
    group.position.set(0, appearance.slot === 'head' ? 1.12 : .55, appearance.slot === 'head' ? .11 : .19);
  } else if (appearance.slot === 'halo') {
    if (appearance.shape === 'moon') {
      arc(.45, .016, Math.PI * 1.45);
      arc(.52, .009, Math.PI * .85).rotation.z = 1.4;
    } else {
      arc(.42, .011);
      if (appearance.shape === 'flower') petals(7, .43, .043);
      else if (appearance.shape === 'star') petals(4, .46, .039);
      else arc(.55, .009).rotation.y = appearance.shape === 'orbit' ? .29 : .045;
    }
    group.position.y = .21;
    group.rotation.x = -Math.PI / 2;
  } else if (appearance.slot === 'theme') {
    const clasp = arc(.13, .013, Math.PI * 1.6);
    clasp.rotation.x = .44;
    gem(.058, 0, -.068, .023);
    group.position.set(0, .68, .155);
  }
  return group;
}

export function createAppearance(actor: THREE.Group, body: THREE.Group, surfaces: readonly Surface[]) {
  const defaults = surfaces.map(surface => surface.material);
  let materials: THREE.MeshStandardMaterial[] | undefined;
  let trail: ReturnType<typeof createTrail> | undefined;
  let equipped: Equipment = {};
  let effects = true;
  let blend = 1;
  const accents: Partial<Record<'head' | 'body' | 'halo' | 'theme', THREE.Group>> = {};
  const from: THREE.Color[] = [];
  const target: THREE.Color[] = [];
  const sourceMaterial = new THREE.Color();
  let targetProduct: Product | undefined;
  let spin = 0;

  function apply(next: Equipment, enabled: boolean, smooth = false) {
    const same = Object.keys({ ...equipped, ...next }).every(key => {
      const slot = key as keyof Equipment;
      return equipped[slot] === next[slot];
    });
    if (same && enabled === effects) return;
    for (const slot of ['head', 'body', 'halo', 'theme'] as const) {
      if (next[slot] === equipped[slot] && (slot !== 'halo' || enabled === effects)) continue;
      if (accents[slot]) disposeAdornment(accents[slot]);
      delete accents[slot];
      const product = next[slot] ? productAt(next[slot]) : undefined;
      if (!product || (slot === 'halo' && !enabled)) continue;
      const decoration = decorate(product);
      decoration.scale.setScalar(smooth ? .74 : 1);
      accents[slot] = decoration;
      (slot === 'halo' ? actor : body).add(decoration);
    }
    if (next.trail !== equipped.trail || enabled !== effects) {
      const product = enabled && next.trail ? productAt(next.trail) : undefined;
      if (product && !trail) trail = createTrail(actor.parent as THREE.Group);
      trail?.configure(product);
    }
    if (next.skin !== equipped.skin || next.theme !== equipped.theme) {
      const id = next.skin ?? next.theme;
      targetProduct = id ? productAt(id) : undefined;
      materials ??= defaults.map(material => material.clone());
      for (const [index, surface] of surfaces.entries()) {
        const base = defaults[index];
        const material = materials[index];
        from[index] = surface.material.color.clone();
        const tint = targetProduct?.preview[index === 0 ? 'tint' : 'highlight'];
        target[index] = tint ? new THREE.Color(tint) : base.color.clone();
        material.copy(base);
        if (tint) {
          material.emissive.copy(sourceMaterial.set(tint));
          const look = targetProduct?.appearance;
          material.emissiveIntensity = look?.slot === 'skin' && look.finish === 'cosmic' ? .23 : .12;
          material.roughness = look?.slot === 'skin' && look.finish === 'glass' ? .19 : .48;
          material.metalness = look?.slot === 'skin' && look.finish === 'glass' ? .36 : .12;
        }
        surface.material = material;
      }
      blend = 0;
      tintTo(smooth ? 0 : 1);
    }
    equipped = next;
    effects = enabled;
  }

  function tintTo(value: number) {
    blend = value;
    if (!materials) return;
    for (const [index, surface] of surfaces.entries()) {
      materials[index].color.lerpColors(from[index], target[index], value);
      if (value === 1 && !targetProduct) surface.material = defaults[index];
    }
  }

  function tick(dt: number, moving: boolean) {
    if (blend < 1) tintTo(Math.min(1, blend + dt * 3.8));
    for (const group of Object.values(accents)) {
      if (group.scale.x < 1) group.scale.setScalar(Math.min(1, group.scale.x + dt * .95));
    }
    if (accents.halo) {
      spin += dt * .64;
      accents.halo.rotation.z = spin;
    }
    trail?.update(actor.position, moving, dt);
  }

  return {
    apply, tick,
    relocate(parent: THREE.Group) {
      parent.add(actor);
      if (trail) {
        parent.add(trail.cloud);
        trail.clear();
      }
    },
    clearTrail() { trail?.clear(); },
    inspect() {
      const inspectAnchor = (group?: THREE.Group) => group?.getWorldPosition(new THREE.Vector3()).toArray();
      return {
        equipped: { ...equipped }, effects, actor: inspectAnchor(actor),
        robe: surfaces[0].material.color.getHexString(), head: inspectAnchor(accents.head),
        body: inspectAnchor(accents.body), halo: inspectAnchor(accents.halo),
        particles: trail?.live ?? 0,
      };
    },
    dispose() {
      for (const group of Object.values(accents)) disposeAdornment(group);
      materials?.forEach(material => material.dispose());
      trail?.dispose();
    },
  };
}
