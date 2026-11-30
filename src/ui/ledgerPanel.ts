// 修桥账本页：收支流水、各段虫蛀与修缮、桐油油护、年度盈亏

import type { Game } from '../game/engine';

export function renderLedgerPanel(game: Game, el: HTMLElement): void {
  const s = game.state;
  const busy = s.queue.some((q) => q.x !== null && !q.done);
  const canRepair = !busy && !s.collapsed;

  const income = s.ledger.filter((e) => e.amount > 0).reduce((a, b) => a + b.amount, 0);
  const expense = -s.ledger.filter((e) => e.amount < 0).reduce((a, b) => a + b.amount, 0);

  const segRows = s.segments
    .map((seg) => {
      const cost = Math.round(15 + 26 * seg.rot);
      const lvl = seg.rot >= 0.4 ? 'rot-bad' : seg.rot >= 0.18 ? 'rot-mid' : 'rot-ok';
      return `
      <tr>
        <td>第 ${seg.index + 1} 段</td>
        <td><span class="rot-pill ${lvl}">${(seg.rot * 100).toFixed(0)}%</span></td>
        <td>${s.bridge.baseBendCapacity.toFixed(0)} → ${game.currentReading().segments[seg.index].bendCapacity.toFixed(1)}</td>
        <td><button class="mini" data-repair="${seg.index}" ${canRepair && s.coins >= cost ? '' : 'disabled'}>换腐木 ${cost} 文</button></td>
      </tr>`;
    })
    .join('');

  const rows = s.ledger
    .slice(-30)
    .reverse()
    .map(
      (e) => `
      <tr class="${e.amount > 0 ? 'in' : 'out'}">
        <td>${e.day} 圩</td>
        <td>${e.reason}</td>
        <td class="amt">${e.amount > 0 ? '+' : ''}${e.amount}</td>
      </tr>`,
    )
    .join('');

  el.innerHTML = `
    <div class="ledger-summary">
      <div class="sum-card"><span>余钱</span><b>${s.coins} 文</b></div>
      <div class="sum-card in"><span>累计收入</span><b>+${income} 文</b></div>
      <div class="sum-card out"><span>累计支出</span><b>−${expense} 文</b></div>
      <div class="sum-card"><span>累计通行</span><b>${s.served} 队</b></div>
      <div class="sum-card"><span>劝返</span><b>${s.turnedAway} 队</b></div>
      <div class="sum-card"><span>声望</span><b>${s.reputation}</b></div>
    </div>

    <div class="repair-box">
      <h3>修桥料价（桥上有人时不能动工）</h3>
      <p class="hint">虫蛀越深的段，换料越贵；桐油油护可整体去潮并压住虫蛀（14 文）。</p>
      <table class="seg-table">
        <thead><tr><th>桥身段</th><th>虫蛀程度</th><th>弯折上限 原始 → 现在</th><th>修缮</th></tr></thead>
        <tbody>${segRows}</tbody>
      </table>
      <div class="oil-row">
        <button id="btnOil" ${canRepair && s.coins >= 14 ? '' : 'disabled'}>全桥桐油油护（14 文，受潮 −32%，各段虫蛀 −3%）</button>
        <span class="hint">受潮当前 ${(s.wet * 100).toFixed(0)}%，使全桥上限乘 ${(1 - 0.35 * s.wet).toFixed(2)}</span>
      </div>
    </div>

    <div class="ledger-book">
      <h3>账本流水（最近 30 笔）</h3>
      <table class="ledger-table">
        <thead><tr><th>圩日</th><th>事由</th><th>钱（文）</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="3" class="empty">还没有账。</td></tr>'}</tbody>
      </table>
    </div>
  `;

  el.querySelectorAll<HTMLButtonElement>('button[data-repair]').forEach((btn) => {
    btn.addEventListener('click', () => game.repairSegment(Number(btn.dataset.repair)));
  });
  el.querySelector('#btnOil')?.addEventListener('click', () => game.oilBridge());
}
