import { LEVEL_IDS, ORIGINAL_LEVEL_IDS } from '../levels/index.ts';
import type { LevelId } from '../levels/index.ts';
import type { Mechanism } from '../levels/types.ts';
import type { Profile } from '../storage/profile.ts';
import { RULES } from './ratings.ts';

export const categories = ['旅程探索', '关卡挑战', '解谜技巧', '机关探索', '完美通关'] as const;
type Category = typeof categories[number];
const originalKinds = ['bridge', 'lift', 'light'] as const;
const expansionKinds = ['mirror', 'prism', 'filter', 'platform'] as const;
export const mechanismKinds = [...originalKinds, ...expansionKinds] as const satisfies readonly Mechanism['type'][];

interface Achievement {
  id: string;
  category: Category;
  icon: string;
  name: string;
  description: string;
  earned(profile: Profile): boolean;
}

const completed = (profile: Profile) => LEVEL_IDS.filter(id => profile.progress.levels[id]?.completed).length;
const perfect = (profile: Profile) => LEVEL_IDS.filter(id => profile.progress.levels[id]?.stars === 3).length;
function challenge(id: string, name: string, icon: string, level: LevelId, label: string): Achievement {
  const milliseconds = RULES[level].speedMs!;
  return {
    id, name, icon, category: '关卡挑战', description: `在 ${milliseconds / 1000} 秒内通过「${label}」。`,
    earned: profile => (profile.progress.levels[level]?.bestTimeMs ?? Infinity) <= milliseconds,
  };
}
const optimal = (profile: Profile, id: LevelId) => profile.progress.levels[id]?.bestSteps === RULES[id].optimal;

export const achievements: readonly Achievement[] = [
  { id: 'first-journey', category: '旅程探索', icon: '✧', name: '初次启程', description: '通关「初光」。', earned: p => p.progress.levels['first-light']?.completed === true },
  { id: 'half-journey', category: '旅程探索', icon: '◐', name: '半途有光', description: '通关任意五关。', earned: p => completed(p) >= 5 },
  { id: 'all-journey', category: '旅程探索', icon: '✺', name: '光之旅人', description: '通关原版十关。', earned: p => ORIGINAL_LEVEL_IDS.every(id => p.progress.levels[id]?.completed) },
  challenge('quick-first', '迅捷旅者', '↗', 'first-light', '初光'),
  challenge('quick-ascent', '踏光而上', '⇡', 'ascent', '浮升'),
  challenge('quick-weaving', '织光疾行', '✹', 'weaving-light', '织光'),
  { id: 'optimal-bridge', category: '解谜技巧', icon: '◫', name: '恰逢其转', description: '以最优的 5 步通过「断桥」。', earned: p => optimal(p, 'broken-bridge') },
  { id: 'optimal-trail', category: '解谜技巧', icon: '✦', name: '星轨勘测者', description: '以最优的 13 步通过「星轨」。', earned: p => optimal(p, 'star-trail') },
  { id: 'optimal-return', category: '解谜技巧', icon: '◎', name: '归途无岔', description: '以最优的 20 步通过「归光」。', earned: p => optimal(p, 'return-of-light') },
  { id: 'touch-bridge', category: '机关探索', icon: '↻', name: '拨动天桥', description: '实际完成一次旋转桥切换。', earned: p => Boolean(p.progress.mechanisms.bridge) },
  { id: 'touch-lift', category: '机关探索', icon: '↕', name: '浮岛升降师', description: '实际完成一次升降台切换。', earned: p => Boolean(p.progress.mechanisms.lift) },
  { id: 'touch-light', category: '机关探索', icon: '◇', name: '点亮余晖', description: '踩踏光板，实际触发一次状态切换。', earned: p => Boolean(p.progress.mechanisms.light) },
  { id: 'mechanism-master', category: '机关探索', icon: '⟡', name: '机关大师', description: '至少成功使用一次旋转桥、升降台和光板。', earned: p => originalKinds.every(kind => Boolean(p.progress.mechanisms[kind])) },
  { id: 'first-perfect', category: '完美通关', icon: '★', name: '完美探索', description: '任意一关获三星。', earned: p => perfect(p) >= 1 },
  { id: 'five-perfect', category: '完美通关', icon: '✷', name: '五星成列', description: '五个关卡获三星。', earned: p => perfect(p) >= 5 },
  { id: 'all-perfect', category: '完美通关', icon: '✵', name: '满天星光', description: '原版十关全部获三星。', earned: p => ORIGINAL_LEVEL_IDS.every(id => p.progress.levels[id]?.stars === 3) },
  { id: 'prism-passage', category: '旅程探索', icon: '◈', name: '棱镜行者', description: '完成第三章的全部五关。', earned: p => LEVEL_IDS.slice(10, 15).every(id => p.progress.levels[id]?.completed) },
  { id: 'light-engineer', category: '机关探索', icon: '❖', name: '光路工匠', description: '实际使用反射镜、棱镜、滤镜与移动平台。', earned: p => expansionKinds.every(kind => Boolean(p.progress.mechanisms[kind])) },
  { id: 'twenty-lights', category: '旅程探索', icon: '✶', name: '众光归旅', description: '通关全部二十关。', earned: p => completed(p) === LEVEL_IDS.length },
  { id: 'crystal-archive', category: '旅程探索', icon: '◇', name: '棱晶收藏家', description: '发现新增十关中全部隐藏棱晶。', earned: p => LEVEL_IDS.slice(10).every(id => Boolean(p.progress.crystals[id])) },
];

export function unlockAchievements(profile: Profile, stamp: string): Achievement[] {
  const unlocked = achievements.filter(item => !profile.achievements[item.id] && item.earned(profile));
  for (const item of unlocked) profile.achievements[item.id] = stamp;
  return unlocked;
}
