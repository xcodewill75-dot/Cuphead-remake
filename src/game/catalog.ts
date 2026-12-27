import {
  AchievementDef,
  BossDef,
  BossId,
  CharmDef,
  Difficulty,
  SaveData,
  SuperArtDef,
  WeaponDef,
} from './types';

const assetPath = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`;

function svgUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const PORTRAIT_NEON_CLOWN = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4c1d95"/><stop offset="1" stop-color="#ec4899"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><circle cx="120" cy="128" r="70" fill="#fef3c7" stroke="#0e1117" stroke-width="10"/><path d="M52 108 Q120 26 188 108 Z" fill="#facc15" stroke="#0e1117" stroke-width="9"/><circle cx="120" cy="40" r="16" fill="#22d3ee" stroke="#0e1117" stroke-width="8"/><circle cx="96" cy="122" r="14" fill="#0e1117"/><circle cx="144" cy="122" r="14" fill="#0e1117"/><circle cx="100" cy="117" r="5" fill="#22d3ee"/><circle cx="148" cy="117" r="5" fill="#22d3ee"/><circle cx="120" cy="144" r="16" fill="#ef4444" stroke="#0e1117" stroke-width="7"/><path d="M84 166 Q120 198 156 166" fill="none" stroke="#0e1117" stroke-width="9" stroke-linecap="round"/></svg>`
);

const PORTRAIT_MAGMA_GOLEM = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#450a0a"/><stop offset="1" stop-color="#ea580c"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><polygon points="56,64 120,28 184,64 202,154 156,210 84,210 38,154" fill="#334155" stroke="#0e1117" stroke-width="10" stroke-linejoin="round"/><path d="M68 118 L108 128 L88 150 Z" fill="#facc15" stroke="#0e1117" stroke-width="6"/><path d="M172 118 L132 128 L152 150 Z" fill="#facc15" stroke="#0e1117" stroke-width="6"/><rect x="78" y="166" width="84" height="24" rx="8" fill="#f97316" stroke="#0e1117" stroke-width="7"/><path d="M100 54 L120 84 L144 58" fill="none" stroke="#fb923c" stroke-width="8" stroke-linecap="round"/></svg>`
);

const PORTRAIT_VORTEX_BIRD = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0369a1"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><path d="M22 146 L76 92 L92 162 Z" fill="#0ea5e9" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><path d="M218 146 L164 92 L148 162 Z" fill="#0ea5e9" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><ellipse cx="120" cy="126" rx="60" ry="70" fill="#22d3ee" stroke="#0e1117" stroke-width="10"/><polygon points="100,126 140,126 120,166" fill="#facc15" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><circle cx="96" cy="100" r="14" fill="#ffffff" stroke="#0e1117" stroke-width="6"/><circle cx="144" cy="100" r="14" fill="#ffffff" stroke="#0e1117" stroke-width="6"/><circle cx="99" cy="102" r="6" fill="#0e1117"/><circle cx="141" cy="102" r="6" fill="#0e1117"/></svg>`
);

const PORTRAIT_CYBER_QUEEN = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><polygon points="56,94 74,40 106,74 120,28 134,74 166,40 184,94" fill="#facc15" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><rect x="64" y="92" width="112" height="106" rx="28" fill="#e0e7ff" stroke="#0e1117" stroke-width="10"/><rect x="80" y="122" width="80" height="28" rx="12" fill="#0f172a" stroke="#0e1117" stroke-width="6"/><rect x="92" y="131" width="20" height="10" rx="5" fill="#f472b6"/><rect x="128" y="131" width="20" height="10" rx="5" fill="#f472b6"/><path d="M98 172 Q120 184 142 172" fill="none" stroke="#0e1117" stroke-width="7" stroke-linecap="round"/></svg>`
);

const PORTRAIT_METAL_DRAGON = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="0.55" stop-color="#334155"/><stop offset="1" stop-color="#dc2626"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><path d="M62 72 L38 22 L92 58 Z" fill="#94a3b8" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><path d="M178 72 L202 22 L148 58 Z" fill="#94a3b8" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><path d="M48 118 L76 62 L164 62 L192 118 L174 196 L66 196 Z" fill="#cbd5e1" stroke="#0e1117" stroke-width="10" stroke-linejoin="round"/><rect x="64" y="102" width="112" height="32" rx="10" fill="#0f172a" stroke="#0e1117" stroke-width="6"/><polygon points="78,112 112,118 82,126" fill="#ef4444"/><polygon points="162,112 128,118 158,126" fill="#ef4444"/><path d="M78 164 L162 164" stroke="#f97316" stroke-width="14" stroke-linecap="round"/><path d="M78 164 L162 164" stroke="#0e1117" stroke-width="5" stroke-dasharray="16 10"/></svg>`
);

