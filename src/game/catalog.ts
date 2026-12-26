import {
  AchievementDef,
  BossDef,
  BossId,
  CharmDef,
  Difficulty,
  WeaponDef,
} from './types';

const assetPath = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`;

export const ASSETS = {
  titleBg: assetPath('src/assets/images/hero_title_bg_1798240560748.jpg'),
  shopKeeper: assetPath('src/assets/images/shop_keeper_portrait_1798240562536.jpg'),
  voltPortrait: assetPath('src/assets/images/boss_volt_portrait_1798240560840.jpg'),
  chronoPortrait: assetPath('src/assets/images/boss_chrono_portrait_1798240561297.jpg'),
  krakenPortrait: assetPath('src/assets/images/boss_kraken_portrait_1798240562176.jpg'),
  astraPortrait: assetPath('src/assets/images/boss_astra_portrait_1798240561980.jpg'),
};

export const DIFFICULTY_META: Record<
  Difficulty,
  {
    label: string;
    subtitle: string;
    hpMult: number;
    speedMult: number;
    phases: number;
    color: string;
    badgeBg: string;
  }
> = {
  simple: {
    label: 'Simple',
    subtitle: 'Спокойнее, 2 фазы',
    hpMult: 0.72,
    speedMult: 0.8,
    phases: 2,
    color: '#10b981',
    badgeBg: 'bg-emerald-500',
  },
  regular: {
    label: 'Regular',
    subtitle: 'Полный бой, 3 фазы',
    hpMult: 1.0,
    speedMult: 1.0,
    phases: 3,
    color: '#f59e0b',
    badgeBg: 'bg-amber-500',
  },
  expert: {
    label: 'Expert',
    subtitle: 'Макс. скорость и накал',
    hpMult: 1.38,
    speedMult: 1.24,
    phases: 3,
    color: '#ef4444',
    badgeBg: 'bg-rose-500',
  },
};

export const WEAPONS: WeaponDef[] = [
  {
    id: 'peashooter',
    name: 'Бластер',
    shortTag: 'Базовый',
    description: 'Ровный скорострельный плазменный луч с дальней дистанцией.',
    price: 0,
    color: '#06b6d4',
    accent: '#cffafe',
    damage: 14,
    fireRate: 0.13,
  },
  {
    id: 'spread',
    name: 'Веер',
    shortTag: 'Ближний бой',
    description: 'Залп из 5 ярких игл веером. Мощный урон вблизи.',
    price: 4,
    color: '#ef4444',
    accent: '#fee2e2',
    damage: 8.5,
    fireRate: 0.16,
  },
  {
    id: 'chaser',
    name: 'Охотник',
    shortTag: 'Самонаведение',
    description: 'Умные энерго-стрелы сами наводятся на босса.',
    price: 4,
    color: '#22c55e',
    accent: '#dcfce7',
    damage: 9.2,
    fireRate: 0.15,
  },
  {
    id: 'roundabout',
    name: 'Бумеранг',
    shortTag: 'Возврат',
    description: 'Летит вперёд и резко возвращается назад по всему экрану.',
    price: 5,
    color: '#14b8a6',
    accent: '#ccfbf1',
    damage: 18,
    fireRate: 0.19,
  },
  {
    id: 'lobber',
    name: 'Лоббер',
    shortTag: 'Прыгающая сфера',
    description: 'Тяжёлые плазменные шары отскакивают от пола и больно бьют.',
    price: 5,
    color: '#8b5cf6',
    accent: '#ede9fe',
    damage: 28,
    fireRate: 0.28,
  },
  {
    id: 'charge',
    name: 'Заряд',
    shortTag: 'Пробивной луч',
    description: 'Удерживай огонь, чтобы зарядить сокрушительный рельс-выстрел.',
    price: 6,
    color: '#f59e0b',
    accent: '#fef3c7',
    damage: 78,
    fireRate: 0.22,
  },
];

export const CHARMS: CharmDef[] = [
  {
    id: 'extra_heart',
    name: 'Экстра-сердце',
    shortTag: '+1 HP',
    description: 'Добавляет дополнительное сердце здоровья на любой бой.',
    price: 3,
    color: '#f43f5e',
    accent: '#ffe4e6',
  },
  {
    id: 'smoke_dash',
    name: 'Призрачный рывок',
    shortTag: 'Неуязвимость',
    description: 'Во время рывка герой полностью проходит сквозь атаки.',
    price: 4,
    color: '#6366f1',
    accent: '#e0e7ff',
  },
  {
    id: 'auto_parry',
    name: 'Авто-пари',
    shortTag: 'Лёгкое пари',
    description: 'Розовые атаки парируются автоматически при касании в прыжке.',
    price: 4,
    color: '#ec4899',
    accent: '#fce7f3',
  },
  {
    id: 'coffee_ex',
    name: 'Кофейный заряд',
    shortTag: 'Пассивный EX',
    description: 'Шкала супер-удара непрерывно пополняется сама во время боя.',
    price: 5,
    color: '#d97706',
    accent: '#fef3c7',
  },
];

export const BOSSES: BossDef[] = [
  {
    id: 'volt_diva',
    name: 'Вольт-Дива',
    arenaName: 'Нео-крыша заката',
    subtitle: 'Звуковые волны, диско-сферы и розовые ноты',
    portrait: ASSETS.voltPortrait,
    primaryColor: '#ec4899',
    secondaryColor: '#06b6d4',
    skyTop: '#312e81',
    skyBottom: '#fb923c',
    floorColor: '#1e293b',
    floorAccent: '#22d3ee',
    baseHp: 980,
    rewardCoins: { simple: 3, regular: 5, expert: 7 },
    mapPos: { x: 0.42, y: 0.38 },
  },
  {
    id: 'chrono_titan',
    name: 'Хроно-Титан',
    arenaName: 'Золотая кузня',
    subtitle: 'Ракетные кулаки, шестерни и лазерный луч',
    portrait: ASSETS.chronoPortrait,
    primaryColor: '#f59e0b',
    secondaryColor: '#0ea5e9',
    skyTop: '#451a03',
    skyBottom: '#f59e0b',
    floorColor: '#334155',
    floorAccent: '#fbbf24',
    baseHp: 1180,
    rewardCoins: { simple: 3, regular: 6, expert: 8 },
    mapPos: { x: 0.62, y: 0.28 },
  },
  {
    id: 'nitro_kraken',
    name: 'Нитро-Кракен',
    arenaName: 'Аква-порт',
    subtitle: 'Щупальца, буйки-бомбы и неоновый шторм',
    portrait: ASSETS.krakenPortrait,
    primaryColor: '#ef4444',
    secondaryColor: '#14b8a6',
    skyTop: '#0284c7',
    skyBottom: '#67e8f9',
    floorColor: '#0f172a',
    floorAccent: '#2dd4bf',
    baseHp: 1320,
    rewardCoins: { simple: 4, regular: 6, expert: 9 },
    mapPos: { x: 0.57, y: 0.68 },
  },
  {
    id: 'astra_sphinx',
    name: 'Астра-Сфинкс',
    arenaName: 'Орбитальный храм',
    subtitle: 'Призмы, солнечные лучи и спираль галактики',
    portrait: ASSETS.astraPortrait,
    primaryColor: '#2563eb',
    secondaryColor: '#eab308',
    skyTop: '#0f172a',
    skyBottom: '#3b82f6',
    floorColor: '#1e1b4b',
    floorAccent: '#facc15',
    baseHp: 1520,
    rewardCoins: { simple: 5, regular: 8, expert: 12 },
    mapPos: { x: 0.81, y: 0.48 },
  },
];

export const MAP_NODES = {
  tutorial: { x: 0.16, y: 0.6, label: 'Обучение' },
  shop: { x: 0.26, y: 0.34, label: 'Лавка Кролика' },
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'tutorial_done',
    name: 'Готов к бою',
    description: 'Пройди тренировочную арену и освой парирование.',
    rewardCoins: 2,
    target: 1,
    kind: 'tutorial',
  },
  {
    id: 'first_victory',
    name: 'Первая победа',
    description: 'Одолей любого босса на любой сложности.',
    rewardCoins: 2,
    target: 1,
    kind: 'boss_any',
  },
  {
    id: 'regular_hunter',
    name: 'Охотник Regular',
    description: 'Победи любого босса в режиме Regular и открой Expert.',
    rewardCoins: 3,
    target: 1,
    kind: 'boss_regular',
  },
  {
    id: 'all_regular',
    name: 'Чемпион острова',
    description: 'Пройди всех 4 боссов на сложности Regular.',
    rewardCoins: 6,
    target: 4,
    kind: 'all_regular',
  },
  {
    id: 'expert_breaker',
    name: 'На пределе',
    description: 'Одолей любого босса на сложности Expert.',
    rewardCoins: 4,
    target: 1,
    kind: 'boss_expert',
  },
  {
    id: 'all_expert',
    name: 'Легенда 2026',
    description: 'Пройди всех 4 боссов на сложности Expert.',
    rewardCoins: 10,
    target: 4,
    kind: 'all_expert',
  },
  {
    id: 'parry_15',
    name: 'Мастер парирования',
    description: 'Выполни 15 розовых парирований.',
    rewardCoins: 3,
    target: 15,
    kind: 'parries',
  },
  {
    id: 'flawless_win',
    name: 'Без единой царапины',
    description: 'Победи босса, не получив ни одного удара.',
    rewardCoins: 5,
    target: 1,
    kind: 'no_damage',
  },
  {
    id: 'arsenal_4',
    name: 'Арсенал готов',
    description: 'Открой 4 разных оружия.',
    rewardCoins: 3,
    target: 4,
    kind: 'weapons',
  },
  {
    id: 'big_spender',
    name: 'Любимый клиент',
    description: 'Потрать 12 монет в лавке Кролика.',
    rewardCoins: 3,
    target: 12,
    kind: 'shop_spend',
  },
];

export function getWeapon(id: string): WeaponDef {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

export function getCharm(id: string | null): CharmDef | null {
  if (!id) return null;
  return CHARMS.find((c) => c.id === id) ?? null;
}

export function getBoss(id: BossId): BossDef {
  return BOSSES.find((b) => b.id === id) ?? BOSSES[0];
}

export const BOSS_IDS: BossId[] = BOSSES.map((b) => b.id);
