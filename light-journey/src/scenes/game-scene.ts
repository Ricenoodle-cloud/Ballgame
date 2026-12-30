import * as THREE from 'three';
import { buildPlayer } from '../characters/player.ts';
import { buildEffects } from '../effects/particles.ts';
import type { Equipment } from '../character-customization/loadout.ts';
import type { Level, Position } from '../levels/types.ts';
import type { MechanismTransition } from '../mechanisms/rules.ts';
import { buildMechanisms, nodePosition } from '../mechanisms/visuals.ts';
import { box, createPalette, mesh, ring, road, slopedRoad } from './geometry.ts';
import { createPicking } from './picking.ts';
import type { Hit, Mark } from './picking.ts';
import { buildExpansion } from '../mechanisms/expansion-visuals.ts';
import { optical } from '../mechanisms/optics.ts';
import { createTitleScene } from './start-scene.ts';

interface SceneFrame {
  readonly level: Level;
  readonly states: readonly number[];
  readonly rotating: Readonly<MechanismTransition> | null;
  readonly collected: ReadonlySet<string>;
  readonly player: string;
  readonly route: readonly string[];
  readonly moving: boolean;
  readonly clock: number;
  readonly complete: boolean;
  readonly foundCrystal: boolean;
}
type Spark = Parameters<ReturnType<typeof buildEffects>['sparkle']>[1];