const PORTRAIT_SKY_BARON = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0284c7"/><stop offset="1" stop-color="#bae6fd"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><path d="M22 112 L218 112" stroke="#f8fafc" stroke-width="18" stroke-linecap="round" opacity="0.6"/><ellipse cx="122" cy="134" rx="74" ry="44" fill="#dc2626" stroke="#0e1117" stroke-width="10"/><rect x="38" y="88" width="166" height="22" rx="10" fill="#991b1b" stroke="#0e1117" stroke-width="8"/><circle cx="118" cy="116" r="24" fill="#facc15" stroke="#0e1117" stroke-width="8"/><rect x="94" y="102" width="48" height="22" rx="9" fill="#0f172a" stroke="#0e1117" stroke-width="5"/><circle cx="108" cy="113" r="6" fill="#38bdf8"/><circle cx="128" cy="113" r="6" fill="#38bdf8"/><line x1="184" y1="90" x2="184" y2="178" stroke="#f8fafc" stroke-width="10" stroke-linecap="round"/></svg>`
);

const PORTRAIT_VEGGIE_GANG = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="0.65" stop-color="#86efac"/><stop offset="1" stop-color="#78350f"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><ellipse cx="120" cy="200" rx="110" ry="34" fill="#92400e" stroke="#0e1117" stroke-width="8"/><path d="M168 92 C164 44 210 44 204 140 L186 206 L160 200 Z" fill="#f97316" stroke="#0e1117" stroke-width="8"/><circle cx="72" cy="148" r="46" fill="#fef3c7" stroke="#0e1117" stroke-width="8"/><circle cx="72" cy="152" r="11" fill="#a855f7" stroke="#0e1117" stroke-width="5"/><ellipse cx="122" cy="128" rx="46" ry="62" fill="#d97706" stroke="#0e1117" stroke-width="9"/><path d="M98 110 L118 122 L98 126 Z" fill="#0e1117"/><path d="M148 110 L128 122 L148 126 Z" fill="#0e1117"/><ellipse cx="104" cy="126" rx="10" ry="12" fill="#fff" stroke="#0e1117" stroke-width="4"/><ellipse cx="140" cy="126" rx="10" ry="12" fill="#fff" stroke="#0e1117" stroke-width="4"/><circle cx="106" cy="127" r="4" fill="#0e1117"/><circle cx="138" cy="127" r="4" fill="#0e1117"/><rect x="102" y="150" width="40" height="16" rx="6" fill="#fff" stroke="#0e1117" stroke-width="5"/></svg>`
);

const PORTRAIT_GHOST_CONDUCTOR = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#06b6d4"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><path d="M52 178 Q52 68 120 68 Q188 68 188 178 Q166 158 148 180 Q120 156 96 180 Q74 158 52 178 Z" fill="#cffafe" stroke="#0e1117" stroke-width="10" stroke-linejoin="round"/><rect x="74" y="48" width="92" height="32" rx="8" fill="#1e3a8a" stroke="#0e1117" stroke-width="8"/><rect x="64" y="76" width="112" height="14" rx="7" fill="#facc15" stroke="#0e1117" stroke-width="6"/><circle cx="96" cy="124" r="14" fill="#0e1117"/><circle cx="144" cy="124" r="14" fill="#0e1117"/><circle cx="96" cy="122" r="5" fill="#22d3ee"/><circle cx="144" cy="122" r="5" fill="#22d3ee"/><path d="M98 152 Q120 166 142 152" fill="none" stroke="#0e1117" stroke-width="7" stroke-linecap="round"/></svg>`
);

