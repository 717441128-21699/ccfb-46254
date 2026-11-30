import { describe, expect, it } from 'vitest';
import {
  ALARM_RATIO,
  bendCapacity,
  bendInfluence,
  compareCrowdVsSpread,
  computeForce,
  rotFactor,
  thrustInfluence,
  wetFactor,
  type LoadItem,
} from '../src/game/physics';
import type { SegmentState } from '../src/game/types';

const SEGMENTS = 9;
const BASE_BEND = 26;
const BASE_THRUST = 90;

function freshSegments(rot = 0.05): SegmentState[] {
  return Array.from({ length: SEGMENTS }, (_, index) => ({ index, rot }));
}

function load(weight: number, x: number, id = 1): LoadItem {
  return { id, kindId: 'test', weight, x };
}

describe('规则 1：同一重物站在桥中间时，桥中间弯折比站在桥头时大', () => {
  it('中点截面的弯折影响线在桥中取峰值，在拱脚为 0', () => {
    expect(bendInfluence(0.5, 0)).toBe(0);
    expect(bendInfluence(0.5, 1)).toBe(0);
    expect(bendInfluence(0.5, 0.5)).toBeCloseTo(0.25, 10);
    // 单调：从桥头走到桥中，影响线值一路增大
    let prev = -1;
    for (let i = 0; i <= 10; i++) {
      const v = bendInfluence(0.5, i / 20);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
  });

  it('一头 16 担的水牛，站桥中时中段实际弯折远大于站桥头时', () => {
    const segs = freshSegments();
    const atMid = computeForce([load(16, 0.5)], SEGMENTS, BASE_BEND, BASE_THRUST, 0, segs);
    const atEnd = computeForce([load(16, 0.02)], SEGMENTS, BASE_BEND, BASE_THRUST, 0, segs);
    const mid = Math.floor(SEGMENTS / 2);
    expect(atMid.segments[mid].bend).toBeGreaterThan(atEnd.segments[mid].bend * 5);
    // 站桥头时该段几乎不吃弯
    expect(atEnd.segments[mid].bend).toBeLessThan(1);
  });

  it('拱脚推力同样是桥中最大、拱脚为零', () => {
    expect(thrustInfluence(0.5)).toBeCloseTo(1, 10);
    expect(thrustInfluence(0)).toBe(0);
    expect(thrustInfluence(1)).toBe(0);
  });
});

describe('规则 2：多样东西同时在桥上，总受力等于各自单独受力之和（叠加原理）', () => {
  it('三个荷载同时在桥上的每段弯折 = 三个荷载单独在桥上时该段弯折之和', () => {
    const segs = freshSegments();
    const items = [load(16, 0.3, 1), load(22, 0.55, 2), load(4.5, 0.8, 3)];
    const together = computeForce(items, SEGMENTS, BASE_BEND, BASE_THRUST, 0.1, segs);
    const alone = items.map((it) =>
      computeForce([it], SEGMENTS, BASE_BEND, BASE_THRUST, 0.1, freshSegments()),
    );
    for (let i = 0; i < SEGMENTS; i++) {
      const sum = alone.reduce((acc, r) => acc + r.segments[i].bend, 0);
      expect(together.segments[i].bend).toBeCloseTo(sum, 8);
    }
    // 推力也满足叠加
    const thrustSum = alone.reduce((acc, r) => acc + r.thrust, 0);
    expect(together.thrust).toBeCloseTo(thrustSum, 8);
  });

  it('叠加是线性的：重量翻倍，受力也翻倍', () => {
    const segs = freshSegments();
    const one = computeForce([load(10, 0.5)], SEGMENTS, BASE_BEND, BASE_THRUST, 0, segs);
    const two = computeForce(
      [load(10, 0.5, 1), load(10, 0.5, 2)],
      SEGMENTS,
      BASE_BEND,
      BASE_THRUST,
      0,
      segs,
    );
    for (let i = 0; i < SEGMENTS; i++) {
      expect(two.segments[i].bend).toBeCloseTo(one.segments[i].bend * 2, 8);
    }
  });
});

describe('规则 3：某段受力超过上限要报警并标出段号；受潮虫蛀越重上限越低', () => {
  it('受力比达到 1 即报警，且能指出是哪一段', () => {
    const segs = freshSegments(0);
    // 30 担长木站正中：中段弯折 = 30 × 0.25 = 7.5；干木新料上限 26，安全
    const safe = computeForce([load(30, 0.5)], SEGMENTS, BASE_BEND, BASE_THRUST, 0, segs);
    expect(safe.segments.every((r) => !r.alarm)).toBe(true);

    // 两根 30 担长木挤在中段：弯折约 15，仍低于 26，不报警
    const crowded = computeForce(
      [load(30, 0.48, 1), load(30, 0.52, 2)],
      SEGMENTS,
      BASE_BEND,
      BASE_THRUST,
      0,
      segs,
    );
    const alarms = crowded.segments.filter((r) => r.alarm).map((r) => r.index);
    // 若报警，必然是中间几段而不是桥头段
    for (const i of alarms) {
      expect(i).toBeGreaterThan(0);
      expect(i).toBeLessThan(SEGMENTS - 1);
    }
    expect(crowded.segments.some((r) => r.ratio >= ALARM_RATIO - 0.001)).toBe(false);

    // 四根长木挤在中段一小段 → 总弯折约 30，必然超限报警
    const breaking = computeForce(
      [load(30, 0.46, 1), load(30, 0.49, 2), load(30, 0.51, 3), load(30, 0.54, 4)],
      SEGMENTS,
      BASE_BEND,
      BASE_THRUST,
      0,
      segs,
    );
    const breakAlarms = breaking.segments.filter((r) => r.alarm).map((r) => r.index + 1);
    expect(breakAlarms.length).toBeGreaterThan(0);
    // 报警段号确实是受力最大的段
    const maxIdx = breaking.segments.reduce((best, r, i) => (r.bend > breaking.segments[best].bend ? i : best), 0);
    expect(breakAlarms).toContain(maxIdx + 1);
    // 拱脚段（第 1、9 段）弯折天然最小，不会是报警段
    expect(breakAlarms).not.toContain(1);
    expect(breakAlarms).not.toContain(SEGMENTS);
  });

  it('受潮系数随受潮度单调下降', () => {
    expect(wetFactor(0)).toBe(1);
    expect(wetFactor(0.5)).toBeCloseTo(0.825, 6);
    expect(wetFactor(1)).toBeCloseTo(0.65, 6);
    expect(wetFactor(0.8)).toBeLessThan(wetFactor(0.2));
  });

  it('虫蛀系数随虫蛀度单调下降', () => {
    expect(rotFactor(0)).toBe(1);
    expect(rotFactor(0.5)).toBeCloseTo(0.75, 6);
    expect(rotFactor(1)).toBeCloseTo(0.5, 6);
  });

  it('同一荷载下，受潮+虫蛀能把原本安全的桥压到报警', () => {
    const item = load(36, 0.5);
    const healthy = computeForce([item], SEGMENTS, BASE_BEND, BASE_THRUST, 0, freshSegments(0));
    expect(healthy.segments.every((r) => !r.alarm)).toBe(true);
    expect(healthy.segments[4].ratio).toBeLessThan(0.4);

    const wet = 1;
    const rotten: SegmentState[] = Array.from({ length: SEGMENTS }, (_, index) => ({
      index,
      rot: index === 4 ? 1 : 0.05,
    }));
    const decayed = computeForce([item], SEGMENTS, BASE_BEND, BASE_THRUST, wet, rotten);
    // 中段（index 4）虫蛀最狠，恰好它先报警
    expect(decayed.segments[4].alarm).toBe(true);
    expect(decayed.segments.filter((r) => r.alarm).map((r) => r.index)).toEqual([4]);
    // 上限数值 = 基础 × 受潮系数 × 虫蛀系数
    expect(decayed.segments[4].bendCapacity).toBeCloseTo(
      bendCapacity(BASE_BEND, wet, rotten[4]),
      8,
    );
    expect(decayed.segments[4].bendCapacity).toBeLessThan(healthy.segments[4].bendCapacity);
  });
});

describe('规则 4：重东西分开放行时，桥中段最大受力比挤在一起时小', () => {
  it('水牛+板车+长木：分开走的中段弯折显著小于挤在中段', () => {
    const weights = [16, 22, 30];
    const { crowded, spread } = compareCrowdVsSpread(weights, SEGMENTS);
    expect(spread).toBeLessThan(crowded);
    // 至少小三成
    expect(spread).toBeLessThan(crowded * 0.7);
  });

  it('挤在一起会报警的组合，分开放行后全部段都不报警', () => {
    const weights = [30, 30, 30, 22];
    const { crowded, spread } = compareCrowdVsSpread(weights, SEGMENTS);
    const midCap = bendCapacity(BASE_BEND, 0.1, { index: 4, rot: 0.1 });
    expect(crowded).toBeGreaterThan(midCap);
    expect(spread).toBeLessThan(midCap);

    // 用真实引擎函数复核“分开走”：四个荷载沿桥均匀铺开
    const segs = freshSegments(0.1);
    const spreadLoads: LoadItem[] = [
      load(30, 0.12, 1),
      load(30, 0.38, 2),
      load(30, 0.62, 3),
      load(22, 0.88, 4),
    ];
    const reading = computeForce(spreadLoads, SEGMENTS, BASE_BEND, BASE_THRUST, 0.1, segs);
    expect(reading.segments.every((r) => !r.alarm)).toBe(true);
    expect(reading.thrustAlarm).toBe(false);

    const crowdedLoads: LoadItem[] = [
      load(30, 0.48, 1),
      load(30, 0.5, 2),
      load(30, 0.5, 3),
      load(22, 0.52, 4),
    ];
    const crowdedReading = computeForce(crowdedLoads, SEGMENTS, BASE_BEND, BASE_THRUST, 0.1, segs);
    expect(crowdedReading.segments.some((r) => r.alarm)).toBe(true);
  });

  it('拱脚推力是全桥累加的：太多重队即使分散，推力也会压垮拱脚', () => {
    const segs = freshSegments(0.1);
    // 低抗推上限的老桥，六头水牛沿桥均匀铺开
    const weakThrust = 48;
    const buffalos: LoadItem[] = [0.1, 0.24, 0.38, 0.52, 0.66, 0.8].map((x, i) => load(16, x, i + 1));
    const reading = computeForce(buffalos, SEGMENTS, BASE_BEND, weakThrust, 0.1, segs);
    // 弯折分散后不报警
    expect(reading.segments.every((r) => !r.alarm)).toBe(true);
    // 但拱脚推力累加超限
    expect(reading.thrustAlarm).toBe(true);
    expect(reading.thrust).toBeGreaterThan(reading.thrustCapacity);

    // 同样的桥只放三头牛，推力就安全
    const fewer = computeForce(buffalos.slice(0, 3), SEGMENTS, BASE_BEND, weakThrust, 0.1, segs);
    expect(fewer.thrustAlarm).toBe(false);
  });

  it('单个重物也满足中点最敏感', () => {
    const { crowded, spread } = compareCrowdVsSpread([20], SEGMENTS);
    // 单物时两种摆法都放在 0.5，结果相同（函数约定）
    expect(crowded).toBeCloseTo(spread, 8);
    expect(crowded).toBeCloseTo(20 * 0.25, 8);
  });
});
