import { LEVEL_IDS, LEVELS } from '../levels/index.ts';
import type { LevelId } from '../levels/index.ts';

const descriptions: Partial<Record<LevelId, string>> = {
  'first-light': '沿着相连的石阶，走向旅程的第一座光门。',
  'broken-bridge': '道路在这里中断。旋转桥面，让两边的平台重新相连。',
  turn: '同一座桥有不同的方向。看看每次转动接通了哪条路。',
  ascent: '登上升降台，在不同的高度寻找接得上的道路。',
  afterglow: '离开主路片刻。踩过发光的光板，看看光门发生了什么变化。',
  twins: '两座转桥各自独立，接通它们之间的道路。',
  echo: '光板、升降台和转桥相互呼应，留意走过的路。',
  'star-trail': '分散的光板共同控制前路，留意每一块的状态。',
  'weaving-light': '在两层浮岛之间往返，把桥、升降台和光门连成一线。',
  'return-of-light': '用旅途中学到的机关技巧，走完最后一段光路。',
};

export const describeLevel = (id: LevelId) => descriptions[id] ?? LEVELS[LEVEL_IDS.indexOf(id)].hint;

export const guide = [
  { symbol: '·', title: '点击节点，沿路前行', text: '点击或轻触相连的石阶，小旅人会沿着道路走到那里。也可按 K 开启键盘选点，用方向键切换、Enter 确认。遇到断路时，先看看附近的机关。' },
  { symbol: '↻', title: '旋转桥梁，接通道路', text: '点击桥面或圆形桥座，改变桥的方向。小旅人站在转桥中心时，先离开桥再转动它。' },
  { symbol: '↕', title: '借助升降台改变高度', text: '点击可到达的升降平台先走上去，再点平台升降。到达合适的高度后，点击相连的踏脚石离开。' },
  { symbol: '◇', title: '踏上光板，切换光门', text: '光板在小旅人踏上时触发。离开后再踩一次会切换回去。有些光门需要多块光板同时点亮。' },
] as const;
