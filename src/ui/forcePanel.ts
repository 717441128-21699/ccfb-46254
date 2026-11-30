// 桥身受力页：分段弯折/上限柱状图、拱脚推力、挤聚对比、影响线示意

import { compareCrowdVsSpread, thrustInfluence, bendInfluence } from '../game/physics';
import { getKind } from '../game/data';
import type { Game } from '../game/engine';

export function renderForcePanel(game: Game, el: HTMLElement): void {
  const s = game.state;
  const r = game.currentReading();
  const n = s.bridge.segments;
  const maxBend = Math.max(...r.segments.map((x) => x.bend), ...r.segments.map((x) => x.bendCapacity), 1);

  const segBars = r.segments
    .map((seg) => {
      const loadPct = (seg.bend / maxBend) * 100;
      const capPct = (seg.bendCapacity / maxBend) * 100;
      const cls = seg.alarm ? 'bar-alarm' : seg.ratio >= 0.8 ? 'bar-warn' : 'bar-ok';
      return `
      <div class="seg-cell ${seg.alarm ? 'seg-alarm' : ''}">
        <div class="seg-title">第${seg.index + 1}段</div>
        <div class="seg-chart">
          <div class="cap-line" style="bottom:${capPct}%" title="上限 ${seg.bendCapacity.toFixed(1)}"></div>
          <div class="load-bar ${cls}" style="height:${loadPct}%"></div>
        </div>
        <div class="seg-num ${seg.alarm ? 'num-alarm' : ''}">${(seg.ratio * 100).toFixed(0)}%</div>
        <div class="seg-detail">弯折 ${seg.bend.toFixed(1)}<br/>上限 ${seg.bendCapacity.toFixed(1)}<br/>虫蛀 ${(s.segments[seg.index].rot * 100).toFixed(0)}%</div>
      </div>`;
    })
    .join('');

  // 挤聚 vs 分开：优先用当前桥上的真实荷载，没有就用一组示例重队
  const onBridge = s.queue.filter((q) => q.x !== null && !q.done);
  const demoWeights = onBridge.length
    ? onBridge.map((q) => getKind(q.kindId).weight)
    : [16, 22, 4.5];
  const cmp = compareCrowdVsSpread(demoWeights, n);
  const midCap = r.segments[Math.floor(n / 2)].bendCapacity;
  const demoNames = onBridge.length
    ? onBridge.map((q) => getKind(q.kindId).name).join('、')
    : '水牛 + 板车 + 挑担客（示例）';

  el.innerHTML = `
    <div class="force-head">
      <h3>${s.bridge.name} · ${n} 段受力（单位：担·跨长）</h3>
      <p class="hint">柱高是当前弯折，横杠是该段受潮虫蛀后的上限；百分比 = 弯折 ÷ 上限，≥100% 报警，≥130% 开始伤木。</p>
    </div>
    <div class="seg-grid">${segBars}</div>

    <div class="thrust-row ${r.thrustAlarm ? 'seg-alarm' : r.thrustRatio >= 0.8 ? 'bar-warn' : ''}">
      <b>拱脚推力</b>
      <div class="thrust-bar">
        <div class="load-bar ${r.thrustAlarm ? 'bar-alarm' : r.thrustRatio >= 0.8 ? 'bar-warn' : 'bar-ok'}"
             style="width:${Math.min(100, r.thrustRatio * 100)}%"></div>
      </div>
      <span>${r.thrust.toFixed(1)} / ${r.thrustCapacity.toFixed(1)} 担（${(r.thrustRatio * 100).toFixed(0)}%）</span>
    </div>

    <div class="compare-box">
      <h3>同一样重的东西，挤在中段 vs 分开走 —— 桥中段弯折对比</h3>
      <p class="hint">荷载：${demoNames}</p>
      <div class="compare-bars">
        <div class="cmp-col">
          <div class="cmp-bar crowded" style="height:${Math.min(100, (cmp.crowded / Math.max(cmp.crowded, midCap)) * 100)}%">
            ${cmp.crowded.toFixed(1)}
          </div>
          <label>挤在桥中段</label>
        </div>
        <div class="cmp-col">
          <div class="cmp-bar spread" style="height:${Math.min(100, (cmp.spread / Math.max(cmp.crowded, midCap)) * 100)}%">
            ${cmp.spread.toFixed(1)}
          </div>
          <label>分开放行</label>
        </div>
        <div class="cmp-verdict">
          中段弯折相差 <b>${(cmp.crowded - cmp.spread).toFixed(1)}</b>（${(100 * (1 - cmp.spread / cmp.crowded)).toFixed(0)}%）。
          ${cmp.crowded > midCap && cmp.spread <= midCap ? '<b class="num-alarm">挤着会报警，拆开就能过。</b>' : ''}
        </div>
      </div>
    </div>

    <div class="influence-box">
      <h3>为什么桥中段最敏感？—— 影响线</h3>
      <div class="influence-grid">
        <figure>
          <canvas id="bendChart" width="440" height="220"></canvas>
          <figcaption>桥中段截面的弯折影响线：一物从桥头走到桥中，中段弯折由 0 升到峰值 0.25×重量</figcaption>
        </figure>
        <figure>
          <canvas id="thrustChart" width="440" height="220"></canvas>
          <figcaption>拱脚推力影响线 4x(1−x)：站正中推力等于全重，站拱脚几乎为零</figcaption>
        </figure>
      </div>
      <ul class="rule-list">
        <li>同一重物站桥中间时，桥中间弯折比站桥头时大（桥头处影响线值为 0）。</li>
        <li>多样东西同时在桥上，总受力 = 各自单独在桥上时受力逐项相加（叠加原理）。</li>
        <li>受潮系数 = 1 − 0.35×受潮度；虫蛀系数 = 1 − 0.5×虫蛀度，两个系数一起压低上限。</li>
      </ul>
    </div>
  `;

  drawInfluenceChart(el.querySelector<HTMLCanvasElement>('#bendChart')!, (x) => bendInfluence(0.5, x), 0.25, '弯折影响线 M(0.5, x)');
  drawInfluenceChart(el.querySelector<HTMLCanvasElement>('#thrustChart')!, thrustInfluence, 1, '推力影响线 T(x)');
}

