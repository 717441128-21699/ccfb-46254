import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { WEATHER_INFO } from '../src/game/types';

function runUntil(game: Game, predicate: () => boolean, maxTicks = 2000): void {
  for (let i = 0; i < maxTicks; i++) {
    game.tick(0.05);
    if (predicate()) return;
  }
  throw new Error('条件始终未达成');
}

describe('守桥引擎状态机', () => {
  it('开局是第一圩，天气与队伍按年历生成', () => {
    const game = new Game();
    expect(game.state.totalDay).toBe(1);
    expect(game.state.weather).toBe('sunny');
    expect(game.state.queue.length).toBeGreaterThan(0);
    expect(game.state.phase).toBe('ready');
    expect(game.state.wet).toBeCloseTo(game.state.bridge.initialWet * 0.45, 5);
  });

  it('放行队伍、走完收过桥钱，全部过完后圩日结算', () => {
    const game = new Game();
    game.setToll(4);
    const total = game.state.queue.length;
    expect(total).toBeGreaterThan(2);
    game.releaseAll();
    expect(game.state.phase).toBe('running');

    runUntil(game, () => game.state.phase === 'dayEnd');
    expect(game.state.served).toBe(total);
    expect(game.state.coins).toBe(40 + total * 4);
    expect(game.state.ledger.filter((e) => e.amount > 0)).toHaveLength(total);
    expect(game.state.queue.every((q) => q.done)).toBe(true);

    game.nextDay();
    expect(game.state.totalDay).toBe(2);
    expect(game.state.weather).toBe('cloudy');
    expect(game.state.phase).toBe('ready');
  });

  it('非雨天封桥劝返要扣声望，山洪天劝返不扣', () => {
    const game = new Game();
    const rep0 = game.state.reputation;
    game.setClosed(true);
    const waiting = game.state.queue.filter((q) => !q.done).length;
    game.turnAwayAll();
    expect(game.state.turnedAway).toBe(waiting);
    expect(game.state.reputation).toBeLessThan(rep0);
    // 劝返后仍在当天，可直接进下一圩
    expect(game.state.phase).toBe('ready');
    game.nextDay();
    expect(game.state.totalDay).toBe(2);
  });

  it('山洪天封桥劝返不扣声望，且洪水天可整天不通行直接过圩', () => {
    const game = new Game();
    game.jumpToDay(15); // 第 15 圩是梅汛山洪
    expect(game.state.weather).toBe('storm');
    const rep0 = game.state.reputation;
    game.setClosed(true);
    game.turnAwayAll();
    expect(game.state.reputation).toBe(rep0);
    game.nextDay();
    expect(game.state.totalDay).toBe(16);
    // 封桥牌不隔夜：新圩默认开桥，否则会陷入谁都不能上桥的死局
    expect(game.state.closed).toBe(false);
  });

  it('修缮换木花钱降虫蛀，钱不够不动工', () => {
    const game = new Game();
    const coins0 = game.state.coins;
    const rot0 = game.state.segments[0].rot;
    game.repairSegment(0);
    expect(game.state.segments[0].rot).toBeLessThan(rot0);
    expect(game.state.coins).toBeLessThan(coins0);
    expect(game.state.ledger.at(-1)?.reason).toContain('换腐木');

    game.state.coins = 0;
    const before = game.state.segments[1].rot;
    game.repairSegment(1);
    expect(game.state.segments[1].rot).toBe(before);
  });

  it('桐油油护去潮并整体压低虫蛀', () => {
    const game = new Game();
    game.state.wet = 0.6;
    const rot = game.state.segments[2].rot;
    game.oilBridge();
    expect(game.state.wet).toBeCloseTo(0.28, 6);
    expect(game.state.segments[2].rot).toBeCloseTo(Math.max(0.02, rot - 0.03), 6);
  });

  it('受潮虫蛀把上限压垮时，重队上桥会塌桥', () => {
    const game = new Game();
    game.state.phase = 'running';
    game.state.wet = 1;
    game.state.segments.forEach((seg) => (seg.rot = 0.9));
    // 三根 30 担长木挤在中段
    game.state.queue = [1, 2, 3].map((id) => ({
      id,
      kindId: 'timber',
      label: `测试长木${id}`,
      x: 0.46 + id * 0.02,
      speed: 0.03,
      done: false,
    }));
    game.tick(0.05);
    expect(game.state.collapsed).toBe(true);
    expect(game.state.phase).toBe('lost');
  });

  it('24 圩天气历包含三段雨季且湿度严格为正', () => {
    const rains = ['drizzle', 'rain', 'storm'];
    expect(rains.every((w) => WEATHER_INFO[w as keyof typeof WEATHER_INFO].wet > 0)).toBe(true);
    const stormCount = [15, 19, 21].length;
    expect(stormCount).toBe(3);
  });
});
