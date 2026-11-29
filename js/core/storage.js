import { APP, LIMITS, STEAM } from '../config.js';
import { formatCount } from './format.js';
import { countForms, t } from './i18n.js';

const USER_KEY = APP.storagePrefix + 'user';
const SETTINGS_KEY = APP.storagePrefix + 'settings';
const API_KEY_KEY = APP.storagePrefix + 'apiKey';
const AUTH_STATE_KEY = APP.storagePrefix + 'authState';

const MODES = new Set(['single', 'pack-all', 'pack-one']);
const STATUSES = new Set(['active', 'completed', 'abandoned']);

function readJSON(storage, key) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJSON(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function asNumber(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return Math.floor(n);
}

function asText(value, max = LIMITS.nameLength) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '';
}

function asBool(value) {
  return value === true || value === 1;
}

function asSteamId(value) {
  return typeof value === 'string' && STEAM.steamIdPattern.test(value) ? value : '';
}

function asAppId(value) {
  const n = asNumber(value, 0, 1, 2_147_483_647);
  return n > 0 ? n : 0;
}

function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function safeIcon(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && STEAM.imageHosts.includes(url.hostname) ? url.href : '';
  } catch {
    return '';
  }
}

export function createDefaultStats() {
  return {
    spins: 0,
    accepted: 0,
    completed: 0,
    abandoned: 0,
    totalMinutes: 0,
    byGame: {},
    byMode: { single: 0, 'pack-all': 0, 'pack-one': 0 },
    hardcoreCount: 0,
    nightSpins: 0,
    noGuideCompleted: 0,
    screenshotCompleted: 0,
    timedCompleted: 0,
    firstSpinAt: 0,
    lastSpinAt: 0,
  };
}

export function createDefaultUserData() {
  return {
    version: 2,
    session: null,
    stats: createDefaultStats(),
    history: [],
    siteAchievements: {},
    collections: [],
  };
}

function sanitizeSession(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const source = ['steam', 'manual', 'demo'].includes(raw.source) ? raw.source : 'steam';
  const steamid = asSteamId(raw.steamid);
  if (!steamid && source !== 'demo') return null;
  return {
    steamid,
    source,
    personaName: asText(raw.personaName, 80) || (source === 'demo' ? 'Demo Player' : t('common.steamProfile')),
    avatar: safeIcon(raw.avatar),
    profileUrl: steamid ? STEAM.profileBase + steamid : '',
    loginAt: asNumber(raw.loginAt, Date.now()),
  };
}

function sanitizeStats(raw) {
  const base = createDefaultStats();
  if (!raw || typeof raw !== 'object') return base;

  base.spins = asNumber(raw.spins, 0);
  base.accepted = asNumber(raw.accepted, 0);
  base.completed = asNumber(raw.completed, 0);
  base.abandoned = asNumber(raw.abandoned, 0);
  base.totalMinutes = asNumber(raw.totalMinutes, 0);
  base.hardcoreCount = asNumber(raw.hardcoreCount, 0);
  base.nightSpins = asNumber(raw.nightSpins, 0);
  base.noGuideCompleted = asNumber(raw.noGuideCompleted, 0);
  base.screenshotCompleted = asNumber(raw.screenshotCompleted, 0);
  base.timedCompleted = asNumber(raw.timedCompleted, 0);
  base.firstSpinAt = asNumber(raw.firstSpinAt, 0);
  base.lastSpinAt = asNumber(raw.lastSpinAt, 0);

  if (raw.byMode && typeof raw.byMode === 'object') {
    for (const mode of MODES) base.byMode[mode] = asNumber(raw.byMode[mode], 0);
  }

  if (raw.byGame && typeof raw.byGame === 'object') {
    const entries = Object.entries(raw.byGame).slice(0, LIMITS.maxGames);
    for (const [key, value] of entries) {
      const appid = asAppId(key);
      if (!appid || !value || typeof value !== 'object') continue;
      base.byGame[String(appid)] = {
        name: asText(value.name, 200) || t('common.game'),
        spins: asNumber(value.spins, 0),
      };
    }
  }

  return base;
}

function sanitizeAchievementRef(raw, fallback = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const apiName = asText(raw.apiName, 200);
  const name = asText(raw.name, LIMITS.nameLength);
  if (!apiName && !name) return null;
  return {
    apiName: apiName || name,
    name: name || apiName,
    icon: safeIcon(raw.icon),
    appid: asAppId(raw.appid) || asAppId(fallback.appid),
    gameName: asText(raw.gameName, 200) || asText(fallback.gameName, 200),
    gameIcon: safeIcon(raw.gameIcon) || safeIcon(fallback.gameIcon),
  };
}

