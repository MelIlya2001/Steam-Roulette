import { t } from '../core/i18n.js';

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

function demoAch(apiName, key, percent, unlocked, extra = {}) {
  return ach(
    apiName,
    t(`demo.${key}.name`),
    t(`demo.${key}.desc`),
    percent,
    unlocked,
    extra,
  );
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
      demoAch('ACH_WAKE_UP', 'portal.wakeUp', 88.2, true),
      demoAch('ACH_PORTAL_1', 'portal.firstPortal', 84.5, true),
      demoAch('ACH_SAVE_SCIENCE', 'portal.saveScience', 62.1, true),
      demoAch('ACH_LUNACY', 'portal.lunacy', 31.4, false),
      demoAch('ACH_TRIPLE_CROWN', 'portal.tripleCrown', 6.7, false, { hidden: true }),
      demoAch('ACH_TEAM_BUILDING', 'portal.teamBuilding', 14.9, false),
      demoAch('ACH_POTATO', 'portal.potato', 2.3, false, { hidden: true }),
      demoAch('ACH_SPEED_RUN', 'portal.speedRun', 3.8, false),
    ],
  },
  1145360: {
    gameName: 'Hades',
    percentsAvailable: true,
    fetchedAt: now,
    achievements: [
      demoAch('ACH_FIRST_ESCAPE', 'hades.firstEscape', 41.8, true),
      demoAch('ACH_BLOOD_BOUND', 'hades.bloodBound', 55.2, true),
      demoAch('ACH_CHTHONIC_FRIENDS', 'hades.chthonicFriends', 8.9, false),
      demoAch('ACH_MAX_WEAPON', 'hades.maxWeapon', 12.6, false),
      demoAch('ACH_EXTREME_MEASURES', 'hades.extremeMeasures', 4.1, false, { hidden: true }),
      demoAch('ACH_EPILOGUE', 'hades.epilogue', 9.7, false),
      demoAch('ACH_PERFECT_CLEAR', 'hades.perfectClear', 1.2, false, { hidden: true }),
    ],
  },
  292030: {
    gameName: 'The Witcher 3: Wild Hunt',
    percentsAvailable: true,
    fetchedAt: now,
    achievements: [
      demoAch('ACH_KAER_MORHEN', 'witcher.kaerMorhen', 71.4, true),
      demoAch('ACH_FAMILY_COUNSELOR', 'witcher.familyCounselor', 28.3, false),
      demoAch('ACH_GERALT_FRIENDS', 'witcher.geraltFriends', 16.8, false),
      demoAch('ACH_DEATH_MARCH', 'witcher.deathMarch', 2.6, false),
      demoAch('ACH_GWENT_MASTER', 'witcher.gwentMaster', 3.9, false),
      demoAch('ACH_TOUSSAINT', 'witcher.toussaint', 11.2, false),
    ],
  },
  413150: {
    gameName: 'Stardew Valley',
    percentsAvailable: true,
    fetchedAt: now,
    achievements: [
      demoAch('ACH_FIRST_HARVEST', 'stardew.firstHarvest', 91.1, true),
      demoAch('ACH_COMMUNITY_CENTER', 'stardew.communityCenter', 19.7, false),
      demoAch('ACH_MILLIONAIRE', 'stardew.millionaire', 7.4, false),
      demoAch('ACH_PERFECTION', 'stardew.perfection', 0.8, false, { hidden: true }),
      demoAch('ACH_FISHING_MASTER', 'stardew.fishingMaster', 2.1, false),
      demoAch('ACH_MARRIED', 'stardew.married', 43.5, true),
    ],
  },
};

export const DEMO_COLLECTIONS = [
  {
    id: 'demo-classic',
    name: t('demo.collection.classic'),
    appids: [620, 292030],
    createdAt: now,
  },
  {
    id: 'demo-cozy',
    name: t('demo.collection.cozy'),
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
