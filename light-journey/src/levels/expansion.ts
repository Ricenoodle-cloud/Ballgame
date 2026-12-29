import type { BeamRoute, Bridge, Edge, Level, Lift, LightPlate, MovingPlatform, OpticalDevice, Position } from './types.ts';

const N = (x: number, z: number, y = 0): Position => [x, y, z];
const optic = (type: OpticalDevice['type'], id: string, node: string, label: string,
  ...positions: [string, BeamRoute[]][]): OpticalDevice => ({
  type, id, node, label, initial: 0,
  states: positions.map(([label, rays]) => ({ label, rays, edges: [] })),
});
const mirror = (id: string, node: string, to: string, from?: string) =>
  optic('mirror', id, node, '反射镜', ['偏转', []], ['对准', [{ to, from }]]);
const prism = (id: string, node: string, gold: string, blue: string) => {
  const warm: BeamRoute = { to: gold, color: 'gold' };
  const cool: BeamRoute = { to: blue, color: 'blue' };
  return optic('prism', id, node, '分光棱镜', ['金光', [warm]], ['蓝光', [cool]], ['双色', [warm, cool]]);
};
const filter = (id: string, node: string, to: string, color: BeamRoute['color'], accepts?: BeamRoute['accepts']) =>
  optic('filter', id, node, '颜色滤镜', ['遮光', []], [color === 'gold' ? '金光' : color === 'blue' ? '蓝光' : '紫光', [{ to, color, accepts }]]);
const ferry = (id: string, node: string, docks: string[], seconds: number, returnAfter?: number): MovingPlatform => ({
  type: 'platform', id, node, label: '浮岛平台', initial: 0, seconds, returnAfter,
  states: docks.map(dock => ({ dock, edges: [[dock, node]] })),
});
const plate = (at: string, edge: Edge): LightPlate => ({
  type: 'light', id: 'plate', plate: at, initial: 0, states: [{ edges: [] }, { edges: [edge] }],
});
const bridge = (node: string, first: Edge[], second: Edge[]): Bridge => ({
  id: 'bridge', type: 'bridge', node, initial: 0, states: [
    { angle: -Math.PI / 2, edges: first }, { angle: 0, edges: second },
  ],
});
const lift = (node: string, low: Edge, high: Edge): Lift => ({
  id: 'lift', type: 'lift', node, initial: 0,
  states: [{ height: 0, edges: [low] }, { height: 2.35, edges: [high] }],
});

