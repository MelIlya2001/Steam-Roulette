import { t } from './core/i18n.js';

/**
 * Единственное место с настройками приложения.
 * Никаких секретов здесь нет и быть не должно.
 */
export const APP = {
  name: 'Steam Roulette',
  version: '2.5.0',
  /** Префикс ключей localStorage/sessionStorage. Меняется вместе с версией схемы данных. */
  storagePrefix: 'sr.v2.',
  demoEnabled: true,
};

export const STEAM = {
  apiBase: 'https://api.steampowered.com',
  openIdEndpoint: 'https://steamcommunity.com/openid/login',
  openIdNs: 'http://specs.openid.net/auth/2.0',
  identifierSelect: 'http://specs.openid.net/auth/2.0/identifier_select',
  apiKeyPage: 'https://steamcommunity.com/dev/apikey',
  privacyPage: 'https://steamcommunity.com/my/edit/settings',
  profileBase: 'https://steamcommunity.com/profiles/',
  /** SteamID64: 17 цифр, начинается с 7656119. */
  steamIdPattern: /^7656119\d{10}$/,
  apiKeyPattern: /^[a-f0-9]{32}$/i,
  imageHosts: [
    'cdn.cloudflare.steamstatic.com',
    'shared.cloudflare.steamstatic.com',
    'community.cloudflare.steamstatic.com',
    'store.cloudflare.steamstatic.com',
    'avatars.fastly.steamstatic.com',
    'avatars.cloudflare.steamstatic.com',
    'avatars.akamai.steamstatic.com',
    'community.akamai.steamstatic.com',
    'shared.akamai.steamstatic.com',
    'steamcdn-a.akamaihd.net',
    'media.steampowered.com',
    'store.steampowered.com',
  ],
};

export const CACHE_TTL = {
  profile: 24 * 60 * 60 * 1000,
  games: 6 * 60 * 60 * 1000,
  achievements: 10 * 60 * 1000,
  percents: 24 * 60 * 60 * 1000,
};

export const LIMITS = {
  maxGames: 10000,
  maxAchievements: 5000,
  maxHistory: 100,
  maxPackSize: 20,
  libraryPage: 60,
  importBytes: 2 * 1024 * 1024,
  jsonpTimeout: 20000,
  bridgeReadyTimeout: 8000,
  nameLength: 300,
  descriptionLength: 2000,
  maxCollections: 40,
  collectionNameLength: 60,
  maxCollectionGames: 5000,
  poolConcurrency: 4,
  poolLoadGames: 80,
  poolAllLoad: 40,
  poolLoadStep: 40,
  poolMaxGames: 400,
};

export const DEFAULT_FILTERS = Object.freeze({
  status: 'locked',
  hidden: 'all',
  rarity: 'all',
});

export const ROUTES = Object.freeze(['roulette', 'games', 'achievements', 'stats', 'history']);

export const WHEEL_STYLES = Object.freeze({
  get gacha() {
    return t('config.styleGacha');
  },
  get wheel() {
    return t('config.styleWheel');
  },
  get ribbon() {
    return t('config.styleRibbon');
  },
});

export const GAME_FILTERS = Object.freeze({
  get all() {
    return t('config.filterAll');
  },
  get new() {
    return t('config.filterNew');
  },
  get playing() {
    return t('config.filterPlaying');
  },
});

export const MODE_LABELS = Object.freeze({
  get single() {
    return t('config.modeSingle');
  },
  get 'pack-all'() {
    return t('config.modePackAll');
  },
  get 'pack-one'() {
    return t('config.modePackOne');
  },
});

export const CHALLENGE_STATUS_LABELS = Object.freeze({
  get active() {
    return t('config.statusActive');
  },
  get completed() {
    return t('config.statusCompleted');
  },
  get abandoned() {
    return t('config.statusAbandoned');
  },
});

export const IMAGE_HOSTS = new Set(STEAM.imageHosts);
