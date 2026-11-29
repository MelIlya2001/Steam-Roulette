import { LIMITS } from '../config.js';
import { formatCount } from '../core/format.js';
import { countForms, t } from '../core/i18n.js';
import { makeId } from '../core/storage.js';

const MODES = new Set(['single', 'pack-all', 'pack-one']);

export function normalizeOptions(raw = {}) {
  const timer = Math.max(0, Math.min(720, Math.floor(Number(raw.timer) || 0)));
  return {
    timer,
    noGuide: Boolean(raw.noGuide),
    stream: Boolean(raw.stream),
    screenshot: Boolean(raw.screenshot),
    hardcore: Boolean(raw.hardcore),
    noSave: Boolean(raw.noSave),
  };
}

export function challengeKey(achievement) {
  return `${Number(achievement?.appid) || 0}:${achievement?.apiName || achievement?.name || ''}`;
}

export function challengeGames(challenge) {
  const games = new Map();
  for (const achievement of challenge?.achievements || []) {
    const appid = Number(achievement?.appid) || 0;
    if (!appid || games.has(appid)) continue;
    games.set(appid, {
      appid,
      name: achievement.gameName || t('common.game'),
      icon: achievement.gameIcon || '',
    });
  }
  if (games.size === 0 && challenge?.appid) {
    games.set(Number(challenge.appid), {
      appid: Number(challenge.appid),
      name: challenge.gameName || t('common.game'),
      icon: '',
    });
  }
  return [...games.values()];
}

function challengeLabel(games) {
  if (games.length === 0) return t('common.game');
  if (games.length === 1) return games[0].name;
  if (games.length <= 3) return games.map((game) => game.name).join(', ');
  return formatCount(games.length, ...countForms('count.game'));
}

export function createChallenge({ mode, winners, options }) {
  const normalizedOptions = normalizeOptions(options);
  const now = Date.now();
  const achievements = winners.slice(0, LIMITS.maxPackSize).map((item) => ({
    apiName: item.apiName || item.name,
    name: item.name || item.apiName,
    icon: item.icon || item.iconLocked || '',
    appid: Number(item.appid) || 0,
    gameName: String(item.gameName || '').slice(0, 200),
    gameIcon: item.gameIcon || '',
  }));
  const games = challengeGames({ achievements });
  return {
    id: makeId(),
    appid: games.length === 1 ? games[0].appid : 0,
    gameName: challengeLabel(games),
    games: games.map((game) => ({ appid: game.appid, name: game.name })),
    mode: MODES.has(mode) ? mode : 'single',
    achievements,
    options: normalizedOptions,
    status: 'active',
    createdAt: now,
    completedAt: 0,
    timerEndsAt: normalizedOptions.timer ? now + normalizedOptions.timer * 60000 : 0,
    source: 'spin',
  };
}

export function findActiveChallenge(history) {
  return history.find((item) => item.status === 'active') || null;
}

export function completeChallenge(challenge, source = 'manual') {
  if (!challenge || challenge.status !== 'active') return challenge;
  return {
    ...challenge,
    status: 'completed',
    completedAt: Date.now(),
    source,
  };
}

export function abandonChallenge(challenge) {
  if (!challenge || challenge.status !== 'active') return challenge;
  return { ...challenge, status: 'abandoned', completedAt: Date.now() };
}

function normalizeProgressMap(challenge, progress) {
  if (!progress || typeof progress !== 'object') return {};
  const keys = Object.keys(progress);
  const looksGrouped = keys.some((key) => /^\d+$/.test(key));
  if (looksGrouped) return progress;
  if (challenge?.appid) return { [challenge.appid]: progress };
  return {};
}

export function evaluateChallengeProgress(challenge, progress) {
  const progressByGame = normalizeProgressMap(challenge, progress);
  const total = challenge.achievements.length;
  const unlocked = challenge.achievements.filter((item) => {
    const appid = Number(item.appid) || Number(challenge.appid) || 0;
    return progressByGame[appid]?.[item.apiName] === true;
  });
  const achieved = unlocked.length;
  const complete =
    challenge.mode === 'pack-one'
      ? achieved >= 1
      : total > 0 && achieved === total;
  return {
    total,
    achieved,
    unlockedKeys: new Set(unlocked.map(challengeKey)),
    unlockedNames: new Set(unlocked.map((item) => item.apiName)),
    complete,
  };
}

export function timerRemaining(challenge, now = Date.now()) {
  if (!challenge?.timerEndsAt) return 0;
  return Math.max(0, challenge.timerEndsAt - now);
}

export function isTimerExpired(challenge, now = Date.now()) {
  return Boolean(challenge?.timerEndsAt && challenge.timerEndsAt <= now);
}

export function updateChallengeInHistory(history, updated) {
  return history.map((item) => (item.id === updated.id ? updated : item));
}

export function addChallengeToHistory(history, challenge, limit = LIMITS.maxHistory) {
  return [challenge, ...history].slice(0, limit);
}

export function trimHistory(history, limit = LIMITS.maxHistory) {
  if (history.length <= limit) return history;
  const active = history.filter((item) => item.status === 'active');
  const rest = history.filter((item) => item.status !== 'active');
  return [...active, ...rest].slice(0, limit);
}

export function optionLabels(options) {
  const labels = [];
  if (options?.timer) labels.push(t('domain.timer', { n: options.timer }));
  if (options?.noGuide) labels.push(t('domain.noGuide'));
  if (options?.stream) labels.push(t('domain.stream'));
  if (options?.screenshot) labels.push(t('domain.screenshot'));
  if (options?.hardcore) labels.push(t('domain.hardcore'));
  if (options?.noSave) labels.push(t('domain.noSave'));
  return labels;
}