function sanitizeOptions(raw) {
  const opts = raw && typeof raw === 'object' ? raw : {};
  return {
    timer: asNumber(opts.timer, 0, 0, 720),
    noGuide: asBool(opts.noGuide),
    stream: asBool(opts.stream),
    screenshot: asBool(opts.screenshot),
    hardcore: asBool(opts.hardcore),
    noSave: asBool(opts.noSave),
  };
}

function sanitizeHistoryEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const appid = asAppId(raw.appid);
  const gameName = asText(raw.gameName, 200) || asText(raw.game, 200);
  const achievements = Array.isArray(raw.achievements)
    ? raw.achievements
        .map((item) => sanitizeAchievementRef(item, { appid, gameName }))
        .filter(Boolean)
        .slice(0, LIMITS.maxPackSize)
    : [];
  if (achievements.length === 0) return null;

  const firstGame = achievements.find((item) => item.appid) || {};
  const uniqueGames = [];
  const seenGames = new Set();
  for (const item of achievements) {
    if (!item.appid || seenGames.has(item.appid)) continue;
    seenGames.add(item.appid);
    uniqueGames.push({ appid: item.appid, name: item.gameName || t('common.game') });
  }

  const status = STATUSES.has(raw.status) ? raw.status : (raw.completed ? 'completed' : 'active');
  const createdAt = asNumber(raw.createdAt, asNumber(raw.ts, Date.now()));
  const options = sanitizeOptions(raw.options);
  const resolvedAppid = appid || firstGame.appid || 0;
  return {
    id: asText(raw.id, 80) || newId(),
    appid: uniqueGames.length === 1 ? uniqueGames[0].appid : resolvedAppid,
    gameName:
      gameName ||
      (uniqueGames.length === 1
        ? uniqueGames[0].name
        : uniqueGames.length > 1
          ? formatCount(uniqueGames.length, ...countForms('count.game'))
          : t('common.game')),
    games: uniqueGames,
    mode: MODES.has(raw.mode) ? raw.mode : 'single',
    achievements,
    options,
    status,
    createdAt,
    completedAt: asNumber(raw.completedAt, 0),
    timerEndsAt: options.timer ? asNumber(raw.timerEndsAt, createdAt + options.timer * 60000) : 0,
    source: ['spin', 'steam-sync', 'manual', 'legacy'].includes(raw.source) ? raw.source : 'spin',
  };
}

function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(sanitizeHistoryEntry)
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, LIMITS.maxHistory);
}

function sanitizeSiteAchievements(raw) {
  const result = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [key, value] of Object.entries(raw).slice(0, 100)) {
    const id = asText(key, 80);
    const ts = asNumber(value, 0);
    if (id && ts > 0) result[id] = ts;
  }
  return result;
}

function sanitizeCollections(raw) {
  if (!Array.isArray(raw)) return [];
  const result = [];
  const usedIds = new Set();
  for (const item of raw.slice(0, LIMITS.maxCollections)) {
    if (!item || typeof item !== 'object') continue;
    const name = asText(item.name, LIMITS.collectionNameLength);
    if (!name) continue;
    let id = asText(item.id, 80) || newId();
    if (usedIds.has(id)) id = newId();
    usedIds.add(id);
    const appids = [];
    const seen = new Set();
    if (Array.isArray(item.appids)) {
      for (const value of item.appids.slice(0, LIMITS.maxCollectionGames)) {
        const appid = asAppId(value);
        if (!appid || seen.has(appid)) continue;
        seen.add(appid);
        appids.push(appid);
      }
    }
    result.push({
      id,
      name,
      appids,
      createdAt: asNumber(item.createdAt, Date.now()),
    });
  }
  return result;
}

export function sanitizeUserData(raw) {
  const base = createDefaultUserData();
  if (!raw || typeof raw !== 'object') return base;
  base.session = sanitizeSession(raw.session);
  base.stats = sanitizeStats(raw.stats);
  base.history = sanitizeHistory(raw.history);
  base.siteAchievements = sanitizeSiteAchievements(raw.siteAchievements);
  base.collections = sanitizeCollections(raw.collections);
  return base;
}

export function loadUserData() {
  return sanitizeUserData(readJSON(localStorage, USER_KEY));
}

