// PixiJS 场景：山溪、木拱廊桥、分段受力标记、过桥人畜车、雨与山洪
// 全部用 PixiJS v8 的 Graphics 手绘，不依赖任何图片资源。

import { Application, Container, Graphics, Text } from 'pixi.js';
import { getKind } from '../game/data';
import type { ForceReading } from '../game/types';
import type { GameState, Weather } from '../game/types';

const W = 1000;
const H = 400;

const DECK_Y = 212;
const DECK_LEFT = 132;
const DECK_RIGHT = 868;
const SPAN = DECK_RIGHT - DECK_LEFT;
const ARCH_SAG = 76;
const ROOF_Y = 148;
const ROOF_RIDGE = 124;

const RAIN_DENSITY: Record<Weather, number> = {
  sunny: 0,
  cloudy: 0,
  drizzle: 60,
  rain: 140,
  storm: 240,
};

interface RainDrop {
  x: number;
  y: number;
  v: number;
  len: number;
}

export class BridgeScene {
  private app = new Application();
  private root = new Container();
  private markerLayer = new Container();
  private entityLayer = new Container();
  private rainLayer = new Graphics();
  private waterLayer = new Graphics();
  private bridgeLayer = new Graphics();
  private collapseAt = 0;
  private rain: RainDrop[] = [];
  private ready = false;
  private lastState: GameState | null = null;
  private sun!: Graphics;
  private clouds!: Graphics;

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      width: W,
      height: H,
      antialias: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
      background: 0xdcebf2,
    });
    host.innerHTML = '';
    host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.root);
    this.drawBackdrop(this.root);
    this.root.addChild(this.waterLayer, this.bridgeLayer, this.markerLayer, this.entityLayer, this.rainLayer);
    this.ready = true;

    this.app.ticker.add(() => {
      if (!this.lastState) return;
      const t = this.app.ticker.lastTime / 1000;
      this.drawWater(t, this.lastState.weather);
      this.drawRain(t, this.lastState.weather);
      this.drawSky(this.lastState.weather);
      if (this.lastState.collapsed) this.drawCollapse(t);
    });
  }

  /** 按天气显隐日头、画云 */
  private drawSky(weather: Weather): void {
    const rainLevel: Record<Weather, number> = { sunny: 0, cloudy: 0.2, drizzle: 0.5, rain: 0.8, storm: 1 };
    const level = rainLevel[weather];
    this.sun.visible = level < 0.5;
    const c = this.clouds;
    c.clear();
    if (level <= 0) return;
    const grey = weather === 'storm' ? 0x6b7278 : 0xe8ecee;
    const drift = (this.app.ticker.lastTime / 60) % 40;
    for (const base of [180, 480, 760]) {
      const cx = base + drift - 40;
      c.ellipse(cx, 70, 56, 20)
        .ellipse(cx + 42, 78, 44, 17)
        .ellipse(cx - 40, 80, 38, 15)
        .fill({ color: grey, alpha: 0.55 + level * 0.35 });
    }
  }

  /** 每帧由外部调用：刷新受力段颜色与桥上人畜车 */
  update(state: GameState, reading: ForceReading): void {
    this.lastState = state;
    if (!this.ready) return;
    this.drawBridge();
    this.drawMarkers(reading, state);
    this.drawEntities(state);
  }

  // ---------- 背景 ----------

  private drawBackdrop(parent: Container): void {
    const g = new Graphics();
    // 天色
    g.rect(0, 0, W, H).fill(0xdcebf2);
    g.rect(0, 180, W, 80).fill(0xc7dccf);
    // 远山
    g.poly([0, 200, 120, 110, 240, 180, 360, 96, 520, 190, 660, 120, 820, 185, 1000, 115, 1000, 260, 0, 260])
      .fill(0x8fae9b);
    // 近山
    g.poly([0, 235, 160, 165, 320, 230, 470, 158, 640, 232, 790, 170, 1000, 228, 1000, 270, 0, 270])
      .fill(0x6f927c);
    // 日头（雨天藏到云后）
    this.sun = new Graphics();
    this.sun.circle(880, 62, 26).fill(0xf4d58d);
    g.addChild(this.sun);
    this.clouds = new Graphics();
    g.addChild(this.clouds);
    // 两岸坡地
    g.poly([0, 240, 132, 218, 132, H, 0, H]).fill(0x7d6b4f);
    g.poly([868, 218, 1000, 238, 1000, H, 868, H]).fill(0x7d6b4f);
    g.poly([0, 252, 132, 232, 132, H, 0, H]).fill(0x6b5a42);
    g.poly([868, 232, 1000, 250, 1000, H, 868, H]).fill(0x6b5a42);
    parent.addChild(g);

    const tag = new Text({
      text: '闽浙山区 · 木拱廊桥',
      style: { fill: 0x3d5244, fontSize: 15, fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif' },
    });
    tag.position.set(18, 16);
    parent.addChild(tag);
  }

  // ---------- 溪水 ----------

  private drawWater(t: number, weather: Weather): void {
    const g = this.waterLayer;
    g.clear();
    const rainLevel: Record<Weather, number> = { sunny: 0, cloudy: 0, drizzle: 6, rain: 16, storm: 34 };
    const rise = rainLevel[weather];
    const top = 258 - rise;
    g.rect(0, top, W, H - top).fill(weather === 'storm' ? 0x5e7d86 : 0x7fa8b5);
    // 波纹
    for (let row = 0; row < 4; row++) {
      const y = top + 14 + row * 26;
      g.moveTo(0, y);
      for (let x = 0; x <= W; x += 18) {
        g.lineTo(x, y + Math.sin(x * 0.03 + t * 2.2 + row) * 3);
      }
      g.stroke({ width: 1.4, color: 0xcfe2e6, alpha: 0.55 });
    }
    if (weather === 'storm') {
      // 山洪浪头白沫
      for (let i = 0; i < 12; i++) {
        const x = ((t * 120 + i * 90) % (W + 80)) - 40;
        g.circle(x, top + 8 + (i % 3) * 18, 5 + (i % 2) * 2).fill({ color: 0xffffff, alpha: 0.5 });
      }
    }
  }

  // ---------- 廊桥 ----------

  private archY(x: number): number {
    const u = (x - DECK_LEFT) / SPAN;
    return DECK_Y + ARCH_SAG * 4 * u * (1 - u);
  }

  private drawBridge(): void {
    const g = this.bridgeLayer;
    g.clear();
    const wood = 0x8a5a36;
    const darkWood = 0x6e4526;
    const roof = 0x5c4033;

    // 拱架（两层编木的示意：主拱 + 副拱）
    g.moveTo(DECK_LEFT, DECK_Y);
    for (let x = DECK_LEFT; x <= DECK_RIGHT; x += 12) g.lineTo(x, this.archY(x));
    g.stroke({ width: 7, color: darkWood, cap: 'round' });

    g.moveTo(DECK_LEFT, DECK_Y - 6);
    for (let x = DECK_LEFT; x <= DECK_RIGHT; x += 12) g.lineTo(x, this.archY(x) - 12);
    g.stroke({ width: 4, color: wood, cap: 'round' });

    // 拱脚（两端撑在岸上的块石 + 木端）
    for (const x0 of [DECK_LEFT, DECK_RIGHT]) {
      g.rect(x0 - 14, DECK_Y - 8, 22, 30).fill(0x7a7a72);
      g.rect(x0 - 8, DECK_Y - 4, 12, 12).fill(darkWood);
    }

    // 立柱（剪刀苗/三节苗的简化示意）
    const posts = 9;
    for (let i = 1; i < posts; i++) {
      const x = DECK_LEFT + (SPAN * i) / posts;
      g.moveTo(x, DECK_Y - 2).lineTo(x, this.archY(x) - 4).stroke({ width: 3, color: wood });
    }

    // 桥面木板
    g.rect(DECK_LEFT - 6, DECK_Y - 8, SPAN + 12, 10).fill(wood);
    g.rect(DECK_LEFT - 6, DECK_Y + 1, SPAN + 12, 3).fill(darkWood);

    // 廊屋立柱
    const bayCount = 11;
    for (let i = 0; i <= bayCount; i++) {
      const x = DECK_LEFT + (SPAN * i) / bayCount;
      g.rect(x - 2, ROOF_Y, 4, DECK_Y - 8 - ROOF_Y).fill(darkWood);
    }
    // 廊屋两侧挡板（半高）
    g.rect(DECK_LEFT, ROOF_Y + 26, SPAN, 5).fill({ color: wood, alpha: 0.85 });

    // 长坡屋顶
    g.poly([
      DECK_LEFT - 14, ROOF_Y,
      W / 2, ROOF_RIDGE,
      DECK_RIGHT + 14, ROOF_Y,
    ]).fill(roof);
    g.moveTo(DECK_LEFT - 14, ROOF_Y).lineTo(W / 2, ROOF_RIDGE).lineTo(DECK_RIGHT + 14, ROOF_Y)
      .stroke({ width: 2, color: 0x442d22 });
    // 瓦楞
    for (let i = 1; i < 14; i++) {
      const x = DECK_LEFT + (SPAN * i) / 14;
      const y = ROOF_Y - ((ROOF_Y - ROOF_RIDGE) * (1 - Math.abs(x - W / 2) / (SPAN / 2)));
      g.moveTo(x, y + 4).lineTo(x, y + 9).stroke({ width: 1, color: 0x4a3328, alpha: 0.6 });
    }

    // 两端桥亭（小歇山顶）
    for (const cx of [DECK_LEFT + 8, DECK_RIGHT - 8]) {
      g.poly([cx - 30, ROOF_Y - 2, cx, ROOF_RIDGE - 16, cx + 30, ROOF_Y - 2]).fill(0x4e362b);
      g.rect(cx - 4, ROOF_Y - 2, 8, DECK_Y - 8 - (ROOF_Y - 2)).fill(darkWood);
    }
  }

  // ---------- 分段受力标记 ----------

  private drawMarkers(reading: ForceReading, state: GameState): void {
    const g = new Graphics();
    const n = state.bridge.segments;
    const segW = SPAN / n;
    for (let i = 0; i < n; i++) {
      const r = reading.segments[i];
      const x = DECK_LEFT + segW * i;
      let color = 0x4f9d69; // 绿：安全
      if (r.alarm) color = 0xd23b3b; // 红：报警
      else if (r.ratio >= 0.8) color = 0xe3a72e; // 黄：接近上限
      // 受力条画在桥面下沿，避开拱脚石
      g.rect(x + 3, DECK_Y + 5, segW - 6, 6).fill({ color, alpha: 0.95 });
      // 虫蛀点画在廊屋挡板上
      if (state.segments[i].rot > 0.08) {
        g.circle(x + segW / 2, ROOF_Y + 28.5, 2.5).fill({ color: 0x2b1d12, alpha: Math.min(1, state.segments[i].rot * 3) });
      }
    }
    this.markerLayer.removeChildren().forEach((c) => c.destroy());
    this.markerLayer.addChild(g);

    // 拱脚推力标记：画在桥端上方的亭柱旁，保证任何状态都看得见
    const tColor = reading.thrustAlarm ? 0xd23b3b : reading.thrustRatio >= 0.8 ? 0xe3a72e : 0x4f9d69;
    for (const x0 of [DECK_LEFT, DECK_RIGHT]) {
      const tg = new Graphics();
      tg.circle(x0, ROOF_Y - 14, 8).fill({ color: 0xfffaf0, alpha: 0.9 });
      tg.circle(x0, ROOF_Y - 14, 6).fill(tColor);
      this.markerLayer.addChild(tg);
    }
  }

  // ---------- 人畜车 ----------

  private drawEntities(state: GameState): void {
    this.entityLayer.removeChildren().forEach((c) => c.destroy());
    // 等候区随溪水上涨整体抬高，保证队伍始终站在岸上
    const rainLevel: Record<Weather, number> = { sunny: 0, cloudy: 0, drizzle: 6, rain: 16, storm: 34 };
    const groundY = DECK_Y + 14 - rainLevel[state.weather];
    let waitSlot = 0;
    for (const e of state.queue) {
      if (e.done) continue;
      const kind = getKind(e.kindId);
      let px: number;
      let py = DECK_Y - 10;
      if (e.x === null) {
        // 左岸坡地等候区：两列纵队排开，不占桥面
        const col = waitSlot % 2;
        const row = Math.floor(waitSlot / 2);
        px = 30 + col * 30;
        py = groundY - row * 24;
        waitSlot++;
      } else {
        px = DECK_LEFT + e.x * SPAN;
      }
      const g = this.makeEntityGraphic(kind.sprite, kind.color);
      g.position.set(px, py);
      this.entityLayer.addChild(g);

      if (e.x !== null && (e.kindId === 'buffalo' || e.kindId === 'cart' || e.kindId === 'timber')) {
        const label = new Text({
          text: `${kind.weight}担`,
          style: { fill: 0x2b2118, fontSize: 11, fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif' },
        });
        label.anchor.set(0.5, 1);
        // 标签左右错开，重队挤近时不互相压住
        const stagger = (e.id % 2 === 0 ? 1 : -1) * 7;
        label.position.set(px + stagger, py - 20);
        this.entityLayer.addChild(label);
      }
    }
  }

  private makeEntityGraphic(sprite: string, color: number): Graphics {
    const g = new Graphics();
    const skin = 0xe8b88f;
    switch (sprite) {
      case 'person':
        g.circle(0, -14, 4).fill(skin);
        g.roundRect(-4, -10, 8, 12, 3).fill(color);
        g.moveTo(-2, 2).lineTo(-3, 9).moveTo(2, 2).lineTo(3, 9).stroke({ width: 2, color: 0x3a2c20 });
        break;
      case 'porter':
        g.circle(0, -14, 4).fill(skin);
        g.roundRect(-4, -10, 8, 12, 3).fill(color);
        g.moveTo(-10, -8).lineTo(10, -8).stroke({ width: 2, color: 0x4a3524 });
        g.roundRect(-14, -8, 6, 7, 2).fill(0x8d6e4b);
        g.roundRect(8, -8, 6, 7, 2).fill(0x8d6e4b);
        g.moveTo(-2, 2).lineTo(-3, 9).moveTo(2, 2).lineTo(3, 9).stroke({ width: 2, color: 0x3a2c20 });
        break;
      case 'group':
        for (const dx of [-7, 0, 7]) {
          g.circle(dx, -13, 3.4).fill(skin);
          g.roundRect(dx - 3.2, -9, 6.4, 10, 2).fill(color);
          g.moveTo(dx - 1.5, 1).lineTo(dx - 2, 7).moveTo(dx + 1.5, 1).lineTo(dx + 2, 7)
            .stroke({ width: 1.6, color: 0x3a2c20 });
        }
        break;
      case 'buffalo':
        g.ellipse(0, -6, 13, 8).fill(color);
        g.ellipse(13, -9, 6, 5).fill(color);
        g.moveTo(15, -12).lineTo(18, -16).moveTo(11, -12).lineTo(9, -16).stroke({ width: 2, color: 0xcfc3b4 });
        g.circle(15, -10, 1).fill(0x1c1712);
        for (const lx of [-8, -3, 5, 9]) {
          g.moveTo(lx, 0).lineTo(lx - 1, 8).stroke({ width: 2.5, color: 0x2e2721 });
        }
        g.moveTo(-12, -8).lineTo(-16, -2).stroke({ width: 2, color: 0x2e2721 });
        break;
      case 'cart':
        g.circle(-8, 2, 4).stroke({ width: 2, color: 0x2e2721 });
        g.circle(8, 2, 4).stroke({ width: 2, color: 0x2e2721 });
        g.roundRect(-12, -12, 24, 11, 2).fill(color);
        g.moveTo(10, -8).lineTo(17, -4).moveTo(10, -5).lineTo(17, -4).stroke({ width: 2, color: 0x4a3524 });
        g.roundRect(-9, -16, 18, 5, 2).fill(0x9c7448);
        break;
      case 'timber':
        g.roundRect(-18, -12, 36, 9, 4).fill(color);
        g.circle(-18, -7.5, 4.5).fill(0xc9a06b);
        g.circle(-18, -7.5, 2).fill({ color: 0x7a5a38, alpha: 0.7 });
        g.circle(-9, 2, 3.4).stroke({ width: 1.8, color: 0x2e2721 });
        g.circle(9, 2, 3.4).stroke({ width: 1.8, color: 0x2e2721 });
        g.moveTo(16, -6).lineTo(22, -3).stroke({ width: 2, color: 0x4a3524 });
        break;
    }
    return g;
  }

  // ---------- 雨 ----------

  private drawRain(t: number, weather: Weather): void {
    const g = this.rainLayer;
    g.clear();
    const target = RAIN_DENSITY[weather];
    while (this.rain.length < target) {
      this.rain.push({
        x: Math.random() * W,
        y: Math.random() * H,
        v: 320 + Math.random() * 220,
        len: 8 + Math.random() * 10,
      });
    }
    if (this.rain.length > target) this.rain.length = target;
    if (target === 0) return;
    const dt = this.app.ticker.deltaMS / 1000;
    for (const d of this.rain) {
      d.y += d.v * dt;
      d.x -= d.v * 0.12 * dt;
      if (d.y > H) {
        d.y = -10;
        d.x = Math.random() * (W + 100);
      }
      g.moveTo(d.x, d.y).lineTo(d.x - d.len * 0.12, d.y - d.len)
        .stroke({ width: weather === 'storm' ? 1.8 : 1.2, color: 0x9db8c4, alpha: 0.7 });
    }
    void t;
  }

  // ---------- 塌桥 ----------

  private drawCollapse(t: number): void {
    if (!this.collapseAt) this.collapseAt = t;
    const fall = Math.min(1, (t - this.collapseAt) * 0.8);
    const g = new Graphics();
    g.position.set(W / 2, DECK_Y);
    g.rotation = 0.12 * fall;
    // 断裂的桥面斜插进溪里（以桥中心为旋转轴）
    g.rect(-SPAN / 2 - 6, -8 + fall * 30, SPAN + 12, 10)
      .fill({ color: 0x6e4526, alpha: 1 - fall * 0.4 });
    // 水花
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const r = 8 + fall * 26;
      g.circle(Math.cos(ang) * r, 88 + Math.sin(ang) * r * 0.5, 4 * (1 - fall * 0.5))
        .fill({ color: 0xffffff, alpha: 1 - fall });
    }
    this.entityLayer.addChild(g);
  }

  destroy(): void {
    this.app.destroy(true);
  }
}
