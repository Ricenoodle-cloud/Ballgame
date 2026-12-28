import type { Rarity } from '../economy/config.ts';

export const categories = [
  { id: 'skin', label: '角色皮肤' },
  { id: 'accessory', label: '角色配饰' },
  { id: 'trail', label: '拖尾特效' },
  { id: 'halo', label: '环绕光环' },
  { id: 'theme', label: '特殊主题外观' },
] as const;

export type Category = typeof categories[number]['id'];

export interface Product {
  id: string;
  name: string;
  description: string;
  category: Category;
  price: number;
  rarity: Rarity;
  preview: { tint: string; highlight: string };
  available: boolean;
}

export const catalog: readonly Product[] = [
  { id: 'mist-weaver', name: '薄雾织衣', description: '雾青与月白交织成的旅装，衣角泛着微亮的晨光。', category: 'skin', price: 75, rarity: 'common', preview: { tint: '#6eb7a7', highlight: '#d9f1d9' }, available: true },
  { id: 'dawn-keeper', name: '守曦人', description: '如拂晓般渐亮的斗篷，金色纹理沿折角展开。', category: 'skin', price: 220, rarity: 'rare', preview: { tint: '#ce894d', highlight: '#ffdf94' }, available: true },
  { id: 'bud-brooch', name: '芽光别针', description: '一片缀有翡翠色光点的晶芽，收拢时像一枚小小的种子。', category: 'accessory', price: 55, rarity: 'common', preview: { tint: '#73a77a', highlight: '#d8ed9a' }, available: true },
  { id: 'moon-needle', name: '弦月发饰', description: '以银蓝月晶制成的细饰，冷光沿弧边凝聚。', category: 'accessory', price: 140, rarity: 'rare', preview: { tint: '#617ea8', highlight: '#d5e5ff' }, available: true },
  { id: 'firefly-stream', name: '萤火流线', description: '三簇错落的萤火勾出一条短短的金色轨迹。', category: 'trail', price: 80, rarity: 'common', preview: { tint: '#ba8d4a', highlight: '#ffdb87' }, available: true },
  { id: 'violet-comet', name: '紫潮彗尾', description: '淡紫、靛蓝与暖白三道余辉，像在暮色里划过的彗星。', category: 'trail', price: 190, rarity: 'rare', preview: { tint: '#8a70c1', highlight: '#edc6fa' }, available: true },
  { id: 'ripple-ring', name: '青漪光环', description: '两层青色波纹逐圈散开，灵感来自浮台上的薄雾。', category: 'halo', price: 95, rarity: 'common', preview: { tint: '#497e86', highlight: '#bcece0' }, available: true },
  { id: 'dawn-orbit', name: '曦轮', description: '一枚暖金主环，两道倾斜的细轨围绕着小小的光核。', category: 'halo', price: 210, rarity: 'rare', preview: { tint: '#bc8151', highlight: '#ffce83' }, available: true },
  { id: 'glacier-dream', name: '冰川梦境', description: '蓝白晶柱与幽绿反光共同构成一座静谧的微缩浮岛。', category: 'theme', price: 260, rarity: 'special', preview: { tint: '#4a8dad', highlight: '#bdeff9' }, available: true },
  { id: 'amber-sanctuary', name: '琥珀星庭', description: '一簇琥珀色阶梯围住星核，映出旅程终点的暮金。', category: 'theme', price: 330, rarity: 'special', preview: { tint: '#b7864e', highlight: '#ffe6a2' }, available: true },
];

export function productAt(id: string): Product | undefined {
  return catalog.find(product => product.id === id);
}
