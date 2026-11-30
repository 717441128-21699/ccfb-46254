// 自编的世界数据：三座闽浙风格木拱廊桥、六类过桥人畜车、一年二十四圩的天气

import type { BridgeDef, EntityKind, Weather } from './types';

/** 六类过桥的东西。重量单位：担（1 担 ≈ 50 公斤） */
export const ENTITY_KINDS: EntityKind[] = [
  {
    id: 'pedestrian',
    name: '赶集山民',
    weight: 2.4,
    speed: 0.075,
    suggestedGap: 1.2,
    sprite: 'person',
    color: 0x8a5a3b,
  },
  {
    id: 'porter',
    name: '挑担客',
    weight: 4.5,
    speed: 0.06,
    suggestedGap: 1.6,
    sprite: 'porter',
    color: 0x6b4f2a,
  },
  {
    id: 'group',
    name: '结伴人群',
    weight: 9.6,
    speed: 0.065,
    suggestedGap: 2.4,
    sprite: 'group',
    color: 0x9c6b4f,
  },
  {
    id: 'buffalo',
    name: '水牛',
    weight: 16,
    speed: 0.045,
    suggestedGap: 3.2,
    sprite: 'buffalo',
    color: 0x4a4038,
  },
  {
    id: 'cart',
    name: '运木板车',
    weight: 22,
    speed: 0.038,
    suggestedGap: 4.0,
    sprite: 'cart',
    color: 0x7a5230,
  },
  {
    id: 'timber',
    name: '拖运长木',
    weight: 30,
    speed: 0.03,
    suggestedGap: 5.0,
    sprite: 'timber',
    color: 0x5d4037,
  },
];

export function getKind(id: string): EntityKind {
  const k = ENTITY_KINDS.find((e) => e.id === id);
  if (!k) throw new Error(`未知的过桥种类: ${id}`);
  return k;
}

/**
 * 三座廊桥。编木拱桥跨度越大、木料越旧，上限越低。
 * 初始虫蛀按段给出，桥头常年背阴处更易蛀。
 */
export const BRIDGES: BridgeDef[] = [
  {
    id: 'xixi',
    name: '西溪回龙桥',
    stream: '西溪',
    segments: 9,
    baseBendCapacity: 26,
    baseThrustCapacity: 90,
    initialWet: 0.08,
    initialRot: [0.12, 0.08, 0.05, 0.04, 0.03, 0.04, 0.05, 0.08, 0.12],
    story: '清光绪年间建，单孔二十二米，桥西头古樟遮日，桥头两段最易生虫。',
  },
  {
    id: 'shexi',
    name: '畲溪升平桥',
    stream: '畲溪',
    segments: 11,
    baseBendCapacity: 30,
    baseThrustCapacity: 104,
    initialWet: 0.15,
    initialRot: [0.1, 0.07, 0.06, 0.05, 0.04, 0.04, 0.04, 0.05, 0.06, 0.07, 0.1],
    story: '畲汉两乡共修，桥屋十七间，是山里最大的圩场通道，雨季溪水最急。',
  },
  {
    id: 'shouning',
    name: '寿宁蟾峰桥',
    stream: '蟾溪',
    segments: 13,
    baseBendCapacity: 34,
    baseThrustCapacity: 118,
    initialWet: 0.22,
    initialRot: [0.14, 0.12, 0.1, 0.08, 0.07, 0.06, 0.05, 0.05, 0.06, 0.07, 0.08, 0.12, 0.14],
    story: '跨度最长的一座，三折边拱套八字撑，年深日久，中段三节苗早有暗伤。',
  },
];

/** 每座桥要守的圩日数（合计二十四圩，约一年） */
export const DAYS_PER_BRIDGE = 8;

/**
 * 一年二十四圩的天气历（自编）。
 * 春雨（圩 4-7）、梅雨（圩 12-15）、台风暴雨（圩 19-21）三段雨季。
 */
