// 入口：装配游戏引擎、PixiJS 场景、三个页签与主循环

import './styles.css';
import { Game } from './game/engine';
import { BridgeScene } from './pixi/scene';
import { renderTopbar, renderAlarmBanner } from './ui/topbar';
import { renderQueuePanel, clearSelection } from './ui/queuePanel';
import { renderForcePanel } from './ui/forcePanel';
import { renderLedgerPanel } from './ui/ledgerPanel';

const game = new Game();
const scene = new BridgeScene();

const els = {
  stage: document.querySelector<HTMLElement>('#pixi-stage')!,
  chips: document.querySelector<HTMLElement>('#statusChips')!,
  banner: document.querySelector<HTMLElement>('#alarmBanner')!,
  tabs: document.querySelector<HTMLElement>('#tabs')!,
  queue: document.querySelector<HTMLElement>('#panelQueue')!,
  force: document.querySelector<HTMLElement>('#panelForce')!,
  ledger: document.querySelector<HTMLElement>('#panelLedger')!,
};

let activeTab = 'queue';

function renderDom(): void {
  renderTopbar(game, els.chips);
  renderAlarmBanner(game, els.banner);
  if (activeTab === 'queue') renderQueuePanel(game, els.queue);
  else if (activeTab === 'force') renderForcePanel(game, els.force);
  else renderLedgerPanel(game, els.ledger);
  renderOverlay();
}

function renderOverlay(): void {
  let overlay = document.querySelector<HTMLElement>('#endOverlay');
  const phase = game.state.phase;
  const show = phase === 'won' || phase === 'lost';
  if (!show) {
    overlay?.remove();
    return;
  }
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'endOverlay';
    overlay.className = 'overlay';
    document.body.appendChild(overlay);
  }
  const won = phase === 'won';
  overlay.innerHTML = `
    <div class="overlay-card ${won ? 'win' : 'lose'}">
      <h2>${won ? '🏮 一年守成' : '🌧 廊桥塌了'}</h2>
      <p>${
        won
          ? `二十四圩风雨都过来了，三溪廊桥完好。余钱 ${game.state.coins} 文，声望 ${game.state.reputation}。`
          : `${game.state.bridge.name} 没能撑过第 ${game.state.totalDay} 圩。老人的话没错：重东西不能挤在一处。`
      }</p>
      <p class="hint">累计通行 ${game.state.served} 队，劝返 ${game.state.turnedAway} 队。</p>
      <button id="btnRestart">从头再守一年</button>
    </div>`;
  overlay.querySelector('#btnRestart')?.addEventListener('click', () => {
    game.restart();
    overlay?.remove();
  });
}

async function main(): Promise<void> {
  await scene.init(els.stage);

  // 物理推进：PixiJS ticker（dt 秒）
  let last = performance.now();
  let domAcc = 0;
  function frame(now: number): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.tick(dt);
    scene.update(game.state, game.currentReading());

    // DOM 面板约 5 帧/秒重绘即可，文字不需要每帧刷新
    domAcc += dt;
    if (domAcc >= 0.2) {
      domAcc = 0;
      renderDom();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 页签切换
  els.tabs.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('.tab');
    if (!btn) return;
    activeTab = btn.dataset.tab!;
    clearSelection();
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === btn));
    document.querySelectorAll('.panel').forEach((p) => {
      p.classList.toggle('active', (p as HTMLElement).dataset.panel === activeTab);
    });
    renderDom();
  });

  renderDom();
}

main();

// 调试 / 冒烟测试句柄
declare global {
  interface Window {
    __game: Game;
    __scene: BridgeScene;
  }
}
window.__game = game;
window.__scene = scene;
