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

export function poolSummary(all, filtered) {
  return {
    total: all.length,
    pool: filtered.length,
    unlocked: all.filter((item) => item.unlocked).length,
    rare: all.filter(isRare).length,
  };
}

export function achievementName(achievement) {
  if (!achievement) return 'Достижение';
  if (achievement.hidden && (!achievement.name || achievement.name === achievement.apiName)) {
    return 'Скрытое достижение';
  }
  return achievement.name || achievement.apiName || 'Достижение';
}

export function achievementDescription(achievement) {
  if (!achievement) return '';
  if (achievement.description) return achievement.description;
  if (achievement.hidden) return 'Описание откроется после получения достижения.';
  return 'Без описания.';
}

export function sortPoolByRarity(list) {
  return [...list].sort((a, b) => {
    const ap = Number.isFinite(a.percent) ? a.percent : 101;
    const bp = Number.isFinite(b.percent) ? b.percent : 101;
    return ap - bp;
  });
}