const PORTRAIT_CLOCKWORK_REAPER = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#ca8a04"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><circle cx="120" cy="122" r="76" fill="#fef3c7" stroke="#0e1117" stroke-width="10"/><circle cx="120" cy="122" r="60" fill="none" stroke="#d97706" stroke-width="6" stroke-dasharray="10 12"/><line x1="120" y1="122" x2="120" y2="68" stroke="#0e1117" stroke-width="10" stroke-linecap="round"/><line x1="120" y1="122" x2="162" y2="136" stroke="#dc2626" stroke-width="9" stroke-linecap="round"/><circle cx="96" cy="112" r="11" fill="#0e1117"/><circle cx="144" cy="112" r="11" fill="#0e1117"/><circle cx="120" cy="122" r="10" fill="#facc15" stroke="#0e1117" stroke-width="5"/></svg>`
);

const PORTRAIT_CANDY_BARON = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#be185d"/><stop offset="1" stop-color="#fbcfe8"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><polygon points="30,118 68,84 68,156" fill="#f43f5e" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><polygon points="210,118 172,84 172,156" fill="#f43f5e" stroke="#0e1117" stroke-width="8" stroke-linejoin="round"/><rect x="64" y="64" width="112" height="112" rx="44" fill="#fef08a" stroke="#0e1117" stroke-width="10"/><path d="M88 66 L152 174" stroke="#ec4899" stroke-width="14" stroke-linecap="round" opacity="0.55"/><circle cx="98" cy="116" r="13" fill="#0e1117"/><circle cx="142" cy="116" r="13" fill="#0e1117"/><circle cx="101" cy="112" r="4" fill="#fff"/><circle cx="145" cy="112" r="4" fill="#fff"/><path d="M90 144 Q120 168 150 144" fill="none" stroke="#0e1117" stroke-width="8" stroke-linecap="round"/></svg>`
);

const PORTRAIT_EMBER_PHARAOH = svgUri(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#450a0a"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><rect width="240" height="240" fill="url(#bg)"/><polygon points="44,184 66,58 174,58 196,184" fill="#1e293b" stroke="#0e1117" stroke-width="10" stroke-linejoin="round"/><rect x="74" y="80" width="92" height="86" rx="22" fill="#facc15" stroke="#0e1117" stroke-width="9"/><path d="M62 110 L178 110" stroke="#dc2626" stroke-width="10"/><path d="M62 146 L178 146" stroke="#dc2626" stroke-width="10"/><polygon points="88,118 112,126 92,136" fill="#0e1117"/><polygon points="152,118 128,126 148,136" fill="#0e1117"/><rect x="110" y="166" width="20" height="34" rx="6" fill="#f59e0b" stroke="#0e1117" stroke-width="6"/></svg>`
);

export const ASSETS = {
  titleBg: assetPath('src/assets/images/hero_title_bg_1798240560748.jpg'),
  shopKeeper: assetPath('src/assets/images/shop_keeper_portrait_1798240562536.jpg'),
  voltPortrait: assetPath('src/assets/images/boss_volt_portrait_1798240560840.jpg'),
  chronoPortrait: assetPath('src/assets/images/boss_chrono_portrait_1798240561297.jpg'),
  krakenPortrait: assetPath('src/assets/images/boss_kraken_portrait_1798240562176.jpg'),
  astraPortrait: assetPath('src/assets/images/boss_astra_portrait_1798240561980.jpg'),
  veggieBg: assetPath('assets/aistudio/IMG_1960_92dde12b.webp'),
  storyYard: assetPath('src/assets/images/story_yard_play_1798374974098.jpg'),
  storyCasino: assetPath('src/assets/images/story_devil_casino_1798374975761.jpg'),
  storyDice: assetPath('src/assets/images/story_dice_lost_1798374974958.jpg'),
  storyKick: assetPath('src/assets/images/story_kicked_out_1798374975480.jpg'),
  devilPortrait: assetPath('src/assets/images/devil_boss_portrait_1798374976861.jpg'),
  devilEnding: assetPath('src/assets/images/devil_ending_knights_1798374976063.jpg'),
};

