// 过桥队伍页：放行控制、过桥钱、封桥、当日消息

import type { Game } from '../game/engine';
import { ENTITY_KINDS, getKind } from '../game/data';

const selected = new Set<number>();

export function renderQueuePanel(game: Game, el: HTMLElement): void {
  const s = game.state;
  const waiting = s.queue.filter((q) => q.x === null && !q.done);
  const onBridge = s.queue.filter((q) => q.x !== null && !q.done);
  const done = s.queue.filter((q) => q.done);
  const canAct = !s.closed && !s.collapsed && s.phase !== 'dayEnd';
  const allDone = s.queue.length > 0 && s.queue.every((q) => q.done);
  const canNext = s.phase === 'dayEnd' || (s.phase === 'ready' && allDone);

  el.innerHTML = `
    <div class="controls">
      <div class="ctl-group">
        <label>过桥钱 <b>${s.toll}</b> 文/队
          <input type="range" min="0" max="10" value="${s.toll}" id="tollRange" />
          <span class="hint">收重了乡亲埋怨（≥6 文每队扣声望）</span>
        </label>
      </div>
      <div class="ctl-group btn-row">
        <button id="btnRelease" ${canAct && waiting.length ? '' : 'disabled'}>放行选中（<span id="selCount">${selected.size}</span>）</button>
        <button id="btnReleaseAll" class="secondary" ${canAct && waiting.length ? '' : 'disabled'}>全部放行</button>
        <button id="btnReleaseHeavy" class="secondary" ${canAct && waiting.length ? '' : 'disabled'}>只放重队</button>
        <button id="btnClose" class="${s.closed ? 'warn' : 'secondary'}" ${s.phase === 'dayEnd' || s.collapsed ? 'disabled' : ''}>
          ${s.closed ? '撤牌开桥' : '封桥'}
        </button>
        <button id="btnTurnAway" class="warn" ${s.closed && waiting.length && !onBridge.length ? '' : 'disabled'}>劝返等候队伍</button>
        <button id="btnNext" ${canNext ? '' : 'disabled'}>下一圩 →</button>
      </div>
    </div>

    <div class="queue-sections">
      <div class="queue-col">
        <h3>桥头等候（${waiting.length}）<span class="tip">勾选后放行；重队尽量别挨着</span></h3>
        <div class="entity-list">
          ${
            waiting.length === 0
              ? '<p class="empty">桥头没有人等了。</p>'
              : waiting
                  .map((e) => {
                    const k = getKind(e.kindId);
                    const heavy = k.weight >= 12;
                    return `
                    <label class="entity-card ${heavy ? 'heavy' : ''} ${selected.has(e.id) ? 'picked' : ''}">
                      <input type="checkbox" data-id="${e.id}" ${selected.has(e.id) ? 'checked' : ''} ${canAct ? '' : 'disabled'} />
                      <span class="entity-icon ic-${k.sprite}"></span>
                      <span class="entity-main">
                        <b>${e.label}</b>
                        <small>${k.name} · ${k.weight} 担 · 建议间隔 ${k.suggestedGap.toFixed(1)} 秒</small>
                      </span>
                      ${heavy ? '<em class="heavy-tag">重</em>' : ''}
                    </label>`;
                  })
                  .join('')
          }
        </div>
      </div>

      <div class="queue-col">
        <h3>正在桥上（${onBridge.length}）</h3>
        <div class="entity-list">
          ${
            onBridge.length === 0
              ? '<p class="empty">桥上空着。</p>'
              : onBridge
                  .map((e) => {
                    const k = getKind(e.kindId);
                    const pct = Math.round((e.x as number) * 100);
                    return `
                    <div class="entity-card onbridge">
                      <span class="entity-icon ic-${k.sprite}"></span>
                      <span class="entity-main">
                        <b>${k.name}</b>
                        <small>位置 ${pct}% · ${k.weight} 担</small>
                        <span class="posbar"><i style="width:${pct}%"></i></span>
                      </span>
                    </div>`;
                  })
                  .join('')
          }
        </div>
        <h3>已过完（${done.length}）· 今日已收 <b>${done.length * s.toll}</b> 文</h3>
      </div>
    </div>

    <div class="messages">
      <h3>守桥日志</h3>
      <ul>
        ${s.messages
          .slice(0, 8)
          .map((m) => `<li class="msg-${m.level}"><span class="day-tag">${m.day}圩</span>${m.text}</li>`)
          .join('')}
      </ul>
    </div>

    <div class="kind-legend">
      ${ENTITY_KINDS.map((k) => `<span class="legend-item"><i class="entity-icon ic-${k.sprite}"></i>${k.name} ${k.weight}担</span>`).join('')}
    </div>
  `;

  // ---- 事件绑定 ----
  el.querySelector<HTMLInputElement>('#tollRange')?.addEventListener('input', (ev) => {
    game.setToll(Number((ev.target as HTMLInputElement).value));
  });

  el.querySelectorAll<HTMLInputElement>('input[type=checkbox][data-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const id = Number(cb.dataset.id);
      if (cb.checked) selected.add(id);
      else selected.delete(id);
      renderQueuePanel(game, el);
    });
  });

  el.querySelector('#btnRelease')?.addEventListener('click', () => {
    game.release([...selected]);
    selected.clear();
  });
  el.querySelector('#btnReleaseAll')?.addEventListener('click', () => {
    selected.clear();
    game.releaseAll();
  });
  el.querySelector('#btnReleaseHeavy')?.addEventListener('click', () => {
    const heavyIds = waiting.filter((q) => getKind(q.kindId).weight >= 12).map((q) => q.id);
    game.release(heavyIds);
    selected.clear();
  });
  el.querySelector('#btnClose')?.addEventListener('click', () => game.setClosed(!s.closed));
  el.querySelector('#btnTurnAway')?.addEventListener('click', () => game.turnAwayAll());
  el.querySelector('#btnNext')?.addEventListener('click', () => game.nextDay());
}

/** 切走页签时清空勾选，避免状态串 */
export function clearSelection(): void {
  selected.clear();
}