export function createGameScene(onHit: (hit: Hit | undefined) => void) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8e9e7');
  scene.fog = new THREE.Fog('#e8e9e7', 28, 65);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  let renderTitle: ReturnType<typeof createTitleScene> | undefined;
  document.body.prepend(canvas);
  const camera = new THREE.OrthographicCamera();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9ca7bb, 2.5));
  const sun = new THREE.DirectionalLight(0xfff9e9, 3);
  sun.position.set(-5, 15, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
  sun.shadow.normalBias = .035;
  scene.add(sun);

  const palette = createPalette();
  const { cream, blue, mint, gold } = palette;
  const center = new THREE.Vector3();
  let world: THREE.Group | undefined;
  let picking = createPicking(canvas, camera);
  let player: ReturnType<typeof buildPlayer>;
  let effects: ReturnType<typeof buildEffects>;
  let updateMechanisms: ReturnType<typeof buildMechanisms>;
  let lamp: THREE.PointLight;
  let time = 0;
  let area = 8.5;
  let expansion: ReturnType<typeof buildExpansion> | undefined;
  let deny = 0;
  let lowQuality = false;
  let needsFrame = true;
  let menuTime = 0;
  const eyeOffset = new THREE.Vector3();
  const finaleBlue = new THREE.Color('#cae4ff');

  function resize() {
    const aspect = innerWidth / innerHeight;
    const v = aspect < 1 ? Math.max(9, area) / aspect : area;
    camera.left = -v * aspect;
    camera.right = v * aspect;
    camera.top = v;
    camera.bottom = -v;
    camera.near = .1;
    camera.far = 100;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    needsFrame = true;
  }
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointermove', event => {
    canvas.style.cursor = picking.pick(event) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.button === 0) onHit(picking.pick(event));
  });

  const pos = (state: SceneFrame, id: string): Position => nodePosition(state.level, id, state);

  function buildGoal(parent: THREE.Group, level: Level, mark: Mark): THREE.PointLight {
    const goal = new THREE.Group();
    goal.position.set(...level.nodes[level.goal]);
    parent.add(goal);
    for (const x of [-.6, .6]) mark(box(goal, x, .72, 0, .18, 1.45, .23, gold), { node: level.goal });
    mark(mesh(new THREE.TorusGeometry(.6, .095, 8, 28, Math.PI), gold, goal, 0, 1.43, 0), { node: level.goal });
    const glass = new THREE.MeshBasicMaterial({
      color: '#fff5c9', transparent: true, opacity: .15, side: THREE.DoubleSide, depthWrite: false,
    });
    const pane = mark(mesh(new THREE.PlaneGeometry(1.05, 1.45), glass, goal, 0, .79, 0), { node: level.goal });
    pane.userData.ownMaterial = true;
    const light = new THREE.PointLight('#ffe6aa', 3, 4);
    light.position.y = 1;
    goal.add(light);
    return light;
  }

  function load(state: SceneFrame, crystalSaved = false) {
    if (world) {
      effects.dispose();
      player.actor.removeFromParent();
      scene.remove(world);
      world.traverse(object => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
        object.geometry.dispose();
        if (object.userData.ownMaterial) (object.material as THREE.Material).dispose();
      });
    }
    const level = state.level;
    const group = new THREE.Group();
    world = group;
    scene.add(group);
    picking = createPicking(canvas, camera);
    const { mark } = picking;
    deny = 0;

    for (const [id, coordinates] of Object.entries(level.nodes)) {
      if (level.mechanisms.some(device => 'node' in device && !optical(device) && device.node === id)) continue;
      const tile = new THREE.Group();
      tile.position.set(...coordinates);
      group.add(tile);
      mark(box(tile, 0, -.27, 0, 1.45, .5, 1.45, id === level.goal ? mint : cream), { node: id });
      box(tile, 0, -.59, 0, 1.3, .16, 1.3, blue);
      ring(tile, .15, .015, gold);
    }
    for (const [a, b] of level.edges) {
      if (level.chapter) slopedRoad(group, level.nodes[a], level.nodes[b], cream);
      else mark(road(group, level.nodes[a], level.nodes[b], cream), { node: b });
    }
    updateMechanisms = buildMechanisms(group, level, palette, mark);
    lamp = buildGoal(group, level, mark);
    expansion = level.chapter ? buildExpansion(group, level, mark, crystalSaved) : undefined;
    scene.background = new THREE.Color(level.chapter === 'stars' ? '#282c53' : level.chapter ? '#dfe7ee' : '#e8e9e7');
    const fogColor = level.chapter === 'stars' ? '#32355b' : level.chapter ? '#dfe7ee' : '#e8e9e7';
    scene.fog = new THREE.Fog(fogColor, level.finale ? 38 : 28, level.finale ? 88 : 65);
    sun.color.set(level.chapter === 'stars' ? '#fff2d7' : level.chapter ? '#f4f6ff' : '#fff9e9');
    sun.intensity = level.chapter ? 2.62 : 3;
    area = level.finale ? 13.7 : level.chapter ? 9.9 : 8.5;
    if (player) player.reset(group, pos(state, state.player));
    else player = buildPlayer(group, palette, pos(state, state.player));
    effects = buildEffects(group, gold, lowQuality);
    effects.configure(lowQuality, renderer.getPixelRatio());
    effects.update(0, time, false);

    const points = Object.values(level.nodes);
    const xs = points.map(point => point[0]);
    const zs = points.map(point => point[2]);
    center.set((Math.min(...xs) + Math.max(...xs)) / 2, .5, (Math.min(...zs) + Math.max(...zs)) / 2);
    camera.position.copy(center).add(new THREE.Vector3(12, 15, 18));
    camera.lookAt(center);
    resize();
    updateMechanisms(state, 1, time);
    expansion?.(state.states, time, state.foundCrystal, 0);
  }

  function tick(state: SceneFrame, dt: number, onStep: () => void, onArrival: () => void) {
    time += dt;
    player.walk(state, node => pos(state, node), dt, onStep, onArrival);
    player.animate(state.moving, time);
    player.appearance.tick(dt, state.moving);
    updateMechanisms(state, dt, time);
    const rotation = state.rotating?.i;
    const ferry = rotation !== undefined && state.level.mechanisms[rotation].type === 'platform' ? rotation : undefined;
    expansion?.(state.states, time, state.foundCrystal, state.complete ? state.clock : 0, ferry);
    deny = Math.max(0, deny - dt);
    const amplitude = deny * .32;
    eyeOffset.set(12 + Math.sin(time * 91) * amplitude, 15 + Math.cos(time * 77) * amplitude, 18);
    camera.position.copy(center).add(eyeOffset);
    if (state.level.finale && state.complete) {
      const reveal = THREE.MathUtils.smoothstep(state.clock, .2, 2.8);
      camera.position.add(eyeOffset.set(3 * reveal, 1.8 * reveal, -3.8 * reveal));
    }
    camera.lookAt(center);
    effects.update(dt, time, state.complete);
  }

  function showCompletion(state: SceneFrame) {
    player.rise(pos(state, state.player)[1] + Math.sin(Math.min(state.clock, 1.5) / 1.5 * Math.PI / 2) * .7);
    lamp.intensity = 9 + Math.sin(time * 7) * 2;
    if (state.level.finale) {
      lamp.color.set('#ffd491').lerp(finaleBlue, THREE.MathUtils.smoothstep(state.clock, .45, 2.55));
    } else lamp.color.setHSL((time * .18) % 1, .65, .7);
  }

  return {
    load, tick, pos, showCompletion,
    setAppearance(equipment: Equipment, effects: boolean) {
      player.appearance.apply(equipment, effects);
      needsFrame = true;
    },
    inspectAppearance: () => player.appearance.inspect(),
    render(active: boolean) {
      if (active || needsFrame) renderer.render(scene, camera);
      needsFrame = false;
      menuTime = 0;
    },
    renderMenu(dt: number) {
      menuTime += dt;
      if (!renderTitle || menuTime >= 1 / 30) {
        renderTitle ??= createTitleScene(renderer);
        renderTitle(menuTime);
        needsFrame = true;
        menuTime = 0;
      }
    },
    inspectRenderer: () => ({
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    }),
    shake: () => { deny = .35; },
    sparkle: (position: Position, kind: Spark) => effects.sparkle(position, kind),
    winSparkle() {
      const [x, y, z] = player.position();
      effects.sparkle([x, y + .6, z], 'win');
    },
    setQuality(quality: 'standard' | 'performance') {
      const standard = quality === 'standard';
      lowQuality = !standard;
      renderer.setPixelRatio(standard ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1) * .85);
      effects?.configure(lowQuality, renderer.getPixelRatio());
      const shadowSize = standard ? 2048 : 1024;
      if (sun.shadow.mapSize.x !== shadowSize) {
        sun.shadow.mapSize.set(shadowSize, shadowSize);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.needsUpdate = true;
      }
      resize();
    },
    project(state: SceneFrame, id: string) {
      const p = new THREE.Vector3(...pos(state, id)).project(camera);
      return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
    },
  };
}
