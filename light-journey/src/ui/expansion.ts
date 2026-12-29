import type { GameState } from '../core/game-state.ts';
import { optical, traceLight } from '../mechanisms/optics.ts';
import { mechanismRejection, nextMechanismState } from '../mechanisms/rules.ts';

export function expansionHud(activate: (index: number) => void) {
  const controls = document.getElementById('puzzle-controls')!;
  const switches = document.getElementById('puzzle-switches')!;
  const readout = document.getElementById('puzzle-readout')!;
  const hint = document.getElementById('puzzle-hint')!;
  let level = -1;
  let shown = '';
  return (game: GameState, collected: boolean) => {
    controls.hidden = !game.level.chapter;
    if (!game.level.chapter) return;
    if (level !== game.index) {
      level = game.index;
      hint.textContent = game.level.hint ?? '';
      controls.querySelector('details')!.open = false;
      shown = '';
    }
    const key = [game.player, game.states.join(','), game.rotating?.i, game.moving, game.complete,
      collected, Math.ceil(game.docking), game.lastError].join('|');
    if (shown === key) return;
    shown = key;
    const { lit } = traceLight(game.level, game.states);
    const receiverCount = game.level.optics?.receivers.length ?? 0;
    readout.textContent = [
      collected ? '棱晶已收集' : '棱晶待寻',
      receiverCount > 0 ? '受光 ' + lit.size + ' / ' + receiverCount : '',
      game.docking > 0 ? '空船归航 ' + Math.ceil(game.docking) + ' 秒' : '',
      game.lastError === 'stranded' ? '这次切换会困住旅人' : game.lastError === 'blocked' ? '前路还未接通' : '',
    ].filter(Boolean).join('　·　');
    switches.replaceChildren(...game.level.mechanisms.flatMap((device, index) => {
      if (!(optical(device) || device.type === 'platform') || mechanismRejection(device, game.player)) return [];
      const button = document.createElement('button');
      button.className = 'text-button puzzle-switch';
      button.dataset.control = device.id;
      const state = game.states[index];
      const next = nextMechanismState(device, game.player, state);
      button.disabled = game.moving || !!game.rotating || game.complete || next === state;
      const action = device.type === 'platform'
        ? game.player === device.node ? '航向下一泊位' : next === state ? '平台已靠岸' : '呼叫平台'
        : device.states[state].label + ' ↻ ' + device.states[next].label;
      button.textContent = device.label + ' · ' + action;
      button.onclick = () => activate(index);
      return [button];
    }));
  };
}
