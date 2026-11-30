// 顶部状态条与报警横幅

import type { Game } from '../game/engine';
import { WEATHER_INFO } from '../game/types';

export function renderTopbar(game: Game, el: HTMLElement): void {
  const s = game.state;
  const levelDay = s.day;
  const chips: [string, string, string][] = [
    ['第', `${s.totalDay}/24 圩`, `（本桥第 ${levelDay} 圩）`],
    ['桥', s.bridge.name, s.bridge.stream + ' 溪'],
    ['天', WEATHER_INFO[s.weather].name, ''],
    ['钱', `${s.coins} 文`, ''],
    ['声望', `${s.reputation}`, ''],
    ['受潮', `${(s.wet * 100).toFixed(0)}%`, ''],
    ['虫蛀', `${(s.segments.reduce((a, b) => a + b.rot, 0) / s.segments.length * 100).toFixed(0)}%`, '均值'],
  ];
  el.innerHTML = chips
    .map(
      ([k, v, sub]) => `
      <div class="chip">
        <span class="chip-k">${k}</span>
        <span class="chip-v">${v}</span>
        ${sub ? `<span class="chip-sub">${sub}</span>` : ''}
      </div>`,
    )
    .join('');
}

export function renderAlarmBanner(game: Game, el: HTMLElement): void {
  const reading = game.currentReading();
  const badSegs = reading.segments.filter((r) => r.alarm).map((r) => r.index + 1);
  const messages: string[] = [];
  if (badSegs.length > 0) {
    messages.push(`桥身第 ${badSegs.join('、')} 段弯折超过上限！`);
  }
  if (reading.thrustAlarm) messages.push('拱脚推力超过上限！');
  if (game.state.weather === 'storm' && !game.state.closed) {
    messages.push('山洪暴雨，溪水猛涨——考虑封桥。');
  }
  if (messages.length === 0) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = messages.map((m) => `⚠ ${m}`).join('　');
}
