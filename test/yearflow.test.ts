import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { getKind } from '../src/game/data';

// 谨慎守桥策略：桥上始终只留一队，重队单独过，潮了就油护。
// 用来验证全年 24 圩可以守完、状态机没有死局。
describe('全年通关集成：谨慎策略能守完二十四圩', () => {
  it('一圩一圩推进，最终 phase=won 且桥从未塌', () => {
    const game = new Game();
    let guard = 0;
    const maxLoops = 400000;

    while (game.state.phase !== 'won' && game.state.phase !== 'lost') {
      if (++guard > maxLoops) throw new Error('状态机卡死，圩日推进不下去');
      const s = game.state;

      if (s.phase === 'dayEnd') {
        game.nextDay();
        continue;
      }

      // 山洪天直接封桥劝返（不扣声望）
      if (s.weather === 'storm' && !s.closed) {
        game.setClosed(true);
        game.turnAwayAll();
        game.nextDay();
        continue;
      }

      const onBridge = s.queue.filter((q) => q.x !== null && !q.done);
      if (onBridge.length === 0) {
        const waiting = s.queue.filter((q) => q.x === null && !q.done);
        if (waiting.length === 0) {
          // 当天队伍都处置完了，进下一圩
          game.nextDay();
          continue;
        }
        // 受潮重就先油护（桥上没人才能动工）
        if (s.wet > 0.45 && s.coins >= 14) game.oilBridge();
        // 每次只放一队，优先放最重的，避免重东西在中段相遇
        const heaviest = [...waiting].sort(
          (a, b) => getKind(b.kindId).weight - getKind(a.kindId).weight,
        )[0];
        game.release([heaviest.id]);
      }
      game.tick(0.05);
    }

    expect(game.state.collapsed).toBe(false);
    expect(game.state.phase).toBe('won');
    expect(game.state.totalDay).toBe(24);
    // 三座桥都守过
    expect(game.state.level).toBe(2);
  }, 120000);
});
