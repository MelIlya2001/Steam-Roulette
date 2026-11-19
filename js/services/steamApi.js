import { CACHE_TTL, LIMITS, STEAM } from '../config.js';
import { cacheGet, cacheSet } from '../core/cache.js';
import { BridgeError } from '../core/jsonpBridge.js';

export class SteamApiError extends Error {
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'SteamApiError';
    this.code = code;
    this.detail = detail;
  }
}

const LANG = 'russian';

function text(value, max = LIMITS.nameLength) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max)
    : '';
}

function num(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return n;
}

function appId(value) {
  const n = num(value, 0, 1, 2_147_483_647);
  return n > 0 ? Math.floor(n) : 0;
}

function iconUrl(appid, hash) {
  if (!hash || typeof hash !== 'string' || !/^[a-f0-9]+$/i.test(hash)) return '';
  return `https://media.steampowered.com/steamcommunity/public/images/apps/${appid}/${hash}.jpg`;
}

function headerUrl(appid) {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`;
}

function normalizeGame(raw) {
  const id = appId(raw?.appid);
  if (!id) return null;
  return {
    appid: id,
    name: text(raw.name, 200) || 'Приложение ' + id,
    playtime: num(raw.playtime_forever, 0),
    playtime2Weeks: num(raw.playtime_2weeks, 0),
    icon: iconUrl(id, raw.img_icon_url),
    header: headerUrl(id),
    hasStats: Boolean(raw.has_community_visible_stats),
  };
}

function normalizeSchema(raw) {
  const list = raw?.game?.availableGameStats?.achievements;
  if (!Array.isArray(list)) return [];
  return list.slice(0, LIMITS.maxAchievements).map((item) => ({
    apiName: text(item?.name, 200),
    name: text(item?.displayName, LIMITS.nameLength) || text(item?.name, 200),
    description: text(item?.description, LIMITS.descriptionLength),
    hidden: item?.hidden === 1 || item?.hidden === true,
    icon: typeof item?.icon === 'string' ? item.icon : '',
    iconLocked: typeof item?.icongray === 'string' ? item.icongray : '',
  })).filter((item) => item.apiName);
}

function normalizePlayerMap(raw) {
  const achievements = raw?.playerstats?.achievements;
  const map = new Map();
  if (Array.isArray(achievements)) {
    for (const item of achievements.slice(0, LIMITS.maxAchievements)) {
      const apiName = text(item?.apiname, 200);
      if (!apiName) continue;
      map.set(apiName, {
        unlocked: item?.achieved === 1 || item?.achieved === true,
        unlockTime: num(item?.unlocktime, 0),
      });
    }
  }
  return map;
}

function normalizePercents(raw) {
  const map = new Map();
  const list = raw?.achievementpercentages?.achievements;
  if (!Array.isArray(list)) return map;
  for (const item of list) {
    const name = text(item?.name, 200);
    const percent = Number(item?.percent);
    if (name && Number.isFinite(percent)) map.set(name, Math.min(100, Math.max(0, percent)));
  }
  return map;
}

function mergeAchievements(schema, player, percents) {
  const merged = schema.map((item) => {
    const state = player.get(item.apiName);
    return {
      apiName: item.apiName,
      name: item.name || item.apiName,
      description: item.description,
      hidden: item.hidden,
      icon: item.icon,
      iconLocked: item.iconLocked || item.icon,
      percent: percents.has(item.apiName) ? percents.get(item.apiName) : null,
      unlocked: state?.unlocked || false,
      unlockTime: state?.unlockTime || 0,
    };
  });

  const known = new Set(merged.map((item) => item.apiName));
  for (const [apiName, state] of player) {
    if (known.has(apiName)) continue;
    merged.push({
      apiName,
      name: apiName,
      description: '',
      hidden: false,
      icon: '',
      iconLocked: '',
      percent: percents.has(apiName) ? percents.get(apiName) : null,
      unlocked: state.unlocked,
      unlockTime: state.unlockTime,
    });
  }
  return merged;
}

function mapBridgeError(error) {
  if (error instanceof SteamApiError) return error;
  if (error instanceof BridgeError) {
    switch (error.code) {
      case 'no-callback':
        return new SteamApiError('key-or-privacy');
      case 'network':
        return new SteamApiError('network');
      case 'timeout':
        return new SteamApiError('timeout');
      case 'bridge-timeout':
      case 'bridge-destroyed':
      case 'bridge-post-failed':
        return new SteamApiError('bridge');
      default:
        return new SteamApiError('unknown');
    }
  }
  return new SteamApiError('unknown');
}

export function describeSteamError(error) {
  const code = error?.code || 'unknown';
  switch (code) {
    case 'no-key':
      return 'Не подключён Steam Web API ключ.';
    case 'key-or-privacy':
      return 'Steam не принял запрос. Проверьте API-ключ и откройте «Детали игр» в настройках приватности.';
    case 'private-profile':
      return 'Steam не отдаёт библиотеку. Включите «Детали игр: Открыто» в настройках приватности Steam.';
    case 'no-stats':
      return 'В этой игре нет достижений Steam или они недоступны.';
    case 'network':
      return 'Steam не ответил. Проверьте интернет, API-ключ и приватность профиля.';
    case 'timeout':
      return 'Steam отвечает слишком долго. Попробуйте ещё раз.';
    case 'bridge':
      return 'Не удалось запустить защищённый Steam-мост. Обновите страницу.';
    case 'quota':
      return 'Не хватает места в локальном хранилище браузера. Очистите кэш.';
    default:
      return 'Не удалось получить данные из Steam. Попробуйте позже.';
  }
}

export function createSteamApi({ bridge, getKey }) {
  async function call(path, params = {}) {
    const key = getKey();
    if (!key) throw new SteamApiError('no-key');
    try {
      return await bridge.request(STEAM.apiBase + path, { ...params, key });
    } catch (error) {
      throw mapBridgeError(error);
    }
  }

  async function getProfile(steamid, { force = false } = {}) {
    if (!STEAM.steamIdPattern.test(steamid)) throw new SteamApiError('bad-steamid');
    const cacheKey = `profile:${steamid}`;
    if (!force) {
      const cached = await cacheGet(cacheKey);
      if (cached) return cached.value;
    }
    const data = await call('/ISteamUser/GetPlayerSummaries/v2/', { steamids: steamid });
    const player = data?.response?.players?.[0];
    if (!player) throw new SteamApiError('bad-response');
    const profile = {
      steamid,
      personaName: text(player.personaname, 80) || 'Steam-профиль',
      avatar: typeof player.avatarfull === 'string' ? player.avatarfull : '',
      profileUrl: typeof player.profileurl === 'string' ? player.profileurl : STEAM.profileBase + steamid,
      visibility: num(player.communityvisibilitystate, 0, 0, 3),
      state: num(player.personastate, 0, 0, 6),
    };
    await cacheSet(cacheKey, profile, CACHE_TTL.profile);
    return profile;
  }

  async function getOwnedGames(steamid, { force = false } = {}) {
    if (!STEAM.steamIdPattern.test(steamid)) throw new SteamApiError('bad-steamid');
    const cacheKey = `games:${steamid}`;
    if (!force) {
      const cached = await cacheGet(cacheKey);
      if (cached) return cached.value;
    }
    const data = await call('/IPlayerService/GetOwnedGames/v1/', {
      steamid,
      include_appinfo: 1,
      include_played_free_games: 1,
    });
    const response = data?.response;
    if (!response || typeof response !== 'object') throw new SteamApiError('bad-response');
    if (!Array.isArray(response.games)) {
      if (response.game_count === 0) {
        const empty = { games: [], fetchedAt: Date.now() };
        await cacheSet(cacheKey, empty, CACHE_TTL.games);
        return empty;
      }
      throw new SteamApiError('private-profile');
    }
    const games = response.games
      .slice(0, LIMITS.maxGames)
      .map(normalizeGame)
      .filter(Boolean)
      .sort((a, b) => b.playtime - a.playtime || a.name.localeCompare(b.name, 'ru'));
    const result = { games, fetchedAt: Date.now() };
    await cacheSet(cacheKey, result, CACHE_TTL.games);
    return result;
  }

  async function getGameAchievements(steamid, id, { force = false } = {}) {
    if (!STEAM.steamIdPattern.test(steamid)) throw new SteamApiError('bad-steamid');
    const appid = appId(id);
    if (!appid) throw new SteamApiError('bad-appid');
    const cacheKey = `achievements:${steamid}:${appid}:${LANG}`;
    if (!force) {
      const cached = await cacheGet(cacheKey);
      if (cached) return cached.value;
    }

    const [schemaResult, playerResult, percentResult] = await Promise.allSettled([
      call('/ISteamUserStats/GetSchemaForGame/v2/', { appid, l: LANG }),
      call('/ISteamUserStats/GetPlayerAchievements/v1/', { steamid, appid, l: LANG }),
      call('/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/', { gameid: appid }),
    ]);

    if (schemaResult.status === 'rejected') throw mapBridgeError(schemaResult.reason);
    if (playerResult.status === 'rejected') throw mapBridgeError(playerResult.reason);

    const playerRaw = playerResult.value;
    if (playerRaw?.playerstats && playerRaw.playerstats.success === false) {
      const errorText = String(playerRaw.playerstats.error || '').toLowerCase();
      if (errorText.includes('no stats')) throw new SteamApiError('no-stats');
      throw new SteamApiError('private-profile');
    }

    const schema = normalizeSchema(schemaResult.value);
    const player = normalizePlayerMap(playerRaw);
    const percents = percentResult.status === 'fulfilled' ? normalizePercents(percentResult.value) : new Map();

    if (schema.length === 0 && player.size === 0) {
      const empty = {
        achievements: [],
        gameName: text(playerRaw?.playerstats?.gameName, 200) || '',
        percentsAvailable: false,
        fetchedAt: Date.now(),
      };
      await cacheSet(cacheKey, empty, CACHE_TTL.achievements);
      return empty;
    }

    const achievements = mergeAchievements(schema, player, percents).sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? 1 : -1;
      return 0;
    });
    const result = {
      achievements,
      gameName: text(playerRaw?.playerstats?.gameName, 200) || '',
      percentsAvailable: percents.size > 0,
      fetchedAt: Date.now(),
    };
    await cacheSet(cacheKey, result, CACHE_TTL.achievements);
    return result;
  }

  async function getFreshPlayerProgress(steamid, id) {
    const appid = appId(id);
    if (!appid) throw new SteamApiError('bad-appid');
    const data = await call('/ISteamUserStats/GetPlayerAchievements/v1/', {
      steamid,
      appid,
      l: LANG,
    });
    if (data?.playerstats && data.playerstats.success === false) {
      const errorText = String(data.playerstats.error || '').toLowerCase();
      if (errorText.includes('no stats')) throw new SteamApiError('no-stats');
      throw new SteamApiError('private-profile');
    }
    const map = {};
    for (const [apiName, state] of normalizePlayerMap(data)) {
      map[apiName] = state.unlocked;
    }
    return { progress: map, gameName: text(data?.playerstats?.gameName, 200) || '' };
  }

  return {
    mode: 'steam',
    getProfile,
    getOwnedGames,
    getGameAchievements,
    getFreshPlayerProgress,
  };
}
