import { LIMITS } from '../config.js';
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

export function createChallenge({ appid, gameName, mode, winners, options }) {
  const normalizedOptions = normalizeOptions(options);
  const now = Date.now();
  return {
    id: makeId(),
    appid: Number(appid),
    gameName: String(gameName || 'Игра').slice(0, 200),
    mode: MODES.has(mode) ? mode : 'single',
    achievements: winners.slice(0, LIMITS.maxPackSize).map((item) => ({
      apiName: item.apiName || item.name,
      name: item.name || item.apiName,
      icon: item.icon || item.iconLocked || '',
    })),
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

export function evaluateChallengeProgress(challenge, progressMap) {
  const total = challenge.achievements.length;
  const unlocked = challenge.achievements.filter((item) => progressMap[item.apiName] === true);
  const achieved = unlocked.length;
  const complete =
    challenge.mode === 'pack-one'
      ? achieved >= 1
      : total > 0 && achieved === total;
  return {
    total,
    achieved,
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
  if (options?.timer) labels.push(`Таймер ${options.timer} мин`);
  if (options?.noGuide) labels.push('Без гайдов');
  if (options?.stream) labels.push('Стрим');
  if (options?.screenshot) labels.push('Скриншот');
  if (options?.hardcore) labels.push('Хардкор');
  if (options?.noSave) labels.push('Без сохранений');
  return labels;
}
