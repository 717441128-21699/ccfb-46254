// 守桥游戏引擎：状态机 + 每个 tick 的移动、受力核算、伤木与塌桥判定

import {
  BRIDGES,
  DAYS_PER_BRIDGE,
  WEATHER_CALENDAR,
  generateQueue,
  getKind,
  makeRng,
} from './data';
import { computeForce } from './physics';
import type {
  CrossingEntity,
  GameMessage,
  GameState,
  SegmentState,
  Weather,
} from './types';
import { WEATHER_INFO } from './types';

const COLLAPSE_RATIO = 1.6;
const DAMAGE_RATIO = 1.3;
const ROT_GAIN_PER_SEC = 0.025;
const START_COINS = 40;
const START_REPUTATION = 60;

type Listener = () => void;

export class Game {
  state: GameState;
  private listeners = new Set<Listener>();
  private alarmedSegments = new Set<number>();
  private thrustAlarmed = false;

  constructor() {
    this.state = this.buildLevel(0, 1, START_COINS, START_REPUTATION);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  private log(text: string, level: GameMessage['level'] = 'info'): void {
    this.state.messages.unshift({ day: this.state.day, text, level });
    if (this.state.messages.length > 40) this.state.messages.length = 40;
  }

  // ---------- 关卡 / 圩日流转 ----------

  private buildLevel(level: number, dayInYear: number, coins: number, reputation: number): GameState {
    const bridge = BRIDGES[level];
    const weather = WEATHER_CALENDAR[dayInYear - 1];
    const segments: SegmentState[] = bridge.initialRot.map((rot, index) => ({ index, rot }));
    const rng = makeRng(20260000 + dayInYear * 131 + level * 977);
    const specs = generateQueue(dayInYear, weather, rng);

    const state: GameState = {
      level,
      day: 1,
      totalDay: dayInYear,
      weather,
      phase: 'ready',
      coins,
      reputation,
      wet: bridge.initialWet,
      bridge,
      segments,
      queue: [],
      nextId: 1,
      toll: 3,
      closed: false,
      ledger: [],
      messages: [],
      served: 0,
      turnedAway: 0,
      collapsed: false,
    };
    state.queue = specs.map((s) => this.makeEntity(state, s.kindId, s.label));
    this.state = state;
    this.alarmedSegments.clear();
    this.thrustAlarmed = false;
    this.log(`第 ${dayInYear} 圩（${bridge.name}第 1 圩）· 天气${WEATHER_INFO[weather].name}。${bridge.story}`);
    this.applyMorningWeather();
    return state;
  }

  private makeEntity(state: GameState, kindId: string, label: string): CrossingEntity {
    const kind = getKind(kindId);
    // 个体速度有 ±15% 差异，所以放行后队伍会自然拉开或凑近
    const jitter = 0.85 + ((state.nextId * 37) % 16) / 50;
    return {
      id: state.nextId++,
      kindId,
      label,
      x: null,
      speed: kind.speed * jitter,
      done: false,
    };
  }

  /** 清晨：受潮向天气湿度靠拢；晴日木头发干 */
  private applyMorningWeather(): void {
    const target = WEATHER_INFO[this.state.weather].wet;
    const before = this.state.wet;
    this.state.wet = this.state.wet * 0.45 + target * 0.55;
    if (this.state.weather === 'storm') {
      this.log('一夜大雨，溪水猛涨，洪峰贴着拱脚走。封桥还是放行，要拿主意了。', 'warn');
    } else if (this.state.wet > before + 0.05) {
      this.log('空气潮，桥木吸了水，能吃的劲比干时低了。', 'info');
    } else if (this.state.weather === 'sunny' && before > 0.2) {
      this.log('日头好，桥木发干爽利，上限回升了一些。', 'info');
    }
    // 年深日久，每天各段虫蛀微微发展
    for (const seg of this.state.segments) seg.rot = Math.min(1, seg.rot + 0.004);
  }

  // ---------- 玩家动作 ----------

  setToll(toll: number): void {
    this.state.toll = Math.max(0, Math.min(12, Math.round(toll)));
    this.emit();
  }

  setClosed(closed: boolean): void {
    if (this.state.phase === 'dayEnd' || this.state.collapsed) return;
    this.state.closed = closed;
    this.log(closed ? '今日封桥，桥头挂起歇业牌。' : '撤了歇业牌，重新开放廊桥。', closed ? 'warn' : 'info');
    this.emit();
  }

  /** 放行选中的队伍（按队列顺序） */
  release(ids: number[]): void {
    if (this.state.closed || this.state.collapsed) return;
    if (this.state.phase === 'ready') this.state.phase = 'running';
    let n = 0;
    for (const id of ids) {
      const e = this.state.queue.find((q) => q.id === id && q.x === null && !q.done);
      if (e) {
        e.x = 0;
        n++;
      }
    }
    if (n > 0) this.log(`放行 ${n} 队上桥。`);
    this.emit();
  }

  releaseAll(): void {
    const ids = this.state.queue.filter((q) => q.x === null && !q.done).map((q) => q.id);
    this.release(ids);
  }

  /** 封桥日把等候的队伍全部劝返（桥上还有队伍时不行） */
  turnAwayAll(): void {
    if (!this.state.closed || this.state.phase === 'dayEnd') return;
    if (this.busy()) {
      this.log('桥上还有队伍没过完，先等它们上岸再劝返。', 'warn');
      this.emit();
      return;
    }
    const waiting = this.state.queue.filter((q) => !q.done && q.x === null);
    if (waiting.length === 0) return;
    const storm = this.state.weather === 'storm';
    const penalty = storm ? 0 : Math.ceil(waiting.length / 2);
    for (const e of waiting) e.done = true;
    this.state.turnedAway += waiting.length;
    this.state.reputation = Math.max(0, this.state.reputation - penalty);
    this.log(
      storm
        ? `山洪当前，劝返 ${waiting.length} 队，乡亲们都懂水性，无人埋怨。`
        : `封桥劝返 ${waiting.length} 队，声望 −${penalty}。`,
      storm ? 'info' : 'warn',
    );
    // 仍停在当天：守桥人可以撤牌重新开桥，也可以直接进下一圩
    this.emit();
  }

  /** 给某一段换腐木（只能在没有队伍在桥上时做） */
  repairSegment(index: number): void {
    if (this.busy()) return;
    const seg = this.state.segments[index];
    const cost = Math.round(15 + 26 * seg.rot);
    if (this.state.coins < cost) {
      this.log('钱不够，换不起这一段的料。', 'warn');
      this.emit();
      return;
    }
    this.state.coins -= cost;
    seg.rot = 0.03;
    this.state.ledger.push({
      day: this.state.totalDay,
      amount: -cost,
      reason: `${this.state.bridge.name} 第 ${index + 1} 段换腐木`,
    });
    this.log(`第 ${index + 1} 段换上新杉料，花钱 ${cost} 文。`);
    this.emit();
  }

  /** 全桥桐油油护：去潮、压虫蛀 */
  oilBridge(): void {
    if (this.busy()) return;
    const cost = 14;
    if (this.state.coins < cost) {
      this.log('钱不够，桐油都打不来。', 'warn');
      this.emit();
      return;
    }
    this.state.coins -= cost;
    this.state.wet = Math.max(0, this.state.wet - 0.32);
    for (const seg of this.state.segments) seg.rot = Math.max(0.02, seg.rot - 0.03);
    this.state.ledger.push({ day: this.state.totalDay, amount: -cost, reason: '全桥桐油油护' });
    this.log('全桥油过一遍，潮气逼出，虫眼也封住了。');
    this.emit();
  }

  private busy(): boolean {
    return this.state.queue.some((q) => q.x !== null && !q.done);
  }

  // ---------- 每帧推进 ----------

  tick(dt: number): void {
    const s = this.state;
    if (s.collapsed || s.phase === 'dayEnd' || s.phase === 'ready') return;

    let changed = false;
    for (const e of s.queue) {
      if (e.x === null || e.done) continue;
      e.x += e.speed * dt;
      changed = true;
      if (e.x >= 1) {
        e.x = 1;
        e.done = true;
        s.served++;
        s.coins += s.toll;
        s.ledger.push({
          day: s.totalDay,
          amount: s.toll,
          reason: `${getKind(e.kindId).name}过桥钱`,
        });
        if (s.toll >= 6) s.reputation = Math.max(0, s.reputation - 1);
      }
    }

    // 受力核算与报警 / 伤木 / 塌桥
    const loads = s.queue
      .filter((q) => q.x !== null && !q.done)
      .map((q) => ({ id: q.id, kindId: q.kindId, weight: getKind(q.kindId).weight, x: q.x as number }));
    const reading = computeForce(
      loads,
      s.bridge.segments,
      s.bridge.baseBendCapacity,
      s.bridge.baseThrustCapacity,
      s.wet,
      s.segments,
    );

    let collapseReason: string | null = null;
    reading.segments.forEach((r) => {
      if (r.alarm && !this.alarmedSegments.has(r.index)) {
        this.alarmedSegments.add(r.index);
        this.log(`报警：第 ${r.index + 1} 段弯折到顶（${(r.ratio * 100).toFixed(0)}%），快分流！`, 'danger');
      }
      if (!r.alarm) this.alarmedSegments.delete(r.index);
      if (r.damage) {
        const seg = s.segments[r.index];
        seg.rot = Math.min(1, seg.rot + ROT_GAIN_PER_SEC * dt);
        changed = true;
        if (r.ratio >= COLLAPSE_RATIO) {
          collapseReason = `第 ${r.index + 1} 段承重超限，苗木断裂`;
        }
      }
    });

    if (reading.thrustAlarm && !this.thrustAlarmed) {
      this.thrustAlarmed = true;
      this.log(`报警：拱脚推力到顶（${(reading.thrustRatio * 100).toFixed(0)}%），拱脚最怕挤！`, 'danger');
    }
    if (!reading.thrustAlarm) this.thrustAlarmed = false;
    if (reading.thrustRatio >= COLLAPSE_RATIO) {
      collapseReason = '拱脚水平推力超限，拱架被撑开';
    }
    if (reading.thrustRatio >= DAMAGE_RATIO) {
      // 推力伤的是两头拱脚段
      for (const i of [0, s.segments.length - 1]) {
        s.segments[i].rot = Math.min(1, s.segments[i].rot + ROT_GAIN_PER_SEC * dt);
      }
      changed = true;
    }

    if (collapseReason) {
      s.collapsed = true;
      s.phase = 'lost';
      this.log(`${collapseReason}——“轰隆”一声，${s.bridge.name}塌进了${s.bridge.stream}！`, 'danger');
      this.emit();
      return;
    }

    // 全天队伍都过完了 → 结算
    if (s.queue.every((q) => q.done) && !s.closed) {
      s.phase = 'dayEnd';
      this.settleDay();
    }
    if (changed || loads.length > 0) this.emit();
  }

  private settleDay(): void {
    const s = this.state;
    const anyAlarm = this.alarmedSegments.size > 0 || this.thrustAlarmed;
    if (!s.closed && s.served > 0 && !anyAlarm) {
      s.reputation = Math.min(100, s.reputation + 1);
      this.log('整日无报警，通行顺当，声望 +1。');
    }
    this.log(
      `本圩结算：通行 ${s.served} 队，劝返 ${s.turnedAway} 队，余钱 ${s.coins} 文，声望 ${s.reputation}。`,
    );
  }

  /** 进入下一圩（或下一座桥 / 通关） */
  nextDay(): void {
    const s = this.state;
    if (s.phase !== 'dayEnd' && s.phase !== 'ready') return;
    // 在当天直接点“下一圩”：先把当天结算掉（还有队伍没处置时不允许跳过）
    if (s.phase === 'ready') {
      const pending = s.queue.filter((q) => !q.done);
      if (pending.length > 0) return;
      s.phase = 'dayEnd';
      this.settleDay();
    }
    const dayInYear = s.totalDay + 1;

    if (dayInYear > WEATHER_CALENDAR.length) {
      s.phase = 'won';
      this.log('一年二十四圩守完，廊桥仍在溪上。你是合格的守桥人。');
      this.emit();
      return;
    }

    const nextLevel = Math.floor((dayInYear - 1) / DAYS_PER_BRIDGE);
    if (nextLevel !== s.level) {
      this.buildLevel(nextLevel, dayInYear, s.coins, s.reputation);
      this.state.phase = 'ready';
      this.emit();
      return;
    }

    // 同一座桥的下一圩：保留受潮、虫蛀、钱、声望
    const weather = WEATHER_CALENDAR[dayInYear - 1];
    const rng = makeRng(20260000 + dayInYear * 131 + s.level * 977);
    const specs = generateQueue(dayInYear, weather, rng);
    s.day += 1;
    s.totalDay = dayInYear;
    s.weather = weather;
    s.phase = 'ready';
    s.closed = false; // 新的一圩重新开桥，封桥牌不隔夜
    s.queue = specs.map((sp) => this.makeEntity(s, sp.kindId, sp.label));
    this.alarmedSegments.clear();
    this.thrustAlarmed = false;
    this.log(`第 ${dayInYear} 圩 · 天气${WEATHER_INFO[weather].name}。`);
    this.applyMorningWeather();
    this.emit();
  }

  /** 直接跳到一年中的第 n 圩（跨桥时保留余钱与声望，受潮虫蛀按新桥重置） */
  jumpToDay(dayInYear: number): void {
    const target = Math.max(1, Math.min(WEATHER_CALENDAR.length, dayInYear));
    const level = Math.floor((target - 1) / DAYS_PER_BRIDGE);
    if (level !== this.state.level) {
      this.buildLevel(level, target, this.state.coins, this.state.reputation);
      return;
    }
    const s = this.state;
    const weather = WEATHER_CALENDAR[target - 1];
    const rng = makeRng(20260000 + target * 131 + s.level * 977);
    const specs = generateQueue(target, weather, rng);
    s.day = target - level * DAYS_PER_BRIDGE;
    s.totalDay = target;
    s.weather = weather;
    s.phase = 'ready';
    s.closed = false;
    s.queue = specs.map((sp) => this.makeEntity(s, sp.kindId, sp.label));
    this.alarmedSegments.clear();
    this.thrustAlarmed = false;
    this.log(`跳到第 ${target} 圩 · 天气${WEATHER_INFO[weather].name}。`);
    this.applyMorningWeather();
    this.emit();
  }

  restart(): void {
    this.state = this.buildLevel(0, 1, START_COINS, START_REPUTATION);
    this.emit();
  }

  // ---------- 给 UI 用的只读派生 ----------

  currentReading() {
    const s = this.state;
    const loads = s.queue
      .filter((q) => q.x !== null && !q.done)
      .map((q) => ({ id: q.id, kindId: q.kindId, weight: getKind(q.kindId).weight, x: q.x as number }));
    return computeForce(
      loads,
      s.bridge.segments,
      s.bridge.baseBendCapacity,
      s.bridge.baseThrustCapacity,
      s.wet,
      s.segments,
    );
  }

  static weatherName(w: Weather): string {
    return WEATHER_INFO[w].name;
  }
}
