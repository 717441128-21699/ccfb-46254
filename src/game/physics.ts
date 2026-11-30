// 桥身受力推算（纯函数，不依赖 PixiJS / DOM，方便单元测试）
//
// 模型说明（归一化桥长为 1，拱脚在 x=0 与 x=1，桥中在 x=0.5）：
//
// 1. 弯折（弯矩）影响线 M(a, x) —— 一个单位重量站在位置 x 时，
//    桥身截面 a 受到的弯矩。木拱廊桥的编木拱受弯形态近似简支梁：
//      当 x <= a : M = x * (1 - a)
//      当 x >  a : M = a * (1 - x)
//    这是一个以截面 a 为顶点的三角形：荷载越靠近该截面，该截面弯折越大；
//    荷载站在拱脚（x=0/1）时任何截面的弯折都为 0。
//    中点截面 a=0.5 的影响线峰值为 0.25（单位重量下）。
//
// 2. 拱脚推力影响线 T(x) —— 三铰拱的水平推力 H = M^0_中 / 拱矢，
//    抛物线拱轴线的推力影响线为 4x(1-x)，在桥中取峰值 1，
//    即一物站在桥正中时拱脚吃到的推力等于它的全重，越往两头越小。
//
// 3. 叠加原理：弯矩、推力都是荷载的线性函数，多样东西同时在桥上时，
//    总受力 = 每样东西单独在桥上时产生的受力之和（代码里逐项累加，不做任何非线性项）。
//
// 4. 上限：每段的弯折上限 = 基础上限 × 受潮系数 × 虫蛀系数。

import type { ForceReading, SegmentReading, SegmentState } from './types';

/** 一个单位重量站在 x 时，截面 a 的弯折影响线值 */
export function bendInfluence(a: number, x: number): number {
  if (x <= a) return x * (1 - a);
  return a * (1 - x);
}

/** 一个单位重量站在 x 时，拱脚推力影响线值（桥中峰值为 1） */
export function thrustInfluence(x: number): number {
  return 4 * x * (1 - x);
}

/** 受潮系数：受潮越重，木头能承受的上限越低 */
export function wetFactor(wet: number): number {
  return 1 - 0.35 * clamp01(wet);
}

/** 虫蛀系数：虫蛀越重，上限越低 */
export function rotFactor(rot: number): number {
  return 1 - 0.5 * clamp01(rot);
}

/** 某一段当前的弯折上限（担·跨长） */
export function bendCapacity(
  base: number,
  wet: number,
  segment: SegmentState,
): number {
  return base * wetFactor(wet) * rotFactor(segment.rot);
}

/** 拱脚当前的抗推上限（担） */
export function thrustCapacity(baseThrust: number, wet: number, avgRot: number): number {
  return baseThrust * wetFactor(wet) * rotFactor(avgRot);
}

/** 报警阈值：受力比达到 1 报警；达到 1.3 开始伤木 */
export const ALARM_RATIO = 1.0;
export const DAMAGE_RATIO = 1.3;

export interface LoadItem {
  id: number;
  kindId: string;
  /** 重量，担 */
  weight: number;
  /** 桥上归一化位置 0..1 */
  x: number;
}

/**
 * 由当前在桥上的所有荷载推算全桥受力。
 * 逐项循环累加 —— 这就是“多样东西的受力等于各自单独受力之和”的直接实现。
 */
export function computeForce(
  loads: LoadItem[],
  segmentCount: number,
  baseBend: number,
  baseThrust: number,
  wet: number,
  segments: SegmentState[],
): ForceReading {
  const bendSums = new Array<number>(segmentCount).fill(0);
  let thrustSum = 0;

  // 每一样东西单独算它对每一段、对拱脚的贡献，再加到总和上
  for (const load of loads) {
    for (let i = 0; i < segmentCount; i++) {
      const a = (i + 0.5) / segmentCount;
      bendSums[i] += load.weight * bendInfluence(a, load.x);
    }
    thrustSum += load.weight * thrustInfluence(load.x);
  }

  const avgRot = segments.reduce((s, seg) => s + seg.rot, 0) / Math.max(1, segments.length);
  const tCap = thrustCapacity(baseThrust, wet, avgRot);

  const readings: SegmentReading[] = bendSums.map((bend, i) => {
    const cap = bendCapacity(baseBend, wet, segments[i]);
    const ratio = cap > 0 ? bend / cap : Infinity;
    return {
      index: i,
      bend,
      bendCapacity: cap,
      ratio,
      alarm: ratio >= ALARM_RATIO,
      damage: ratio >= DAMAGE_RATIO,
    };
  });

  return {
    segments: readings,
    thrust: thrustSum,
    thrustCapacity: tCap,
    thrustRatio: tCap > 0 ? thrustSum / tCap : Infinity,
    thrustAlarm: tCap > 0 && thrustSum / tCap >= ALARM_RATIO,
    onBridge: loads.map((l) => ({ id: l.id, kindId: l.kindId, x: l.x, weight: l.weight })),
  };
}

/**
 * 同一组荷载挤在桥中段 vs 分散放行时，桥中段最大弯折的对比。
 * 用于规则说明与教学提示。
 */
export function compareCrowdVsSpread(
  weights: number[],
  segmentCount: number,
  midSpan = 0.5,
): { crowded: number; spread: number } {
  const mid = Math.floor(segmentCount / 2);
  const a = (mid + 0.5) / segmentCount;

  // 挤在一起：全部压在桥中 0.45~0.55 的一小段里
  const crowded = weights.reduce((sum, _w, i) => {
    const x = midSpan + (i - (weights.length - 1) / 2) * 0.02;
    return sum + weights[i] * bendInfluence(a, x);
  }, 0);

  // 分开走：沿桥均匀铺开
  const spread = weights.reduce((sum, _w, i) => {
    const x = weights.length === 1 ? midSpan : 0.15 + (0.7 * i) / (weights.length - 1);
    return sum + weights[i] * bendInfluence(a, x);
  }, 0);

  return { crowded, spread };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