export const WEATHER_CALENDAR: Weather[] = [
  'sunny', // 1  开春头圩
  'cloudy', // 2
  'sunny', // 3
  'drizzle', // 4  春雨开始
  'rain', // 5
  'drizzle', // 6
  'cloudy', // 7
  'sunny', // 8
  'sunny', // 9
  'cloudy', // 10
  'drizzle', // 11
  'rain', // 12 梅雨
  'drizzle', // 13
  'rain', // 14
  'storm', // 15 梅汛山洪
  'cloudy', // 16
  'sunny', // 17
  'sunny', // 18
  'storm', // 19 台风
  'rain', // 20
  'storm', // 21
  'drizzle', // 22
  'cloudy', // 23
  'sunny', // 24 年尾大圩
];

/** 村名与姓氏，用来给队伍起名头 */
const VILLAGES = ['樟源', '芹洋', '托溪', '平溪', '凤阳', '斜滩', '武曲', '竹管垄'];
const SURNAMES = ['王', '李', '张', '刘', '陈', '杨', '黄', '吴', '雷', '钟'];
const LABELS: Record<string, string[]> = {
  pedestrian: ['赶集山民', '走亲戚的妇人', '背篓采药人', '放学学童'],
  porter: ['挑茶油的担子', '挑盐客', '担炭人', '挑猪崽的担子'],
  group: ['村里结伴的人群', '戏班子一行人', '送亲队伍', '赶集合作社'],
  buffalo: ['王家水牛', '犁田回来的水牛', '牛贩子的两头牛', '老黄牛'],
  cart: ['运木板车', '拉桐油的板车', '运砖瓦的板车', '收山货的重车'],
  timber: ['拖长木的队伍', '放排下来的大木', '新伐的杉木料', '盖祠堂的梁木'],
};

/** 确定性伪随机（mulberry32），保证同一圩日生成的队伍可复现 */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface QueueSpec {
  kindId: string;
  label: string;
}

/** 按圩日序号和天气生成当天等在桥头的队伍 */
export function generateQueue(dayInYear: number, weather: Weather, rng: () => number): QueueSpec[] {
  // 天气越差，出门的人越少；但年尾大圩（24）人最多
  const weatherPenalty: Record<Weather, number> = {
    sunny: 1,
    cloudy: 0.95,
    drizzle: 0.8,
    rain: 0.6,
    storm: 0.4,
  };
  const target = Math.round(
    (7 + dayInYear * 0.25 + (dayInYear === 24 ? 5 : 0)) * weatherPenalty[weather],
  );

  // 圩日越往后，重车越多（山里建设、木料外运）
  const heavyBias = Math.min(0.35, dayInYear * 0.012);
  const specs: QueueSpec[] = [];
  for (let i = 0; i < target; i++) {
    const r = rng();
    let kindId: string;
    if (r < 0.34) kindId = 'pedestrian';
    else if (r < 0.55) kindId = 'porter';
    else if (r < 0.72) kindId = 'group';
    else if (r < 0.72 + 0.16 - heavyBias * 0.4) kindId = 'buffalo';
    else if (r < 0.93 - heavyBias * 0.3) kindId = 'cart';
    else kindId = 'timber';

    const names = LABELS[kindId];
    const base = names[Math.floor(rng() * names.length)];
    const village = VILLAGES[Math.floor(rng() * VILLAGES.length)];
    const surname = SURNAMES[Math.floor(rng() * SURNAMES.length)];
    const label =
      kindId === 'buffalo' || kindId === 'cart' || kindId === 'timber'
        ? `${village}${surname}家·${base}`
        : `${village}村·${base}`;
    specs.push({ kindId, label });
  }

  // 重东西故意容易凑到一起：把两三个重队排在相邻位置，考验守桥人会不会拆开
  const heavy = specs.filter((s) => ['buffalo', 'cart', 'timber'].includes(s.kindId));
  if (heavy.length >= 2 && rng() < 0.7) {
    const first = heavy[0];
    specs.splice(specs.indexOf(first), 1);
    const idx = specs.findIndex((s) => s === heavy[1]);
    specs.splice(idx, 0, first);
  }
  return specs;
}
