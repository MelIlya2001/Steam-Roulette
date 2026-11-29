import { t } from '../core/i18n.js';

export const RIBBON_LENGTH = 48;
export const WINNER_INDEX = 40;

function shuffle(list, rng) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickWinners(pool, mode, packSize, rng = Math.random) {
  if (!Array.isArray(pool) || pool.length === 0) return [];
  if (mode === 'single') return [pool[Math.floor(rng() * pool.length)]];
  const requested = Math.max(2, Math.min(Number(packSize) || 5, pool.length));
  return shuffle(pool, rng).slice(0, requested);
}

export function buildRibbon(pool, winner, rng = Math.random, length = RIBBON_LENGTH, winnerIndex = WINNER_INDEX) {
  if (!Array.isArray(pool) || pool.length === 0) return [];
  if (!winner) return [];
  const cells = [];
  const shuffled = shuffle(pool, rng);
  for (let i = 0; i < length; i++) {
    if (i === winnerIndex) {
      cells.push(winner);
    } else {
      cells.push(shuffled[i % shuffled.length]);
    }
  }
  return cells;
}

export function modeSummary(mode, winners) {
  const count = winners.length;
  if (mode === 'pack-all') return t('domain.modePackAll', { n: count });
  if (mode === 'pack-one') return t('domain.modePackOne', { n: count });
  return t('domain.modeSingle');
}

export function winnerKey(winner) {
  return `${Number(winner?.appid) || 0}:${winner?.apiName || winner?.name || ''}`;
}

export function pickRandom(list, rng = Math.random) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)];
}

export function winnersGames(winners) {
  const games = new Map();
  for (const winner of winners || []) {
    const appid = Number(winner?.appid) || 0;
    if (!appid || games.has(appid)) continue;
    games.set(appid, {
      appid,
      name: winner.gameName || t('common.game'),
      icon: winner.gameIcon || '',
    });
  }
  return [...games.values()];
}