export const SUPER_ARTS: SuperArtDef[] = [
  {
    id: 'super_beam',
    name: 'Ульта I: Луч',
    shortTag: '250 урона',
    description: 'Гигантский луч энергии из кружки. Сносит ровно 250 урона и сметает снаряды!',
    color: '#06b6d4',
    accent: '#fef08a',
    mausoleumNum: 1,
  },
  {
    id: 'super_shield',
    name: 'Ульта II: Золотой Щит',
    shortTag: 'Неуязвимость',
    description: 'На 4.5 секунды окружает героя золотым щитом и наносит волну урона.',
    color: '#facc15',
    accent: '#ffffff',
    mausoleumNum: 2,
  },
  {
    id: 'super_giant',
    name: 'Ульта III: Гигант-Призрак',
    shortTag: '350 урона',
    description: 'Огромный призрачный вихрь проходит сквозь босса и наносит 350 урона!',
    color: '#a855f7',
    accent: '#f0abfc',
    mausoleumNum: 3,
  },
];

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
    hpMult: 0.78,
    speedMult: 0.82,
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
    subtitle: '1.5× HP и макс. скорость',
    hpMult: 1.5,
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
    id: 'astral_cookie',
    name: 'Астральная печенька',
    shortTag: 'Новый герой · 4 HP',
    description: 'Играешь за нового героя: 4 HP, двойной прыжок и парирование на кнопку рывка!',
    price: 4,
    color: '#f59e0b',
    accent: '#fef08a',
  },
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
    name: 'Дымовая шашка',
    shortTag: 'Неуязвимость в рывке',
    description: 'Во время рывка ты становишься полупрозрачным и не получаешь урон.',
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
  // ── Island 1 ──────────────────────────────────────────
  {
    id: 'volt_diva',
    island: 1,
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
    baseHp: 4800,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.37, y: 0.45 },
  },
  {
    id: 'chrono_titan',
    island: 1,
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
    baseHp: 5300,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.52, y: 0.25 },
  },
  {
    id: 'nitro_kraken',
    island: 1,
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
    baseHp: 5700,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.66, y: 0.66 },
  },
  {
    id: 'astra_sphinx',
    island: 1,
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
    baseHp: 6200,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.77, y: 0.38 },
  },
  {
    id: 'sky_baron',
    island: 1,
    isPlane: true,
    name: 'Небесный Барон',
    arenaName: 'Полёт над облаками',
    subtitle: 'Бой на самолёте · Биплан → Дирижабль → Меха-джет',
    portrait: PORTRAIT_SKY_BARON,
    primaryColor: '#dc2626',
    secondaryColor: '#facc15',
    skyTop: '#0284c7',
    skyBottom: '#bae6fd',
    floorColor: '#e0f2fe',
    floorAccent: '#facc15',
    baseHp: 5400,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.41, y: 0.74 },
  },

  // ── Island 2 ──────────────────────────────────────────
  {
    id: 'neon_clown',
    island: 2,
    name: 'Неон-Клоун',
    arenaName: 'Ярмарка огней',
    subtitle: 'Прыгающие шары, карусель сфер и звёздные залпы',
    portrait: PORTRAIT_NEON_CLOWN,
    primaryColor: '#ec4899',
    secondaryColor: '#facc15',
    skyTop: '#3b0764',
    skyBottom: '#f472b6',
    floorColor: '#1e1b4b',
    floorAccent: '#facc15',
    baseHp: 6200,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.28, y: 0.36 },
  },
  {
    id: 'magma_golem',
    island: 2,
    name: 'Магма-Голем',
    arenaName: 'Плавильня',
    subtitle: 'Раскалённые валуны, лавовые волны и гейзеры',
    portrait: PORTRAIT_MAGMA_GOLEM,
    primaryColor: '#ea580c',
    secondaryColor: '#facc15',
    skyTop: '#450a0a',
    skyBottom: '#f97316',
    floorColor: '#1c1917',
    floorAccent: '#fb923c',
    baseHp: 6700,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.46, y: 0.27 },
  },
  {
    id: 'vortex_bird',
    island: 2,
    name: 'Вихрь-Птица',
    arenaName: 'Небесный мост',
    subtitle: 'Перья-лезвия, кольца вихря и штормовые бомбы',
    portrait: PORTRAIT_VORTEX_BIRD,
    primaryColor: '#0284c7',
    secondaryColor: '#22d3ee',
    skyTop: '#0c4a6e',
    skyBottom: '#7dd3fc',
    floorColor: '#0f172a',
    floorAccent: '#38bdf8',
    baseHp: 7100,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.48, y: 0.68 },
  },
  {
    id: 'cyber_queen',
    island: 2,
    name: 'Кибер-Королева',
    arenaName: 'Зеркальный замок',
    subtitle: 'Диагональные лазеры, пешки и призмовые щиты',
    portrait: PORTRAIT_CYBER_QUEEN,
    primaryColor: '#7c3aed',
    secondaryColor: '#f472b6',
    skyTop: '#1e1b4b',
    skyBottom: '#818cf8',
    floorColor: '#0f172a',
    floorAccent: '#c084fc',
    baseHp: 7500,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.67, y: 0.36 },
  },
  {
    id: 'metal_dragon',
    island: 2,
    isFinal: true,
    name: 'Металлический Дракон',
    arenaName: 'Металлическая башня',
    subtitle: 'Финальный босс · Лава, язык-мост, мини-роботы и 3 головы',
    portrait: PORTRAIT_METAL_DRAGON,
    primaryColor: '#dc2626',
    secondaryColor: '#cbd5e1',
    skyTop: '#0f172a',
    skyBottom: '#475569',
    floorColor: '#1e293b',
    floorAccent: '#ef4444',
    baseHp: 8200,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.83, y: 0.56 },
  },
  {
    id: 'veggie_gang',
    island: 2,
    name: 'Овощебаза',
    arenaName: 'Солнечный огород',
    subtitle: '3 босса подряд: Картошка, плачущий Лук и Морковка с 3-м глазом',
    portrait: PORTRAIT_VEGGIE_GANG,
    primaryColor: '#16a34a',
    secondaryColor: '#f97316',
    skyTop: '#7dd3fc',
    skyBottom: '#dcfce7',
    floorColor: '#78350f',
    floorAccent: '#65a30d',
    baseHp: 6400,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.30, y: 0.68 },
  },

  // ── Island 3 ──────────────────────────────────────────
  {
    id: 'ghost_conductor',
    island: 3,
    name: 'Призрак-Машинист',
    arenaName: 'Фантом-экспресс',
    subtitle: 'Призрачные вагоны, свисток и розовые фонари',
    portrait: PORTRAIT_GHOST_CONDUCTOR,
    primaryColor: '#06b6d4',
    secondaryColor: '#a5f3fc',
    skyTop: '#020617',
    skyBottom: '#0e7490',
    floorColor: '#1e293b',
    floorAccent: '#22d3ee',
    baseHp: 7400,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.25, y: 0.38 },
  },
  {
    id: 'clockwork_reaper',
    island: 3,
    name: 'Часовой Жнец',
    arenaName: 'Башня времени',
    subtitle: 'Маятники, стрелки-лезвия и волны часов',
    portrait: PORTRAIT_CLOCKWORK_REAPER,
    primaryColor: '#d97706',
    secondaryColor: '#fef08a',
    skyTop: '#1e1b4b',
    skyBottom: '#b45309',
    floorColor: '#1c1917',
    floorAccent: '#facc15',
    baseHp: 7800,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.44, y: 0.27 },
  },
  {
    id: 'candy_baron',
    island: 3,
    name: 'Карамельный Барон',
    arenaName: 'Сахарный замок',
    subtitle: 'Леденцы-бумеранги, мармелад и сахарные снаряды',
    portrait: PORTRAIT_CANDY_BARON,
    primaryColor: '#ec4899',
    secondaryColor: '#fef08a',
    skyTop: '#831843',
    skyBottom: '#f9a8d4',
    floorColor: '#4c0519',
    floorAccent: '#facc15',
    baseHp: 8200,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.46, y: 0.69 },
  },
  {
    id: 'ember_pharaoh',
    island: 3,
    name: 'Пепельный Фараон',
    arenaName: 'Обсидиановый зал',
    subtitle: 'Огненные столбы, жуки-искры и солнечный щит',
    portrait: PORTRAIT_EMBER_PHARAOH,
    primaryColor: '#f59e0b',
    secondaryColor: '#dc2626',
    skyTop: '#1c1917',
    skyBottom: '#9a3412',
    floorColor: '#0c0a09',
    floorAccent: '#f97316',
    baseHp: 8600,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.65, y: 0.37 },
  },
  {
    id: 'the_devil',
    island: 3,
    isFinal: true,
    isDevil: true,
    name: 'Дьявол',
    arenaName: 'Казино Преисподней',
    subtitle: 'Главный финал · Змея, голова-паук и конфетки с ружьями',
    portrait: ASSETS.devilPortrait,
    primaryColor: '#dc2626',
    secondaryColor: '#facc15',
    skyTop: '#1a0202',
    skyBottom: '#7f1d1d',
    floorColor: '#111827',
    floorAccent: '#ef4444',
    baseHp: 9800,
    rewardCoins: { simple: 0, regular: 0, expert: 2 },
    mapPos: { x: 0.84, y: 0.52 },
  },
];

