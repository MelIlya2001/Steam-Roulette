import { t } from '../core/i18n.js';

export function isRare(achievement) {
  return Number.isFinite(achievement?.percent) && achievement.percent < 10;
}

export function isCommon(achievement) {
  return Number.isFinite(achievement?.percent) && achievement.percent > 50;
}

export function filterAchievements(list, filters) {
  const status = filters?.status || 'locked';
  const hidden = filters?.hidden || 'all';
  const rarity = filters?.rarity || 'all';

  return list.filter((achievement) => {
    if (status === 'locked' && achievement.unlocked) return false;
    if (status === 'unlocked' && !achievement.unlocked) return false;
    if (hidden === 'hidden' && !achievement.hidden) return false;
    if (hidden === 'visible' && achievement.hidden) return false;
    if (rarity === 'rare' && !isRare(achievement)) return false;
    if (rarity === 'common' && !isCommon(achievement)) return false;
    return true;
  });
}

export function buildAchievementPool(gamesData) {
  const pool = [];
  for (const entry of gamesData || []) {
    const game = entry?.game;
    const data = entry?.data;
    if (!game || !data) continue;
    const gameIcon = game.icon || game.header || '';
    for (const achievement of data.achievements || []) {
      pool.push({
        ...achievement,
        appid: game.appid,
        gameName: game.name,
        gameIcon,
        gameHeader: game.header || '',
      });
    }
  }
  return pool;
}

export function poolGames(pool) {
  const games = new Map();
  for (const achievement of pool || []) {
    if (!achievement?.appid || games.has(achievement.appid)) continue;
    games.set(achievement.appid, {
      appid: achievement.appid,
      name: achievement.gameName || t('common.game'),
      icon: achievement.gameIcon || '',
    });
  }
  return [...games.values()];
}

export function poolSummary(all, filtered) {
  return {
    total: all.length,
    pool: filtered.length,
    unlocked: all.filter((item) => item.unlocked).length,
    rare: all.filter(isRare).length,
    games: poolGames(all).length,
  };
}

export function achievementSearchUrl(achievement) {
  const query = [achievement?.gameName, achievementName(achievement), t('domain.searchSuffix')]
    .filter(Boolean)
    .join(' ');
  return 'https://www.google.com/search?q=' + encodeURIComponent(query);
}

export function achievementName(achievement) {
  if (!achievement) return t('common.achievement');
  if (achievement.hidden && (!achievement.name || achievement.name === achievement.apiName)) {
    return t('domain.hiddenAchievement');
  }
  return achievement.name || achievement.apiName || t('common.achievement');
}

export function achievementDescription(achievement) {
  if (!achievement) return '';
  if (achievement.description) return achievement.description;
  if (achievement.hidden) return t('domain.hiddenDescription');
  return t('domain.noDescription');
}

export function sortPoolByRarity(list) {
  return [...list].sort((a, b) => {
    const ap = Number.isFinite(a.percent) ? a.percent : 101;
    const bp = Number.isFinite(b.percent) ? b.percent : 101;
    return ap - bp;
  });
}