export function saveUserData(data) {
  const safe = sanitizeUserData(data);
  return writeJSON(localStorage, USER_KEY, safe);
}

function sanitizePoolSource(value) {
  if (value === 'current' || value === 'all' || value === 'selected') return value;
  if (typeof value === 'string' && /^collection:[a-zA-Z0-9-]{1,80}$/.test(value)) return value;
  return 'all';
}

function sanitizeWheelStyle(value) {
  if (value === 'wheel' || value === 'ribbon') return value;
  return 'gacha';
}

function sanitizeGameFilter(value) {
  return value === 'new' || value === 'playing' ? value : 'all';
}

function sanitizeGamesStyle(value) {
  return value === 'wheel' ? 'wheel' : 'gacha';
}

function sanitizeSelectedGames(raw) {
  if (!Array.isArray(raw)) return [];
  const result = [];
  const seen = new Set();
  for (const value of raw.slice(0, LIMITS.maxGames)) {
    const appid = asAppId(value);
    if (!appid || seen.has(appid)) continue;
    seen.add(appid);
    result.push(appid);
  }
  return result;
}

export function loadSettings() {
  const raw = readJSON(localStorage, SETTINGS_KEY);
  return {
    rememberApiKey: asBool(raw?.rememberApiKey),
    sort: ['recent', 'name', 'playtime'].includes(raw?.sort) ? raw.sort : 'recent',
    poolSource: sanitizePoolSource(raw?.poolSource),
    poolSelected: sanitizeSelectedGames(raw?.poolSelected),
    wheelStyle: sanitizeWheelStyle(raw?.wheelStyle),
    gamesSource: sanitizePoolSource(raw?.gamesSource),
    gamesFilter: sanitizeGameFilter(raw?.gamesFilter),
    gamesStyle: sanitizeGamesStyle(raw?.gamesStyle),
  };
}

export function saveSettings(settings) {
  return writeJSON(localStorage, SETTINGS_KEY, {
    rememberApiKey: asBool(settings?.rememberApiKey),
    sort: ['recent', 'name', 'playtime'].includes(settings?.sort) ? settings.sort : 'recent',
    poolSource: sanitizePoolSource(settings?.poolSource),
    poolSelected: sanitizeSelectedGames(settings?.poolSelected),
    wheelStyle: sanitizeWheelStyle(settings?.wheelStyle),
    gamesSource: sanitizePoolSource(settings?.gamesSource),
    gamesFilter: sanitizeGameFilter(settings?.gamesFilter),
    gamesStyle: sanitizeGamesStyle(settings?.gamesStyle),
  });
}

export function getApiKey() {
  const sessionKey = sessionStorage.getItem(API_KEY_KEY);
  if (sessionKey) return sessionKey;
  return localStorage.getItem(API_KEY_KEY) || '';
}

export function hasApiKey() {
  return Boolean(getApiKey());
}

export function setApiKey(key, remember) {
  if (typeof key !== 'string' || !STEAM.apiKeyPattern.test(key.trim())) return false;
  const clean = key.trim().toLowerCase();
  localStorage.removeItem(API_KEY_KEY);
  sessionStorage.removeItem(API_KEY_KEY);
  try {
    (remember ? localStorage : sessionStorage).setItem(API_KEY_KEY, clean);
    return true;
  } catch {
    return false;
  }
}

export function clearApiKey() {
  localStorage.removeItem(API_KEY_KEY);
  sessionStorage.removeItem(API_KEY_KEY);
}

export function setAuthState(value) {
  try {
    sessionStorage.setItem(AUTH_STATE_KEY, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function takeAuthState() {
  const value = readJSON(sessionStorage, AUTH_STATE_KEY);
  sessionStorage.removeItem(AUTH_STATE_KEY);
  return value;
}

export function clearAuthState() {
  sessionStorage.removeItem(AUTH_STATE_KEY);
}

export function clearAllLocalData() {
  const storages = [localStorage, sessionStorage];
  for (const storage of storages) {
    const keys = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(APP.storagePrefix)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  }
}

export function exportUserData(userData) {
  return {
    app: 'steam-roulette',
    version: 2,
    exportedAt: new Date().toISOString(),
    session: userData.session
      ? {
          steamid: userData.session.steamid,
          personaName: userData.session.personaName,
          source: userData.session.source,
        }
      : null,
    stats: userData.stats,
    history: userData.history,
    siteAchievements: userData.siteAchievements,
    collections: userData.collections || [],
  };
}

export function makeId() {
  return newId();
}