export const EXPANSION_LEVELS = {
  'mirror-face': {
    name: '镜面', poem: '微光折过镜缘，第一道回答在彼岸亮起。',
    chapter: 'prism', crystal: 'h', start: 's', goal: 'g',
    hint: '站上镜台，转动镜面，让亮边指向彼岸的接收器。',
    nodes: { s: N(-4, 0), a: N(-1, 0), h: N(-2, -2.6), g: N(3, 0) },
    edges: [['s', 'a'], ['a', 'h']],
    mechanisms: [mirror('m', 'a', 'r', 'sun')],
    optics: {
      sources: [{ id: 'sun', node: 's', to: 'm', color: 'white' }],
      receivers: [{ id: 'r', node: 'g', color: 'white' }],
      gates: [{ edge: ['a', 'g'], all: ['r'] }],
    },
  },
  'second-ray': {
    name: '折光', poem: '镜中还有一面镜，光记得每一处转弯。',
    chapter: 'prism', crystal: 'h', start: 's', goal: 'g',
    hint: '先让第一面镜照到第二面。第二面接到光以后才会反射。',
    nodes: { s: N(-5, 2), a: N(-2, 2), b: N(-2, -2, 1), h: N(-5, -1), g: N(3, -2, 1) },
    edges: [['s', 'a'], ['a', 'b'], ['a', 'h']],
    mechanisms: [mirror('m1', 'a', 'm2', 'sun'), mirror('m2', 'b', 'r', 'm1')],
    optics: {
      sources: [{ id: 'sun', node: 's', to: 'm1', color: 'white' }],
      receivers: [{ id: 'r', node: 'g', color: 'white' }],
      gates: [{ edge: ['b', 'g'], all: ['r'] }],
    },
  },
  'split-bough': {
    name: '分岔', poem: '一束光分向两处，两种颜色共写一条路。',
    chapter: 'prism', crystal: 'h', start: 's', goal: 'g',
    hint: '棱镜有金、蓝、双色三档。两枚接收器必须同时亮起。',
    nodes: { s: N(-5, 0), a: N(-1, 0), h: N(-1, -3.4), b: N(3, 0), g: N(5, -2, .8) },
    edges: [['s', 'a'], ['b', 'g']],
    mechanisms: [prism('p', 'a', 'warm', 'cool')],
    optics: {
      sources: [{ id: 'sun', node: 's', to: 'p', color: 'white' }],
      receivers: [{ id: 'warm', node: 'b', color: 'gold' }, { id: 'cool', node: 'h', color: 'blue' }],
      gates: [{ edge: ['a', 'b'], all: ['warm', 'cool'] }, { edge: ['a', 'h'], all: ['cool'] }],
    },
  },
  'color-score': {
    name: '色谱', poem: '光穿过彩窗，手中留下几种不同的黄昏。',
    chapter: 'prism', crystal: 'h', start: 's', goal: 'g',
    hint: '按层选择金、蓝和紫。终桥要同时看见蓝与紫。',
    nodes: { s: N(-6, 2), a: N(-3, 2), b: N(0, 2, .7), c: N(0, -2, 1.5),
      h: N(3, 3, .7), g: N(4, -2, 1.5) },
    edges: [['s', 'a'], ['b', 'h']],
    mechanisms: [
      filter('f1', 'a', 'warm', 'gold', 'white'),
      optic('filter', 'f2', 'b', '蓝色滤镜', ['遮光', []], ['蓝光', [
        { to: 'cool', color: 'blue' },
      ]]),
      filter('f3', 'c', 'violet', 'violet', 'blue'),
    ],
    optics: {
      sources: [{ id: 'source1', node: 's', to: 'f1', color: 'white' },
        { id: 'source2', node: 'a', to: 'f2', color: 'white' },
        { id: 'source3', node: 'b', to: 'f3', color: 'blue' }],
      receivers: [{ id: 'warm', node: 'b', color: 'gold' }, { id: 'cool', node: 'c', color: 'blue' },
        { id: 'violet', node: 'g', color: 'violet' }],
      gates: [{ edge: ['a', 'b'], all: ['warm'] }, { edge: ['b', 'c'], all: ['cool'] },
        { edge: ['c', 'g'], all: ['cool', 'violet'] }],
    },
  },
  'prism-heart': {
    name: '棱镜之心', poem: '暖光托起脚步，冷光回身叩响棱镜的心。',
    chapter: 'prism', crystal: 'h', start: 's', goal: 'g',
    hint: '先铺暖路，把冷光折到角台滤镜。终桥需要两条光路。',
    nodes: { s: N(-7, 3), a: N(-4, 3), b: N(-1, 3), c: N(-1, -1, 1.1),
      h: N(-4, -2, 1.1), d: N(3, -1, 1.1), g: N(6, -4, 2) },
    edges: [['s', 'a'], ['a', 'b'], ['c', 'd'], ['c', 'h']],
    mechanisms: [mirror('m1', 'a', 'p', 'sun'), prism('p', 'b', 'warm', 'm2'),
      mirror('m2', 'c', 'f', 'p'), filter('f', 'd', 'violet', 'violet', 'blue')],
    optics: {
      sources: [{ id: 'sun', node: 's', to: 'm1', color: 'white' }],
      receivers: [{ id: 'warm', node: 'c', color: 'gold' }, { id: 'violet', node: 'g', color: 'violet' }],
      gates: [{ edge: ['b', 'c'], all: ['warm'] }, { edge: ['d', 'g'], all: ['warm', 'violet'] }],
    },
  },
  'wandering-isle': {
    name: '浮岛', poem: '脚下的岛也会旅行，它在三颗星之间靠岸。',
    chapter: 'stars', crystal: 'h', start: 's', goal: 'g',
    hint: '登上甲板再航行。三座停靠点都能呼叫平台。',
    nodes: { s: N(-7, 2), a: N(-4, 2), p: N(-3, 2), b: N(0, -2, 1.1),
      c: N(4, 2, 1.7), h: N(0, -5, 1.1), g: N(7, 1, 1.7) },
    edges: [['s', 'a'], ['b', 'h'], ['c', 'g']],
    mechanisms: [ferry('raft', 'p', ['a', 'b', 'c'], 1.05)],
  },
  'star-gate': {
    name: '星门', poem: '空船循着旧星回去，岸上的灯仍等你归来。',
    chapter: 'stars', crystal: 'h', start: 's', goal: 'g',
    hint: '星门需要远岸平台和反射光。空船五秒后归航，错过就用远岸控制台重召。',
    nodes: { s: N(-7, 1), a: N(-4, 1), h: N(-5, -2), p: N(-3, 1),
      c: N(2, -1, 1.4), g: N(6, -1, 1.4) },
    edges: [['s', 'a'], ['a', 'h']],
    mechanisms: [ferry('raft', 'p', ['a', 'c'], 1.3, 5), mirror('m', 'c', 'r', 'sun')],
    optics: {
      sources: [{ id: 'sun', node: 'h', to: 'm', color: 'white' }],
      receivers: [{ id: 'r', node: 'g', color: 'white' }],
      gates: [{ edge: ['c', 'g'], all: ['r'], atDock: { platform: 'raft', dock: 'c' } }],
    },
  },
  'twin-stars': {
    name: '双生', poem: '双星相隔一条窄径，各守一盏不能熄的灯。',
    chapter: 'stars', crystal: 'h', start: 's', goal: 'g',
    hint: '先开第一座台的金光去找第二座台，保持金、蓝两枚星印同时点亮。',
    nodes: { s: N(-6, 3), a: N(-3, 3), b: N(-3, -1, .7), c: N(1, -1, 1),
      h: N(1, -4, 1), g: N(5, 0, 1.6) },
    edges: [['s', 'a'], ['b', 'c'], ['c', 'h']],
    mechanisms: [
      optic('prism', 'a', 'a', '双生棱镜', ['沉睡', []], ['分出双光', [{ to: 'warm', color: 'gold' }, { to: 'f', color: 'blue' }]]),
      filter('f', 'b', 'cool', 'blue', 'blue'),
    ],
    optics: {
      sources: [{ id: 'sun', node: 's', to: 'a', color: 'white' }],
      receivers: [{ id: 'warm', node: 'b', color: 'gold' }, { id: 'cool', node: 'g', color: 'blue' }],
      gates: [{ edge: ['a', 'b'], all: ['warm'] }, { edge: ['c', 'g'], all: ['warm', 'cool'] }],
    },
  },
  'crossing-stars': {
    name: '交错', poem: '足下的桥和抬头的光，在不同高度交错。',
    chapter: 'stars', crystal: 'h', start: 's', goal: 'g',
    hint: '踏光板开放登船通路。靠岸后先照亮角台，再把旧桥转向角台。',
    nodes: { s: N(-8, 2), a: N(-5, 2), b: N(-2, 2), p: N(-1, 2),
      c: N(2, -3, 1), x: N(4.6, -3, 1), d: N(7.2, -3, 1),
      h: N(4.6, 0, 1), g: N(8.2, -7, 2) },
    edges: [['s', 'a'], ['a', 'b'], ['c', 'x']],
    mechanisms: [plate('a', ['a', 'b']), ferry('raft', 'p', ['b', 'c'], 1.25),
      bridge('x', [['x', 'h']], [['x', 'd']]), mirror('m', 'c', 'f', 'sun'), filter('f', 'd', 'r', 'violet', 'blue')],
    optics: {
      sources: [{ id: 'sun', node: 'b', to: 'm', color: 'blue' }],
      receivers: [{ id: 'r', node: 'g', color: 'violet' }],
      gates: [{ edge: ['d', 'g'], all: ['r'] }],
    },
  },
  'final-radiance': {
    name: '归光', poem: '万道微光汇入同一座星庭，远行的人终于归来。',
    chapter: 'stars', crystal: 'h', start: 's', goal: 'g', finale: true,
    hint: '先用光板与旧桥登船，再升上星庭。最后让金、紫两种信号一同供电。',
    nodes: { s: N(-10, 5), a: N(-7, 5), r: N(-4.4, 5), b: N(-1.8, 5), p: N(-.7, 5),
      i: N(1.7, 1, .65), h: N(1.6, 4, .65), c: N(4.6, -2, 1.05),
      l: N(6.7, -2, 1.05), d: N(8.8, -2, 3.4), e: N(8.8, -6, 3.85), g: N(13, -8, 4.35) },
    edges: [['s', 'a'], ['a', 'r'], ['i', 'h']],
    mechanisms: [plate('a', ['r', 'b']), bridge('r', [], [['r', 'b']]),
      ferry('raft', 'p', ['b', 'i', 'c'], 1.3), lift('l', ['c', 'l'], ['l', 'd']),
      mirror('m', 'd', 'q', 'sun'), prism('q', 'd', 'f1', 'f2'),
      filter('f1', 'd', 'warm', 'gold', 'gold'), filter('f2', 'e', 'violet', 'violet', 'blue')],
    optics: {
      sources: [{ id: 'sun', node: 'c', to: 'm', color: 'white' }],
      receivers: [{ id: 'warm', node: 'e', color: 'gold' }, { id: 'violet', node: 'g', color: 'violet' }],
      gates: [{ edge: ['d', 'e'], all: ['warm'] }, { edge: ['e', 'g'], all: ['warm', 'violet'] }],
    },
  },
} satisfies Record<string, Level>;

export type ExpansionId = keyof typeof EXPANSION_LEVELS;
export const EXPANSION_IDS = Object.keys(EXPANSION_LEVELS) as ExpansionId[];
