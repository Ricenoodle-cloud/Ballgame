import type { Profile } from '../storage/profile.ts';
import { categories, catalog, productAt } from '../shop/catalog.ts';
import type { Category, Product } from '../shop/catalog.ts';
import { categoryStats, ownsProduct, productStatus } from '../shop/index.ts';
import type { PurchaseResult } from '../shop/index.ts';
import { rarityNames } from '../economy/config.ts';
import type { LedgerEntry } from '../economy/ledger.ts';
import { achievements } from '../progression/achievements.ts';
import { LEVEL_IDS, LEVELS } from '../levels/index.ts';
import { formatDate } from './journal.ts';

type Filter = 'all' | 'owned' | 'unowned';
const integer = new Intl.NumberFormat('zh-CN');
const count = (amount: number) => integer.format(amount);

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

interface ShopActions {
  profile(): Readonly<Profile>;
  confirm(): void;
  close(): void;
  buy(id: string): Promise<PurchaseResult>;
}

function art(product: Product, large = false) {
  const illustration = document.createElement('div');
  illustration.className = `shop-art ${large ? 'shop-art-large' : ''}`;
  illustration.dataset.shape = product.category;
  illustration.style.setProperty('--tint', product.preview.tint);
  illustration.style.setProperty('--shine', product.preview.highlight);
  illustration.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) illustration.append(document.createElement('i'));
  return illustration;
}

function describeEntry(entry: LedgerEntry): string {
  const source = entry.source;
  switch (source.kind) {
    case 'purchase': return `兑换 · ${productAt(source.productId)?.name ?? source.productId}`;
    case 'achievement': return `成就 · ${achievements.find(item => item.id === source.achievementId)?.name ?? source.achievementId}`;
    case 'clear': return `首次通关 · ${LEVELS[LEVEL_IDS.indexOf(source.levelId)].name}`;
    case 'star': return `新星 · ${LEVELS[LEVEL_IDS.indexOf(source.levelId)].name} · 第 ${source.star} 颗`;
  }
}

