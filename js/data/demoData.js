const now = Date.now();
const day = 24 * 60 * 60 * 1000;

function ach(apiName, name, description, percent, unlocked, extra = {}) {
  return {
    apiName,
    name,
    description,
    hidden: Boolean(extra.hidden),
    icon: '',
    iconLocked: '',
    percent,
    unlocked,
    unlockTime: unlocked ? now - Math.floor(Math.random() * 30) * day : 0,
  };
}

export const DEMO_PROFILE = {
  steamid: '',
  personaName: 'Demo Player',
  avatar: '',
  profileUrl: '',
  visibility: 3,
  state: 1,
};

export const DEMO_GAMES = [
  {
    appid: 620,
    name: 'Portal 2',
    playtime: 1845,
    playtime2Weeks: 0,
    icon: '',
    header: 'https://cdn.cloudflare.steamstatic.com/steam/apps/620/header.jpg',
    hasStats: true,
  },
  {
    appid: 1145360,
    name: 'Hades',
    playtime: 960,
    playtime2Weeks: 120,
    icon: '',
    header: 'https://cdn.cloudflare.steamstatic.com/steam/apps/1145360/header.jpg',
    hasStats: true,
  },
  {
    appid: 292030,
    name: 'The Witcher 3: Wild Hunt',
    playtime: 4200,
    playtime2Weeks: 0,
    icon: '',
    header: 'https://cdn.cloudflare.steamstatic.com/steam/apps/292030/header.jpg',
    hasStats: true,
  },
  {
    appid: 413150,
    name: 'Stardew Valley',
    playtime: 1500,
    playtime2Weeks: 45,
    icon: '',
    header: 'https://cdn.cloudflare.steamstatic.com/steam/apps/413150/header.jpg',
    hasStats: true,
  },
];

export const DEMO_ACHIEVEMENTS = {
  620: {
    gameName: 'Portal 2',
    percentsAvailable: true,
    fetchedAt: now,
    achievements: [
      ach('ACH_WAKE_UP', 'Пробуждение', 'Выбраться из комнаты отдыха.', 88.2, true),
      ach('ACH_PORTAL_1', 'Первый портал', 'Создать свой первый портал.', 84.5, true),
      ach('ACH_SAVE_SCIENCE', 'Во имя науки', 'Спасти науку.', 62.1, true),
      ach('ACH_LUNACY', 'Лунатик', 'Добраться до Луны.', 31.4, false),
      ach('ACH_TRIPLE_CROWN', 'Тройная корона', 'Пройти все испытания с бронзой.', 6.7, false, { hidden: true }),
      ach('ACH_TEAM_BUILDING', 'Командная работа', 'Пройти кооператив вдвоём.', 14.9, false),
      ach('ACH_POTATO', 'Картофельный король', 'Победить в ARG.', 2.3, false, { hidden: true }),
      ach('ACH_SPEED_RUN', 'Скорость света', 'Пройти игру менее чем за 3 часа.', 3.8, false),
    ],
  },
  1145360: {
    gameName: 'Hades',
    percentsAvailable: true,
    fetchedAt: now,
    achievements: [
      ach('ACH_FIRST_ESCAPE', 'Есть ли выход?', 'Сбежать из Подземного мира.', 41.8, true),
      ach('ACH_BLOOD_BOUND', 'Кровные узы', 'Заключить первый договор с богом.', 55.2, true),
      ach('ACH_CHTHONIC_FRIENDS', 'Хтонические друзья', 'Подружиться со всеми обитателями дома.', 8.9, false),
      ach('ACH_MAX_WEAPON', 'Оружейник', 'Полностью прокачать одну форму оружия.', 12.6, false),
      ach('ACH_EXTREME_MEASURES', 'Крайние меры', 'Активировать все условия наказания.', 4.1, false, { hidden: true }),
      ach('ACH_EPILOGUE', 'Послесловие', 'Увидеть финал истории.', 9.7, false),
      ach('ACH_PERFECT_CLEAR', 'Идеальный побег', 'Сбежать, не получив урона.', 1.2, false, { hidden: true }),
    ],
  },
  292030: {
    gameName: 'The Witcher 3: Wild Hunt',
    percentsAvailable: true,
    fetchedAt: now,
    achievements: [
      ach('ACH_KAER_MORHEN', 'Обучение в Каэр Морхене', 'Пройти обучение.', 71.4, true),
      ach('ACH_FAMILY_COUNSELOR', 'Семейный советник', 'Помочь Цири в ключевых решениях.', 28.3, false),
      ach('ACH_GERALT_FRIENDS', 'Друзья Геральта', 'Собрать всех союзников.', 16.8, false),
      ach('ACH_DEATH_MARCH', 'Смертельный марш', 'Пройти игру на максимальной сложности.', 2.6, false),
      ach('ACH_GWENT_MASTER', 'Мастер Гвинта', 'Собрать полную коллекцию карт.', 3.9, false),
      ach('ACH_TOUSSAINT', 'Туссент', 'Завершить дополнение «Кровь и вино».', 11.2, false),
    ],
  },
  413150: {
    gameName: 'Stardew Valley',
    percentsAvailable: true,
    fetchedAt: now,
    achievements: [
      ach('ACH_FIRST_HARVEST', 'Первый урожай', 'Собрать первый урожай.', 91.1, true),
      ach('ACH_COMMUNITY_CENTER', 'Общий дом', 'Восстановить общественный центр.', 19.7, false),
      ach('ACH_MILLIONAIRE', 'Миллионер', 'Заработать 1 000 000 золота.', 7.4, false),
      ach('ACH_PERFECTION', 'Совершенство', 'Достичь 100% совершенства.', 0.8, false, { hidden: true }),
      ach('ACH_FISHING_MASTER', 'Мастер рыбалки', 'Поймать всех рыб.', 2.1, false),
      ach('ACH_MARRIED', 'Свадьба', 'Жениться или выйти замуж.', 43.5, true),
    ],
  },
};

export const DEMO_COLLECTIONS = [
  {
    id: 'demo-classic',
    name: 'Классика',
    appids: [620, 292030],
    createdAt: now,
  },
  {
    id: 'demo-cozy',
    name: 'Уютные вечера',
    appids: [1145360, 413150],
    createdAt: now,
  },
];

export function cloneDemo() {
  return structuredClone({
    profile: DEMO_PROFILE,
    games: DEMO_GAMES,
    achievements: DEMO_ACHIEVEMENTS,
    collections: DEMO_COLLECTIONS,
  });
}
