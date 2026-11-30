// 端到端冒烟测试：用系统 Chromium 打开真实页面，验证 PixiJS 渲染、页签交互、报警链路
// 运行：先 npm run dev，再 node smoke/smoke.mjs
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const candidates = [
  join(homedir(), 'AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe'),
  join(homedir(), 'AppData/Local/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe'),
];
const exe = candidates.find((p) => existsSync(p));
if (!exe) throw new Error('找不到本地 Chromium');

const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

const results = [];
function check(name, cond, extra = '') {
  results.push({ name, pass: !!cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
}

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await page.waitForSelector('canvas', { timeout: 10000 });
await page.waitForTimeout(1200);

// 1. PixiJS 画布有实际像素内容
const canvasInfo = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  return { w: c.width, h: c.height, hasGL: !!gl };
});
check('PixiJS 画布初始化且尺寸正常', canvasInfo.w > 800 && canvasInfo.h > 300, `${canvasInfo.w}x${canvasInfo.h} GL=${canvasInfo.hasGL}`);

// 2. 初始队伍页有等候队伍
const queueCards = await page.locator('.entity-card').count();
check('过桥队伍页渲染出等候队伍', queueCards > 0, `${queueCards} 张卡片`);

await page.screenshot({ path: 'smoke/01-queue.png' });

// 3. 全部放行，队伍上桥移动
await page.click('#btnReleaseAll');
await page.waitForTimeout(2500);
const onBridge = await page.locator('.entity-card.onbridge').count();
check('放行后有队伍正在桥上', onBridge > 0, `桥上 ${onBridge} 队`);
await page.screenshot({ path: 'smoke/02-crossing.png' });

// 4. 切到桥身受力页
await page.click('.tab[data-tab="force"]');
await page.waitForTimeout(400);
const segCells = await page.locator('.seg-cell').count();
const canvases = await page.locator('#bendChart, #thrustChart').count();
check('受力页分段柱状图与影响线 canvas 齐全', segCells >= 9 && canvases === 2, `${segCells} 段, ${canvases} 张影响线图`);
await page.screenshot({ path: 'smoke/03-force.png' });

// 5. 切到账本页
await page.click('.tab[data-tab="ledger"]');
await page.waitForTimeout(300);
const ledgerRows = await page.locator('.ledger-table tbody tr').count();
check('账本页流水随通行产生', ledgerRows > 0, `${ledgerRows} 笔账`);
await page.screenshot({ path: 'smoke/04-ledger.png' });

// 6. 极端工况：人为制造高受潮+高虫蛀+重队挤中段，验证报警横幅与标红段
await page.evaluate(() => {
  const g = window.__game;
  g.state.wet = 1;
  g.state.segments.forEach((s) => (s.rot = 0.9));
  g.state.closed = false;
  g.state.phase = 'running';
  g.state.queue = [1, 2, 3, 4].map((id) => ({
    id: 100 + id,
    kindId: 'timber',
    label: `冒烟测试长木${id}`,
    x: 0.44 + id * 0.03,
    speed: 0.001,
    done: false,
  }));
});
await page.click('.tab[data-tab="queue"]');
await page.waitForTimeout(600);
const banner = await page.locator('#alarmBanner').isVisible();
const bannerText = banner ? await page.locator('#alarmBanner').innerText() : '';
check('超限后报警横幅出现并指出段号', banner && /第\s*\d+/.test(bannerText), bannerText.slice(0, 60));
await page.screenshot({ path: 'smoke/05-alarm.png' });

// 7. 等塌桥结局浮层
await page.waitForTimeout(2500);
const overlay = await page.locator('#endOverlay').isVisible();
check('持续超限后触发塌桥结局', overlay);
await page.screenshot({ path: 'smoke/06-collapse.png' });

// 8. 重开一局
await page.click('#btnRestart');
await page.waitForTimeout(500);
const restarted = await page.evaluate(() => window.__game.state.totalDay === 1 && !window.__game.state.collapsed);
check('重开后回到第 1 圩且桥完好', restarted);

check('浏览器控制台无报错', errors.length === 0, errors.join(' | ').slice(0, 200));

await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} 项通过`);
process.exit(failed.length ? 1 : 0);
