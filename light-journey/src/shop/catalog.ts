import type { Rarity } from '../economy/config.ts';

export const categories = [
  { id: 'skin', label: '角色皮肤' },
  { id: 'accessory', label: '角色配饰' },
  { id: 'trail', label: '拖尾特效' },
  { id: 'halo', label: '环绕光环' },
  { id: 'theme', label: '特殊主题外观' },
] as const;

export type Category = typeof categories[number]['id'];

export type Appearance =
  | { slot: 'skin'; finish: 'silk' | 'cosmic' | 'glass' }
  | { slot: 'head' | 'body'; shape: 'star' | 'flower' | 'moon' | 'wings' | 'bud' | 'crest' | 'constellation' }
  | { slot: 'trail'; shape: 'spark' | 'comet' | 'rainbow' | 'dust' }
  | { slot: 'halo'; shape: 'ripple' | 'orbit' | 'moon' | 'star' | 'flower' }
  | { slot: 'theme' };

export interface Product {
  id: string;
  name: string;
  description: string;
  category: Category;
  price: number;
  rarity: Rarity;
  preview: { tint: string; highlight: string };
  available: boolean;
  appearance: Appearance;
}

export const catalog: readonly Product[] = [
  { id: 'mist-weaver', name: '薄雾织衣', description: '雾青与月白交织成的旅装，衣角泛着微亮的晨光。', category: 'skin', price: 75, rarity: 'common', preview: { tint: '#6eb7a7', highlight: '#d9f1d9' }, available: true, appearance: { slot: 'skin', finish: 'silk' } },
  { id: 'dawn-keeper', name: '守曦人', description: '如拂晓般渐亮的斗篷，金色纹理沿折角展开。', category: 'skin', price: 220, rarity: 'rare', preview: { tint: '#ce894d', highlight: '#ffdf94' }, available: true, appearance: { slot: 'skin', finish: 'silk' } },
  { id: 'bud-brooch', name: '芽光别针', description: '一片缀有翡翠色光点的晶芽，收拢时像一枚小小的种子。', category: 'accessory', price: 55, rarity: 'common', preview: { tint: '#73a77a', highlight: '#d8ed9a' }, available: true, appearance: { slot: 'body', shape: 'bud' } },
  { id: 'moon-needle', name: '弦月发饰', description: '以银蓝月晶制成的细饰，冷光沿弧边凝聚。', category: 'accessory', price: 140, rarity: 'rare', preview: { tint: '#617ea8', highlight: '#d5e5ff' }, available: true, appearance: { slot: 'head', shape: 'moon' } },
  { id: 'firefly-stream', name: '萤火流线', description: '三簇错落的萤火勾出一条短短的金色轨迹。', category: 'trail', price: 80, rarity: 'common', preview: { tint: '#ba8d4a', highlight: '#ffdb87' }, available: true, appearance: { slot: 'trail', shape: 'spark' } },
  { id: 'violet-comet', name: '紫潮彗尾', description: '淡紫、靛蓝与暖白三道余辉，像在暮色里划过的彗星。', category: 'trail', price: 190, rarity: 'rare', preview: { tint: '#8a70c1', highlight: '#edc6fa' }, available: true, appearance: { slot: 'trail', shape: 'comet' } },
  { id: 'ripple-ring', name: '青漪光环', description: '两层青色波纹逐圈散开，灵感来自浮台上的薄雾。', category: 'halo', price: 95, rarity: 'common', preview: { tint: '#497e86', highlight: '#bcece0' }, available: true, appearance: { slot: 'halo', shape: 'ripple' } },
  { id: 'dawn-orbit', name: '曦轮', description: '一枚暖金主环，两道倾斜的细轨围绕着小小的光核。', category: 'halo', price: 210, rarity: 'rare', preview: { tint: '#bc8151', highlight: '#ffce83' }, available: true, appearance: { slot: 'halo', shape: 'orbit' } },
  { id: 'glacier-dream', name: '冰川梦境', description: '蓝白晶柱与幽绿反光共同构成一座静谧的微缩浮岛。', category: 'theme', price: 260, rarity: 'special', preview: { tint: '#4a8dad', highlight: '#bdeff9' }, available: true, appearance: { slot: 'theme' } },
  { id: 'amber-sanctuary', name: '琥珀星庭', description: '一簇琥珀色阶梯围住星核，映出旅程终点的暮金。', category: 'theme', price: 330, rarity: 'special', preview: { tint: '#b7864e', highlight: '#ffe6a2' }, available: true, appearance: { slot: 'theme' } },
  { id: 'moonlight-silk', name: '月光纱衣', description: '奶白织面在浅蓝月晕里泛着微光。', category: 'skin', price: 90, rarity: 'common', preview: { tint: '#d5d6ed', highlight: '#fff4db' }, available: true, appearance: { slot: 'skin', finish: 'silk' } },
  { id: 'circle-of-light', name: '光之圆环', description: '一浅一深两道奶白光晕在脚边缓慢旋转。', category: 'halo', price: 110, rarity: 'rare', preview: { tint: '#b6a3c8', highlight: '#fff0cf' }, available: true, appearance: { slot: 'halo', shape: 'ripple' } },
  { id: 'starlit-cloak', name: '星空斗篷', description: '深蓝织物上点缀淡金星屑。', category: 'skin', price: 125, rarity: 'rare', preview: { tint: '#354a83', highlight: '#e9d3ff' }, available: true, appearance: { slot: 'skin', finish: 'cosmic' } },
  { id: 'galaxy-silk', name: '银河织锦', description: '薄紫光纹沿斗篷折角舒展。', category: 'skin', price: 170, rarity: 'rare', preview: { tint: '#7463ac', highlight: '#cbecff' }, available: true, appearance: { slot: 'skin', finish: 'cosmic' } },
  { id: 'forest-mantle', name: '森林旅装', description: '柔绿衣摆映着叶间透下的光。', category: 'skin', price: 85, rarity: 'common', preview: { tint: '#518b71', highlight: '#d4ecc0' }, available: true, appearance: { slot: 'skin', finish: 'silk' } },
  { id: 'porcelain-light', name: '琉璃旅装', description: '反光随视角改变的淡蓝琉璃衣。', category: 'skin', price: 195, rarity: 'rare', preview: { tint: '#7ab6d3', highlight: '#eafaff' }, available: true, appearance: { slot: 'skin', finish: 'glass' } },
  { id: 'little-star', name: '星芒冠', description: '小小的柔金星芒悬在兜帽上。', category: 'accessory', price: 65, rarity: 'common', preview: { tint: '#d69e64', highlight: '#fff0b4' }, available: true, appearance: { slot: 'head', shape: 'star' } },
  { id: 'petal-pin', name: '晨花发饰', description: '淡粉花瓣环抱奶白晶蕊。', category: 'accessory', price: 70, rarity: 'common', preview: { tint: '#d987a9', highlight: '#fff0d5' }, available: true, appearance: { slot: 'head', shape: 'flower' } },
  { id: 'wing-clips', name: '轻羽双翼', description: '一对沿兜帽两侧展开的浅蓝羽饰。', category: 'accessory', price: 100, rarity: 'rare', preview: { tint: '#8c9ecb', highlight: '#eaf8ff' }, available: true, appearance: { slot: 'head', shape: 'wings' } },
  { id: 'light-crest', name: '光之纹章', description: '衣襟前一枚轮廓纤细的菱光徽章。', category: 'accessory', price: 75, rarity: 'common', preview: { tint: '#d8a45e', highlight: '#fff3d2' }, available: true, appearance: { slot: 'body', shape: 'crest' } },
  { id: 'chest-constellation', name: '星辰缀饰', description: '三颗细小的星晶沿衣襟排列。', category: 'accessory', price: 90, rarity: 'rare', preview: { tint: '#9984c4', highlight: '#e5d9ff' }, available: true, appearance: { slot: 'body', shape: 'constellation' } },
  { id: 'azure-stream', name: '浅蓝流光', description: '浅蓝色光滴落在行走轨迹上。', category: 'trail', price: 85, rarity: 'common', preview: { tint: '#589dce', highlight: '#bcefff' }, available: true, appearance: { slot: 'trail', shape: 'comet' } },
  { id: 'prism-stream', name: '虹彩流线', description: '柔和彩虹粒子随脚步流转。', category: 'trail', price: 145, rarity: 'rare', preview: { tint: '#9f8db8', highlight: '#fff2c6' }, available: true, appearance: { slot: 'trail', shape: 'rainbow' } },
  { id: 'stellar-dust', name: '星尘余迹', description: '轻细的星尘在离开脚步后逐渐变淡。', category: 'trail', price: 115, rarity: 'rare', preview: { tint: '#a499d0', highlight: '#eae4ff' }, available: true, appearance: { slot: 'trail', shape: 'dust' } },
  { id: 'silver-moonring', name: '银月环', description: '银蓝残月在旅人身旁缓缓转动。', category: 'halo', price: 105, rarity: 'rare', preview: { tint: '#7798c9', highlight: '#e6f2ff' }, available: true, appearance: { slot: 'halo', shape: 'moon' } },
  { id: 'starring', name: '星环', description: '淡紫细环引着细小星晶旋转。', category: 'halo', price: 125, rarity: 'rare', preview: { tint: '#9681c2', highlight: '#f3d7ff' }, available: true, appearance: { slot: 'halo', shape: 'star' } },
  { id: 'blossom-ring', name: '花环', description: '花瓣环着柔光，在脚边缓缓转动。', category: 'halo', price: 105, rarity: 'rare', preview: { tint: '#c485a5', highlight: '#ffe3d6' }, available: true, appearance: { slot: 'halo', shape: 'flower' } },
];

export function productAt(id: string): Product | undefined {
  return catalog.find(product => product.id === id);
}