export const MAP_NODES = {
  tutorial: { x: 0.13, y: 0.56, label: 'Обучение' },
  cornNpc: { x: 0.21, y: 0.44, label: 'Кукуруза' },
  shop: { x: 0.25, y: 0.24, label: 'Лавка Кролика' },
  runGun: { x: 0.22, y: 0.72, label: 'Run & Gun 1' },
  runGun2: { x: 0.52, y: 0.49, label: 'Run & Gun 2' },
  runGun3: { x: 0.32, y: 0.58, label: 'Run & Gun 3' },
  runGun4: { x: 0.64, y: 0.66, label: 'Run & Gun 4' },
  mausoleum1: { x: 0.64, y: 0.22, label: 'Мавзолей I' },
  mausoleum2: { x: 0.62, y: 0.72, label: 'Мавзолей II' },
  mausoleum3: { x: 0.55, y: 0.47, label: 'Мавзолей III' },
};

export const MAP_SHIPS = {
  toIsland2: { x: 0.87, y: 0.68 },
  toIsland1: { x: 0.14, y: 0.60 },
  toIsland3: { x: 0.87, y: 0.28 },
  fromIsland3To2: { x: 0.13, y: 0.58 },
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'tutorial_done',
    name: 'Готов к бою',
    description: 'Пройди тренировочную арену и освой парирование.',
    rewardCoins: 0,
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
    name: 'Чемпион 1 острова',
    description: 'Пройди всех 4 боссов 1 острова на Regular — откроется корабль!',
    rewardCoins: 6,
    target: 4,
    kind: 'all_regular',
  },
  {
    id: 'island2_unlocked',
    name: 'Капитан 2 острова',
    description: 'Открой переправу на корабле ко 2 острову.',
    rewardCoins: 5,
    target: 1,
    kind: 'island2_unlock',
  },
  {
    id: 'dragon_slayer',
    name: 'Покоритель Башни',
    description: 'Одолей финального босса — Металлического Дракона.',
    rewardCoins: 10,
    target: 1,
    kind: 'metal_dragon',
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
    description: 'Пройди всех боссов 1 острова на сложности Expert.',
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
  {
    id: 'mausoleum_master',
    name: 'Спаситель урны',
    description: 'Пройди Мавзолей и получи первую ульту!',
    rewardCoins: 4,
    target: 1,
    kind: 'mausoleum_any',
  },
  {
    id: 'devil_slayer',
    name: 'Контракты возвращены!',
    description: 'Одолей Дьявола и позови коней Чингисхана!',
    rewardCoins: 15,
    target: 1,
    kind: 'devil_defeated',
  },
];

