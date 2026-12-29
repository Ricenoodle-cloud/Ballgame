import { LEVEL_IDS, LEVELS } from '../levels/index.ts';
import { achievements, categories } from '../progression/achievements.ts';
import { grade, RULES } from '../progression/ratings.ts';
import { summarize } from '../progression/records.ts';
import { chapterStatus } from '../storage/profile.ts';
import type { Profile } from '../storage/profile.ts';
import { importProfile, MAX_IMPORT_BYTES } from '../storage/index.ts';

export const journalTitles = { profile: '我的档案', collection: '成就收藏', progress: '关卡进度' };
export type JournalPage = keyof typeof journalTitles;

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function starText(stars: number | null): string {
  return stars === null ? '尚未评分' : '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor(total / 60) % 60).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`;
}

const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
export const formatDate = (stamp: string | null) => stamp ? dateFormat.format(new Date(stamp)) : '暂无记录';
const names = { completed: '已通关', available: '可进入', locked: '待解锁' };

interface JournalActions {
  profile(): Readonly<Profile>;
  rename(value: string): boolean;
  exportJson(): void;
  confirmImport(): void;
  closeImport(): void;
  replace(profile: Profile): boolean;
}

export function createJournal(actions: JournalActions) {
  let page: JournalPage = 'profile';
  let levelIndex = 0;
  let historyLimit = 12;
  let pending: Profile | null = null;
  let fileRead = 0;
  const message = element('profile-message');
  const nameInput = element<HTMLInputElement>('player-name');
  const fileInput = element<HTMLInputElement>('profile-file');

  element<HTMLFormElement>('name-form').onsubmit = event => {
    event.preventDefault();
    const saved = actions.rename(nameInput.value);
    render();
    message.textContent = saved ? '昵称已保存。' : '昵称已更新，本地存储暂不可用。';
  };

  element('export-profile').onclick = () => {
    actions.exportJson();
    message.textContent = '已请求下载 JSON 存档。';
  };
  element('import-profile').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    const ticket = ++fileRead;
    if (file.size > MAX_IMPORT_BYTES) {
      message.textContent = '存档超过 2 MB。';
      return;
    }
    try {
      const result = importProfile(await file.text());
      if (ticket !== fileRead) return;
      if ('error' in result) {
        message.textContent = result.error;
        return;
      }
      pending = result.profile;
      const summary = summarize(pending);
      element('import-preview').textContent =
        `将导入「${pending.player.displayName}」的档案，已通关 ${summary.completed}/${summary.total} 关，共 ${summary.stars} 颗星。`;
      actions.confirmImport();
    } catch {
      if (ticket === fileRead) message.textContent = '无法读取这个存档。';
    }
  };
  element('confirm-import').onclick = () => {
    if (!pending) return;
    const success = actions.replace(pending);
    pending = null;
    actions.closeImport();
    render();
    message.textContent = success ? '档案已替换。' : '导入未保存，本机原档案保留。';
  };

  element('history-more').onclick = () => { historyLimit += 12; showHistory(actions.profile()); };

  function render() {
    const profile = actions.profile();
    element('journal-title').textContent = journalTitles[page];
    for (const tab of Object.keys(journalTitles) as JournalPage[]) element('journal-' + tab).hidden = page !== tab;
    document.querySelectorAll<HTMLButtonElement>('.journal-tabs [data-journal]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.journal === page));
    });
    if (page === 'profile') showProfile(profile);
    else if (page === 'collection') showCollection(profile);
    else showProgress(profile);
  }

  function showProfile(profile: Readonly<Profile>) {
    nameInput.value = profile.player.displayName;
    const stats = summarize(profile);
    const metrics = [
      ['游戏时长', formatDuration(stats.totalPlayMs)], ['已通关', `${stats.completed} / ${stats.total}`],
      ['累计星星', String(stats.stars)], ['完成章节', `${stats.chapters} / ${stats.chaptersTotal}`],
      ['完成率', `${stats.percent}%`], ['已解锁成就', `${stats.earned} / ${achievements.length}`],
      ['隐藏棱晶', `${stats.crystals} / ${LEVELS.filter(level => level.crystal).length}`],
    ];
    element('profile-metrics').replaceChildren(...metrics.map(([key, value]) => {
      const cell = document.createElement('div');
      const title = document.createElement('dt');
      const figure = document.createElement('dd');
      title.textContent = key;
      figure.textContent = value;
      cell.append(title, figure);
      return cell;
    }));
    const level = LEVELS[LEVEL_IDS.indexOf(profile.progress.lastLevelId)];
    element('profile-last').textContent = `当前关卡：${level.name}　·　最近游玩：${formatDate(stats.lastPlayedAt)}`;
  }

  function showCollection(profile: Readonly<Profile>) {
    element('journal-collection').replaceChildren(...categories.map(category => {
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      const grid = document.createElement('div');
      grid.className = 'award-grid';
      heading.textContent = category;
      for (const award of achievements.filter(item => item.category === category)) {
        const stamp = profile.achievements[award.id];
        const card = document.createElement('article');
        card.className = 'award-card';
        card.dataset.achievement = award.id;
        card.dataset.earned = String(Boolean(stamp));
        const icon = document.createElement('span');
        icon.className = 'award-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = award.icon;
        const title = document.createElement('h3');
        title.textContent = award.name;
        const condition = document.createElement('p');
        condition.textContent = award.description;
        const state = document.createElement('small');
        state.textContent = stamp ? `已解锁 · ${formatDate(stamp)}` : '未解锁';
        card.append(icon, title, condition, state);
        grid.append(card);
      }
      section.append(heading, grid);
      return section;
    }));
  }

  function showProgress(profile: Readonly<Profile>) {
    element('progress-list').replaceChildren(...LEVELS.map((level, index) => {
      const id = LEVEL_IDS[index];
      const summary = profile.progress.levels[id];
      const row = document.createElement('button');
      row.className = 'progress-row';
      row.dataset.progressLevel = id;
      row.setAttribute('aria-pressed', String(levelIndex === index));
      const title = document.createElement('strong');
      title.textContent = `${String(index + 1).padStart(2, '0')}　${level.name}`;
      const record = document.createElement('span');
      record.textContent = summary?.stars != null
        ? `${starText(summary.stars)}　${formatDuration(summary.bestTimeMs!)} · ${summary.bestSteps} 步`
        : names[chapterStatus(profile, index)];
      row.append(title, record);
      row.onclick = () => {
        levelIndex = index;
        historyLimit = 12;
        showHistory(profile);
        for (const button of document.querySelectorAll('.progress-row')) {
          button.setAttribute('aria-pressed', String(button === row));
        }
        if (matchMedia('(max-width: 760px)').matches) element('run-history').scrollIntoView({ block: 'nearest' });
      };
      return row;
    }));
    showHistory(profile);
  }

  function showHistory(profile: Readonly<Profile>) {
    const id = LEVEL_IDS[levelIndex];
    const rule = RULES[id];
    element('history-title').textContent = LEVELS[levelIndex].name;
    element('history-requirements').textContent = `三星 ≤ ${rule.three} 步 · 二星 ≤ ${rule.two} 步`;
    const records = profile.progress.runs.filter(run => run.levelId === id).reverse();
    const lines = records.slice(0, historyLimit).map(run => {
      const item = document.createElement('li');
      const result = document.createElement('strong');
      const date = document.createElement('time');
      result.textContent = `${starText(grade(id, run.steps))}　${formatDuration(run.timeMs)} · ${run.steps} 步`;
      date.dateTime = run.finishedAt;
      date.textContent = formatDate(run.finishedAt);
      item.append(result, date);
      return item;
    });
    if (!lines.length) {
      const empty = document.createElement('li');
      empty.textContent = '尚无计分通关记录。';
      lines.push(empty);
    }
    element('history-list').replaceChildren(...lines);
    element('history-more').hidden = records.length <= historyLimit;
  }

  return {
    open(tab: JournalPage) { page = tab; message.textContent = ''; render(); },
    leave() { fileRead++; pending = null; },
  };
}
