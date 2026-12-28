import { createAvatarPreview } from '../character-customization/preview.ts';
import { activeEquipment, slots } from '../character-customization/loadout.ts';
import type { Slot } from '../character-customization/loadout.ts';
import { catalog, productAt } from '../shop/catalog.ts';
import { ownsProduct } from '../shop/index.ts';
import type { Profile } from '../storage/profile.ts';

type Change = { equip: string } | { remove: Slot } | 'default';

export function createCustomization(actions: {
  profile(): Readonly<Profile>;
  change(action: Change): boolean;
}) {
  const target = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const tabs = target('appearance-tabs');
  const list = target('appearance-items');
  const host = target('appearance-stage');
  const equip = target<HTMLButtonElement>('appearance-equip');
  const remove = target<HTMLButtonElement>('appearance-remove');
  const walk = target<HTMLButtonElement>('appearance-walk');
  let preview: ReturnType<typeof createAvatarPreview> | undefined;
  let slot: Slot = 'skin';
  let selected: string | undefined;
  let walking = false;

  const buttons = slots.map(({ id, label }) => {
    const tab = document.createElement('button');
    tab.className = 'text-button';
    tab.dataset.slot = id;
    tab.textContent = label;
    tab.onclick = () => {
      slot = id;
      selected = undefined;
      render(true);
      inform('');
    };
    tabs.append(tab);
    return tab;
  });
  function inform(text: string) { target('appearance-status').textContent = text; }

  function setWalking(value: boolean) {
    if (value !== walking) preview?.walk(value);
    walking = value;
    walk.setAttribute('aria-pressed', String(walking));
    walk.textContent = walking ? '停止步行' : '步行演示';
  }

  function render(focusItem = false) {
    const profile = actions.profile();
    const equipment = activeEquipment(profile.cosmetics);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.slot === slot));
    const items = catalog.filter(item => item.appearance.slot === slot);
    const item = selected ? productAt(selected) : undefined;
    const owned = item && ownsProduct(profile, item.id);
    const equipped = item && equipment[slot] === item.id;
    target('appearance-name').textContent = item?.name ?? (profile.cosmetics.useDefault ? '旅人 · 初始形象' : '旅人 · 当前形象');
    target('appearance-description').textContent = item?.description ?? '选择藏品即可试穿。拖动展示台可以从不同角度查看。';
    equip.disabled = !owned || !!equipped;
    equip.textContent = equipped ? '已装备' : owned ? '装备' : item ? '未拥有' : '选择藏品';
    remove.disabled = !equipment[slot];
    target('appearance-reset').toggleAttribute('disabled', profile.cosmetics.useDefault && !selected);
    target('appearance-preview-label').textContent = item && !equipped ? '试穿预览' : '当前形象';
    const shown = item ? { ...equipment, [slot]: item.id } : equipment;
    preview?.apply(shown, profile.settings.cosmeticEffects);
    if (item?.appearance.slot === 'trail' && profile.settings.cosmeticEffects &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches) setWalking(true);
    list.replaceChildren(...items.map(product => {
      const button = document.createElement('button');
      button.className = 'appearance-item';
      button.dataset.appearance = product.id;
      button.setAttribute('aria-pressed', String(product.id === selected));
      button.style.setProperty('--swatch', product.preview.tint);
      button.style.setProperty('--gleam', product.preview.highlight);
      const swatch = document.createElement('i');
      swatch.setAttribute('aria-hidden', 'true');
      const name = document.createElement('strong');
      name.textContent = product.name;
      const status = document.createElement('span');
      status.textContent = equipment[slot] === product.id ? '已装备' :
        ownsProduct(profile, product.id) ? '已拥有' : '锁定 · 可试穿';
      button.append(swatch, name, status);
      button.onclick = () => {
        selected = product.id;
        render(true);
        inform('');
      };
      return button;
    }));
    if (focusItem && selected) list.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  function save(change: Change, text: string) {
    if (actions.change(change)) {
      if (change === 'default' || 'remove' in change) selected = undefined;
      render();
      inform(text);
    } else inform('未能保存形象，请检查存档后重试。');
  }

  equip.onclick = () => { if (selected) save({ equip: selected }, '已更新装备。'); };
  remove.onclick = () => save({ remove: slot }, '已卸下该分类的装备。');
  target('appearance-reset').onclick = () => { setWalking(false); save('default', '已恢复初始形象。'); };
  target('appearance-left').onclick = () => preview?.rotate(-1);
  target('appearance-right').onclick = () => preview?.rotate(1);
  walk.onclick = () => setWalking(!walking);

  return {
    open() {
      inform('');
      try { preview = createAvatarPreview(host); }
      catch { inform('3D 展示暂不可用。装备仍可在关卡中使用。'); }
      walking = false;
      setWalking(false);
      slot = 'skin';
      selected = undefined;
      render();
    },
    leave() { preview?.dispose(); preview = undefined; },
    tick(dt: number) { preview?.tick(dt); },
  };
}
