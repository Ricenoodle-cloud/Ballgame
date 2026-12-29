import { EXPANSION_IDS, EXPANSION_LEVELS } from './expansion.ts';
import type { Bridge, Edge, Level, Lift, LightPlate, Position } from './types.ts';

const N = (x: number, z: number, y = 0): Position => [x, y, z];
const bridge = (id: string, node: string, states: [number, Edge[]][], initial = 0): Bridge => ({
  id,
  type: 'bridge',
  node,
  initial,
  states: states.map(([angle, edges]) => ({ angle, edges })),
});
const lift = (id: string, node: string, low: Edge[], high: Edge[]): Lift => ({
  id,
  type: 'lift',
  node,
  initial: 0,
  states: [
    { height: 0, edges: low },
    { height: 2, edges: high },
  ],
});
const light = (id: string, plate: string, edge: Edge, initial = 0): LightPlate => ({
  id,
  type: 'light',
  plate,
  initial,
  states: [{ edges: [] }, { edges: [edge] }],
});

const originalLevels: Omit<Level, 'start' | 'goal'>[] = [
  {
    name: '初光',
    poem: '每一段旅程，都始于一束微光。',
    nodes: { s: N(-4, 0), a: N(-2, 0), b: N(0, 0), c: N(2, 0), g: N(4, 0) },
    edges: [
      ['s', 'a'],
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'g'],
    ],
    mechanisms: [],
  },
  {
    name: '断桥',
    poem: '光，在断裂的地方，等待重逢。',
    nodes: { s: N(-4, 0), a: N(-2, 0), h: N(0, 0), b: N(2, 0), g: N(4, 0) },
    edges: [
      ['s', 'a'],
      ['b', 'g'],
    ],
    mechanisms: [
      bridge('r', 'h', [
        [Math.PI / 2, []],
        [
          0,
          [
            ['a', 'h'],
            ['h', 'b'],
          ],
        ],
      ]),
    ],
  },
  {
    name: '转向',
    poem: '有些弯路，让我们看见新的方向。',
    nodes: { s: N(-4, 0), a: N(-2, 0), h: N(0, 0), d: N(0, -2), e: N(0, -4), b: N(2, 0), g: N(4, 0) },
    edges: [
      ['s', 'a'],
      ['a', 'h'],
      ['d', 'e'],
      ['b', 'g'],
    ],
    mechanisms: [
      bridge('r', 'h', [
        [Math.PI / 2, [['h', 'd']]],
        [0, [['h', 'b']]],
      ]),
    ],
  },
  {
    name: '浮升',
    poem: '向上，世界还有另一层温柔。',
    nodes: { s: N(-4, 0), a: N(-2, 0), u: N(0, 0), b: N(2, 0, 2), g: N(4, 0, 2) },
    edges: [
      ['s', 'a'],
      ['b', 'g'],
    ],
    mechanisms: [lift('u', 'u', [['a', 'u']], [['u', 'b']])],
  },
  {
    name: '余晖',
    poem: '走过的地方，也能留下光。',
    nodes: { s: N(-4, 0), a: N(-2, 0), p: N(-2, -2), b: N(0, 0), c: N(2, 0), g: N(4, 0) },
    edges: [
      ['s', 'a'],
      ['a', 'p'],
      ['a', 'b'],
      ['c', 'g'],
    ],
    mechanisms: [light('l', 'p', ['b', 'c'])],
  },
  {
    name: '双生',
    poem: '两道光，终会在同一个方向相遇。',
    nodes: { s: N(-6, 0), a: N(-4, 0), h: N(-2, 0), b: N(0, 0), j: N(2, 0), c: N(4, 0), g: N(6, 0) },
    edges: [
      ['s', 'a'],
      ['c', 'g'],
    ],
    mechanisms: [
      bridge('r', 'h', [
        [Math.PI / 2, []],
        [
          0,
          [
            ['a', 'h'],
            ['h', 'b'],
          ],
        ],
      ]),
      bridge('q', 'j', [
        [Math.PI / 2, []],
        [
          0,
          [
            ['b', 'j'],
            ['j', 'c'],
          ],
        ],
      ]),
    ],
  },
  {
    name: '回响',
    poem: '回望来路，远方正在苏醒。',
    nodes: {
      s: N(-4, 2),
      a: N(-2, 2),
      p: N(-2, 0),
      u: N(0, 2),
      b: N(2, 2, 2),
      h: N(2, 0, 2),
      d: N(2, -2, 2),
      g: N(4, 0, 2),
    },
    edges: [
      ['s', 'a'],
      ['a', 'p'],
      ['b', 'h'],
    ],
    mechanisms: [
      lift('u', 'u', [['a', 'u']], [['u', 'b']]),
      bridge('r', 'h', [
        [Math.PI / 2, [['h', 'd']]],
        [0, [['h', 'g']]],
      ]),
      light('l', 'p', ['a', 'u']),
    ],
  },
  {
    name: '星轨',
    poem: '那些散落的星光，记得彼此的形状。',
    nodes: {
      s: N(-4, 2),
      a: N(-2, 2),
      p: N(-2, 0),
      h: N(0, 2),
      d: N(0, 0),
      e: N(0, -2),
      b: N(2, 2),
      q: N(2, 0),
      g: N(4, 2),
    },
    edges: [
      ['s', 'a'],
      ['a', 'p'],
      ['a', 'h'],
      ['d', 'e'],
      ['b', 'q'],
    ],
    mechanisms: [
      bridge('r', 'h', [
        [Math.PI / 2, [['h', 'd']]],
        [0, [['h', 'b']]],
      ]),
      light('l', 'p', ['b', 'g']),
      light('m', 'e', ['b', 'g']),
    ],
  },
  {
    name: '织光',
    poem: '先留下光，再带着它，去更远的地方。',
    nodes: {
      s: N(-6, 2),
      a: N(-4, 2),
      h: N(-2, 2),
      p: N(-2, 0),
      b: N(0, 2),
      u: N(2, 2),
      c: N(4, 2, 2),
      j: N(4, 0, 2),
      q: N(4, -2, 2),
      g: N(6, 0, 2),
    },
    edges: [
      ['s', 'a'],
      ['a', 'h'],
      ['c', 'j'],
    ],
    mechanisms: [
      bridge('r', 'h', [
        [Math.PI / 2, [['h', 'p']]],
        [0, [['h', 'b']]],
      ]),
      lift('u', 'u', [['b', 'u']], [['u', 'c']]),
      bridge('t', 'j', [
        [Math.PI / 2, [['j', 'q']]],
        [0, [['j', 'g']]],
      ]),
      light('l', 'p', ['b', 'u']),
      light('m', 'q', ['j', 'g']),
    ],
  },
  {
    name: '归光',
    poem: '你走过的每一步，最终汇成了光的归途。',
    nodes: {
      s: N(-6, 2),
      a: N(-4, 2),
      h: N(-2, 2),
      p: N(-2, 0),
      b: N(0, 2),
      u: N(2, 2),
      c: N(4, 2, 2),
      j: N(4, 0, 2),
      q: N(4, -2, 2),
      d: N(6, 0, 2),
      v: N(6, -2, 2),
      g: N(6, -4, 2),
    },
    edges: [
      ['s', 'a'],
      ['a', 'h'],
      ['c', 'j'],
      ['d', 'v'],
      ['v', 'g'],
    ],
    mechanisms: [
      bridge('r', 'h', [
        [Math.PI / 2, [['h', 'p']]],
        [0, [['h', 'b']]],
      ]),
      lift('u', 'u', [['b', 'u']], [['u', 'c']]),
      bridge('t', 'j', [
        [Math.PI / 2, [['j', 'q']]],
        [0, [['j', 'd']]],
      ]),
      light('l', 'p', ['b', 'u']),
      light('m', 'q', ['v', 'g']),
    ],
  },
];

export const ORIGINAL_LEVELS: readonly Level[] = originalLevels.map((level) => ({
  ...level,
  start: 's',
  goal: 'g',
}));
export const ORIGINAL_LEVEL_IDS = [
  'first-light',
  'broken-bridge',
  'turn',
  'ascent',
  'afterglow',
  'twins',
  'echo',
  'star-trail',
  'weaving-light',
  'return-of-light',
] as const;
export const LEVELS: readonly Level[] = [...ORIGINAL_LEVELS, ...EXPANSION_IDS.map(id => EXPANSION_LEVELS[id])];
export const LEVEL_IDS = [...ORIGINAL_LEVEL_IDS, ...EXPANSION_IDS] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

export function levelAt(index: number): Level {
  const level = LEVELS[index];
  if (!level) throw new Error('Invalid level');
  return level;
}
