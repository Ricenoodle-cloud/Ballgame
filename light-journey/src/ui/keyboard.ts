import type { GameState } from '../core/game-state.ts';
import type { Hit } from '../scenes/picking.ts';
import { mechanismRejection } from '../mechanisms/rules.ts';
import { glyph } from './icons.ts';

interface Target {
  node: string;
  label: string;
  hit: Hit;
}

const directions = ['上', '右上', '右', '右下', '下', '左下', '左', '左上'];
const label = { bridge: '旋转桥梁', lift: '升降台', mirror: '反射镜', prism: '分光棱镜', filter: '颜色滤镜', platform: '移动平台' };

export function createKeyboardNavigation(actions: {
  game: GameState;
  enabled(): boolean;
  project(node: string): { x: number; y: number };
  activate(hit: Hit): void;
}) {
  const { game } = actions;
  const panel = document.getElementById('keyboard-panel')!;
  const marker = document.getElementById('keyboard-marker')!;
  const toggle = document.getElementById('keyboard-toggle')!;
  const choose = document.getElementById('keyboard-target') as HTMLButtonElement;
  let targets: Target[] = [];
  let cursor = 0;
  let snapshot = '';
  toggle.append(glyph('key'));

  function selection() {
    const target = targets[cursor];
    marker.hidden = !target || choose.disabled;
    if (marker.hidden || !target) return;
    const point = actions.project(target.node);
    marker.style.left = point.x + 'px';
    marker.style.top = point.y + 'px';
  }

  function refresh() {
    if (panel.hidden) return;
    if (!actions.enabled()) { close(false); return; }

    const busy = game.moving || Boolean(game.rotating);
    const key = [game.index, game.player, ...game.states].join('|');
    if (snapshot !== key) {
      snapshot = key;
      const origin = actions.project(game.player);
      const neighbours = new Set(game.edges().flatMap(([a, b]) => a === game.player ? [b] : b === game.player ? [a] : []));
      targets = [...neighbours].map(node => {
        const point = actions.project(node);
        const angle = Math.atan2(point.x - origin.x, origin.y - point.y);
        const direction = directions[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
        const destination = node === game.level.goal ? '终点' : direction + '方落脚点';
        return { node, label: '前往' + destination, hit: { node } };
      });
      game.level.mechanisms.forEach((device, mechanism) => {
        if (device.type === 'light' || mechanismRejection(device, game.player)) return;
        targets.push({ node: device.node, label: '操作' + label[device.type], hit: { mechanism } });
      });
      cursor = 0;
    }
    const target = targets[cursor];
    choose.disabled = busy || !target;
    const text = busy ? '旅人正在行动' : target ? target.label + ' · ' + (cursor + 1) + '/' + targets.length : '暂无可达目标';
    if (choose.textContent !== text) choose.textContent = text;
    selection();
  }

  function cycle(delta: number) {
    if (!targets.length || choose.disabled) return;
    cursor = (cursor + delta + targets.length) % targets.length;
    refresh();
  }

  function close(focus = true) {
    panel.hidden = true;
    marker.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (focus) toggle.focus();
  }

  function open() {
    if (!actions.enabled()) return;
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    snapshot = '';
    refresh();
    (choose.disabled ? toggle : choose).focus();
  }

  toggle.onclick = () => panel.hidden ? open() : close();
  document.getElementById('keyboard-prev')!.onclick = () => cycle(-1);
  document.getElementById('keyboard-next')!.onclick = () => cycle(1);
  choose.onclick = () => {
    if (actions.enabled() && !choose.disabled && targets[cursor]) {
      actions.activate(targets[cursor].hit);
      refresh();
    }
  };

  document.addEventListener('keydown', event => {
    if (!actions.enabled() || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.key.toLowerCase() === 'k') {
      event.preventDefault();
      toggle.click();
    } else if (!panel.hidden && event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    } else if (!panel.hidden && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      cycle(event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1);
    } else if (!panel.hidden && event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      choose.click();
    }
  }, { capture: true });

  return { refresh };
}