export function getWeapon(id: string): WeaponDef {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

export function getCharm(id: string | null): CharmDef | null {
  if (!id) return null;
  return CHARMS.find((c) => c.id === id) ?? null;
}

export function getSuperArt(id: string | null | undefined): SuperArtDef | null {
  if (!id) return null;
  return SUPER_ARTS.find((s) => s.id === id) ?? null;
}

export function getBoss(id: BossId): BossDef {
  return BOSSES.find((b) => b.id === id) ?? BOSSES[0];
}

export const BOSS_IDS: BossId[] = BOSSES.map((b) => b.id);
export const ISLAND1_BOSS_IDS: BossId[] = BOSSES.filter((b) => b.island === 1 && !b.isPlane).map((b) => b.id);
export const ISLAND2_BOSS_IDS: BossId[] = BOSSES.filter((b) => b.island === 2).map((b) => b.id);
export const ISLAND3_REGULAR_BOSS_IDS: BossId[] = BOSSES.filter((b) => b.island === 3 && !b.isDevil).map((b) => b.id);

export function isBossClearedAny(save: SaveData, id: BossId): boolean {
  const r = save.bosses[id];
  return Boolean(r && (r.simple || r.regular || r.expert));
}

export function isIsland3Unlocked(save: SaveData): boolean {
  return isBossClearedAny(save, 'metal_dragon');
}

export function isDevilUnlocked(save: SaveData): boolean {
  return ISLAND3_REGULAR_BOSS_IDS.every((id) => isBossClearedAny(save, id));
}

export function getNodeUnlockInfo(
  save: SaveData,
  id: string
): { unlocked: boolean; reason?: string } {
  switch (id) {
    // Always open starter nodes on Island 1
    case 'tutorial':
    case 'corn_npc':
    case 'shop':
    case 'run_gun':
    case 'mausoleum_1':
    case 'volt_diva':
      return { unlocked: true };
    // Island 1 sequential progression
    case 'chrono_titan':
    case 'sky_baron':
    case 'run_gun_2':
      return isBossClearedAny(save, 'volt_diva')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Вольт-Диву, чтобы открыть путь дальше!' };
    case 'nitro_kraken':
      return isBossClearedAny(save, 'chrono_titan') || isBossClearedAny(save, 'sky_baron')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Хроно-Титана или Небесного Барона!' };
    case 'astra_sphinx':
      return isBossClearedAny(save, 'nitro_kraken')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Нитро-Кракена, чтобы открыть Храм!' };
    // Island 2 sequential progression
    case 'neon_clown':
    case 'veggie_gang':
    case 'mausoleum_2':
      return { unlocked: true };
    case 'magma_golem':
    case 'vortex_bird':
      return isBossClearedAny(save, 'neon_clown') || isBossClearedAny(save, 'veggie_gang')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Неон-Клоуна или Овощебазу!' };
    case 'cyber_queen':
      return isBossClearedAny(save, 'magma_golem') && isBossClearedAny(save, 'vortex_bird')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Магма-Голема и Вихрь-Птицу!' };
    case 'metal_dragon':
      return isBossClearedAny(save, 'cyber_queen')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Кибер-Королеву, чтобы войти в Башню!' };
    // Island 3 progression
    case 'ghost_conductor':
    case 'candy_baron':
    case 'run_gun_3':
    case 'mausoleum_3':
      return { unlocked: true };
    case 'clockwork_reaper':
    case 'run_gun_4':
      return isBossClearedAny(save, 'ghost_conductor') || isBossClearedAny(save, 'candy_baron')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Призрака-Машиниста или Карамельного Барона!' };
    case 'ember_pharaoh':
      return isBossClearedAny(save, 'clockwork_reaper') && isBossClearedAny(save, 'candy_baron')
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи Часового Жнеца и Карамельного Барона!' };
    case 'the_devil':
      return isDevilUnlocked(save)
        ? { unlocked: true }
        : { unlocked: false, reason: 'Победи всех 4 боссов 3 острова, чтобы открыть Казино Дьявола!' };
    default:
      return { unlocked: true };
  }
}

export function isIsland2Unlocked(save: SaveData): boolean {
  return ISLAND1_BOSS_IDS.every((id) => {
    const r = save.bosses[id];
    return Boolean(r && (r.regular || r.expert));
  });
}

/**
 * Completion percentage across all 3 islands (up to 300% on Expert).
 */
export function computeCompletionPercent(save: SaveData): number {
  const i1All = BOSSES.filter((b) => b.island === 1);
  const i2All = BOSSES.filter((b) => b.island === 2);
  const i3All = BOSSES.filter((b) => b.island === 3);

  const calcIsland = (list: BossDef[]): number => {
    if (list.length === 0) return 0;
    let score = 0;
    for (const b of list) {
      const r = save.bosses[b.id];
      if (!r) continue;
      if (r.regular || r.expert) score += 50 / list.length;
      if (r.expert) score += 50 / list.length;
    }
    return score;
  };

  return Math.min(300, Math.round(calcIsland(i1All) + calcIsland(i2All) + calcIsland(i3All)));
}