export function createShop(actions: ShopActions) {
  let category: Category = 'skin';
  let filter: Filter = 'all';
  let selected: string | undefined;
  let pending: string | undefined;
  let busy = false;
  let displayed = 0;
  let animation = 0;
  let limit = 12;

  const shelf = element('shop-shelf');
  const notice = element('shop-notice');
  const balance = element('shop-balance');
  const buy = element<HTMLButtonElement>('shop-buy');
  const pay = element<HTMLButtonElement>('shop-pay');
  const labels = new Map<Category, HTMLButtonElement>();

  function inform(message: string, tone: 'warning' | 'success' = 'warning') {
    notice.textContent = message;
    notice.dataset.tone = tone;
  }

  for (const type of categories) {
    const button = document.createElement('button');
    button.className = 'text-button';
    button.dataset.category = type.id;
    button.textContent = type.label;
    button.onclick = () => { category = type.id; selected = undefined; render(); };
    element('shop-categories').append(button);
    labels.set(type.id, button);
  }

  const filters = [...document.querySelectorAll<HTMLButtonElement>('#shop-filters button')];
  for (const button of filters) {
    button.onclick = () => { filter = button.dataset.filter as Filter; selected = undefined; render(); };
  }

  function renderBalance() {
    const value = actions.profile().currency.balance;
    balance.dataset.balance = String(value);
    cancelAnimationFrame(animation);
    if (displayed === value || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      displayed = value;
      balance.textContent = count(value);
      return;
    }
    const from = displayed;
    const start = performance.now();
    const update = (now: number) => {
      const t = Math.min(1, (now - start) / 550);
      displayed = Math.round(from + (value - from) * (1 - Math.pow(1 - t, 3)));
      balance.textContent = count(displayed);
      if (t < 1) animation = requestAnimationFrame(update);
    };
    animation = requestAnimationFrame(update);
  }

  function renderHistory() {
    const { ledger } = actions.profile().currency;
    let income = 0;
    let spending = 0;
    for (const entry of ledger) {
      if (entry.amount > 0) income += entry.amount;
      else spending -= entry.amount;
    }
    element('shop-totals').textContent = `收入 +${count(income)} · 支出 −${count(spending)}`;
    const items = ledger.slice(-limit).reverse().map(entry => {
      const row = document.createElement('li');
      row.dataset.transaction = entry.id;
      const label = document.createElement('span');
      label.textContent = describeEntry(entry);
      const date = document.createElement('time');
      date.dateTime = entry.at;
      date.textContent = formatDate(entry.at);
      const amount = document.createElement('strong');
      amount.textContent = (entry.amount > 0 ? '+' : '−') + count(Math.abs(entry.amount));
      amount.dataset.direction = entry.amount > 0 ? 'income' : 'expense';
      row.append(label, date, amount);
      return row;
    });
    if (!items.length) {
      const row = document.createElement('li');
      row.textContent = '还没有光尘流水。通关、获得新星和解锁成就可获得光尘。';
      items.push(row);
    }
    element('shop-transactions').replaceChildren(...items);
    element('shop-history-more').hidden = ledger.length <= limit;
  }

  element('shop-history-more').onclick = () => { limit += 12; renderHistory(); };

  function renderDetail(product?: Product) {
    element('shop-detail').hidden = !product;
    if (!product) return;
    const rarity = element('shop-rarity');
    rarity.textContent = rarityNames[product.rarity];
    rarity.dataset.rarity = product.rarity;
    element('shop-preview').replaceChildren(art(product, true));
    element('shop-item-name').textContent = product.name;
    element('shop-description').textContent = product.description;
    const status = productStatus(actions.profile(), product.id);
    buy.dataset.status = status;
    buy.disabled = status === 'owned' || status === 'unavailable';
    buy.textContent = status === 'owned' ? '已收入收藏' : status === 'unavailable' ? '暂不可兑换' : `兑换 · ${count(product.price)} 光尘`;
  }

  function render() {
    const profile = actions.profile();
    for (const [id, button] of labels) button.setAttribute('aria-pressed', String(id === category));
    for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    const stats = categoryStats(profile, category);
    element('shop-category-total').textContent = `已收藏 ${stats.owned} / ${stats.total}`;
    const products = catalog.filter(product => product.category === category &&
      (filter === 'all' || ownsProduct(profile, product.id) === (filter === 'owned')));
    selected = products.find(product => product.id === selected)?.id ?? products[0]?.id;
    const cards = products.map(product => {
      const button = document.createElement('button');
      button.className = 'shop-card';
      button.dataset.product = product.id;
      button.dataset.rarity = product.rarity;
      button.setAttribute('aria-pressed', String(product.id === selected));
      const name = document.createElement('strong');
      name.textContent = product.name;
      const details = document.createElement('span');
      details.textContent = `${rarityNames[product.rarity]} · ${ownsProduct(profile, product.id) ? '已拥有' : count(product.price) + ' 光尘'}`;
      button.append(art(product), name, details);
      button.onclick = () => {
        selected = product.id;
        inform('');
        for (const card of shelf.querySelectorAll<HTMLButtonElement>('button')) {
          card.setAttribute('aria-pressed', String(card === button));
        }
        renderDetail(product);
      };
      return button;
    });
    shelf.replaceChildren(...cards);
    if (!cards.length) {
      const empty = document.createElement('p');
      empty.className = 'shop-empty';
      empty.textContent = filter === 'owned' ? '这个分类的藏品还在等待你。' : '这个分类已收藏齐全。';
      shelf.append(empty);
    }
    renderDetail(selected ? productAt(selected) : undefined);
    renderBalance();
    renderHistory();
  }

  buy.onclick = () => {
    const product = selected ? productAt(selected) : undefined;
    if (!product) return;
    const profile = actions.profile();
    const status = productStatus(profile, product.id);
    if (status === 'insufficient') {
      inform(`还差 ${count(product.price - profile.currency.balance)} 光尘。继续通关、收集新星或解锁成就即可获得光尘。`);
      return;
    }
    if (status !== 'ready' || busy) return;
    pending = product.id;
    const left = profile.currency.balance - product.price;
    element('shop-confirm-text').textContent = `用 ${count(product.price)} 光尘兑换「${product.name}」？兑换后剩余 ${count(left)} 光尘。`;
    actions.confirm();
  };

  pay.onclick = async () => {
    if (!pending || busy) return;
    const id = pending;
    const name = productAt(id)!.name;
    busy = true;
    pay.disabled = true;
    let result: PurchaseResult;
    try {
      result = await actions.buy(id);
    } catch {
      result = 'save-failed';
    } finally {
      busy = false;
      pay.disabled = false;
      pending = undefined;
    }
    actions.close();
    if (result === 'success' && filter === 'unowned') filter = 'all';
    render();
    if (result === 'success') {
      const dust = element('shop-dust');
      dust.replaceChildren(...Array.from({ length: 12 }, (_, index) => {
        const spark = document.createElement('i');
        spark.style.setProperty('--angle', `${index * 30}deg`);
        spark.style.setProperty('--delay', `${(index % 4) * 38}ms`);
        return spark;
      }));
      dust.classList.remove('unlocked');
      void dust.offsetWidth;
      dust.classList.add('unlocked');
      setTimeout(() => dust.replaceChildren(), 1100);
      inform(`「${name}」已收入收藏。`, 'success');
    } else if (result === 'insufficient') inform('光尘不足，收藏未发生变化。');
    else if (result === 'owned') inform('这件藏品已经在你的收藏中。');
    else if (result === 'unavailable') inform('这件藏品暂不可兑换。');
    else inform('未能保存兑换。若档案已在另一个窗口更新，请刷新后重试。');
  };

  return {
    open() { inform(''); render(); },
    cancel() { if (!busy) pending = undefined; },
    get buying() { return busy; },
  };
}
