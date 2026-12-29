import { LEVEL_IDS } from './index.ts';

export const CHAPTERS = [
  { title: '第一章 · 初光', levelIds: LEVEL_IDS.slice(0, 5) },
  { title: '第二章 · 断桥', levelIds: LEVEL_IDS.slice(5, 10) },
  { title: '第三章 · 棱镜', levelIds: LEVEL_IDS.slice(10, 15) },
  { title: '第四章 · 星轨', levelIds: LEVEL_IDS.slice(15, 20) },
] as const;