function drawInfluenceChart(canvas: HTMLCanvasElement, fn: (x: number) => number, peak: number, title: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W2 = canvas.width;
  const H2 = canvas.height;
  const pad = { l: 42, r: 16, t: 30, b: 34 };
  const pw = W2 - pad.l - pad.r;
  const ph = H2 - pad.t - pad.b;
  ctx.clearRect(0, 0, W2, H2);

  // 网格与轴
  ctx.strokeStyle = '#d8d2c4';
  ctx.lineWidth = 1;
  ctx.font = '11px Microsoft YaHei, sans-serif';
  ctx.fillStyle = '#7a6f5e';
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (ph * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(W2 - pad.r, y);
    ctx.stroke();
    const val = (peak * (1 - i / 4)).toFixed(2);
    ctx.fillText(val, 8, y + 4);
  }
  ctx.strokeStyle = '#6b5f4c';
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, pad.t + ph);
  ctx.lineTo(W2 - pad.r, pad.t + ph);
  ctx.stroke();

  // 影响线曲线
  ctx.strokeStyle = '#b35c36';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 100; i++) {
    const x = i / 100;
    const px = pad.l + x * pw;
    const py = pad.t + ph - (fn(x) / peak) * ph;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // 填充
  ctx.lineTo(pad.l + pw, pad.t + ph);
  ctx.lineTo(pad.l, pad.t + ph);
  ctx.closePath();
  ctx.fillStyle = 'rgba(179,92,54,0.15)';
  ctx.fill();

  // 标注
  ctx.fillStyle = '#4a3f30';
  ctx.font = 'bold 13px Microsoft YaHei, sans-serif';
  ctx.fillText(title, pad.l, 18);
  ctx.font = '11px Microsoft YaHei, sans-serif';
  ctx.fillText('桥头 x=0', pad.l - 6, H2 - 10);
  ctx.fillText('桥中 x=0.5', pad.l + pw / 2 - 22, H2 - 10);
  ctx.fillText('桥头 x=1', W2 - pad.r - 42, H2 - 10);
}
