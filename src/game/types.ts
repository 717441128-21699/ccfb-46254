// 全局类型定义

/** 能过桥的东西（人畜车）的种类 */
export interface EntityKind {
  id: string;
  /** 显示名，如“挑担客” */
  name: string;
  /** 重量，单位：担（1 担 ≈ 50kg） */
  weight: number;
  /** 过桥速度，单位：跨长/秒（归一化桥长 1） */
  speed: number;
  /** 建议的单次放行间距（秒），间距越小越容易挤 */
  suggestedGap: number;
  /** PixiJS 场景里画的图形类型 */
  sprite: 'person' | 'porter' | 'buffalo' | 'cart' | 'timber' | 'group';
  /** 人物/牲口颜色 */
  color: number;
}

/** 一支正在等过桥的队伍 */
export interface CrossingEntity {
  id: number;
  kindId: string;
  /** 队伍的名头，如“樟源村王家水牛” */
  label: string;
  /** 在桥上的归一化位置 0..1；null 表示还在桥头等 */
  x: number | null;
  /** 实时速度（带个体差异，模拟走得快慢不一） */
  speed: number;
  /** 是否已过完桥离场 */
  done: boolean;
}

/** 天气 */
export type Weather = 'sunny' | 'cloudy' | 'drizzle' | 'rain' | 'storm';

export const WEATHER_INFO: Record<Weather, { name: string; wet: number; rain: number }> = {
  sunny: { name: '晴', wet: 0.0, rain: 0 },
  cloudy: { name: '阴', wet: 0.05, rain: 0.15 },
  drizzle: { name: '小雨', wet: 0.18, rain: 0.45 },
  rain: { name: '大雨', wet: 0.4, rain: 0.8 },
  storm: { name: '山洪暴雨', wet: 0.7, rain: 1.4 },
};

/** 桥身某一段的状态 */
export interface SegmentState {
  index: number;
  /** 虫蛀程度 0..1，1 表示完全蛀空 */
  rot: number;
}

/** 一座廊桥的静态参数 */
export interface BridgeDef {
  id: string;
  name: string;
  /** 桥所在的溪名 */
  stream: string;
  /** 桥身分段数 */
  segments: number;
  /** 每段抗弯（弯折）基础上限，单位：担 */
  baseBendCapacity: number;
  /** 拱脚抗推基础上限，单位：担 */
  baseThrustCapacity: number;
  /** 初始整体受潮程度 0..1 */
  initialWet: number;
  /** 各段初始虫蛀 0..1 */
  initialRot: number[];
  /** 桥的简介 */
  story: string;
}

/** 一笔账 */
export interface LedgerEntry {
  day: number;
  /** 收入为正、支出为负 */
  amount: number;
  reason: string;
}

/** 一段提示消息 */
export interface GameMessage {
  day: number;
  text: string;
  level: 'info' | 'warn' | 'danger';
}

/** 桥身实时受力计算结果 */
export interface SegmentReading {
  index: number;
  /** 该段当前受到的弯折（弯矩，单位：担·跨长） */
  bend: number;
  /** 该段当前的弯折上限 */
  bendCapacity: number;
  /** 受力比 = bend / capacity，>=1 报警 */
  ratio: number;
  /** 是否报警 */
  alarm: boolean;
  /** 是否已经危险到开始伤木（ratio>=1.3） */
  damage: boolean;
}

export interface ForceReading {
  segments: SegmentReading[];
  /** 拱脚当前受到的推力 */
  thrust: number;
  thrustCapacity: number;
  thrustRatio: number;
  thrustAlarm: boolean;
  /** 当前在桥上的实体 id 及位置 */
  onBridge: { id: number; kindId: string; x: number; weight: number }[];
}

export type GamePhase = 'ready' | 'running' | 'dayEnd' | 'levelClear' | 'won' | 'lost';

/** 完整游戏状态 */
export interface GameState {
  level: number;
  /** 当前是第几个圩日，从 1 开始 */
  day: number;
  /** 全游戏累计天数（用于随机种子） */
  totalDay: number;
  weather: Weather;
  phase: GamePhase;
  coins: number;
  reputation: number;
  /** 当前桥的受潮程度 0..1 */
  wet: number;
  bridge: BridgeDef;
  segments: SegmentState[];
  queue: CrossingEntity[];
  /** 下一支队伍的 id */
  nextId: number;
  /** 今天定下的过桥钱（担/队） */
  toll: number;
  /** 今天是否封桥 */
  closed: boolean;
  ledger: LedgerEntry[];
  messages: GameMessage[];
  /** 累计放行队伍数 */
  served: number;
  /** 累计因封桥折返的队伍数 */
  turnedAway: number;
  /** 桥是否已塌 */
  collapsed: boolean;
}
